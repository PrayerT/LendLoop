import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { day, dayMs } from "../lib/rules";
const modules = import.meta.glob("../convex/**/*.{js,ts}");
export const item = {
  name: "Track saw",
  category: "Power tools",
  condition: "Good",
  description: "With two clamps",
  available: true,
};
export const dates = (first = 0, last = 1) => ({
  start: day(Date.now() + first * dayMs),
  end: day(Date.now() + last * dayMs),
});
export async function setup() {
  const server = convexTest(schema, modules);
  const as = (subject: string) =>
    server.withIdentity({
      issuer: "https://fixture.invalid",
      subject,
      tokenIdentifier: "fixture:" + subject,
    });
  const owner = as("ada"),
    borrower = as("bo"),
    neighbor = as("cam"),
    admin = as("mod");
  const id = await owner.mutation(api.board.add, item);
  return { server, as, owner, borrower, neighbor, admin, id };
}
export async function pending() {
  const s = await setup();
  const loan = await s.borrower.mutation(api.board.request, {
    id: s.id,
    ...dates(),
  });
  return { ...s, loan };
}
export async function approved() {
  const s = await pending();
  await s.owner.mutation(api.board.act, { id: s.loan, to: "approved" });
  return s;
}
