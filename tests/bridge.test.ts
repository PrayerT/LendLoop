import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { approved, pending } from "./setup";
import { day, dayMs } from "../lib/rules";
import { open, seal } from "../lib/envelope";
const incoming = crypto.randomUUID(),
  outgoing = crypto.randomUUID();
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-05-01T12:00:00Z"));
  vi.stubEnv("LOOP_IN_SECRET", incoming);
  vi.stubEnv("LOOP_OUT_SECRET", outgoing);
  vi.stubEnv("N8N_REQUEST_URL", "https://workflow.invalid/test");
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});
type Server = Awaited<ReturnType<typeof approved>>["server"];
const post = (s: Server, route: string, body: unknown) =>
  s.fetch("/hooks/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const signed = async (s: Server, route: string, obj: unknown) =>
  post(s, route, await seal(route, obj, incoming));
it("notifies the lender, then the borrower; no identity, names, dates or descriptions leave the app", async () => {
  const { server, loan } = await approved();
  const l = await server.run((ctx) => ctx.db.get(loan));
  const ns = await server.run((ctx) => ctx.db.query("notices").collect());
  expect(ns.map((n) => [n.status, n.recipient])).toEqual([
    ["pending", l?.lender],
    ["approved", l?.borrower],
  ]);
  const send = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(null, { status: 200 }),
  );
  vi.stubGlobal("fetch", send);
  await server.action(internal.dispatch.dispatch, { id: ns[0]._id });
  expect(send).toHaveBeenCalledTimes(1);
  const packet = JSON.parse(String(send.mock.calls[0][1].body));
  expect(await open("notice", packet, outgoing)).toEqual({
    notice: ns[0]._id,
    status: "pending",
    recipient: l?.lender,
    revision: 1,
  });
  const n = await server.run((ctx) => ctx.db.get(ns[0]._id));
  expect(n?.state).toBe("pending");
});
it("rejects tampered, stale, wrong-purpose and unsigned requests before any writes", async () => {
  const { server } = await pending();
  const msg = await seal("overdue", {}, incoming);
  for (const bad of [
    {},
    { ...msg, body: '{"other":true}' },
    { ...msg, mac: "0".repeat(64) },
    await seal("reminders", {}, incoming),
    await seal("overdue", {}, outgoing),
  ]) {
    expect((await post(server, "overdue", bad)).status).toBe(401);
  }
  vi.setSystemTime(Date.now() + 300_001);
  expect((await post(server, "overdue", msg)).status).toBe(401);
  expect(
    (await server.fetch("/hooks/overdue", { method: "POST" })).status,
  ).toBe(415);
  vi.stubEnv("LOOP_IN_SECRET", outgoing);
  expect((await post(server, "overdue", msg)).status).toBe(503);
});
it("acknowledges a notice once across concurrent retries", async () => {
  const { server, borrower } = await pending();
  const n = await server.run((ctx) => ctx.db.query("notices").first());
  const packet = await seal("receipt", { notice: n!._id }, incoming);
  const responses = await Promise.all([
    post(server, "receipt", packet),
    post(server, "receipt", packet),
  ]);
  const results = await Promise.all(
    responses.map(async (r) =>
      open("receipt:result", await r.json(), outgoing),
    ),
  );
  expect(results).toEqual(
    expect.arrayContaining([{ outcome: "logged" }, { outcome: "duplicate" }]),
  );
  expect(
    (await borrower.query(api.board.workspace, {})).loans[0].recent[0].state,
  ).toBe("sent");
});
it("the daily run cannot duplicate a reminder or mark an already returned loan", async () => {
  const { server, borrower, owner, loan } = await approved();
  const query = async () =>
    open(
      "overdue:result",
      await (await signed(server, "overdue", {})).json(),
      outgoing,
    );
  vi.setSystemTime(Date.now() + dayMs);
  expect(await query()).toEqual({ day: day(), list: [] });
  vi.setSystemTime(Date.now() + dayMs);
  const l = await server.run((ctx) => ctx.db.get(loan));
  expect(await query()).toEqual({
    day: day(),
    list: [{ loan, recipient: l?.borrower }],
  });
  const record = { date: day(), loans: [loan, loan] };
  const res = await Promise.all([
    signed(server, "reminders", record),
    signed(server, "reminders", record),
  ]);
  expect(res.map((r) => r.status)).toEqual([200, 200]);
  expect(
    await server.run((ctx) => ctx.db.query("reminders").collect()),
  ).toHaveLength(1);
  expect(
    (await borrower.query(api.board.workspace, {})).loans[0].remindedAt,
  ).toBe(Date.now());
  expect(await query()).toEqual({ day: day(), list: [] });
  vi.setSystemTime(Date.now() + dayMs);
  expect((await signed(server, "reminders", record)).status).toBe(409);
  expect(await query()).toMatchObject({ list: [{ loan }] });
  await owner.mutation(api.board.act, { id: loan, to: "returned" });
  expect(
    (await signed(server, "reminders", { date: day(), loans: [loan] })).status,
  ).toBe(200);
  expect(
    await server.run((ctx) => ctx.db.query("reminders").collect()),
  ).toHaveLength(1);
});
it("retries a failed webhook and surfaces final failure on the loan", async () => {
  const { server, borrower } = await pending();
  const send = vi.fn(async () => new Response(null, { status: 503 }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", send);
  await server.finishAllScheduledFunctions(vi.runAllTimers);
  expect(send).toHaveBeenCalledTimes(4);
  expect(error).toHaveBeenCalledWith(
    "Notification failed after retries",
    expect.any(String),
  );
  expect(
    (await borrower.query(api.board.workspace, {})).loans[0].recent[0].state,
  ).toBe("failed");
});
