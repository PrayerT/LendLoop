import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { seal, open } from "../lib/envelope";
const http = httpRouter();
const fail = (status: number) => new Response(null, { status });
for (const route of ["receipt", "overdue", "reminders"] as const) {
  http.route({
    path: "/hooks/" + route,
    method: "POST",
    handler: httpAction(async (ctx, req): Promise<Response> => {
      if (
        req.headers.get("content-type")?.split(";")[0].trim() !==
        "application/json"
      )
        return fail(415);
      if (Number(req.headers.get("content-length")) > 120000) return fail(413);
      if (
        !process.env.LOOP_IN_SECRET ||
        !process.env.LOOP_OUT_SECRET ||
        process.env.LOOP_IN_SECRET === process.env.LOOP_OUT_SECRET
      )
        return fail(503);
      let payload: unknown;
      try {
        const content = await req.text();
        if (content.length > 120000) return fail(413);
        payload = await open(
          route,
          JSON.parse(content),
          process.env.LOOP_IN_SECRET,
        );
      } catch {
        return fail(401);
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload))
        return fail(400);
      const arg = payload as Record<string, unknown>;
      let result: unknown;
      try {
        if (route === "overdue") {
          result = await ctx.runQuery(internal.bridge.overdue, {});
        } else if (route === "receipt") {
          if (typeof arg.notice !== "string") return fail(400);
          const log = await ctx.runMutation(internal.bridge.logNotice, {
            notice: arg.notice as Id<"notices">,
          });
          if (log.outcome === "unknown") return fail(404);
          result = log;
        } else {
          if (
            typeof arg.date !== "string" ||
            !Array.isArray(arg.loans) ||
            arg.loans.length > 250 ||
            !arg.loans.every((id) => typeof id === "string")
          )
            return fail(400);
          const log = await ctx.runMutation(internal.bridge.logReminders, {
            date: arg.date,
            loans: arg.loans as Id<"loans">[],
          });
          if (log.outcome === "invalid") return fail(409);
          result = log;
        }
        return Response.json(
          await seal(route + ":result", result, process.env.LOOP_OUT_SECRET),
          { headers: { "Cache-Control": "no-store" } },
        );
      } catch {
        console.error("Unable to record workflow result", route);
        return fail(500);
      }
    }),
  });
}
export default http;
