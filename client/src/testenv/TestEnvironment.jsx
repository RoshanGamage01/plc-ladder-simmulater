import { useCallback, useState } from "react";
import { Badge, Button, Panel, TextArea } from "../design-system/index.js";
import "./testenv.css";

const DEFAULT_SCENARIO = `{
  "name": "My test scenario",
  "description": "Apply your ladder to the PLC first. Each step: set inputs, wait afterScans × scan time, then check expect{}.",
  "steps": [
    {
      "label": "Example — replace with your I/O",
      "set": { "I0": true },
      "afterScans": 3,
      "expect": { "Q0": true }
    }
  ]
}
`;

function bitLabel(v) {
  return v ? "ON (true)" : "OFF (false)";
}

export function TestEnvironment({
  connected,
  scanMs,
  setInput,
  fetchState,
  onLoadElevatorSample,
  initialScenarioText,
  hasProgram,
}) {
  const [text, setText] = useState(() =>
    initialScenarioText != null && initialScenarioText !== "" ? initialScenarioText : DEFAULT_SCENARIO,
  );
  const [log, setLog] = useState([]);
  const [running, setRunning] = useState(false);
  const [parseError, setParseError] = useState(null);
  const [runSummary, setRunSummary] = useState(null);
  const [stepOutcomes, setStepOutcomes] = useState([]);

  const appendLog = useCallback((line) => {
    setLog((l) => [...l, line]);
  }, []);

  const run = async () => {
    setLog([]);
    setParseError(null);
    setRunSummary(null);
    setStepOutcomes([]);
    let scenario;
    try {
      scenario = JSON.parse(text);
    } catch (e) {
      setParseError(`Invalid JSON: ${e.message}. Check commas and quotes.`);
      return;
    }
    if (!scenario.steps?.length) {
      setParseError('Add at least one object inside "steps". Each step can use "label", "set", "afterScans", and "expect".');
      return;
    }
    setRunning(true);
    const outcomes = [];
    try {
      for (let i = 0; i < scenario.steps.length; i++) {
        const step = scenario.steps[i];
        const stepLabel = step.label || `Step ${i + 1}`;
        appendLog(`── Step ${i + 1} / ${scenario.steps.length}: ${stepLabel} ──`);
        const sets = step.set || {};
        for (const [addr, val] of Object.entries(sets)) {
          await setInput(addr, Boolean(val));
          appendLog(`   Set ${addr} → ${bitLabel(Boolean(val))}`);
        }
        const n = Math.max(1, Number(step.afterScans) || 2);
        const delay = n * (Number(scanMs) || 100) + 80;
        appendLog(`   Wait ~${Math.round(delay)} ms (${n} scans @ ${scanMs} ms)`);
        await new Promise((r) => setTimeout(r, delay));
        const state = await fetchState();
        const expect = step.expect || {};
        const checks = [];
        let stepOk = true;
        for (const [addr, want] of Object.entries(expect)) {
          const got = Boolean(state[addr]);
          const ok = got === Boolean(want);
          checks.push({ address: addr, expected: Boolean(want), actual: got, ok });
          appendLog(`   Check ${addr}: wanted ${bitLabel(Boolean(want))}, PLC has ${bitLabel(got)} → ${ok ? "OK" : "FAIL"}`);
          if (!ok) stepOk = false;
        }
        if (Object.keys(expect).length === 0) {
          appendLog("   (no expect{} checks — step always passes)");
        }
        outcomes.push({ index: i, label: stepLabel, passed: stepOk, checks });
        setStepOutcomes([...outcomes]);
        if (!stepOk) {
          const failed = checks.find((c) => !c.ok);
          setRunSummary({
            ok: false,
            title: "Test failed",
            stepIndex: i,
            stepLabel,
            totalSteps: scenario.steps.length,
            mismatch: failed
              ? {
                  address: failed.address,
                  expected: failed.expected,
                  actual: failed.actual,
                }
              : null,
            hint:
              "Tip: increase afterScans for this step, or remember outputs can lag one scan after a reset/latch rung.",
          });
          appendLog("");
          appendLog("Stopped on first failure.");
          setRunning(false);
          return;
        }
      }
      setRunSummary({
        ok: true,
        title: "All tests passed",
        totalSteps: scenario.steps.length,
      });
      appendLog("");
      appendLog("Done — every step passed.");
    } catch (e) {
      setParseError(null);
      setRunSummary({
        ok: false,
        title: "Run error",
        detail: String(e.message || e),
      });
      appendLog(`Error: ${e.message || e}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="testenv">
      <Panel
        title="Test bench"
        subtitle="Run scripted checks against the live PLC. Optional: load the elevator sample for a ready-made program + scenario."
        headerRight={
          <div className="testenv__header-actions">
            <Button type="button" variant="ghost" onClick={onLoadElevatorSample} disabled={!connected || running}>
              Load elevator example
            </Button>
            <Button type="button" onClick={run} disabled={!connected || running || !hasProgram}>
              {running ? "Running…" : "Run all steps"}
            </Button>
          </div>
        }
      >
        {!hasProgram && (
          <div className="testenv__warn" role="status">
            <strong>No program on the PLC.</strong> Create or import a project on the Simulator tab, apply it from the Designer,
            then return here—or load the elevator example (program + typical tests).
          </div>
        )}
        {(parseError || runSummary?.detail) && (
          <div className="testenv__alert testenv__alert--error" role="alert">
            {parseError || runSummary?.detail}
          </div>
        )}

        {runSummary && !runSummary.detail && (
          <div
            className={`testenv__banner ${runSummary.ok ? "testenv__banner--ok" : "testenv__banner--fail"}`.trim()}
            role="status"
          >
            <div className="testenv__banner-main">
              <Badge tone={runSummary.ok ? "success" : "warn"}>{runSummary.ok ? "PASS" : "FAIL"}</Badge>
              <strong>{runSummary.title}</strong>
              {runSummary.totalSteps != null && (
                <span className="testenv__banner-meta">
                  {runSummary.ok ? `${runSummary.totalSteps} steps` : `Stopped at step ${(runSummary.stepIndex ?? 0) + 1} of ${runSummary.totalSteps}`}
                </span>
              )}
            </div>
            {!runSummary.ok && runSummary.mismatch && (
              <div className="testenv__pinpoint">
                <p className="testenv__pinpoint-title">Where it broke</p>
                <p>
                  <span className="testenv__mono">{runSummary.mismatch.address}</span> was{" "}
                  <strong>{bitLabel(runSummary.mismatch.actual)}</strong> in the PLC, but this step expected{" "}
                  <strong>{bitLabel(runSummary.mismatch.expected)}</strong>.
                </p>
                <p className="testenv__pinpoint-step">
                  Step: <strong>{runSummary.stepLabel}</strong>
                </p>
                {runSummary.hint && <p className="testenv__hint">{runSummary.hint}</p>}
              </div>
            )}
          </div>
        )}

        {stepOutcomes.length > 0 && (
          <div className="testenv__steps">
            <h4 className="testenv__steps-title">Step results</h4>
            <ul className="testenv__step-list">
              {stepOutcomes.map((o) => (
                <li key={o.index} className={`testenv__step-row ${o.passed ? "testenv__step-row--ok" : "testenv__step-row--bad"}`.trim()}>
                  <span className="testenv__step-ico" aria-hidden>
                    {o.passed ? "✓" : "✗"}
                  </span>
                  <span className="testenv__step-num">{o.index + 1}</span>
                  <span className="testenv__step-label">{o.label}</span>
                  {o.checks?.length > 0 && (
                    <span className="testenv__step-checks">
                      {o.checks.map((c) => (
                        <span key={c.address} className={`testenv__chip ${c.ok ? "testenv__chip--ok" : "testenv__chip--bad"}`.trim()}>
                          {c.address}
                        </span>
                      ))}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <TextArea
          label="Scenario (JSON)"
          hint='steps: [{ label, set: { "I0_0": true }, afterScans: 3, expect: { "Q0": true } }]'
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="testenv__textarea"
        />

        <div className="testenv__log">
          <h4>Detail log</h4>
          <pre>{log.length ? log.join("\n") : "Run a scenario to see a line-by-line trace."}</pre>
        </div>
      </Panel>
    </div>
  );
}
