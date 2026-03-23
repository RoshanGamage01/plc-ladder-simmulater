import { useCallback, useMemo, useState } from "react";
import {
  Badge,
  Button,
  Panel,
  StatusLED,
  TextArea,
  ToggleSwitch,
} from "./design-system/index.js";
import { usePlc } from "./hooks/usePlc.js";
import { IecLadderList } from "./ladder/IecLadderList.jsx";
import { LadderDesigner } from "./designer/LadderDesigner.jsx";
import { TestEnvironment } from "./testenv/TestEnvironment.jsx";
import { ProjectEmptyState } from "./onboarding/ProjectEmptyState.jsx";
import { ELEVATOR_TEST_SCENARIO } from "./testenv/elevatorScenario.js";
import { sortAddresses } from "./utils/addrSort.js";
import "./App.css";

const TABS = [
  { id: "sim", label: "Simulator" },
  { id: "design", label: "Designer" },
  { id: "test", label: "Test" },
];

export default function App() {
  const {
    connected,
    state,
    program,
    scanMs,
    error,
    reconnect,
    setInput,
    resetOutputs,
    saveProgram,
    reloadProgram,
    fetchSampleProgramText,
    fetchState,
  } = usePlc();

  const [tab, setTab] = useState("sim");
  const [jsonText, setJsonText] = useState("");
  const [programError, setProgramError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testImportKey, setTestImportKey] = useState(0);
  const [testImportScenario, setTestImportScenario] = useState(null);
  const [designerKey, setDesignerKey] = useState(0);

  const hasProgram = Boolean(program?.rungs?.length);

  const openTestBenchFromDesigner = useCallback(
    async ({ scenarioText, draft, applyDraftFirst }) => {
      setProgramError(null);
      if (applyDraftFirst && draft) {
        try {
          setSaving(true);
          await saveProgram(draft);
          setJsonText("");
        } catch (e) {
          setProgramError(String(e.message || e));
          return;
        } finally {
          setSaving(false);
        }
      }
      setTestImportScenario(scenarioText);
      setTestImportKey((k) => k + 1);
      setTab("test");
    },
    [saveProgram],
  );

  const inputKeys = useMemo(() => sortAddresses(Object.keys(state), "I"), [state]);
  const outputKeys = useMemo(() => sortAddresses(Object.keys(state), "Q"), [state]);
  const memoryKeys = useMemo(() => sortAddresses(Object.keys(state), "M"), [state]);

  const programJson = useMemo(() => {
    if (!program) return "";
    return JSON.stringify(program, null, 2);
  }, [program]);

  const displayJson = jsonText || programJson;

  const handleEditFocus = () => {
    if (!jsonText && programJson) setJsonText(programJson);
  };

  const handleApplyProgram = async (body) => {
    setProgramError(null);
    const raw = typeof body === "string" ? body : JSON.stringify(body);
    try {
      const parsed = typeof body === "object" ? body : JSON.parse(raw);
      setSaving(true);
      await saveProgram(parsed);
      setJsonText("");
      if (!parsed.rungs?.length) setDesignerKey((k) => k + 1);
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleApplyJsonEditor = async () => {
    setProgramError(null);
    const raw = jsonText || programJson;
    try {
      const body = JSON.parse(raw);
      setSaving(true);
      await saveProgram(body);
      setJsonText("");
      if (!body.rungs?.length) setDesignerKey((k) => k + 1);
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleReload = async () => {
    setProgramError(null);
    try {
      await reloadProgram();
      setJsonText("");
    } catch (e) {
      setProgramError(String(e.message || e));
    }
  };

  const handleLoadElevatorSample = async () => {
    setProgramError(null);
    setSaving(true);
    try {
      const text = await fetchSampleProgramText("elevator_5stop.program.v1.json");
      const body = JSON.parse(text);
      await saveProgram(body);
      setJsonText("");
      setDesignerKey((k) => k + 1);
      return true;
    } catch (e) {
      setProgramError(String(e.message || e));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleLoadElevatorFromTestTab = async () => {
    const ok = await handleLoadElevatorSample();
    if (ok) {
      setTestImportScenario(ELEVATOR_TEST_SCENARIO);
      setTestImportKey((k) => k + 1);
    }
  };

  const handleCreateNewProject = async (prog) => {
    setProgramError(null);
    try {
      setSaving(true);
      await saveProgram(prog);
      setJsonText("");
      setDesignerKey((k) => k + 1);
      setTab("design");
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
      setJsonText("");
      setDesignerKey((k) => k + 1);
      setTab("design");
    } catch (e) {
      setProgramError(String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app">
      <header className="app__top">
        <div className="app__top-inner">
          <div className="app__brand">
            <h1>PLC Simulator</h1>
            <p>
              Empty-by-default workspace: create or import a ladder, simulate and test it here, then export standard
              interchange files for your PLC toolchain.
            </p>
          </div>
          <div className="app__actions">
            <Badge tone={connected ? "success" : "warn"}>{connected ? "Live" : "Offline"}</Badge>
            {scanMs != null && <Badge tone="neutral">{scanMs} ms scan</Badge>}
            {!connected && (
              <Button type="button" variant="ghost" onClick={reconnect}>
                Reconnect
              </Button>
            )}
          </div>
        </div>
        <nav className="app__tabs" aria-label="Main">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`app__tab ${tab === t.id ? "app__tab--active" : ""}`.trim()}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="app__main">
        {error && <p className="program-error">{error}</p>}

        {tab === "sim" && !hasProgram && (
          <ProjectEmptyState
            connected={connected}
            saving={saving}
            programError={programError}
            onCreateNew={handleCreateNewProject}
            onImported={handleSplashImport}
            onTryExample={handleLoadElevatorSample}
          />
        )}

        {tab === "sim" && hasProgram && (
          <div className="app__grid">
            <div className="app__col">
              <Panel
                title="Process image"
                subtitle="Bits appear as you use addresses in logic. Force inputs here; outputs and memory follow the scan."
                className="app__panel-io"
              >
                <div className="io-grid">
                  <div className="io-block">
                    <h3>Inputs</h3>
                    <div className="io-list">
                      {inputKeys.length === 0 && <p className="app__io-empty">No I addresses in the program yet.</p>}
                      {inputKeys.map((addr) => (
                        <ToggleSwitch
                          key={addr}
                          label={addr}
                          checked={Boolean(state[addr])}
                          onChange={(v) => setInput(addr, v)}
                          disabled={!connected}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="io-block">
                    <h3>Outputs</h3>
                    <div className="io-list">
                      {outputKeys.length === 0 && <p className="app__io-empty">No Q addresses yet.</p>}
                      {outputKeys.map((addr) => (
                        <StatusLED key={addr} label={addr} active={Boolean(state[addr])} color="output" />
                      ))}
                    </div>
                  </div>
                  <div className="io-block">
                    <h3>Memory</h3>
                    <div className="io-list">
                      {memoryKeys.length === 0 && <p className="app__io-empty">No M addresses yet.</p>}
                      {memoryKeys.map((addr) => (
                        <StatusLED key={addr} label={addr} active={Boolean(state[addr])} color="input" />
                      ))}
                    </div>
                  </div>
                  <div className="io-block">
                    <h3>Actions</h3>
                    <div className="io-list">
                      <Button type="button" variant="ghost" onClick={resetOutputs} disabled={!connected}>
                        Reset Q / M
                      </Button>
                    </div>
                  </div>
                </div>
              </Panel>

              <Panel
                title="Ladder (IEC symbols)"
                subtitle="OR branches · series contacts · OUT / SET / RESET · live conductor highlight"
              >
                <IecLadderList program={program} state={state} />
                <p className="scan-hint">
                  Export from the Designer when you are ready to hand off logic. Re-validate in your vendor PLC IDE before
                  commissioning.
                </p>
              </Panel>
            </div>

            <div className="app__col">
              <Panel
                title="Program (JSON)"
                subtitle="Advanced edit — prefer Designer for structure"
                headerRight={
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <Button type="button" variant="ghost" onClick={handleLoadElevatorSample} disabled={!connected || saving}>
                      Replace with elevator example
                    </Button>
                    <Button type="button" variant="ghost" onClick={handleReload} disabled={!connected}>
                      Reload
                    </Button>
                    <Button type="button" onClick={handleApplyJsonEditor} disabled={!connected || saving}>
                      {saving ? "Applying…" : "Apply"}
                    </Button>
                  </div>
                }
              >
                <TextArea
                  label="Ladder program"
                  hint="Addresses: I0 or I0_0. coilType: out | set | reset."
                  value={displayJson}
                  onChange={(e) => setJsonText(e.target.value)}
                  onFocus={handleEditFocus}
                />
                {programError && <div className="program-error">{programError}</div>}
              </Panel>
            </div>
          </div>
        )}

        {tab === "design" && (
          <Panel
            className="ds-panel--designer"
            title="Ladder designer"
            subtitle="Canvas · toolbar · properties dock (IEC-oriented interchange)"
          >
            <LadderDesigner
              key={designerKey}
              program={program}
              state={state}
              connected={connected}
              onApplyProgram={handleApplyProgram}
              onSyncRequest={() => setJsonText("")}
              onOpenTestBench={openTestBenchFromDesigner}
            />
          </Panel>
        )}

        {tab === "test" && (
          <TestEnvironment
            key={testImportKey}
            connected={connected}
            scanMs={scanMs}
            setInput={setInput}
            fetchState={fetchState}
            onLoadElevatorSample={handleLoadElevatorFromTestTab}
            initialScenarioText={testImportScenario}
            hasProgram={hasProgram}
          />
        )}
      </main>
    </div>
  );
}
