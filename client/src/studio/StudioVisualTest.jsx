import { useCallback, useState } from "react";
import { Badge, Button } from "../design-system/index.js";

function bitLabel(v) {
  return v ? "ON" : "OFF";
}

function scenarioToJson(sc) {
  return {
    name: sc.name,
    description: sc.description || "",
    steps: sc.steps.map((st) => {
      if (st.type === "set") return { label: st.label || `Set ${st.addr}`, set: { [st.addr]: st.value }, afterScans: 1, expect: {} };
      if (st.type === "wait")
        return { label: st.label || `Wait ${st.scans} scans`, set: {}, afterScans: Math.max(1, Number(st.scans) || 2), expect: {} };
      if (st.type === "expect")
        return {
          label: st.label || `Expect ${st.addr}`,
          set: {},
          afterScans: Math.max(1, Number(st.afterScans) || 4),
          expect: { [st.addr]: st.value },
        };
      return { label: "?", set: {}, afterScans: 2, expect: {} };
    }),
  };
}

const COLORS = ["#4a9eff", "#00e676", "#ffab00", "#e040fb", "#ef5350"];

export function StudioVisualTest({
  connected,
  scanMs,
  setInput,
  fetchState,
  hasProgram,
  onLoadElevatorSample,
}) {
  const [scenarios, setScenarios] = useState([
    {
      id: "s1",
      name: "My first check",
      color: COLORS[0],
      description: "",
      steps: [
        { id: "x1", type: "set", addr: "I0", value: false, label: "Clear I0" },
        { id: "x2", type: "wait", scans: 3, label: "Wait" },
        { id: "x3", type: "set", addr: "I0", value: true, label: "I0 on" },
        { id: "x4", type: "expect", addr: "Q0", value: true, afterScans: 4, label: "Expect Q0" },
      ],
    },
  ]);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState([]);
  const [summaries, setSummaries] = useState({});

  const appendLog = useCallback((line) => setLog((l) => [...l, line]), []);

  const runOne = async (sc) => {
    const scenario = scenarioToJson(sc);
    const outcomes = [];
    for (let i = 0; i < scenario.steps.length; i++) {
      const step = scenario.steps[i];
      const stepLabel = step.label || `Step ${i + 1}`;
      appendLog(`── ${sc.name} · ${stepLabel} ──`);
      const sets = step.set || {};
      for (const [addr, val] of Object.entries(sets)) {
        await setInput(addr, Boolean(val));
        appendLog(`   Set ${addr} → ${bitLabel(Boolean(val))}`);
      }
      const n = Math.max(1, Number(step.afterScans) || 2);
      const delay = n * (Number(scanMs) || 100) + 80;
      await new Promise((r) => setTimeout(r, delay));
      const st = await fetchState();
      const expect = step.expect || {};
      let stepOk = true;
      for (const [addr, want] of Object.entries(expect)) {
        const got = Boolean(st[addr]);
        const ok = got === Boolean(want);
        appendLog(`   ${addr}: want ${bitLabel(Boolean(want))}, got ${bitLabel(got)} → ${ok ? "OK" : "FAIL"}`);
        if (!ok) stepOk = false;
      }
      outcomes.push({ index: i, passed: stepOk, label: stepLabel });
      if (!stepOk) {
        return { ok: false, outcomes, failStep: i };
      }
    }
    return { ok: true, outcomes };
  };

  const runScenario = async (sc) => {
    if (!connected || !hasProgram) return;
    setRunning(true);
    setLog([]);
    try {
      const r = await runOne(sc);
      setSummaries((m) => ({ ...m, [sc.id]: r }));
    } catch (e) {
      appendLog(String(e.message || e));
      setSummaries((m) => ({ ...m, [sc.id]: { ok: false, error: String(e.message || e) } }));
    } finally {
      setRunning(false);
    }
  };

  const runAll = async () => {
    if (!connected || !hasProgram) return;
    setRunning(true);
    setLog([]);
    const next = {};
    try {
      for (const sc of scenarios) {
        appendLog(`▶ Scenario: ${sc.name}`);
        const r = await runOne(sc);
        next[sc.id] = r;
        if (!r.ok) break;
      }
      setSummaries(next);
    } catch (e) {
      appendLog(String(e.message || e));
    } finally {
      setRunning(false);
    }
  };

  const addScenario = () => {
    setScenarios((list) => [
      ...list,
      {
        id: `s${Date.now()}`,
        name: `Scenario ${list.length + 1}`,
        color: COLORS[list.length % COLORS.length],
        description: "",
        steps: [{ id: `t${Date.now()}`, type: "set", addr: "I0", value: true, label: "Set I0" }],
      },
    ]);
  };

  const addStepOfType = (scId, type) => {
    const id = `t${Date.now()}`;
    setScenarios((list) =>
      list.map((sc) => {
        if (sc.id !== scId) return sc;
        if (type === "set") return { ...sc, steps: [...sc.steps, { id, type: "set", addr: "I0", value: true, label: "" }] };
        if (type === "wait") return { ...sc, steps: [...sc.steps, { id, type: "wait", scans: 3, label: "" }] };
        if (type === "expect")
          return { ...sc, steps: [...sc.steps, { id, type: "expect", addr: "Q0", value: true, afterScans: 4, label: "" }] };
        return sc;
      }),
    );
  };

  return (
    <div className="sv-test">
      <div className="sv-test__head">
        <h3 className="sv-test__title">Visual test bench</h3>
        <div className="sv-test__actions">
          <Button type="button" variant="ghost" onClick={onLoadElevatorSample} disabled={!connected || running}>
            Load elevator + scenario
          </Button>
          <Button type="button" variant="ghost" onClick={addScenario} disabled={running}>
            New scenario
          </Button>
          <Button type="button" onClick={runAll} disabled={!connected || running || !hasProgram}>
            Run all
          </Button>
        </div>
      </div>
      {!hasProgram && <p className="sv-test__warn">Apply a program to the PLC before running tests.</p>}
      <div className="sv-test__cards">
        {scenarios.map((sc) => {
          const sum = summaries[sc.id];
          return (
            <article key={sc.id} className="sv-card" style={{ borderColor: sc.color }}>
              <header className="sv-card__head">
                <input
                  className="sv-card__name"
                  value={sc.name}
                  onChange={(e) =>
                    setScenarios((list) => list.map((x) => (x.id === sc.id ? { ...x, name: e.target.value } : x)))
                  }
                />
                {sum != null && (
                  <Badge tone={sum.ok ? "success" : "warn"}>{sum.ok ? "PASS" : "FAIL"}</Badge>
                )}
                <Button type="button" onClick={() => runScenario(sc)} disabled={!connected || running || !hasProgram}>
                  Run
                </Button>
              </header>
              <ul className="sv-steps">
                {sc.steps.map((st, idx) => (
                  <li
                    key={st.id}
                    className={`sv-step sv-step--${st.type}${sum && !sum.ok && sum.failStep === idx ? " sv-step--bad" : ""}`.trim()}
                  >
                    {st.type === "set" && (
                      <>
                        <span className="sv-step__kind">Set input</span>
                        <input
                          className="sv-step__addr"
                          value={st.addr}
                          onChange={(e) =>
                            setScenarios((list) =>
                              list.map((x) =>
                                x.id !== sc.id
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((y) => (y.id === st.id ? { ...y, addr: e.target.value } : y)),
                                    },
                              ),
                            )
                          }
                        />
                        <label className="sv-step__toggle">
                          <input
                            type="checkbox"
                            checked={Boolean(st.value)}
                            onChange={(e) =>
                              setScenarios((list) =>
                                list.map((x) =>
                                  x.id !== sc.id
                                    ? x
                                    : {
                                        ...x,
                                        steps: x.steps.map((y) => (y.id === st.id ? { ...y, value: e.target.checked } : y)),
                                      },
                                ),
                              )
                            }
                          />
                          {bitLabel(st.value)}
                        </label>
                      </>
                    )}
                    {st.type === "wait" && (
                      <>
                        <span className="sv-step__kind">Wait</span>
                        <input
                          type="number"
                          min={1}
                          className="sv-step__num"
                          value={st.scans}
                          onChange={(e) =>
                            setScenarios((list) =>
                              list.map((x) =>
                                x.id !== sc.id
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((y) =>
                                        y.id === st.id ? { ...y, scans: Number(e.target.value) } : y,
                                      ),
                                    },
                              ),
                            )
                          }
                        />
                        <span className="sv-step__unit">scans</span>
                      </>
                    )}
                    {st.type === "expect" && (
                      <>
                        <span className="sv-step__kind">Expect</span>
                        <input
                          className="sv-step__addr"
                          value={st.addr}
                          onChange={(e) =>
                            setScenarios((list) =>
                              list.map((x) =>
                                x.id !== sc.id
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((y) => (y.id === st.id ? { ...y, addr: e.target.value } : y)),
                                    },
                              ),
                            )
                          }
                        />
                        <label className="sv-step__toggle">
                          <input
                            type="checkbox"
                            checked={Boolean(st.value)}
                            onChange={(e) =>
                              setScenarios((list) =>
                                list.map((x) =>
                                  x.id !== sc.id
                                    ? x
                                    : {
                                        ...x,
                                        steps: x.steps.map((y) => (y.id === st.id ? { ...y, value: e.target.checked } : y)),
                                      },
                                ),
                              )
                            }
                          />
                          {bitLabel(st.value)}
                        </label>
                        <span className="sv-step__kind">after</span>
                        <input
                          type="number"
                          min={1}
                          className="sv-step__num"
                          value={st.afterScans ?? 4}
                          onChange={(e) =>
                            setScenarios((list) =>
                              list.map((x) =>
                                x.id !== sc.id
                                  ? x
                                  : {
                                      ...x,
                                      steps: x.steps.map((y) =>
                                        y.id === st.id ? { ...y, afterScans: Number(e.target.value) } : y,
                                      ),
                                    },
                              ),
                            )
                          }
                        />
                        <span className="sv-step__unit">scans</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <div className="sv-card__add">
                <span className="sv-card__add-lbl">Add:</span>
                <Button type="button" variant="ghost" onClick={() => addStepOfType(sc.id, "set")} disabled={running}>
                  Set input
                </Button>
                <Button type="button" variant="ghost" onClick={() => addStepOfType(sc.id, "wait")} disabled={running}>
                  Wait
                </Button>
                <Button type="button" variant="ghost" onClick={() => addStepOfType(sc.id, "expect")} disabled={running}>
                  Expect
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="sv-test__log">
        <h4>Log</h4>
        <pre>{log.length ? log.join("\n") : "Run a scenario to see steps here."}</pre>
      </div>
    </div>
  );
}
