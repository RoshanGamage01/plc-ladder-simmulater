import { useMemo } from "react";
import { collectAddressesFromProgram } from "../testenv/programAddresses.js";

/** Minimal 7-segment style for a 16-bit feel (shows decimal). */
function SevenSegmentDisplay({ value }) {
  const n = Math.max(0, Math.min(99999, Math.floor(Number(value) || 0)));
  const s = String(n).padStart(5, "0");
  return (
    <div className="vio-7seg" aria-label={`Word value ${n}`}>
      {s.split("").map((ch, i) => (
        <span key={i} className="vio-7seg__digit">
          {ch}
        </span>
      ))}
    </div>
  );
}

export function VisualIoPanel({ program, state, connected, setInput, expanded, onToggle }) {
  const { inputs, outputs, memory, words } = useMemo(() => collectAddressesFromProgram(program), [program]);

  return (
    <div className={`vio ${expanded ? "vio--open" : "vio--collapsed"}`.trim()}>
      <button type="button" className="vio__handle" onClick={onToggle}>
        <span className="vio__handle-label">I/O view</span>
        <span className="vio__handle-meta">{expanded ? "▼" : "▲"}</span>
      </button>
      {expanded && (
        <div className="vio__body">
          <section className="vio__block">
            <h4 className="vio__h">Inputs</h4>
            <div className="vio__switches">
              {inputs.length === 0 && <p className="vio__empty">No I* tags in the program yet.</p>}
              {inputs.map((addr) => (
                <label key={addr} className={`vio-switch ${state?.[addr] ? "vio-switch--on" : ""}`.trim()}>
                  <input
                    type="checkbox"
                    checked={Boolean(state?.[addr])}
                    disabled={!connected}
                    onChange={(e) => setInput(addr, e.target.checked)}
                  />
                  <span className="vio-switch__rail" aria-hidden />
                  <span className="vio-switch__knob" aria-hidden />
                  <span className="vio-switch__text">
                    <strong>{addr}</strong>
                    <small>{state?.[addr] ? "ON" : "OFF"}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section className="vio__block">
            <h4 className="vio__h">Outputs</h4>
            <div className="vio__leds">
              {outputs.length === 0 && <p className="vio__empty">No Q* tags yet.</p>}
              {outputs.map((addr) => (
                <div key={addr} className="vio-led">
                  <span className={`vio-led__lamp ${state?.[addr] ? "vio-led__lamp--on" : ""}`.trim()} title={addr} />
                  <span className="vio-led__lbl">{addr}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="vio__block">
            <h4 className="vio__h">Internal bits (M)</h4>
            <p className="vio__note">Memory follows the scan engine. Only I* can be forced from the HMI API.</p>
            <div className="vio__badges">
              {memory.length === 0 && <p className="vio__empty">No M* tags yet.</p>}
              {memory.map((addr) => (
                <span key={addr} className={`vio-badge ${state?.[addr] ? "vio-badge--on" : ""}`.trim()} title={addr}>
                  {addr}
                </span>
              ))}
            </div>
          </section>
          <section className="vio__block">
            <h4 className="vio__h">Words (MW)</h4>
            <div className="vio__words">
              {words.length === 0 && <p className="vio__empty">No MW* tags yet.</p>}
              {words.map((addr) => (
                <div key={addr} className="vio-word">
                  <span className="vio-word__addr">{addr}</span>
                  <SevenSegmentDisplay value={state?.[addr]} />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
