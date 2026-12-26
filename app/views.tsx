import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  CookingPot,
  Drill,
  Grip,
  Handshake,
  Hammer,
  LoaderCircle,
  Plus,
  Search,
  Shovel,
  Tent,
  Trash2,
  X,
  ArrowLeftRight,
} from "lucide-react";
import {
  categories,
  conditions,
  rangeError,
  overlap,
  type Listing,
} from "../lib/rules";
import type {
  Command,
  Execute,
  Loan,
  Shelf,
  Tool,
  Workspace,
} from "../lib/view";
import { Pegboard } from "./pegboard";
const icons = [Drill, Shovel, CookingPot, Tent, Hammer, Grip];
const formatDay = (d: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(d));
const range = (d: { start: string; end: string }) =>
  formatDay(d.start) +
  (d.start === d.end ? "" : " – " + formatDay(d.end)) +
  " · " +
  d.end.slice(0, 4);
function SymbolTile({ category }: { category: string }) {
  const n = categories.findIndex((c) => c === category);
  const Icon = icons[n] ?? Hammer;
  return (
    <span aria-hidden="true" className={"tile tint" + n}>
      <Icon size={28} strokeWidth={1.7} />
    </span>
  );
}
function Frame({
  children,
  account,
}: {
  children: ReactNode;
  account: ReactNode;
}) {
  return (
    <div className="shell">
      <header>
        <div className="brand">
          <span>
            <ArrowLeftRight size={21} strokeWidth={2.3} />
          </span>
          LendLoop
        </div>
        <div className="account">{account}</div>
      </header>
      <main>{children}</main>
      <footer>
        LendLoop <span>Neighborhood tool library</span>
      </footer>
    </div>
  );
}
export function Loading() {
  return (
    <Frame account={null}>
      <p className="empty" role="status">
        <LoaderCircle className="spin" /> Opening the library…
      </p>
    </Frame>
  );
}
export function Library({
  tools,
  signin,
}: {
  tools: Shelf;
  signin: ReactNode;
}) {
  return (
    <Frame account={<span className="smallcaps quiet">Tool library</span>}>
      <section className="hero">
        <div>
          <p className="smallcaps">
            <Handshake size={17} /> A neighborhood exchange
          </p>
          <h1>
            Borrow what you need.
            <br />
            <em>Lend what you don’t.</em>
          </h1>
          <p className="lead">
            Find tools nearby and give yours a little more use.
          </p>
          {signin}
        </div>
        <Pegboard />
      </section>
      <section className="catalog">
        <div className="bar">
          <h2>
            Available today <span className="count">{tools.length}</span>
          </h2>
        </div>
        {tools.length === 0 ? (
          <p className="empty">No tools on the shelf today. Check back soon.</p>
        ) : (
          <div className="shelf">
            {tools.map((t, i) => (
              <article key={i} className="simple">
                <SymbolTile category={t.category} />
                <div>
                  <h3>{t.name}</h3>
                  <p>{t.category}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </Frame>
  );
}
const titles = {
  browse: "Find a tool",
  mine: "My listings",
  requested: "My requests",
  incoming: "Incoming requests",
  all: "All loans",
};
type Tab = keyof typeof titles;
type Pop =
  | { kind: "form"; tool?: Tool }
  | { kind: "borrow" | "remove"; tool: Tool }
  | { kind: "confirm"; loan: Loan };
function LoanCard({
  loan: l,
  today,
  run,
  show,
}: {
  loan: Loan;
  today: string;
  run: (c: Command) => void;
  show: (p: Pop) => void;
}) {
  const late = l.status === "approved" && l.end < today;
  const n = l.recent[0];
  const unavailable = l.start < today;
  const action = (to: "cancelled" | "approved" | "declined") =>
    run({ method: "act", args: { id: l.id, to } });
  return (
    <article className="card">
      <div className="inline spread">
        <span className="smallcaps">
          {l.mine ? "Incoming" : l.borrowed ? "Borrowing" : "Loan"}
        </span>
        <span className={"tag " + (late ? "warn" : l.status)}>
          {late ? "Overdue" : l.status}
        </span>
      </div>
      <h3>{l.name}</h3>
      <p className="inline">
        <CalendarDays size={16} />
        {range(l)}
      </p>
      <p className="fine">
        {l.borrower && "Borrower · " + l.borrower}{" "}
        {l.lender && " Lender · " + l.lender}
      </p>
      <div className="fine activity">
        {n && (
          <span>
            Notification {n.state === "sent" ? "logged" : n.state} ·{" "}
            {new Date(n.time).toISOString().slice(0, 10)}
          </span>
        )}
        {l.remindedAt && (
          <span>
            Reminder logged ·{" "}
            {new Date(l.remindedAt).toISOString().slice(0, 10)}
          </span>
        )}
        {l.status === "pending" && unavailable && (
          <span>The requested start date has passed.</span>
        )}
      </div>
      {l.mine && l.status === "pending" && (
        <div className="buttons">
          <button
            className="primary"
            disabled={unavailable}
            onClick={() => action("approved")}
          >
            Approve
          </button>
          <button onClick={() => action("declined")}>Decline</button>
        </div>
      )}
      {l.borrowed && l.status === "pending" && (
        <button onClick={() => action("cancelled")}>Withdraw request</button>
      )}
      {l.mine && l.status === "approved" && l.start <= today && (
        <button
          className="primary"
          onClick={() => show({ kind: "confirm", loan: l })}
        >
          <Check size={16} />
          Mark returned
        </button>
      )}
    </article>
  );
}
function ToolCard({
  tool: t,
  show,
  admin,
  run,
}: {
  tool: Tool;
  show: (p: Pop) => void;
  admin: boolean;
  run: (c: Command) => void;
}) {
  const available = t.available && !t.occupied;
  return (
    <article className="card">
      <div className="inline spread">
        <SymbolTile category={t.category} />
        <span className={"tag " + (available ? "approved" : "")}>
          {!t.available ? "Paused" : t.occupied ? "On loan" : "Available"}
        </span>
      </div>
      <div>
        <h3>{t.name}</h3>
        <p className="fine">
          {t.category} · {t.condition}
        </p>
      </div>
      <p className="description">{t.description}</p>
      <div className="fine lender">
        {t.owner ? "Your listing" : "Lender · " + t.lender}
        {t.trusted && (
          <span className="inline">
            <BadgeCheck size={15} />
            Trusted Lender
          </span>
        )}
      </div>
      {t.reserved.length > 0 && (
        <details>
          <summary>
            {t.overdue ? "Waiting for return" : "Reserved dates"}
          </summary>
          {t.reserved.map((r) => (
            <p key={r.start}>{range(r)}</p>
          ))}
        </details>
      )}
      <div className="buttons">
        {t.owner ? (
          <button onClick={() => show({ kind: "form", tool: t })}>
            Edit listing
          </button>
        ) : (
          <button
            className="primary"
            onClick={() => show({ kind: "borrow", tool: t })}
            disabled={!t.available || t.overdue}
          >
            {!t.available ? "Paused" : t.overdue ? "On loan" : "Request dates"}
            <ChevronRight size={16} />
          </button>
        )}
        {(t.owner || admin) && (
          <button
            className="icon"
            aria-label={"Remove " + t.name}
            onClick={() => show({ kind: "remove", tool: t })}
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
      {admin && (
        <button
          className="subtle"
          onClick={() =>
            run({ method: "trust", args: { id: t.id, value: !t.trusted } })
          }
        >
          {t.trusted ? "Remove trust badge" : "Mark lender trusted"}
        </button>
      )}
    </article>
  );
}
function ToolForm({ tool, run }: { tool?: Tool; run: (c: Command) => void }) {
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const item: Listing = {
      name: read("name"),
      description: read("description"),
      condition: read("condition"),
      category: read("category"),
      available: data.has("available"),
    };
    if (tool)
      run({
        method: "edit",
        args: { id: tool.id, version: tool.version, item },
      });
    else run({ method: "add", args: item });
  };
  return (
    <form onSubmit={save}>
      <label>
        Name
        <input
          required
          name="name"
          defaultValue={tool?.name}
          placeholder="e.g. Cordless drill"
          maxLength={60}
        />
      </label>
      <p className="fine">
        The name and category are public while available. Leave out contact
        details.
      </p>
      <div className="pair">
        <label>
          Category
          <select name="category" defaultValue={tool?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select name="condition" defaultValue={tool?.condition ?? "Good"}>
            {conditions.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Short description
        <textarea
          required
          name="description"
          rows={3}
          maxLength={300}
          defaultValue={tool?.description}
          placeholder="What’s included? Any quirks?"
        />
      </label>
      <label className="checkline">
        <input
          type="checkbox"
          defaultChecked={tool?.available ?? true}
          name="available"
        />
        Accept requests
      </label>
      <button className="primary" type="submit">
        {tool ? "Save changes" : "List tool"}
      </button>
    </form>
  );
}
function Borrow({
  tool,
  today,
  run,
}: {
  tool: Tool;
  today: string;
  run: (c: Command) => void;
}) {
  const [start, setStart] = useState(today),
    [end, setEnd] = useState(today);
  const error =
    rangeError({ start, end }, today) ??
    (tool.reserved.some((l) => overlap({ start, end }, l))
      ? "Already booked on those dates."
      : null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!error)
          run({ method: "request", args: { id: tool.id, start, end } });
      }}
    >
      <p>
        Choose up to 30 consecutive days. The end date is included. All dates
        use UTC.
      </p>
      {tool.reserved.length > 0 && (
        <p className="fine">Reserved · {tool.reserved.map(range).join(", ")}</p>
      )}
      <div className="pair">
        <label>
          From
          <input
            required
            type="date"
            min={today}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (end < e.target.value) setEnd(e.target.value);
            }}
          />
        </label>
        <label>
          Through
          <input
            required
            type="date"
            min={start}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={!!error} type="submit">
        Send request
      </button>
    </form>
  );
}
function Modal({
  pop,
  today,
  run,
  close,
  error,
  busy,
}: {
  pop: Pop;
  today: string;
  run: (c: Command) => void;
  close: () => void;
  error: string;
  busy: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  const title =
    pop.kind === "form"
      ? pop.tool
        ? "Edit listing"
        : "List a tool"
      : pop.kind === "confirm"
        ? "Confirm return"
        : pop.kind === "remove"
          ? "Remove listing?"
          : "Borrow " + pop.tool.name;
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialogTitle"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="inline spread">
        <h2 id="dialogTitle">{title}</h2>
        <button
          className="icon"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <fieldset disabled={busy}>
        {pop.kind === "form" && <ToolForm tool={pop.tool} run={run} />}
        {pop.kind === "borrow" && (
          <Borrow tool={pop.tool} run={run} today={today} />
        )}
        {pop.kind === "remove" && (
          <div className="stack">
            <p>
              {pop.tool.name} will disappear from the board. Pending requests
              will be declined. Open loans can still be returned.
            </p>
            <button
              className="danger"
              onClick={() =>
                run({ method: "remove", args: { id: pop.tool.id } })
              }
            >
              Remove listing
            </button>
          </div>
        )}
        {pop.kind === "confirm" && (
          <div className="stack">
            <p>Have you received your {pop.loan.name} back?</p>
            <button
              className="primary"
              onClick={() =>
                run({
                  method: "act",
                  args: { id: pop.loan.id, to: "returned" },
                })
              }
            >
              Yes, mark returned
            </button>
          </div>
        )}
      </fieldset>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}

export function WorkspaceView({
  data,
  execute,
  account,
}: {
  data: Workspace;
  execute: Execute;
  account: ReactNode;
}) {
  const [tab, select] = useState<Tab>("browse"),
    [category, filter] = useState("Any category"),
    [q, search] = useState("");
  const [pop, show] = useState<Pop | null>(null),
    [busy, setBusy] = useState(false);
  const [error, fail] = useState(""),
    [message, flash] = useState("");
  const close = () => {
    show(null);
    fail("");
  };
  const reset = (tab: Tab) => {
    select(tab);
    filter("Any category");
    search("");
    fail("");
    flash("");
  };
  const run = async (c: Command) => {
    if (busy) return;
    setBusy(true);
    flash("");
    fail("");
    try {
      await execute(c);
      close();
      if (c.method === "add") reset("mine");
      if (c.method === "request") reset("requested");
      flash(
        {
          add: "Tool listed.",
          edit: "Listing updated.",
          request: "Your request was sent.",
          remove: "Listing removed.",
          act: "Request updated.",
          trust: "Lender badge updated.",
        }[c.method],
      );
    } catch (e) {
      const msg = e && typeof e === "object" && "data" in e ? e.data : null;
      fail(
        typeof msg === "string"
          ? msg
          : "Couldn’t save that change. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const inventory = tab === "browse" || tab === "mine";
  const tools = data.tools.filter(
    (t) =>
      (tab === "browse" || t.owner) &&
      (category === "Any category" || category === t.category) &&
      t.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const loans = data.loans.filter(
    (l) =>
      (tab === "all" && data.admin) ||
      (tab === "requested" && l.borrowed) ||
      (tab === "incoming" && l.mine),
  );
  const incoming = data.loans.filter(
    (l) => l.mine && l.status === "pending",
  ).length;
  return (
    <Frame
      account={
        <>
          <button
            className="primary"
            onClick={() => {
              fail("");
              show({ kind: "form" });
            }}
          >
            <Plus size={17} />
            List a tool
          </button>
          {account}
        </>
      }
    >
      <nav aria-label="Library views">
        {(Object.keys(titles) as Tab[])
          .filter((t) => t !== "all" || data.admin)
          .map((t) => (
            <button
              key={t}
              onClick={() => reset(t)}
              aria-current={tab === t ? "page" : undefined}
            >
              {titles[t]}
              {t === "incoming" && incoming > 0 && (
                <span className="number">{incoming}</span>
              )}
            </button>
          ))}
      </nav>
      <section className="catalog">
        <div className="bar">
          <h1>{titles[tab]}</h1>
          {inventory && (
            <div className="filters">
              <label className="query">
                <Search size={16} />
                <input
                  placeholder="Search tools"
                  aria-label="Search tools"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => filter(e.target.value)}
              >
                {["Any category", ...categories].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {!pop && error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="success">
            <Check size={17} />
            {message}
          </p>
        )}
        <fieldset disabled={busy} aria-busy={busy}>
          <div className="cards">
            {inventory
              ? tools.map((t) => (
                  <ToolCard
                    key={t.id}
                    tool={t}
                    show={show}
                    admin={data.admin}
                    run={run}
                  />
                ))
              : loans.map((l) => (
                  <LoanCard
                    key={l.id}
                    loan={l}
                    run={run}
                    today={data.today}
                    show={show}
                  />
                ))}
          </div>
        </fieldset>
        {(inventory ? !tools.length : !loans.length) && (
          <p className="empty">
            {inventory
              ? tab === "mine" && !q && category === "Any category"
                ? "List your first tool to share it with neighbors."
                : "No matching tools. Try another category."
              : tab === "requested"
                ? "Choose a tool and request dates to get started."
                : "No requests yet."}
          </p>
        )}
      </section>
      {pop && (
        <Modal
          pop={pop}
          today={data.today}
          run={run}
          close={close}
          error={error}
          busy={busy}
        />
      )}
    </Frame>
  );
}
