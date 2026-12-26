import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
export function requireRule(test: unknown, message: string): asserts test {
  if (!test) throw new ConvexError(message);
}
export async function user(ctx: QueryCtx) {
  const auth = await ctx.auth.getUserIdentity();
  requireRule(auth, "Sign in to continue.");
  const admin = (process.env.ADMIN_SUBJECTS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(auth.subject);
  const member = await ctx.db
    .query("members")
    .withIndex("by_token", (q) => q.eq("token", auth.tokenIdentifier))
    .unique();
  return { admin, member, token: auth.tokenIdentifier };
}
export async function ensureMember(ctx: MutationCtx) {
  const u = await user(ctx);
  return (
    u.member?._id ??
    (await ctx.db.insert("members", { token: u.token, trusted: false }))
  );
}
