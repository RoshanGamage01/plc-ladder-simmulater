import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../design-system/index.js";
import { LadderRungSvg } from "../ladder/LadderRungSvg.jsx";
import {
  wrapCanonicalProgram,
  parseImportedText,
  exportPlcopenLdXml,
  exportLad,
  downloadBlob,
} from "../ladder/programFormat.js";
import { buildDiagramTestTemplate } from "../testenv/programAddresses.js";
import { rungUsesAddress } from "../studio/rungAddressUsage.js";
import { isCompareContact } from "../ladder/compareEval.js";
import "../ladder/ladder-iec.css";
import "./designer.css";

const DRAFT_STORAGE_KEY = "plc-sim-designer-draft-v1";

function cloneProgram(p) {
  return p ? JSON.parse(JSON.stringify(p)) : { schemaVersion: 1, scanMs: 100, rungs: [] };
}

function bitContact(nc = false) {
  return { address: "I0", nc };
}

function cmpContact() {
  return { op: "EQ", a: "MW0", bConst: 0 };
}

function migrateContactsFromRung(prev) {
  if (prev.branches?.[0]?.contacts?.length) return prev.branches[0].contacts.map((c) => ({ ...c }));
  if (prev.contacts?.length) return prev.contacts.map((c) => ({ ...c }));
  return [bitContact(false)];
}

function normalizeRungForCoilType(prev, type) {
  const id = prev.id;
  const comment = prev.comment || "";
  const base = { id, comment, coilType: type };

  if (type === "out" || type === "set" || type === "reset") {
    const next = {
      ...base,
      output: prev.output || "Q0",
      contacts: prev.contacts?.length ? prev.contacts.map((c) => ({ ...c })) : migrateContactsFromRung(prev),
    };
    if (prev.branches?.length) {
      next.branches = prev.branches.map((b) => ({
        contacts: (b.contacts || []).map((c) => ({ ...c })),
      }));
      delete next.contacts;
    }
    return next;
  }

  if (type === "ton") {
    return {
      ...base,
      output: prev.output || "M0_0",
      timerId: prev.timerId || "T1",
      preset: Number(prev.preset) >= 0 ? Number(prev.preset) : 1000,
      ...(prev.branches?.length
        ? {
            branches: prev.branches.map((b) => ({
              contacts: (b.contacts || []).map((c) => ({ ...c })),
            })),
          }
        : { contacts: migrateContactsFromRung(prev) }),
    };
  }

  if (type === "ctu") {
    return {
      ...base,
      output: prev.output || "M0_1",
      counterId: prev.counterId || "C1",
      preset: Number(prev.preset) >= 0 ? Number(prev.preset) : 5,
      cuBranches: prev.cuBranches?.length
        ? prev.cuBranches.map((b) => ({ contacts: (b.contacts || []).map((c) => ({ ...c })) }))
        : [{ contacts: migrateContactsFromRung(prev) }],
      rBranches: prev.rBranches?.length
        ? prev.rBranches.map((b) => ({ contacts: (b.contacts || []).map((c) => ({ ...c })) }))
        : [{ contacts: [] }],
    };
  }

  if (type === "math") {
    return {
      ...base,
      op: (prev.op || "ADD").toString().toUpperCase(),
      inA: prev.inA || "MW10",
      inB: prev.inB,
      inBConst: prev.inBConst != null ? prev.inBConst : 0,
      dest: prev.dest || "MW20",
    };
  }

  if (type === "move") {
    return {
      ...base,
      dest: prev.dest || "MW10",
      srcConst: prev.srcConst != null ? prev.srcConst : 0,
      src: prev.src,
    };
  }

  return prev;
}

function newRung(index) {
  return {
    id: `R${index + 1}`,
    output: "Q0",
    coilType: "out",
    comment: "",
    contacts: [bitContact(false)],
  };
}

export function LadderDesigner({
  program,
  state,
  visualState,
  connected,
  onApplyProgram,
  onSyncRequest,
  onOpenTestBench,
  toolbarPortal = null,
  dockPortal = null,
  studioChrome = false,
  highlightAddress = "",
  suppressInlineDock = false,
}) {
  const ladderState = visualState ?? state;
  const [draft, setDraft] = useState(null);
  const [importError, setImportError] = useState(null);
  const [rungFilter, setRungFilter] = useState("");
  const [saveBanner, setSaveBanner] = useState(null);
  const [selection, setSelection] = useState(null);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
  const spacePanRef = useRef(false);
  const panDragRef = useRef(null);
  const fileRef = useRef(null);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    setDraft((prev) => {
      if (prev) return prev;
      if (program) return cloneProgram(program);
      return { schemaVersion: 1, scanMs: 100, meta: { name: "Untitled project" }, rungs: [] };
    });
  }, [program]);

  useEffect(() => {
    if (!draft) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        setSaveBanner("Could not auto-save draft (storage full or blocked)");
      }
      saveTimerRef.current = null;
    }, 700);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [draft]);

  useEffect(() => {
    if (!saveBanner) return;
    const t = setTimeout(() => setSaveBanner(null), 2200);
    return () => clearTimeout(t);
  }, [saveBanner]);

  useEffect(() => {
    if (!studioChrome) return;
    const onKey = (e) => {
      if (e.code !== "Space" || e.target?.closest?.("input, textarea, select")) return;
      if (e.type === "keydown") spacePanRef.current = true;
      if (e.type === "keyup") spacePanRef.current = false;
    };
    const onFit = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        setCanvasZoom(1);
        setCanvasPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("keydown", onFit);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("keydown", onFit);
    };
  }, [studioChrome]);

  const syncFromLive = useCallback(() => {
    setImportError(null);
    setSelection(null);
    setDraft(program ? cloneProgram(program) : { schemaVersion: 1, scanMs: 100, meta: { name: "Untitled project" }, rungs: [] });
    onSyncRequest?.();
  }, [program, onSyncRequest]);

  const startNewProject = useCallback(() => {
    if (
      !window.confirm(
        "Start a new blank project?\n\nYour current ladder draft will be replaced. Export or save in browser first if you need a backup.",
      )
    ) {
      return;
    }
    setImportError(null);
    setSelection(null);
    setDraft({
      schemaVersion: 1,
      scanMs: 100,
      meta: { name: "Untitled project" },
      rungs: [],
    });
  }, []);

  const saveDraftToBrowser = useCallback(() => {
    if (!draft) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      setSaveBanner("Saved in browser");
    } catch {
      setSaveBanner("Save failed");
    }
  }, [draft]);

  const restoreDraftFromBrowser = useCallback(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) {
        setSaveBanner("No saved draft in this browser");
        return;
      }
      const p = JSON.parse(raw);
      if (!p || !Array.isArray(p.rungs)) {
        setSaveBanner("Saved draft is invalid");
        return;
      }
      if (!window.confirm("Replace the current editor draft with the last browser save?")) return;
      setImportError(null);
      setSelection(null);
      setDraft(cloneProgram(p));
      setSaveBanner("Restored from browser");
    } catch {
      setSaveBanner("Could not read saved draft");
    }
  }, []);

  const clearBrowserDraft = useCallback(() => {
    if (!window.confirm("Remove the saved browser draft? The editor content stays as-is.")) return;
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      setSaveBanner("Browser draft cleared");
    } catch {
      setSaveBanner("Could not clear draft");
    }
  }, []);

  const pushTestBench = (applyDraftFirst) => {
    if (!draft) return;
    setImportError(null);
    const name = (draft.meta && draft.meta.name) || "Ladder";
    const tpl = buildDiagramTestTemplate(draft, name);
    const scenarioText = JSON.stringify(tpl, null, 2);
    onOpenTestBench?.({ scenarioText, draft, applyDraftFirst });
  };

  const draftJson = useMemo(() => JSON.stringify(draft || {}, null, 2), [draft]);

  const filteredRungIndices = useMemo(() => {
    const rungs = draft?.rungs || [];
    const q = rungFilter.trim().toLowerCase();
    if (!q) return rungs.map((_, i) => i);
    return rungs
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          String(r.id || "")
            .toLowerCase()
            .includes(q) ||
          String(r.comment || "")
            .toLowerCase()
            .includes(q),
      )
      .map(({ i }) => i);
  }, [draft, rungFilter]);

  const toolTarget = useMemo(() => {
    if (!selection || selection.rungIndex == null || !draft?.rungs) return null;
    const r = draft.rungs[selection.rungIndex];
    if (!r) return null;
    const ct = r.coilType || "out";
    if (ct === "ctu") {
      if (selection.kind === "rContact") return { rungIndex: selection.rungIndex, mode: "r" };
      return { rungIndex: selection.rungIndex, mode: "cu" };
    }
    if (ct === "math" || ct === "move") return null;
    const branch = selection.kind === "contact" ? selection.branch : 0;
    return { rungIndex: selection.rungIndex, branch, mode: "ladder" };
  }, [selection, draft]);

  const updateRung = (idx, patch) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      rungs[idx] = { ...rungs[idx], ...patch };
      return { ...d, rungs };
    });
  };

  const setCoilType = (idx, type) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      rungs[idx] = normalizeRungForCoilType(rungs[idx], type);
      return { ...d, rungs };
    });
  };

  const addRung = () => {
    setDraft((d) => {
      const idx = (d.rungs || []).length;
      const rungs = [...(d.rungs || []), newRung(idx)];
      requestAnimationFrame(() => setSelection({ kind: "rung", rungIndex: idx }));
      return { ...d, rungs };
    });
  };

  const removeRung = (idx) => {
    setDraft((d) => ({
      ...d,
      rungs: (d.rungs || []).filter((_, i) => i !== idx),
    }));
    setSelection((sel) => {
      if (!sel) return null;
      if (sel.rungIndex === idx) return null;
      if (sel.rungIndex > idx) return { ...sel, rungIndex: sel.rungIndex - 1 };
      return sel;
    });
  };

  const addBranch = (rungIdx) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const branches = r.branches?.length ? [...r.branches] : [{ contacts: [...(r.contacts || [])] }];
      branches.push({ contacts: [bitContact(false)] });
      delete r.contacts;
      r.branches = branches;
      rungs[rungIdx] = r;
      return { ...d, rungs };
    });
  };

  const removeBranch = (rungIdx, branchIdx) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      if (!r.branches || r.branches.length <= 1) return d;
      const branches = r.branches.filter((_, j) => j !== branchIdx);
      if (branches.length === 1) {
        rungs[rungIdx] = { ...r, contacts: [...(branches[0].contacts || [])], branches: undefined };
      } else {
        rungs[rungIdx] = { ...r, branches };
      }
      return { ...d, rungs };
    });
  };

  const addContact = (rungIdx, branchIdx, template) => {
    const t = template || bitContact(false);
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      if (r.branches?.length) {
        const branches = r.branches.map((b, j) =>
          j === branchIdx ? { contacts: [...(b.contacts || []), { ...t }] } : b,
        );
        rungs[rungIdx] = { ...r, branches };
      } else {
        rungs[rungIdx] = {
          ...r,
          contacts: [...(r.contacts || []), { ...t }],
        };
      }
      return { ...d, rungs };
    });
  };

  const setContact = (rungIdx, branchIdx, ci, patch) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      if (r.branches?.length) {
        const branches = r.branches.map((b, j) => {
          if (j !== branchIdx) return b;
          const contacts = (b.contacts || []).map((c, k) => (k === ci ? { ...c, ...patch } : c));
          return { contacts };
        });
        rungs[rungIdx] = { ...r, branches };
      } else {
        const contacts = (r.contacts || []).map((c, k) => (k === ci ? { ...c, ...patch } : c));
        rungs[rungIdx] = { ...r, contacts };
      }
      return { ...d, rungs };
    });
  };

  const removeContact = (rungIdx, branchIdx, ci) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      if (r.branches?.length) {
        const branches = r.branches.map((b, j) => {
          if (j !== branchIdx) return b;
          return { contacts: (b.contacts || []).filter((_, k) => k !== ci) };
        });
        rungs[rungIdx] = { ...r, branches };
      } else {
        rungs[rungIdx] = { ...r, contacts: (r.contacts || []).filter((_, k) => k !== ci) };
      }
      return { ...d, rungs };
    });
  };

  const addCuContact = (rungIdx, template) => {
    const t = template || bitContact(false);
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const cu = [...(r.cuBranches || [{ contacts: [] }])];
      const first = { contacts: [...(cu[0]?.contacts || []), { ...t }] };
      cu[0] = first;
      rungs[rungIdx] = { ...r, cuBranches: cu };
      return { ...d, rungs };
    });
  };

  const setCuContact = (rungIdx, ci, patch) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const cu = [...(r.cuBranches || [{ contacts: [] }])];
      const contacts = (cu[0]?.contacts || []).map((c, k) => (k === ci ? { ...c, ...patch } : c));
      cu[0] = { contacts };
      rungs[rungIdx] = { ...r, cuBranches: cu };
      return { ...d, rungs };
    });
  };

  const removeCuContact = (rungIdx, ci) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const cu = [...(r.cuBranches || [{ contacts: [] }])];
      cu[0] = { contacts: (cu[0]?.contacts || []).filter((_, k) => k !== ci) };
      rungs[rungIdx] = { ...r, cuBranches: cu };
      return { ...d, rungs };
    });
  };

  const addRContact = (rungIdx, template) => {
    const t = template || bitContact(false);
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const rb = [...(r.rBranches || [{ contacts: [] }])];
      rb[0] = { contacts: [...(rb[0]?.contacts || []), { ...t }] };
      rungs[rungIdx] = { ...r, rBranches: rb };
      return { ...d, rungs };
    });
  };

  const setRContact = (rungIdx, ci, patch) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const rb = [...(r.rBranches || [{ contacts: [] }])];
      const contacts = (rb[0]?.contacts || []).map((c, k) => (k === ci ? { ...c, ...patch } : c));
      rb[0] = { contacts };
      rungs[rungIdx] = { ...r, rBranches: rb };
      return { ...d, rungs };
    });
  };

  const removeRContact = (rungIdx, ci) => {
    setDraft((d) => {
      const rungs = [...(d.rungs || [])];
      const r = { ...rungs[rungIdx] };
      const rb = [...(r.rBranches || [{ contacts: [] }])];
      rb[0] = { contacts: (rb[0]?.contacts || []).filter((_, k) => k !== ci) };
      rungs[rungIdx] = { ...r, rBranches: rb };
      return { ...d, rungs };
    });
  };

  const paletteApiRef = useRef({});
  paletteApiRef.current = { toolTarget, addContact, addCuContact, addRContact };

  useEffect(() => {
    const onPalette = (ev) => {
      const kind = ev.detail?.kind;
      if (!kind) return;
      const { toolTarget: tt, addContact: ac, addCuContact: acu, addRContact: ar } = paletteApiRef.current;
      if (!tt) return;
      if (tt.mode === "ladder") {
        if (kind === "NO") ac(tt.rungIndex, tt.branch, bitContact(false));
        if (kind === "NC") ac(tt.rungIndex, tt.branch, bitContact(true));
        if (kind === "CMP") ac(tt.rungIndex, tt.branch, cmpContact());
      }
      if (tt.mode === "cu") {
        if (kind === "NO") acu(tt.rungIndex, bitContact(false));
        if (kind === "NC") acu(tt.rungIndex, bitContact(true));
        if (kind === "CMP") acu(tt.rungIndex, cmpContact());
      }
      if (tt.mode === "r") {
        if (kind === "NO") ar(tt.rungIndex, bitContact(false));
        if (kind === "NC") ar(tt.rungIndex, bitContact(true));
      }
    };
    window.addEventListener("plc-studio-palette-add", onPalette);
    return () => window.removeEventListener("plc-studio-palette-add", onPalette);
  }, []);

  useEffect(() => {
    const onInsert = (ev) => {
      const rungs = ev.detail?.rungs;
      if (!Array.isArray(rungs) || rungs.length === 0) return;
      setDraft((d) => {
        const base = (d.rungs || []).length;
        const normalized = rungs.map((r, i) => ({
          ...r,
          id: r.id || `R${base + i + 1}`,
        }));
        return { ...d, rungs: [...(d.rungs || []), ...normalized] };
      });
    };
    window.addEventListener("plc-studio-insert-rungs", onInsert);
    return () => window.removeEventListener("plc-studio-insert-rungs", onInsert);
  }, []);

  useEffect(() => {
    const onScan = (ev) => {
      const n = Number(ev.detail?.scanMs);
      if (!Number.isFinite(n) || n < 20 || n > 2000) return;
      setDraft((d) => ({ ...d, scanMs: n }));
    };
    window.addEventListener("plc-studio-set-scan-ms", onScan);
    return () => window.removeEventListener("plc-studio-set-scan-ms", onScan);
  }, []);

  const handleImport = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = parseImportedText(String(reader.result), f.name);
        setSelection(null);
        setDraft({
          schemaVersion: 1,
          scanMs: p.scanMs ?? 100,
          meta: p.meta || { name: f.name.replace(/\.[^.]+$/, "") },
          rungs: p.rungs || [],
        });
      } catch (err) {
        setImportError(String(err.message || err));
      }
    };
    reader.readAsText(f);
    e.target.value = "";
  };

  const handleExport = (kind) => {
    const base = draft.meta?.name?.replace(/\W+/g, "_") || "program";
    if (kind === "json") {
      downloadBlob(`${base}.plcprog.json`, JSON.stringify(wrapCanonicalProgram(draft), null, 2), "application/json");
    }
    if (kind === "xml") {
      downloadBlob(`${base}.ld.xml`, exportPlcopenLdXml(draft), "application/xml");
    }
    if (kind === "lad") {
      downloadBlob(`${base}.lad`, exportLad(draft), "text/plain");
    }
  };

  const handleApply = async () => {
    if (draft) await onApplyProgram(draft);
  };

  const renderContactRow = (rungIdx, branchIdx, c, ci, setFn, removeFn) => {
    const cmp = isCompareContact(c);
    return (
      <div key={ci} className={`designer__contact${cmp ? " designer__contact--cmp" : ""}`}>
        {cmp ? (
          <div className="designer__cmp-grid">
            <label>
              Compare
              <select
                className="designer__input"
                value={String(c.op || "EQ").toUpperCase()}
                onChange={(e) => setFn(rungIdx, branchIdx, ci, { op: e.target.value, address: undefined, nc: undefined })}
              >
                {["EQ", "NE", "LT", "LE", "GT", "GE"].map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </label>
            <label>
              A (MW / int)
              <input
                className="designer__input"
                value={c.a ?? c.left ?? ""}
                onChange={(e) => setFn(rungIdx, branchIdx, ci, { a: e.target.value, left: undefined })}
                placeholder="MW10"
              />
            </label>
            <label>
              <span>B constant</span>
              <input
                type="checkbox"
                checked={c.bConst != null && c.b == null && c.right == null}
                onChange={(e) => {
                  if (e.target.checked) {
                    setFn(rungIdx, branchIdx, ci, { bConst: Number(c.bConst) || 0, b: undefined, right: undefined });
                  } else {
                    setFn(rungIdx, branchIdx, ci, { b: "MW0", bConst: undefined });
                  }
                }}
              />
            </label>
            {c.bConst != null && c.b == null && c.right == null ? (
              <label>
                B value
                <input
                  type="number"
                  className="designer__input"
                  value={c.bConst}
                  onChange={(e) => setFn(rungIdx, branchIdx, ci, { bConst: Number(e.target.value) })}
                />
              </label>
            ) : (
              <label>
                B (MW / int)
                <input
                  className="designer__input"
                  value={c.b ?? c.right ?? ""}
                  onChange={(e) => setFn(rungIdx, branchIdx, ci, { b: e.target.value, right: undefined, bConst: undefined })}
                  placeholder="MW12"
                />
              </label>
            )}
          </div>
        ) : (
          <>
            <input
              className="designer__input"
              value={c.address || ""}
              onChange={(e) => setFn(rungIdx, branchIdx, ci, { address: e.target.value, op: undefined })}
              placeholder="I0_0"
            />
            <label className="designer__nc">
              <input
                type="checkbox"
                checked={Boolean(c.nc)}
                onChange={(e) => setFn(rungIdx, branchIdx, ci, { nc: e.target.checked })}
              />
              NC
            </label>
          </>
        )}
        <Button type="button" variant="ghost" onClick={() => removeFn(rungIdx, branchIdx, ci)}>
          ×
        </Button>
      </div>
    );
  };

  const contactPalette = (rungIdx, branchIdx, addFn) => (
    <div className="designer__palette">
      <span className="designer__palette-label">Add</span>
      <button type="button" className="designer__palette-chip designer__palette-chip--no" onClick={() => addFn(rungIdx, branchIdx, bitContact(false))}>
        NO —| |—
      </button>
      <button type="button" className="designer__palette-chip designer__palette-chip--nc" onClick={() => addFn(rungIdx, branchIdx, bitContact(true))}>
        NC —|/|—
      </button>
      <button type="button" className="designer__palette-chip designer__palette-chip--cmp" onClick={() => addFn(rungIdx, branchIdx, cmpContact())}>
        Compare
      </button>
    </div>
  );


  if (!draft) return <p className="ladder-empty">Loading…</p>;

  const renderDock = () => {
    if (!selection) {
      return (
        <div className="designer-dock__empty">
          <p className="designer-dock__title">Properties</p>
          <p className="designer-dock__hint">
            Click the <strong>rung strip</strong> on the left to select a rung, or click a <strong>contact</strong>,{" "}
            <strong>coil</strong>, <strong>compare</strong>, or <strong>block</strong> on the canvas.
          </p>
        </div>
      );
    }
    const ri = selection.rungIndex;
    const rung = draft.rungs[ri];
    if (!rung) return null;
    const coilType = rung.coilType || "out";
    const ladderLike = coilType === "out" || coilType === "set" || coilType === "reset" || coilType === "ton";
    const branches = rung.branches?.length ? rung.branches : [{ contacts: rung.contacts || [] }];

    if (selection.kind === "contact") {
      const b = branches[selection.branch];
      const c = b?.contacts?.[selection.index];
      if (!c) {
        return <p className="designer-dock__hint">Contact missing — select another element.</p>;
      }
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">Contact</p>
          <p className="designer-dock__meta">
            Rung {rung.id} · branch {selection.branch + 1}
          </p>
          {renderContactRow(ri, selection.branch, c, selection.index, setContact, removeContact)}
        </div>
      );
    }

    if (selection.kind === "cuContact") {
      const cu = rung.cuBranches?.[0]?.contacts || [];
      const c = cu[selection.index];
      if (!c) return <p className="designer-dock__hint">CU contact missing.</p>;
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">CU contact</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          {renderContactRow(ri, 0, c, selection.index, (rIdx, _b, i, patch) => setCuContact(rIdx, i, patch), (_r, _b, i) => removeCuContact(ri, i))}
        </div>
      );
    }

    if (selection.kind === "rContact") {
      const rc = rung.rBranches?.[0]?.contacts || [];
      const c = rc[selection.index];
      if (!c) return <p className="designer-dock__hint">R contact missing.</p>;
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">Reset contact</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          {renderContactRow(ri, 0, c, selection.index, (rIdx, _b, i, patch) => setRContact(rIdx, i, patch), (_r, _b, i) => removeRContact(ri, i))}
        </div>
      );
    }

    if (selection.kind === "coil") {
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">Output / coil</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          <label className="designer-dock__field">
            Address
            <input className="designer__input" value={rung.output || ""} onChange={(e) => updateRung(ri, { output: e.target.value })} />
          </label>
        </div>
      );
    }

    if (selection.kind === "ctuBlock") {
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">Counter</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          <label className="designer-dock__field">
            Counter ID
            <input className="designer__input" value={rung.counterId || ""} onChange={(e) => updateRung(ri, { counterId: e.target.value })} />
          </label>
          <label className="designer-dock__field">
            Preset (count)
            <input
              type="number"
              min={0}
              className="designer__input"
              value={rung.preset ?? 5}
              onChange={(e) => updateRung(ri, { preset: Number(e.target.value) })}
            />
          </label>
        </div>
      );
    }

    if (selection.kind === "wordDest") {
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">Destination word</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          <label className="designer-dock__field">
            MW address
            <input className="designer__input" value={rung.dest || ""} onChange={(e) => updateRung(ri, { dest: e.target.value })} placeholder="MW20" />
          </label>
        </div>
      );
    }

    if (selection.kind === "mathExpr") {
      return (
        <div className="designer-dock__section">
          <p className="designer-dock__title">{coilType === "move" ? "MOVE" : "Math"}</p>
          <p className="designer-dock__meta">Rung {rung.id}</p>
          {coilType === "math" && (
            <>
              <label className="designer-dock__field">
                Operation
                <select className="designer__input" value={(rung.op || "ADD").toString().toUpperCase()} onChange={(e) => updateRung(ri, { op: e.target.value })}>
                  {["ADD", "SUB", "MUL", "DIV"].map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </label>
              <label className="designer-dock__field">
                In A
                <input className="designer__input" value={rung.inA ?? ""} onChange={(e) => updateRung(ri, { inA: e.target.value })} />
              </label>
              <label className="designer-dock__field">
                <span>In B constant</span>
                <input
                  type="checkbox"
                  checked={rung.inBConst != null && rung.inB == null}
                  onChange={(e) => updateRung(ri, e.target.checked ? { inBConst: 0, inB: undefined } : { inB: "MW12", inBConst: undefined })}
                />
              </label>
              {rung.inBConst != null && rung.inB == null ? (
                <label className="designer-dock__field">
                  In B value
                  <input type="number" className="designer__input" value={rung.inBConst} onChange={(e) => updateRung(ri, { inBConst: Number(e.target.value) })} />
                </label>
              ) : (
                <label className="designer-dock__field">
                  In B
                  <input className="designer__input" value={rung.inB ?? ""} onChange={(e) => updateRung(ri, { inB: e.target.value, inBConst: undefined })} />
                </label>
              )}
            </>
          )}
          {coilType === "move" && (
            <>
              <label className="designer-dock__field">
                <span>Source constant</span>
                <input
                  type="checkbox"
                  checked={rung.srcConst != null && rung.src == null}
                  onChange={(e) => updateRung(ri, e.target.checked ? { srcConst: 0, src: undefined } : { src: "MW0", srcConst: undefined })}
                />
              </label>
              {rung.srcConst != null && rung.src == null ? (
                <label className="designer-dock__field">
                  Value
                  <input type="number" className="designer__input" value={rung.srcConst} onChange={(e) => updateRung(ri, { srcConst: Number(e.target.value) })} />
                </label>
              ) : (
                <label className="designer-dock__field">
                  Source MW
                  <input className="designer__input" value={rung.src ?? ""} onChange={(e) => updateRung(ri, { src: e.target.value, srcConst: undefined })} />
                </label>
              )}
            </>
          )}
        </div>
      );
    }

    if (selection.kind !== "rung") {
      return <p className="designer-dock__hint">Unknown selection.</p>;
    }

    return (
      <div className="designer-dock__scroll">
        <div className="designer-dock__section">
          <p className="designer-dock__title">Rung</p>
          <label className="designer-dock__field">
            ID
            <input className="designer__input" value={rung.id} onChange={(e) => updateRung(ri, { id: e.target.value })} />
          </label>
          <label className="designer-dock__field">
            Comment
            <input className="designer__input" value={rung.comment || ""} onChange={(e) => updateRung(ri, { comment: e.target.value })} />
          </label>
          <label className="designer-dock__field">
            Rung type
            <select className="designer__input" value={coilType} onChange={(e) => setCoilType(ri, e.target.value)}>
              <option value="out">Coil OUT</option>
              <option value="set">SET</option>
              <option value="reset">RESET</option>
              <option value="ton">Timer TON</option>
              <option value="ctu">Counter CTU</option>
              <option value="math">Math → MW</option>
              <option value="move">MOVE → MW</option>
            </select>
          </label>
          {(coilType === "out" || coilType === "set" || coilType === "reset" || coilType === "ton" || coilType === "ctu") && (
            <label className="designer-dock__field">
              Output / done bit
              <input className="designer__input" value={rung.output || ""} onChange={(e) => updateRung(ri, { output: e.target.value })} />
            </label>
          )}
          <div className="designer-dock__actions">
            <Button type="button" variant="danger" onClick={() => removeRung(ri)}>
              Remove rung
            </Button>
          </div>
        </div>

        {coilType === "ton" && (
          <div className="designer-dock__section">
            <p className="designer-dock__subtitle">Timer</p>
            <label className="designer-dock__field">
              Timer ID
              <input className="designer__input" value={rung.timerId || ""} onChange={(e) => updateRung(ri, { timerId: e.target.value })} />
            </label>
            <label className="designer-dock__field">
              Preset (ms)
              <input type="number" min={0} className="designer__input" value={rung.preset ?? 1000} onChange={(e) => updateRung(ri, { preset: Number(e.target.value) })} />
            </label>
          </div>
        )}

        {coilType === "ctu" && (
          <div className="designer-dock__section">
            <p className="designer-dock__subtitle">Counter</p>
            <label className="designer-dock__field">
              Counter ID
              <input className="designer__input" value={rung.counterId || ""} onChange={(e) => updateRung(ri, { counterId: e.target.value })} />
            </label>
            <label className="designer-dock__field">
              Preset
              <input type="number" min={0} className="designer__input" value={rung.preset ?? 5} onChange={(e) => updateRung(ri, { preset: Number(e.target.value) })} />
            </label>
            <p className="designer-dock__hint">Edit CU/R contacts on the canvas or below.</p>
            <div className="designer-dock__branch">
              <p className="designer-dock__subtitle">CU path</p>
              {contactPalette(ri, 0, (rj, _b, t) => addCuContact(rj, t))}
              <div className="designer__contacts">
                {((rung.cuBranches && rung.cuBranches[0]?.contacts) || []).map((c, ci) =>
                  renderContactRow(ri, 0, c, ci, (rIdx, _b, i, patch) => setCuContact(rIdx, i, patch), (_r2, _b2, i) => removeCuContact(ri, i)),
                )}
              </div>
            </div>
            <div className="designer-dock__branch">
              <p className="designer-dock__subtitle">Reset path</p>
              {contactPalette(ri, 0, (rj, _b, t) => addRContact(rj, t))}
              <div className="designer__contacts">
                {((rung.rBranches && rung.rBranches[0]?.contacts) || []).map((c, ci) =>
                  renderContactRow(ri, 0, c, ci, (rIdx, _b, i, patch) => setRContact(rIdx, i, patch), (_r2, _b2, i) => removeRContact(ri, i)),
                )}
              </div>
            </div>
          </div>
        )}

        {(coilType === "math" || coilType === "move") && (
          <div className="designer-dock__section">
            <p className="designer-dock__subtitle">{coilType === "math" ? "Math" : "Move"}</p>
            {coilType === "math" && (
              <>
                <label className="designer-dock__field">
                  Operation
                  <select className="designer__input" value={(rung.op || "ADD").toString().toUpperCase()} onChange={(e) => updateRung(ri, { op: e.target.value })}>
                    {["ADD", "SUB", "MUL", "DIV"].map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="designer-dock__field">
                  In A
                  <input className="designer__input" value={rung.inA ?? ""} onChange={(e) => updateRung(ri, { inA: e.target.value })} />
                </label>
                <label className="designer-dock__field">
                  <span>In B constant</span>
                  <input
                    type="checkbox"
                    checked={rung.inBConst != null && rung.inB == null}
                    onChange={(e) => updateRung(ri, e.target.checked ? { inBConst: 0, inB: undefined } : { inB: "MW12", inBConst: undefined })}
                  />
                </label>
                {rung.inBConst != null && rung.inB == null ? (
                  <label className="designer-dock__field">
                    In B value
                    <input type="number" className="designer__input" value={rung.inBConst} onChange={(e) => updateRung(ri, { inBConst: Number(e.target.value) })} />
                  </label>
                ) : (
                  <label className="designer-dock__field">
                    In B
                    <input className="designer__input" value={rung.inB ?? ""} onChange={(e) => updateRung(ri, { inB: e.target.value, inBConst: undefined })} />
                  </label>
                )}
              </>
            )}
            {coilType === "move" && (
              <>
                <label className="designer-dock__field">
                  <span>Source constant</span>
                  <input
                    type="checkbox"
                    checked={rung.srcConst != null && rung.src == null}
                    onChange={(e) => updateRung(ri, e.target.checked ? { srcConst: 0, src: undefined } : { src: "MW0", srcConst: undefined })}
                  />
                </label>
                {rung.srcConst != null && rung.src == null ? (
                  <label className="designer-dock__field">
                    Value
                    <input type="number" className="designer__input" value={rung.srcConst} onChange={(e) => updateRung(ri, { srcConst: Number(e.target.value) })} />
                  </label>
                ) : (
                  <label className="designer-dock__field">
                    Source MW
                    <input className="designer__input" value={rung.src ?? ""} onChange={(e) => updateRung(ri, { src: e.target.value, srcConst: undefined })} />
                  </label>
                )}
              </>
            )}
            <label className="designer-dock__field">
              Dest MW
              <input className="designer__input" value={rung.dest || ""} onChange={(e) => updateRung(ri, { dest: e.target.value })} />
            </label>
          </div>
        )}

        {ladderLike && (
          <div className="designer-dock__section">
            <p className="designer-dock__subtitle">Parallel branches</p>
            <Button type="button" variant="ghost" onClick={() => addBranch(ri)}>
              + Branch (OR)
            </Button>
            {branches.map((b, bi) => (
              <div key={bi} className="designer-dock__branch">
                <div className="designer-dock__branch-head">
                  <span>Branch {bi + 1}</span>
                  {rung.branches?.length > 1 && (
                    <Button type="button" variant="ghost" onClick={() => removeBranch(ri, bi)}>
                      Remove branch
                    </Button>
                  )}
                </div>
                {contactPalette(ri, bi, addContact)}
                <div className="designer__contacts">
                  {(b.contacts || []).map((c, ci) => renderContactRow(ri, bi, c, ci, setContact, removeContact))}
                </div>
              </div>
            ))}
          </div>
        )}

        <details className="designer-dock__details">
          <summary>Canonical JSON</summary>
          <pre className="designer__pre designer-dock__pre">{draftJson}</pre>
        </details>
      </div>
    );
  };

  const toolbarEl = (
    <header className={`designer-toolbar${studioChrome ? " designer-toolbar--studio-portal" : ""}`.trim()}>
        <div className="designer-toolbar__group">
          <label className="designer-toolbar__project">
            <span className="designer-toolbar__label">Project</span>
            <input
              className="designer__input designer-toolbar__project-input"
              value={(draft.meta && draft.meta.name) || ""}
              placeholder="Untitled"
              onChange={(e) => setDraft((d) => ({ ...d, meta: { ...(d.meta || {}), name: e.target.value } }))}
            />
          </label>
          <Button type="button" variant="ghost" onClick={startNewProject}>
            New
          </Button>
          <Button type="button" variant="ghost" onClick={syncFromLive}>
            Sync PLC
          </Button>
        </div>
        <div className="designer-toolbar__group">
          <Button type="button" variant="ghost" onClick={addRung}>
            + Rung
          </Button>
          {toolTarget?.mode === "ladder" && (
            <>
              <button
                type="button"
                className="designer__palette-chip designer__palette-chip--no"
                onClick={() => addContact(toolTarget.rungIndex, toolTarget.branch, bitContact(false))}
              >
                + NO
              </button>
              <button
                type="button"
                className="designer__palette-chip designer__palette-chip--nc"
                onClick={() => addContact(toolTarget.rungIndex, toolTarget.branch, bitContact(true))}
              >
                + NC
              </button>
              <button
                type="button"
                className="designer__palette-chip designer__palette-chip--cmp"
                onClick={() => addContact(toolTarget.rungIndex, toolTarget.branch, cmpContact())}
              >
                + Cmp
              </button>
            </>
          )}
          {toolTarget?.mode === "cu" && (
            <>
              <button type="button" className="designer__palette-chip designer__palette-chip--no" onClick={() => addCuContact(toolTarget.rungIndex, bitContact(false))}>
                + CU NO
              </button>
              <button type="button" className="designer__palette-chip designer__palette-chip--nc" onClick={() => addCuContact(toolTarget.rungIndex, bitContact(true))}>
                + CU NC
              </button>
              <button type="button" className="designer__palette-chip designer__palette-chip--cmp" onClick={() => addCuContact(toolTarget.rungIndex, cmpContact())}>
                + CU Cmp
              </button>
            </>
          )}
          {toolTarget?.mode === "r" && (
            <>
              <button type="button" className="designer__palette-chip designer__palette-chip--no" onClick={() => addRContact(toolTarget.rungIndex, bitContact(false))}>
                + R NO
              </button>
              <button type="button" className="designer__palette-chip designer__palette-chip--nc" onClick={() => addRContact(toolTarget.rungIndex, bitContact(true))}>
                + R NC
              </button>
            </>
          )}
        </div>
        <div className="designer-toolbar__group">
          <Button type="button" onClick={saveDraftToBrowser}>
            Save
          </Button>
          <Button type="button" variant="ghost" onClick={restoreDraftFromBrowser}>
            Restore
          </Button>
          <Button type="button" variant="ghost" onClick={clearBrowserDraft}>
            Clear draft
          </Button>
          <Button type="button" onClick={handleApply} disabled={!connected}>
            Apply to PLC
          </Button>
        </div>
        <div className="designer-toolbar__group">
          <label className="designer-toolbar__inline">
            <span className="designer-toolbar__label">Scan ms</span>
            <input
              type="number"
              min={20}
              max={2000}
              value={draft.scanMs}
              onChange={(e) => setDraft((d) => ({ ...d, scanMs: Number(e.target.value) }))}
              className="designer__input-num"
            />
          </label>
          <label className="designer-toolbar__inline">
            <span className="designer-toolbar__label">Filter</span>
            <input
              className="designer__input designer-toolbar__filter"
              value={rungFilter}
              onChange={(e) => setRungFilter(e.target.value)}
              placeholder="Rung id…"
            />
          </label>
        </div>
        <div className="designer-toolbar__group designer-toolbar__group--end">
          <Button type="button" variant="ghost" onClick={() => pushTestBench(false)} disabled={!onOpenTestBench || !(draft.rungs && draft.rungs.length)}>
            Test
          </Button>
          <Button type="button" variant="ghost" onClick={() => pushTestBench(true)} disabled={!connected || !onOpenTestBench || !(draft.rungs && draft.rungs.length)}>
            Apply &amp; test
          </Button>
          <label className="designer__file">
            <input ref={fileRef} type="file" accept=".json,.xml,.lad,text/json,application/xml,text/plain" onChange={handleImport} hidden />
            <Button type="button" variant="ghost" onClick={() => fileRef.current?.click()}>
              Import
            </Button>
          </label>
          <Button type="button" variant="ghost" onClick={() => handleExport("json")}>
            JSON
          </Button>
          <Button type="button" variant="ghost" onClick={() => handleExport("xml")}>
            XML
          </Button>
          <Button type="button" variant="ghost" onClick={() => handleExport("lad")}>
            .lad
          </Button>
        </div>
      </header>
  );

  const dockEl = (
    <aside className={`designer-dock${studioChrome ? " designer-dock--studio-portal" : ""}`.trim()} onClick={(e) => e.stopPropagation()}>
      {renderDock()}
    </aside>
  );

  return (
    <div className={`designer designer-studio${studioChrome ? " designer-studio--chrome" : ""}`.trim()}>
      {toolbarPortal ? createPortal(toolbarEl, toolbarPortal) : studioChrome ? null : toolbarEl}

      {importError && (
        <div className="designer__alert designer__alert--error designer-studio__alert" role="alert">
          <strong>Import failed.</strong> {importError}
        </div>
      )}
      {saveBanner && (
        <p className="designer__save-hint designer-studio__alert" role="status">
          {saveBanner}
        </p>
      )}

      <div className={`designer-studio__main${dockPortal ? " designer-studio__main--solo" : ""}`.trim()}>
        <div
          className={`designer-canvas${studioChrome ? " designer-canvas--studio" : ""}`.trim()}
          onClick={() => setSelection(null)}
          role="presentation"
          onWheel={(e) => {
            if (!studioChrome) return;
            e.preventDefault();
            const dz = -e.deltaY * 0.0015;
            setCanvasZoom((z) => Math.min(2.25, Math.max(0.35, z + dz)));
          }}
          onMouseDown={(e) => {
            if (!studioChrome) return;
            if (e.button === 1 || (e.button === 0 && spacePanRef.current)) {
              e.preventDefault();
              panDragRef.current = { sx: e.clientX, sy: e.clientY, ox: canvasPan.x, oy: canvasPan.y };
            }
          }}
          onMouseMove={(e) => {
            if (!studioChrome || !panDragRef.current) return;
            const { sx, sy, ox, oy } = panDragRef.current;
            setCanvasPan({ x: ox + e.clientX - sx, y: oy + e.clientY - sy });
          }}
          onMouseUp={() => {
            panDragRef.current = null;
          }}
          onMouseLeave={() => {
            panDragRef.current = null;
          }}
        >
          {studioChrome && (
            <div className="designer-canvas__zoom-bar" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="designer-canvas__zoom-btn" onClick={() => setCanvasZoom((z) => Math.min(2.25, z + 0.15))} title="Zoom in">
                +
              </button>
              <button type="button" className="designer-canvas__zoom-btn" onClick={() => setCanvasZoom((z) => Math.max(0.35, z - 0.15))} title="Zoom out">
                −
              </button>
              <button
                type="button"
                className="designer-canvas__zoom-btn designer-canvas__zoom-btn--text"
                onClick={() => {
                  setCanvasZoom(1);
                  setCanvasPan({ x: 0, y: 0 });
                }}
                title="Fit (Ctrl+Shift+F)"
              >
                Fit
              </button>
            </div>
          )}
          <div
            className={studioChrome ? "designer-canvas__viewport" : undefined}
            style={
              studioChrome
                ? { transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`, transformOrigin: "0 0" }
                : undefined
            }
          >
            {(!draft.rungs || draft.rungs.length === 0) && (
              <div className="designer-canvas__empty">
                <p className="designer-canvas__empty-title">Empty canvas</p>
                <p className="designer-canvas__empty-text">Add a rung from the toolbar or import a program.</p>
                <Button type="button" onClick={addRung}>
                  Add first rung
                </Button>
              </div>
            )}
            {filteredRungIndices.map((ri) => {
              const rung = draft.rungs[ri];
              const rungSelected = selection?.kind === "rung" && selection.rungIndex === ri;
              return (
                <div
                  key={rung.id + ri}
                  className={`designer-canvas__row${rungSelected ? " designer-canvas__row--selected" : ""}${
                    highlightAddress && rungUsesAddress(rung, highlightAddress) ? " designer-canvas__row--tag-hl" : ""
                  }`.trim()}
                  onClick={(e) => e.stopPropagation()}
                  role="group"
                  aria-label={`Rung ${rung.id}`}
                >
                  <button
                    type="button"
                    className={`designer-canvas__gutter${rungSelected ? " designer-canvas__gutter--selected" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelection({ kind: "rung", rungIndex: ri });
                    }}
                    title="Select rung"
                  >
                    <span className="designer-canvas__gutter-id">{rung.id}</span>
                  </button>
                  <div className="designer-canvas__diagram">
                    <LadderRungSvg
                      rung={rung}
                      state={ladderState}
                      width={960}
                      interactive
                      rungIndex={ri}
                      selected={selection}
                      onSelectElement={(detail) => {
                        setSelection({ rungIndex: ri, ...detail });
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!dockPortal && !suppressInlineDock && dockEl}
      </div>

      {dockPortal ? createPortal(dockEl, dockPortal) : null}

      {!studioChrome && (
        <p className="designer-studio__foot">
          Continuous canvas · select rungs on the left strip · edit elements in the properties panel. JSON / PLCopen / .lad are interchange
          subsets.
        </p>
      )}
    </div>
  );
}
