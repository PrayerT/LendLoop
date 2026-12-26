import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { setup, item, dates, pending, approved } from "./setup";
import { dayMs } from "../lib/rules";

const board = api.board;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-01-30T09:00:00Z"));
  vi.stubEnv("ADMIN_SUBJECTS", "mod");
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});
it("only projects public fields; no bearer identifiers or private dates", async () => {
  const { server, owner } = await pending();
  await owner.mutation(board.add, {
    ...item,
    available: false,
    name: "Hidden",
  });
  expect(await server.query(board.publicShelf, {})).toEqual([
    { name: "Track saw", category: "Power tools" },
  ]);
  await expect(server.query(board.workspace, {})).rejects.toThrow(/Sign in/);
  await expect(server.mutation(board.add, item)).rejects.toThrow(/Sign in/);
});
it("rejects direct anonymous mutations, including moderation", async () => {
  const { server, id, loan } = await pending();
  for (const run of [
    () => server.mutation(board.remove, { id }),
    () => server.mutation(board.request, { id, ...dates() }),
    () => server.mutation(board.trust, { id, value: true }),
    () => server.mutation(board.act, { id: loan, to: "declined" }),
    () => server.mutation(board.edit, { id, version: 1, item }),
  ])
    await expect(run()).rejects.toThrow(/Sign in/);
});
it("checks category, condition, name and description on the server", async () => {
  const { owner } = await setup();
  for (const bad of [
    { name: "  " },
    { category: "unknown" },
    { condition: "Unknown" },
    { description: "z".repeat(301) },
  ]) {
    await expect(
      owner.mutation(board.add, { ...item, ...bad }),
    ).rejects.toThrow();
  }
});
it("prevents editing or deleting another person's listing, detects stale saves", async () => {
  const { borrower, owner, id, admin } = await setup();
  await expect(borrower.mutation(board.remove, { id })).rejects.toThrow(
    /cannot/,
  );
  for (const other of [borrower, admin])
    await expect(
      other.mutation(board.edit, { id, item, version: 1 }),
    ).rejects.toThrow(/lender/);
  await owner.mutation(board.edit, {
    id,
    item: { ...item, name: "Sander" },
    version: 1,
  });
  await expect(
    owner.mutation(board.edit, { id, item, version: 1 }),
  ).rejects.toThrow(/changed/);
  expect((await borrower.query(board.workspace, {})).tools[0].name).toBe(
    "Sander",
  );
});
it("limits trust decisions to admins and keeps Clerk identity private", async () => {
  const { id, admin, owner, borrower, neighbor } = await pending();
  await expect(
    owner.mutation(board.trust, { id, value: true }),
  ).rejects.toThrow(/Administrator/);
  await admin.mutation(board.trust, { id, value: true });
  expect((await borrower.query(board.workspace, {})).tools[0].trusted).toBe(
    true,
  );
  const view = await neighbor.query(board.workspace, {});
  expect(view.loans).toEqual([]);
  expect(view.admin).toBe(false);
  const overview = await admin.query(board.workspace, {});
  expect(overview.loans).toHaveLength(1);
  expect(JSON.stringify(overview)).not.toContain("fixture:");
  await admin.mutation(board.trust, { id, value: false });
  expect((await owner.query(board.workspace, {})).tools[0].trusted).toBe(false);
});
it("cannot request own, unavailable, invalid or backwards dates", async () => {
  const { id, owner, borrower } = await setup();
  await expect(
    owner.mutation(board.request, { id, ...dates() }),
  ).rejects.toThrow(/own/);
  for (const d of [
    dates(-1, 0),
    dates(2, 1),
    dates(0, 30),
    dates(366, 366),
    { start: "2030-02-30", end: "2030-03-01" },
  ])
    await expect(
      borrower.mutation(board.request, { id, ...d }),
    ).rejects.toThrow();
  await owner.mutation(board.edit, {
    id,
    item: { ...item, available: false },
    version: 1,
  });
  await expect(
    borrower.mutation(board.request, { id, ...dates() }),
  ).rejects.toThrow(/unavailable/);
});
it("only allows the borrower to withdraw a pending request", async () => {
  const { id, loan, owner, admin, neighbor, borrower } = await pending();
  await expect(
    borrower.mutation(board.request, { id, ...dates(1, 3) }),
  ).rejects.toThrow(/already/);
  await neighbor.mutation(board.add, { ...item, name: "Neighbor tool" });
  for (const actor of [neighbor, admin])
    await expect(
      actor.mutation(board.act, { id: loan, to: "cancelled" }),
    ).rejects.toThrow(/unavailable/);
  await expect(
    owner.mutation(board.act, { id: loan, to: "cancelled" }),
  ).rejects.toThrow(/borrower/);
  await borrower.mutation(board.act, { id: loan, to: "cancelled" });
  await expect(
    owner.mutation(board.act, { id: loan, to: "approved" }),
  ).rejects.toThrow(/decided/);
});
it("allows only the lender to decide, decline is final", async () => {
  const { loan, owner, admin, neighbor, borrower } = await pending();
  await neighbor.mutation(board.add, { ...item, name: "Neighbor tool" });
  for (const actor of [neighbor, admin])
    await expect(
      actor.mutation(board.act, { id: loan, to: "approved" }),
    ).rejects.toThrow(/unavailable/);
  await expect(
    borrower.mutation(board.act, { id: loan, to: "approved" }),
  ).rejects.toThrow(/lender/);
  await owner.mutation(board.act, { id: loan, to: "declined" });
  await expect(
    owner.mutation(board.act, { id: loan, to: "approved" }),
  ).rejects.toThrow(/decided/);
});
it("serializes two overlapping approvals including the shared last day", async () => {
  const { id, loan, owner, neighbor } = await pending();
  const second = await neighbor.mutation(board.request, { id, ...dates(1, 2) });
  const outcomes = await Promise.allSettled(
    [loan, second].map((id) =>
      owner.mutation(board.act, { id, to: "approved" }),
    ),
  );
  expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(
    (await owner.query(board.workspace, {})).loans.filter(
      (l) => l.status === "approved",
    ),
  ).toHaveLength(1);
});
it("allows a separate reservation and keeps overdue tools off the public shelf", async () => {
  const { server, id, neighbor, owner, loan, borrower } = await approved();
  expect(await server.query(board.publicShelf, {})).toEqual([]);
  const later = await neighbor.mutation(board.request, { id, ...dates(3, 3) });
  await owner.mutation(board.act, { id: later, to: "approved" });
  await expect(
    owner.mutation(board.act, { id: later, to: "returned" }),
  ).rejects.toThrow(/started/);
  vi.setSystemTime(Date.now() + 2 * dayMs);
  await expect(
    neighbor.mutation(board.request, { id, ...dates(5, 5) }),
  ).rejects.toThrow(/overdue/);
  await expect(
    borrower.mutation(board.act, { id: loan, to: "returned" }),
  ).rejects.toThrow(/lender/);
  await owner.mutation(board.act, { id: loan, to: "returned" });
  expect(await server.query(board.publicShelf, {})).toHaveLength(1);
});
it("moderation ends pending requests but existing loans remain returnable", async () => {
  const { server, id, neighbor, admin, owner, loan } = await approved();
  await neighbor.mutation(board.request, { id, ...dates(3, 4) });
  await admin.mutation(board.remove, { id });
  expect(await server.query(board.publicShelf, {})).toEqual([]);
  const view = await neighbor.query(board.workspace, {});
  expect(view.loans[0].status).toBe("declined");
  expect(view.tools).toHaveLength(0);
  await expect(
    neighbor.mutation(board.request, { id, ...dates(1, 4) }),
  ).rejects.toThrow(/unavailable/);
  await owner.mutation(board.act, { id: loan, to: "returned" });
  expect(
    (await admin.query(board.workspace, {})).loans.find((l) => l.id === loan)
      ?.status,
  ).toBe("returned");
});
