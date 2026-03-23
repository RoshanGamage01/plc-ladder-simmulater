import { useMemo, useState } from "react";
import { Button } from "../design-system/index.js";
import { collectAddressesFromProgram } from "../testenv/programAddresses.js";
import { loadTagRegistry, saveTagRegistry } from "./tagRegistry.js";

function dispatchPalette(kind) {
  window.dispatchEvent(new CustomEvent("plc-studio-palette-add", { detail: { kind } }));
}

function dispatchInsert(rungs) {
  window.dispatchEvent(new CustomEvent("plc-studio-insert-rungs", { detail: { rungs } }));
}

const RUNG_SNIPPETS = [
  {
    name: "Motor start / stop",
    rungs: [
      {
        id: "R_MOTOR",
        output: "Q0",
        coilType: "out",
        comment: "Seal-in: start I0, stop I1",
        branches: [
          { contacts: [{ address: "I0", nc: false }] },
          { contacts: [{ address: "Q0", nc: false }, { address: "I1", nc: true }] },
        ],
      },
    ],
  },
  {
    name: "TON delay",
    rungs: [
      {
        id: "R_TON1",
        output: "M0_0",
        coilType: "ton",
        timerId: "T1",
        preset: 1000,
        comment: "On-delay 1s → done bit M0.0",
        contacts: [{ address: "I0", nc: false }],
      },
    ],
  },
  {
    name: "Counter + reset",
    rungs: [
      {
        id: "R_CTU1",
        output: "M0_1",
        coilType: "ctu",
        counterId: "C1",
        preset: 5,
        comment: "Count I0 pulses; I1 resets",
        cuBranches: [{ contacts: [{ address: "I0", nc: false }] }],
        rBranches: [{ contacts: [{ address: "I1", nc: false }] }],
      },
    ],
  },
];

function addrKind(addr) {
  const a = String(addr || "");
  if (/^MW\d+$/i.test(a)) return "word";
  if (a.startsWith("I")) return "input";
  if (a.startsWith("Q")) return "output";
  if (a.startsWith("M")) return "memory";
  return "other";
}

export function StudioLeftPanel({ program, state, highlightAddress, onHighlightAddress, onTrendAdd }) {
  const [q, setQ] = useState("");
  const [registry, setRegistry] = useState(() => loadTagRegistry());
  const [showNew, setShowNew] = useState(false);
  const [newRow, setNewRow] = useState({ name: "", address: "", type: "bool", desc: "" });

  const fromProg = useMemo(() => collectAddressesFromProgram(program), [program]);
  const addresses = useMemo(() => {
    const s = new Set([
      ...fromProg.inputs,
      ...fromProg.outputs,
      ...fromProg.memory,
      ...fromProg.words,
      ...Object.keys(registry),
      ...Object.keys(state || {}).filter((k) => !k.startsWith("__")),
    ]);
    return [...s].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  }, [fromProg, registry, state]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return addresses;
    return addresses.filter((a) => {
      const meta = registry[a] || {};
      return (
        a.toLowerCase().includes(qq) ||
        String(meta.name || "")
          .toLowerCase()
          .includes(qq) ||
        String(meta.desc || "")
          .toLowerCase()
          .includes(qq)
      );
    });
  }, [addresses, q, registry]);

  const persistRegistry = (next) => {
    setRegistry(next);
    saveTagRegistry(next);
  };

  const addRegistryTag = () => {
    const addr = newRow.address.trim();
    if (!addr) return;
    const next = {
      ...registry,
      [addr]: {
        name: newRow.name.trim() || addr,
        type: newRow.type,
        desc: newRow.desc.trim(),
      },
    };
    persistRegistry(next);
    setShowNew(false);
    setNewRow({ name: "", address: "", type: "bool", desc: "" });
  };

  return (
    <div className="studio-left">
      <section className="studio-left__section">
        <h3 className="studio-left__title">Tag browser</h3>
        <input
          type="search"
          className="studio-left__search"
          placeholder="Search tags…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="studio-left__table-wrap">
          <table className="studio-left__table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Addr</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((addr) => {
                const meta = registry[addr] || {};
                const kind = addrKind(addr);
                const v = state?.[addr];
                const live =
                  typeof v === "number"
                    ? String(v)
                    : v
                      ? "ON"
                      : typeof v === "boolean"
                        ? "OFF"
                        : "—";
                const rowCls = `studio-left__tr studio-left__tr--${kind}${highlightAddress === addr ? " studio-left__tr--hl" : ""}`.trim();
                return (
                  <tr
                    key={addr}
                    className={rowCls}
                    onClick={() => onHighlightAddress?.(highlightAddress === addr ? "" : addr)}
                    title={meta.desc || addr}
                  >
                    <td>{meta.name || "—"}</td>
                    <td className="studio-left__mono">{addr}</td>
                    <td>
                      <span className={`studio-live-badge ${v ? "studio-live-badge--on" : "studio-live-badge--off"}`.trim()}>{live}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button type="button" variant="ghost" className="studio-left__btn" onClick={() => setShowNew((s) => !s)}>
          + New tag
        </Button>
        {showNew && (
          <div className="studio-left__new">
            <label>
              Address
              <input value={newRow.address} onChange={(e) => setNewRow((r) => ({ ...r, address: e.target.value }))} placeholder="I0" />
            </label>
            <label>
              Display name
              <input value={newRow.name} onChange={(e) => setNewRow((r) => ({ ...r, name: e.target.value }))} />
            </label>
            <label>
              Type
              <select value={newRow.type} onChange={(e) => setNewRow((r) => ({ ...r, type: e.target.value }))}>
                <option value="bool">Bit</option>
                <option value="word">Word</option>
              </select>
            </label>
            <label>
              Description
              <input value={newRow.desc} onChange={(e) => setNewRow((r) => ({ ...r, desc: e.target.value }))} />
            </label>
            <Button type="button" onClick={addRegistryTag}>
              Save tag
            </Button>
          </div>
        )}
      </section>

      <section className="studio-left__section">
        <h3 className="studio-left__title">I/O palette</h3>
        <p className="studio-left__muted">Select a rung or contact path, then tap a tile (or drag target coming soon).</p>
        <div className="studio-palette">
          <button type="button" className="studio-palette__tile studio-palette__tile--no" onClick={() => dispatchPalette("NO")} title="Normally open">
            <span className="studio-palette__glyph" aria-hidden>
              | |
            </span>
            <span className="studio-palette__lbl">XIC</span>
          </button>
          <button type="button" className="studio-palette__tile studio-palette__tile--nc" onClick={() => dispatchPalette("NC")} title="Normally closed">
            <span className="studio-palette__glyph" aria-hidden>
              |/|
            </span>
            <span className="studio-palette__lbl">XIO</span>
          </button>
          <button type="button" className="studio-palette__tile studio-palette__tile--cmp" onClick={() => dispatchPalette("CMP")} title="Compare">
            <span className="studio-palette__glyph">CMP</span>
            <span className="studio-palette__lbl">Compare</span>
          </button>
        </div>
      </section>

      <section className="studio-left__section studio-left__section--collapse">
        <details open>
          <summary className="studio-left__title">Rung library</summary>
          <ul className="studio-snippets">
            {RUNG_SNIPPETS.map((s) => (
              <li key={s.name}>
                <button type="button" className="studio-snippet" onClick={() => dispatchInsert(s.rungs)}>
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="studio-left__section">
        <h3 className="studio-left__title">Trend overlay</h3>
        <p className="studio-left__muted">Click a row above to add to trend (Shift+click in a future update adds; for now use below).</p>
        <Button type="button" variant="ghost" onClick={() => highlightAddress && onTrendAdd?.(highlightAddress)}>
          Track selected address
        </Button>
      </section>
    </div>
  );
}
