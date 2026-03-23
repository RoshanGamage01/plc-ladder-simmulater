import { useRef } from "react";
import { Button } from "../design-system/index.js";
import { parseImportedText } from "../ladder/programFormat.js";
import "./project-empty.css";

const EMPTY_PROGRAM = {
  schemaVersion: 1,
  scanMs: 100,
  meta: { name: "Untitled project" },
  rungs: [],
};

/**
 * First-run / no-program UI: like an empty Figma file — only create or import.
 */
export function ProjectEmptyState({
  connected,
  saving,
  onCreateNew,
  onImported,
  onTryExample,
  onStartTutorial,
  programError,
}) {
  const fileRef = useRef(null);

  const handleFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = parseImportedText(String(reader.result), f.name);
        onImported({
          schemaVersion: 1,
          scanMs: p.scanMs ?? 100,
          meta: { ...(p.meta || {}), name: (p.meta && p.meta.name) || f.name.replace(/\.[^.]+$/, "") },
          rungs: p.rungs || [],
        });
      } catch (err) {
        onImported(null, String(err.message || err));
      }
    };
    reader.readAsText(f);
    e.target.value = "";
  };

  return (
    <div className="project-empty">
      <div className="project-empty__card">
        <h2 className="project-empty__title">No PLC program loaded</h2>
        <p className="project-empty__lead">
          Start from nothing—design your ladder here, test it against the live scan engine, then export to standard
          interchange formats for your engineering toolchain. Nothing is pre-loaded.
        </p>

        {programError && (
          <div className="project-empty__error" role="alert">
            {programError}
          </div>
        )}

        <div className="project-empty__actions">
          <Button type="button" onClick={() => onCreateNew(EMPTY_PROGRAM)} disabled={!connected || saving}>
            {saving ? "Working…" : "Start blank"}
          </Button>
          <label className="project-empty__file-wrap">
            <input
              ref={fileRef}
              type="file"
              accept=".json,.xml,.lad,application/json,application/xml,text/plain"
              onChange={handleFile}
              hidden
            />
            <Button type="button" variant="ghost" onClick={() => fileRef.current?.click()} disabled={!connected || saving}>
              Import program…
            </Button>
          </label>
          {onStartTutorial && (
            <Button type="button" variant="ghost" onClick={onStartTutorial}>
              Tutorial mode
            </Button>
          )}
        </div>

        <p className="project-empty__hint">
          Import <strong>.plcprog.json</strong>, raw program JSON, <strong>.ld.xml</strong>, or <strong>.lad</strong> (best-effort).
          Use the <strong>Tests</strong> drawer and the <strong>I/O view</strong> strip to exercise logic visually.
        </p>

        <details className="project-empty__examples">
          <summary>Example projects (optional)</summary>
          <p className="project-empty__examples-body">
            Load a sample only if you want a reference—not required for normal work.
          </p>
          <Button type="button" variant="ghost" onClick={onTryExample} disabled={!connected || saving}>
            Load elevator sample
          </Button>
        </details>
      </div>

      <aside className="project-empty__aside" aria-label="Integration note">
        <h3>Target PLCs &amp; accuracy</h3>
        <p>
          This tool models a <strong>defined ladder subset</strong> (boolean I/Q/M, scan order, SET/RESET). Exports
          (PLCopen-style XML, .lad, JSON) help you move logic into vendor software, but each platform has its own
          runtime, addressing, and features. Always <strong>verify</strong> imported logic in your PLC vendor’s IDE and
          on hardware—no editor can guarantee identical behavior on every device.
        </p>
      </aside>
    </div>
  );
}

export { EMPTY_PROGRAM };
