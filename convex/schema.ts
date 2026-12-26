import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const listing = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
  available: v.boolean(),
};
export const status = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);
export default defineSchema({
  members: defineTable({ token: v.string(), trusted: v.boolean() }).index(
    "by_token",
    ["token"],
  ),
  tools: defineTable({
    ...listing,
    owner: v.id("members"),
    removed: v.boolean(),
    version: v.number(),
  })
    .index("by_visible", ["removed"])
    .index("by_owner", ["owner", "removed"]),
  loans: defineTable({
    tool: v.id("tools"),
    name: v.string(),
    lender: v.id("members"),
    borrower: v.id("members"),
    start: v.string(),
    end: v.string(),
    status,
    revision: v.number(),
  })
    .index("by_tool", ["tool", "status"])
    .index("by_lender", ["lender"])
    .index("by_borrower", ["borrower"])
    .index("by_due", ["status", "end"]),
  notices: defineTable({
    loan: v.id("loans"),
    recipient: v.id("members"),
    status,
    revision: v.number(),
    state: v.union(
      v.literal("pending"),
      v.literal("sent"),
      v.literal("failed"),
    ),
    attempts: v.number(),
    sentAt: v.optional(v.number()),
    lastFailure: v.optional(v.string()),
  })
    .index("by_loan", ["loan"])
    .index("by_state", ["state"]),
  reminders: defineTable({
    loan: v.id("loans"),
    day: v.string(),
    recipient: v.id("members"),
    sentAt: v.number(),
  }).index("by_day", ["loan", "day"]),
});
