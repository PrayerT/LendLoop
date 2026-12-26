import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

const job = { id: v.id("notices") };
const delays = [15_000, 60_000, 5 * 60_000];
export const attempt = internalMutation({
  args: job,
  handler: async (ctx, { id }) => {
    const notice = await ctx.db.get(id);
    if (!notice || notice.state !== "pending") return null;
    const attempt = notice.attempts + 1;
    await ctx.db.patch(id, { attempts: attempt });
    // A watchdog is part of this same transaction. It covers a worker stopping mid-request.
    await ctx.scheduler.runAfter(25_000, internal.delivery.recover, {
      id,
      attempt,
    });
    return {
      attempt,
      packet: {
        notice: id,
        recipient: notice.recipient,
        status: notice.status,
        revision: notice.revision,
      },
    };
  },
});
export const recover = internalMutation({
  args: { ...job, attempt: v.number() },
  handler: async (ctx, { id, attempt }) => {
    const n = await ctx.db.get(id);
    if (!n || n.state !== "pending" || n.attempts !== attempt) return;
    const exhausted = attempt > delays.length;
    await ctx.db.patch(id, {
      state: exhausted ? "failed" : "pending",
      lastFailure: "No signed receipt before deadline",
    });
    if (exhausted) {
      console.error("Notification failed after retries", id);
      return;
    }
    await ctx.scheduler.runAfter(
      delays[attempt - 1],
      internal.dispatch.dispatch,
      { id },
    );
  },
});
