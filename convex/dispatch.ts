"use node";
import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { seal } from "../lib/envelope";
export const dispatch = internalAction({
  args: { id: v.id("notices") },
  handler: async (ctx, args): Promise<void> => {
    const record = await ctx.runMutation(internal.delivery.attempt, args);
    if (!record) return;
    try {
      const hook = new URL(process.env.N8N_REQUEST_URL ?? "");
      if (
        hook.protocol !== "https:" &&
        !(
          hook.protocol === "http:" &&
          ["localhost", "127.0.0.1", "host.docker.internal"].includes(
            hook.hostname,
          )
        )
      )
        throw new Error("HTTPS required");
      const body = await seal(
        "notice",
        record.packet,
        process.env.LOOP_OUT_SECRET,
      );

      const response = await fetch(hook.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error("Hook rejected");

      // HTTP 2xx alone is never delivery. A signed n8n write-back completes the notice.
    } catch {
      console.warn(
        "Waiting for notification recovery",
        args.id,
        record.attempt,
      );
    }
  },
});
