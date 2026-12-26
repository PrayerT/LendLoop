import { v } from "convex/values";
import {
  query,
  mutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { listing } from "./schema";
import { user, ensureMember, requireRule } from "./security";
import {
  activeToday,
  day,
  listingError,
  overlap,
  rangeError,
  type Listing,
  type Status,
} from "../lib/rules";

type Loan = Doc<"loans">;
// Short display handles never grant access. Discard the table suffix in local IDs.
const handle = (id: Id<"members">) => id.slice(-13, -7);
const approved = (ctx: QueryCtx, tool: Id<"tools">) =>
  ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("tool", tool).eq("status", "approved"))
    .collect();
const visible = (ctx: QueryCtx) =>
  ctx.db
    .query("tools")
    .withIndex("by_visible", (q) => q.eq("removed", false))
    .order("desc")
    .collect();
const clock = { refresh: v.optional(v.number()) }; // Client may invalidate at midnight. Dates come from the server.

// Never return a raw document, owner id, booking dates or even a tool id on this route.
export const publicShelf = query({
  args: clock,
  handler: async (ctx) => {
    const today = day();
    const result: { name: string; category: string }[] = [];
    for (const tool of await visible(ctx)) {
      if (tool.available && !activeToday(await approved(ctx, tool._id), today))
        result.push({ name: tool.name, category: tool.category });
    }
    return result;
  },
});

async function loanView(
  ctx: QueryCtx,
  l: Loan,
  me: Id<"members"> | undefined,
  admin: boolean,
) {
  const mine = l.lender === me,
    borrowed = l.borrower === me;
  const notices = await ctx.db
    .query("notices")
    .withIndex("by_loan", (q) => q.eq("loan", l._id))
    .order("desc")
    .take(3);
  const last = await ctx.db
    .query("reminders")
    .withIndex("by_day", (q) => q.eq("loan", l._id))
    .order("desc")
    .first();
  return {
    id: l._id,
    tool: l.tool,
    name: l.name,
    start: l.start,
    end: l.end,
    status: l.status,
    mine,
    borrowed,
    // Never disclose Clerk subjects or message payloads, even in an admin view.
    borrower: mine || admin ? handle(l.borrower) : null,
    lender: borrowed || admin ? handle(l.lender) : null,
    recent: notices.map((n) => ({
      state: n.state,
      status: n.status,
      time: n.sentAt ?? n._creationTime,
    })),
    remindedAt: last?.sentAt ?? null,
  };
}
export const workspace = query({
  args: clock,
  handler: async (ctx) => {
    const { admin, member } = await user(ctx);
    const me = member?._id,
      today = day();
    const tools = await Promise.all(
      (await visible(ctx)).map(async (t) => {
        const reserved = await approved(ctx, t._id);
        const trusted = (await ctx.db.get(t.owner))?.trusted ?? false;
        return {
          id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          available: t.available,
          version: t.version,
          owner: me === t.owner,
          trusted,
          lender: handle(t.owner),
          occupied: activeToday(reserved, today),
          overdue: reserved.some((l) => l.end < today),
          reserved: reserved
            .map(({ start, end }) => ({ start, end }))
            .sort((a, b) => a.start.localeCompare(b.start)),
        };
      }),
    );
    const loans = admin
      ? await ctx.db.query("loans").collect()
      : me
        ? [
            ...(await ctx.db
              .query("loans")
              .withIndex("by_lender", (q) => q.eq("lender", me))
              .collect()),
            ...(await ctx.db
              .query("loans")
              .withIndex("by_borrower", (q) => q.eq("borrower", me))
              .collect()),
          ]
        : [];
    return {
      admin,
      today,
      tools,
      loans: await Promise.all(
        loans
          .sort((a, b) => b._creationTime - a._creationTime)
          .map((l) => loanView(ctx, l, me, admin)),
      ),
    };
  },
});

function clean(item: Listing) {
  const error = listingError(item);
  requireRule(!error, error ?? "Check tool details.");
  return {
    ...item,
    name: item.name.trim(),
    description: item.description.trim(),
  };
}
export const add = mutation({
  args: listing,
  handler: async (ctx, args) => {
    const owner = await ensureMember(ctx);
    return ctx.db.insert("tools", {
      ...clean(args),
      owner,
      removed: false,
      version: 1,
    });
  },
});
export const edit = mutation({
  args: { id: v.id("tools"), version: v.number(), item: v.object(listing) },
  handler: async (ctx, a) => {
    const { member } = await user(ctx);
    const t = await ctx.db.get(a.id);
    requireRule(
      t && !t.removed && t.owner === member?._id,
      "Only the lender can edit this tool.",
    );
    requireRule(
      a.version === t.version,
      "This listing changed. Reopen the editor.",
    );
    await ctx.db.patch(t._id, { ...clean(a.item), version: t.version + 1 });
  },
});
export const trust = mutation({
  args: { id: v.id("tools"), value: v.boolean() },
  handler: async (ctx, a) => {
    const { admin } = await user(ctx);
    requireRule(admin, "Administrator access required.");
    const t = await ctx.db.get(a.id);
    requireRule(t && !t.removed, "Listing no longer exists.");
    await ctx.db.patch(t.owner, { trusted: a.value });
  },
});
async function notify(ctx: MutationCtx, loan: Loan, recipient: Id<"members">) {
  const id = await ctx.db.insert("notices", {
    loan: loan._id,
    recipient,
    status: loan.status,
    revision: loan.revision,
    state: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.dispatch.dispatch, { id });
}
async function transition(
  ctx: MutationCtx,
  l: Loan,
  status: Status,
  recipient: Id<"members">,
) {
  const patch = { status, revision: l.revision + 1 };
  await ctx.db.patch(l._id, patch);
  await notify(ctx, { ...l, ...patch }, recipient);
}
const target = { id: v.id("tools") };
export const remove = mutation({
  args: target,
  handler: async (ctx, { id }) => {
    const { member, admin } = await user(ctx);
    const t = await ctx.db.get(id);
    requireRule(
      t && !t.removed && (admin || t.owner === member?._id),
      "You cannot remove this listing.",
    );
    // Remove the listing and decline open requests. Existing loans stay returnable.
    await ctx.db.patch(id, {
      removed: true,
      available: false,
      description: "",
      version: t.version + 1,
    });
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("tool", id).eq("status", "pending"))
      .collect();
    for (const l of pending) await transition(ctx, l, "declined", l.borrower);
  },
});
function checkDates(range: { start: string; end: string }, reserved: Loan[]) {
  const today = day();
  const error = rangeError(range, today);
  requireRule(!error, error ?? "Invalid dates.");
  requireRule(
    !reserved.some((l) => l.end < today),
    "A previous loan is overdue.",
  );
  requireRule(
    !reserved.some((l) => overlap(l, range)),
    "Those dates are already booked.",
  );
}
export const request = mutation({
  args: { ...target, start: v.string(), end: v.string() },
  handler: async (ctx, a) => {
    const borrower = await ensureMember(ctx);
    const t = await ctx.db.get(a.id);
    requireRule(t && !t.removed && t.available, "This listing is unavailable.");
    requireRule(t.owner !== borrower, "You cannot borrow your own tool.");
    checkDates(a, await approved(ctx, a.id));
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("tool", a.id).eq("status", "pending"))
      .collect();
    requireRule(
      !pending.some((l) => l.borrower === borrower && overlap(l, a)),
      "You already requested these dates.",
    );
    const loan = await ctx.db.insert("loans", {
      tool: t._id,
      lender: t.owner,
      borrower,
      name: t.name,
      start: a.start,
      end: a.end,
      status: "pending",
      revision: 1,
    });
    const doc = await ctx.db.get(loan);
    requireRule(doc, "Request not saved.");
    await notify(ctx, doc, t.owner);
    return loan;
  },
});
export const act = mutation({
  args: {
    id: v.id("loans"),
    to: v.union(
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned"),
      v.literal("cancelled"),
    ),
  },
  handler: async (ctx, { id, to }) => {
    const me = (await user(ctx)).member?._id;
    const l = await ctx.db.get(id);
    requireRule(
      l && me && (l.lender === me || l.borrower === me),
      "Request unavailable.",
    );
    if (to === "cancelled") {
      requireRule(
        l.borrower === me && l.status === "pending",
        "Only the borrower can withdraw a pending request.",
      );
      return transition(ctx, l, to, l.lender);
    }
    requireRule(l.lender === me, "Only the lender can perform this action.");
    if (to === "returned") {
      requireRule(
        l.status === "approved" && l.start <= day(),
        "Only a loan that has started can be returned.",
      );
    } else {
      requireRule(
        l.status === "pending",
        "This request has already been decided.",
      );
      if (to === "approved") {
        const t = await ctx.db.get(l.tool);
        requireRule(
          t && !t.removed && t.available,
          "This listing is unavailable.",
        );
        // Overlap check and decision are one transaction, including competing approvals.
        checkDates(l, await approved(ctx, l.tool));
      }
    }
    await transition(ctx, l, to, l.borrower);
  },
});
