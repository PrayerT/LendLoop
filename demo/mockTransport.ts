import { internalAction } from "../convex/_generated/server";
import { internal } from "../convex/_generated/api";
import { v } from "convex/values";
export const dispatch = internalAction({
  args: { id: v.id("notices") },
  handler: async (ctx, { id }): Promise<void> => {
    await ctx.runMutation(internal.bridge.logNotice, { notice: id });
  },
});
