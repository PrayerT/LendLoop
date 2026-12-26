import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { Command } from "../lib/view";
import { day, dayMs } from "../lib/rules";

process.env.ADMIN_SUBJECTS = "Jo";
// Override the outbound transport in this *standalone* sandbox. No remote connections.
const modules = import.meta.glob("../convex/**/*.{ts,js}");
modules["../convex/dispatch.ts"] = () => import("./mockTransport");
const actions = new Set(["add", "edit", "request", "remove", "act", "trust"]);
const roles = ["Ari", "Sam", "Jo"] as const;
function create() {
  const server = convexTest(schema, modules);
  const as = (subject: string) =>
    server.withIdentity({
      issuer: "https://example.invalid",
      subject,
      tokenIdentifier: "demo:" + subject,
    });
  return { server, as };
}
async function seed() {
  const { server, as } = create();
  const ari = as("Ari"),
    sam = as("Sam"),
    jo = as("Jo");
  const items = [
    [
      "Sam",
      "Cordless drill",
      "Power tools",
      "Two charged batteries and a set of wood bits.",
    ],
    [
      "Ari",
      "Dutch oven",
      "Kitchen",
      "Cast iron, 5 litres. Great for bread and stews.",
    ],
    [
      "Sam",
      "Garden trowel",
      "Garden",
      "Narrow stainless blade, good for planting bulbs.",
    ],
    [
      "Sam",
      "Two-person tent",
      "Camping",
      "Lightweight tent with poles, stakes and a rain fly.",
    ],
    [
      "Ari",
      "Orbital sander",
      "Power tools",
      "Dust bag included. Bring your own sanding discs.",
    ],
    [
      "Sam",
      "Claw hammer",
      "Workshop",
      "A lightweight hammer with a wooden handle.",
    ],
    ["Ari", "Hedge shears", "Garden", "Long handles for trimming shrubs."],
    [
      "Sam",
      "Camp stove",
      "Camping",
      "A small two-burner stove. Fuel is not included.",
    ],
  ];
  const ids = [];
  for (const [actor, name, category, description] of items)
    ids.push(
      await as(actor).mutation(api.board.add, {
        name,
        category,
        description,
        condition: "Good",
        available: true,
      }),
    );
  await jo.mutation(api.board.trust, { id: ids[0], value: true });
  const now = Date.now(),
    starts = day(now + dayMs),
    ends = day(now + 2 * dayMs);
  await sam.mutation(api.board.request, {
    id: ids[1],
    start: starts,
    end: ends,
  });
  const active = await ari.mutation(api.board.request, {
    id: ids[2],
    start: day(now),
    end: ends,
  });
  await sam.mutation(api.board.act, { id: active, to: "approved" });
  const future = await ari.mutation(api.board.request, {
    id: ids[3],
    start: starts,
    end: ends,
  });
  await sam.mutation(api.board.act, { id: future, to: "approved" });
  await sam.mutation(api.board.edit, {
    id: ids[7],
    version: 1,
    item: {
      name: items[7][1],
      category: items[7][2],
      description: items[7][3],
      condition: "Good",
      available: false,
    },
  });
  await server.finishInProgressScheduledFunctions();
  return { server, as };
}
let sample = seed();
export async function handle({
  role,
  command,
  reset,
}: {
  role: string;
  command?: Command;
  reset?: boolean;
}) {
  if (reset) sample = seed();
  const { server, as } = await sample;
  if (role === "Guest")
    return { shelf: await server.query(api.board.publicShelf, {}) };
  if (!roles.some((r) => r === role)) throw new Error("Invalid demo identity.");
  const t = as(role);
  if (command) {
    if (!actions.has(command.method)) throw new Error("Invalid command.");
    switch (command.method) {
      case "add":
        await t.mutation(api.board.add, command.args);
        break;
      case "edit":
        await t.mutation(api.board.edit, command.args);
        break;
      case "act":
        await t.mutation(api.board.act, command.args);
        break;
      case "request":
        await t.mutation(api.board.request, command.args);
        break;
      case "remove":
        await t.mutation(api.board.remove, command.args);
        break;
      case "trust":
        await t.mutation(api.board.trust, command.args);
        break;
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
    await server.finishInProgressScheduledFunctions();
  }
  return { workspace: await t.query(api.board.workspace, {}) };
}
