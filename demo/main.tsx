import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { WorkspaceView, Library, Loading } from "../app/views";
import type { Shelf, Workspace, Command } from "../lib/view";
import "../app/globals.css";
import "./preview.css";
type Data = { shelf?: Shelf; workspace?: Workspace };
function Demo() {
  const [role, setRole] = useState("Guest"),
    [data, set] = useState<Data>({}),
    [fail, report] = useState(false);
  const latest = useRef(0);
  async function load(role: string, command?: Command, reset = false) {
    const id = ++latest.current;
    const res = await fetch("/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, command, reset }),
    });
    const result = await res.json();
    if (!res.ok) throw { data: result.error };
    if (latest.current === id) set(result);
  }
  function choose(next: string, reset = false) {
    setRole(next);
    set({});
    report(false);
    load(next, undefined, reset).catch(() => report(true));
  }
  useEffect(() => {
    choose("Guest");
  }, []);
  return (
    <>
      <aside className="preview">
        <b>Local demo</b>
        <label>
          View as
          <select
            aria-label="Demo role"
            value={role}
            onChange={(e) => choose(e.target.value)}
          >
            <option>Guest</option>
            <option>Ari</option>
            <option>Sam</option>
            <option value="Jo">Jo · Admin</option>
          </select>
        </label>
        <button onClick={() => choose("Guest", true)}>Reset</button>
      </aside>
      {fail ? (
        <div role="alert" className="empty">
          Sample unavailable. Check the local server.
        </div>
      ) : data.workspace ? (
        <WorkspaceView
          key={role}
          data={data.workspace}
          account={<b>{role}</b>}
          execute={(command) => load(role, command)}
        />
      ) : data.shelf ? (
        <Library
          tools={data.shelf}
          signin={
            <button className="primary" onClick={() => choose("Ari")}>
              Try the board as Ari
            </button>
          }
        />
      ) : (
        <Loading />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
