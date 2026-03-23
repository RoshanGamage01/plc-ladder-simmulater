import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button } from "./design-system/index.js";
import { usePlc } from "./hooks/usePlc.js";
import { LadderDesigner } from "./designer/LadderDesigner.jsx";
import { ProjectEmptyState } from "./onboarding/ProjectEmptyState.jsx";
import { StudioLeftPanel } from "./studio/StudioLeftPanel.jsx";
import { VisualIoPanel } from "./studio/VisualIoPanel.jsx";
import { SignalTrendChart } from "./studio/SignalTrendChart.jsx";
import { StudioVisualTest } from "./studio/StudioVisualTest.jsx";
import { TutorialOverlay } from "./studio/TutorialOverlay.jsx";
import "./App.css";
import "./studio/studio.css";

function scanPresetToMs(preset) {
  if (preset === "fast") return 20;
  if (preset === "normal") return 100;
  if (preset === "slow") return 500;
  if (preset === "debug") return 1000;
  return 100;
}

export default function App() {
  const {
    connected,
    reconnecting,
    state,
    program,
    scanMs,
    tickSeq,
    error,
    reconnect,
    setInput,
    resetOutputs,
    saveProgram,
    fetchSampleProgramText,
    fetchState,
  } = usePlc();

  const [theme, setTheme] = useState(() => localStorage.getItem("plc-studio-theme") || "dark");
  const [simMode, setSimMode] = useState("live");
  const [frozenState, setFrozenState] = useState(null);
  const stepArmedRef = useRef(false);
  const [programError, setProgramError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [designerKey, setDesignerKey] = useState(0);
  const [toolbarHost, setToolbarHost] = useState(null);
  const [dockHost, setDockHost] = useState(null);
  const [leftW, setLeftW] = useState(288);
  const [rightW, setRightW] = useState(300);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [ioExpanded, setIoExpanded] = useState(true);
  const [testOpen, setTestOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [highlightAddress, setHighlightAddress] = useState("");
  const [trendTags, setTrendTags] = useState(() => ["Q0"]);
  const [trendSamples, setTrendSamples] = useState({});

  const hasProgram = Boolean(program?.rungs?.length);

  useEffect(() => {
    localStorage.setItem("plc-studio-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (simMode !== "paused") return;
    if (!stepArmedRef.current) return;
    setFrozenState({ ...state });
    stepArmedRef.current = false;
  }, [tickSeq, simMode, state]);

  const effectiveState = useMemo(() => {
    if (simMode === "live") return state;
    if (frozenState != null) return frozenState;
    return state;
  }, [simMode, state, frozenState]);

  useEffect(() => {
    if (simMode !== "live") return;
    setTrendSamples((prev) => {
      const next = { ...prev };
      for (const tag of trendTags) {
        if (!tag) continue;
        const v = state[tag];
        const n = typeof v === "number" ? v : v ? 1 : 0;
        next[tag] = [...(next[tag] || []), n].slice(-100);
      }
      return next;
    });
  }, [tickSeq, simMode, state, trendTags]);

  const handleApplyProgram = async (body) => {
    setProgramError(null);
    try {
      setSaving(true);
      await saveProgram(body);
      if (!body.rungs?.length) setDesignerKey((k) => k + 1);
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleLoadElevatorSample = async () => {
    setProgramError(null);
    setSaving(true);
    try {
      const text = await fetchSampleProgramText("elevator_5stop.program.v1.json");
      const body = JSON.parse(text);
      await saveProgram(body);
      setDesignerKey((k) => k + 1);
      return true;
    } catch (e) {
      setProgramError(String(e.message || e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewProject = async (prog) => {
    setProgramError(null);
    try {
      setSaving(true);
      await saveProgram(prog);
      setDesignerKey((k) => k + 1);
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleSplashImport = async (prog, err) => {
    if (err) {
      setProgramError(err);
      return;
    }
    setProgramError(null);
    try {
      setSaving(true);
      await saveProgram(prog);
      setDesignerKey((k) => k + 1);
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleRun = () => {
    setFrozenState(null);
    setSimMode("live");
  };

  const handlePause = () => {
    setFrozenState({ ...state });
    setSimMode("paused");
    stepArmedRef.current = false;
  };

  const handleStep = () => {
    if (simMode !== "paused") setFrozenState({ ...state });
    setSimMode("paused");
    stepArmedRef.current = true;
  };

  const handleStop = async () => {
    setProgramError(null);
    try {
      const s = await resetOutputs();
      setFrozenState({ ...s });
      setSimMode("stopped");
      stepArmedRef.current = false;
    } catch (e) {
      setProgramError(String(e.message || e));
    }
  };

  const openTestElevator = async () => {
    const ok = await handleLoadElevatorSample();
    if (ok) setTestOpen(true);
  };

  const onResizeLeft = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftW;
    const onMove = (ev) => setLeftW(Math.max(200, Math.min(480, startW + ev.clientX - startX)));
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onResizeRight = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightW;
    const onMove = (ev) => setRightW(Math.max(220, Math.min(440, startW - (ev.clientX - startX))));
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const wsBadge = !connected ? (reconnecting ? "Reconnecting" : "Disconnected") : "Connected";
  const wsTone = connected ? "success" : reconnecting ? "warn" : "warn";

  const simBadge =
    simMode === "live" ? { label: "● LIVE", cls: "studio-top__badge--live" } : { label: "HOLD", cls: "studio-top__badge--hold" };
  if (simMode === "stopped") simBadge.label = "STOP";
  if (simMode === "stopped") simBadge.cls = "studio-top__badge--off";

  const trendAdd = (addr) => {
    if (!addr) return;
    setTrendTags((t) => {
      const next = t.filter((x) => x !== addr);
      const merged = [addr, ...next].slice(0, 4);
      return merged;
    });
  };

  return (
    <div className={`studio-shell`} data-studio-theme={theme}>
      <header className="studio-top">
        <div className="studio-top__brand">
          <span className="studio-top__logo" aria-hidden />
          <span>PLC Studio</span>
        </div>

        <div className="studio-top__sim">
          <button type="button" className={simMode === "live" ? "studio-top__sim--primary" : ""} onClick={handleRun} disabled={!connected}>
            ▶ Run
          </button>
          <button type="button" onClick={handlePause} disabled={!connected}>
            ⏸ Pause
          </button>
          <button type="button" onClick={handleStep} disabled={!connected}>
            ⏭ Step
          </button>
          <button type="button" onClick={handleStop} disabled={!connected}>
            ⏹ Stop + reset
          </button>
        </div>

        <div className="studio-top__scan">
          <span>Scan</span>
          <input
            type="range"
            min={20}
            max={2000}
            step={10}
            value={scanMs ?? 100}
            onChange={(e) => {
              const v = Number(e.target.value);
              window.dispatchEvent(new CustomEvent("plc-studio-set-scan-ms", { detail: { scanMs: v } }));
            }}
          />
          <span className="studio-top__badge studio-top__mono">{scanMs ?? 100} ms</span>
          <select
            className="studio-top__badge"
            aria-label="Scan preset"
            value=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              window.dispatchEvent(new CustomEvent("plc-studio-set-scan-ms", { detail: { scanMs: scanPresetToMs(v) } }));
              e.target.selectedIndex = 0;
            }}
          >
            <option value="">Presets…</option>
            <option value="fast">Fast 20 ms</option>
            <option value="normal">Normal 100 ms</option>
            <option value="slow">Slow 500 ms</option>
            <option value="debug">Debug 1000 ms</option>
          </select>
        </div>

        <div className="studio-top__meta">
          <span className={`studio-top__badge ${simBadge.cls}`.trim()}>{simBadge.label}</span>
          <Badge tone={wsTone === "success" ? "success" : "warn"}>{wsBadge}</Badge>
          {!connected && (
            <button type="button" className="studio-top__badge" onClick={reconnect}>
              Reconnect
            </button>
          )}
          <button type="button" className="studio-top__badge" onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}>
            Theme
          </button>
          <button type="button" className="studio-top__badge" onClick={() => setTestOpen(true)}>
            Tests
          </button>
          <button type="button" className="studio-top__badge" onClick={() => setLegendOpen((x) => !x)}>
            ?
          </button>
          <button type="button" className="studio-top__badge" onClick={() => setTutorialOpen(true)}>
            Help
          </button>
        </div>
      </header>

      <div ref={setToolbarHost} className="studio-toolbar-host" />

      {error && <div className="program-error studio-shell__banner">{error}</div>}
      {programError && <div className="program-error studio-shell__banner">{programError}</div>}

      <div className="studio-body">
        <div
          className={`studio-left-wrap${leftCollapsed ? " studio-left-wrap--collapsed" : ""}`.trim()}
          style={leftCollapsed ? undefined : { width: leftW }}
        >
          <button
            type="button"
            className="studio-collapse"
            title={leftCollapsed ? "Expand tags" : "Collapse tags"}
            onClick={() => setLeftCollapsed((c) => !c)}
          >
            {leftCollapsed ? "›" : "‹"}
          </button>
          {!leftCollapsed && (
            <>
              <StudioLeftPanel
                program={program}
                state={effectiveState}
                highlightAddress={highlightAddress}
                onHighlightAddress={setHighlightAddress}
                onTrendAdd={trendAdd}
              />
              <div className="studio-resize" onMouseDown={onResizeLeft} role="separator" aria-orientation="vertical" />
            </>
          )}
        </div>

        <main className={`studio-center${simMode === "live" ? " studio-center--live" : ""}`.trim()}>
          {!hasProgram && (
            <div className="studio-welcome-overlay">
              <ProjectEmptyState
                connected={connected}
                saving={saving}
                programError={programError}
                onCreateNew={handleCreateNewProject}
                onImported={handleSplashImport}
                onTryExample={handleLoadElevatorSample}
                onStartTutorial={() => {
                  setTutorialOpen(true);
                  setTutorialStep(0);
                }}
              />
            </div>
          )}

          {legendOpen && (
            <div className="studio-legend">
              <h4>Symbol legend</h4>
              <dl>
                <dt>XIC</dt>
                <dd>Normally open — passes power when the bit is true.</dd>
                <dt>XIO</dt>
                <dd>Normally closed — passes when the bit is false.</dd>
                <dt>TON</dt>
                <dd>On-delay timer; done bit energizes after preset time.</dd>
                <dt>CTU</dt>
                <dd>Count-up; preset compares accumulated pulses.</dd>
              </dl>
              <Button type="button" variant="ghost" onClick={() => setLegendOpen(false)}>
                Close
              </Button>
            </div>
          )}

          <div className="studio-center__designer">
            <LadderDesigner
              key={designerKey}
              program={program}
              state={state}
              visualState={effectiveState}
              connected={connected}
              onApplyProgram={handleApplyProgram}
              onSyncRequest={() => {}}
              onOpenTestBench={() => setTestOpen(true)}
              toolbarPortal={toolbarHost}
              dockPortal={!rightCollapsed ? dockHost : null}
              studioChrome
              highlightAddress={highlightAddress}
              suppressInlineDock={rightCollapsed}
            />
          </div>

          <VisualIoPanel
            program={program}
            state={effectiveState}
            connected={connected}
            setInput={setInput}
            expanded={ioExpanded}
            onToggle={() => setIoExpanded((e) => !e)}
          />
        </main>

        <div
          className={`studio-right-wrap${rightCollapsed ? " studio-right-wrap--collapsed" : ""}`.trim()}
          style={rightCollapsed ? { width: 40 } : { width: rightW }}
        >
          {!rightCollapsed && <div className="studio-resize" onMouseDown={onResizeRight} role="separator" aria-orientation="vertical" />}
          <aside className="studio-right">
            <div className="studio-right__head">
              <button
                type="button"
                className="studio-right__collapse"
                title={rightCollapsed ? "Expand properties" : "Collapse"}
                onClick={() => setRightCollapsed((c) => !c)}
              >
                {rightCollapsed ? "‹" : "›"}
              </button>
            </div>
            {!rightCollapsed && (
              <>
                <div className="studio-summary">
                  <p className="studio-summary__title">Program</p>
                  <p>
                    {(program?.meta?.name || "Untitled") + " · "}
                    {program?.rungs?.length ?? 0} rungs · scan {scanMs ?? "—"} ms
                  </p>
                  <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <Button type="button" onClick={handleRun} disabled={!connected}>
                      Run
                    </Button>
                    <Button type="button" variant="ghost" onClick={handlePause} disabled={!connected}>
                      Pause
                    </Button>
                  </div>
                </div>
                <div ref={setDockHost} className="studio-dock-host" />
                <SignalTrendChart tags={trendTags} samples={trendSamples} />
              </>
            )}
          </aside>
        </div>
      </div>

      <footer className="studio-bottom">
        <span>Simulation: {simMode === "live" ? "running" : simMode === "paused" ? "paused" : "stopped / reset"}</span>
        <span>Scan: {scanMs ?? "—"} ms</span>
        <span>Errors: {programError ? 1 : 0}</span>
        <span className="studio-bottom__log">Tip: Apply from the toolbar syncs draft → PLC engine.</span>
      </footer>

      <div className={`studio-test-drawer${testOpen ? " studio-test-drawer--open" : ""}`.trim()}>
        <div className="studio-test-drawer__head">
          <strong>Test scenarios</strong>
          <Button type="button" variant="ghost" onClick={() => setTestOpen(false)}>
            Close
          </Button>
        </div>
        <div className="studio-test-drawer__body">
          <StudioVisualTest
            connected={connected}
            scanMs={scanMs}
            setInput={setInput}
            fetchState={fetchState}
            hasProgram={hasProgram}
            onLoadElevatorSample={openTestElevator}
          />
        </div>
      </div>

      {tutorialOpen && (
        <TutorialOverlay
          step={tutorialStep}
          onNext={() => setTutorialStep((s) => s + 1)}
          onDismiss={() => {
            setTutorialOpen(false);
            setTutorialStep(0);
          }}
        />
      )}
    </div>
  );
}
