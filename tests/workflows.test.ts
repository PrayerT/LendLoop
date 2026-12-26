// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHmac, timingSafeEqual } from "node:crypto";
import { runInNewContext } from "node:vm";
import notifications from "../workflows/requests.json";
import daily from "../workflows/overdue.json";
import errors from "../workflows/errors.json";
import { approved } from "./setup";
import { seal } from "../lib/envelope";
import { dayMs } from "../lib/rules";
const keys = {
  LOOP_IN_SECRET: crypto.randomUUID(),
  LOOP_OUT_SECRET: crypto.randomUUID(),
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-03-01T10:30:00Z"));
  for (const [k, v] of Object.entries(keys)) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});
function run(code: unknown, input: unknown): unknown {
  if (typeof code !== "string") throw new Error("Code node missing");
  // Restricted harness for these source-controlled snippets only. No remote scripts.
  const result = runInNewContext(
    "(function(){" + code + "})()",
    {
      require: (name: string) => {
        if (name !== "crypto") throw new Error("Disallowed import");
        return { createHmac, timingSafeEqual };
      },
      $env: keys,
      $input: { first: () => ({ json: input }) },
      Buffer,
      Date,
    },
    { timeout: 500 },
  );
  return result[0].json;
}
it("keeps all examples inactive with connected nodes and explicit HTTP retries", () => {
  for (const wf of [notifications, daily, errors]) {
    expect(wf.active).toBe(false);
    expect(wf.nodes.map((n) => n.name).slice(0, -1)).toEqual(
      Object.keys(wf.connections),
    );
    for (const n of wf.nodes.filter((n) => n.type.endsWith(".httpRequest")))
      expect(n).toMatchObject({ retryOnFail: true, maxTries: 3 });
  }
});
it("checks the actual request workflow code against a local signed callback", async () => {
  const { server } = await approved();
  const n = await server.run((ctx) => ctx.db.query("notices").first());
  const msg = await seal(
    "notice",
    {
      notice: n!._id,
      recipient: n!.recipient,
      status: n!.status,
      revision: n!.revision,
    },
    keys.LOOP_OUT_SECRET,
  );
  const code = notifications.nodes[1].parameters.jsCode;
  expect(() => run(code, { body: { ...msg, body: "{}" } })).toThrow();
  const reply = run(code, { body: msg });
  for (let i = 0; i < 2; i++) {
    const r = await server.fetch("/hooks/receipt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(reply),
    });
    expect(r.status).toBe(200);
    expect(
      run(notifications.nodes[3].parameters.jsCode, await r.json()),
    ).toEqual({ ok: true });
  }
  expect(
    await server.run((ctx) =>
      ctx.db
        .query("notices")
        .withIndex("by_state", (q) => q.eq("state", "sent"))
        .collect(),
    ),
  ).toHaveLength(1);
});
it("round-trips both daily requests through the real Convex router and checks replay", async () => {
  const { server } = await approved();
  vi.setSystemTime(Date.now() + 2 * dayMs);
  const stages = daily.nodes.map((n) => n.parameters.jsCode);
  for (const expected of [1, 0]) {
    let input = run(stages[1], {});
    for (const [index, route] of [
      [3, "overdue"],
      [5, "reminders"],
    ] as const) {
      const r = await server.fetch("/hooks/" + route, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      expect(r.status).toBe(200);
      input = run(stages[index], await r.json());
    }
    expect(input).toEqual({ logged: expected });
  }
});
