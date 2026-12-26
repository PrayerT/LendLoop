import { v } from "convex/values";
import { internalQuery, internalMutation } from "./_generated/server";
import { day } from "../lib/rules";

export const logNotice = internalMutation({
  args: { notice: v.id("notices") },
  handler: async (ctx, { notice }) => {
    const n = await ctx.db.get(notice);
    if (!n) return { outcome: "unknown" };
    if (n.state === "sent") return { outcome: "duplicate" };
    // This transition IS the mock notification. A replay cannot append another receipt.
    await ctx.db.patch(notice, {
      state: "sent",
      sentAt: Date.now(),
      lastFailure: undefined,
    });
    return { outcome: "logged" };
  },
});
export const overdue = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = day();
    const due = await ctx.db
      .query("loans")
      .withIndex("by_due", (q) => q.eq("status", "approved").lt("end", today))
      .collect();
    const list = [];
    for (const loan of due) {
      const sent = await ctx.db
        .query("reminders")
        .withIndex("by_day", (q) => q.eq("loan", loan._id).eq("day", today))
        .unique();
      if (!sent) list.push({ loan: loan._id, recipient: loan.borrower });
    }
    if (list.length > 250)
      throw new Error(
        "Overdue batch exceeds neighborhood limit. Paginate before scaling.",
      );
    return { day: today, list };
  },
});
export const logReminders = internalMutation({
  args: { date: v.string(), loans: v.array(v.id("loans")) },
  handler: async (ctx, { date, loans }) => {
    let logged = 0;
    if (date !== day() || loans.length > 250)
      return { outcome: "invalid", logged };
    for (const id of new Set(loans)) {
      const loan = await ctx.db.get(id);
      if (!loan || loan.status !== "approved" || loan.end >= date) continue;
      const previous = await ctx.db
        .query("reminders")
        .withIndex("by_day", (q) => q.eq("loan", id).eq("day", date))
        .unique();
      if (previous) continue;
      await ctx.db.insert("reminders", {
        loan: id,
        day: date,
        recipient: loan.borrower,
        sentAt: Date.now(),
      });
      logged++;
    }
    return { outcome: "ok", logged };
  },
});
