import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createPlcEngine, normalizeAddress } from "../src/plcEngine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "../..");
const elevatorPath = join(root, "samples/elevator_5stop.program.v1.json");

describe("normalizeAddress", () => {
  it("maps IEC dot form to underscore", () => {
    assert.strictEqual(normalizeAddress("I0.0"), "I0_0");
    assert.strictEqual(normalizeAddress("Q1.4"), "Q1_4");
  });
  it("accepts legacy short form", () => {
    assert.strictEqual(normalizeAddress("I3"), "I3");
  });
});

describe("elevator sample program", () => {
  const raw = readFileSync(elevatorPath, "utf8");
  const program = JSON.parse(raw);

  it("loads and validates via engine", () => {
    const plc = createPlcEngine();
    plc.setProgram(program);
    assert.strictEqual(plc.getProgram().schemaVersion, 1);
  });

  it("latches E-stop when I0_0 drops and clears on reset", () => {
    const plc = createPlcEngine();
    plc.setProgram(program);
    plc.setInput("I0_0", true);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, false);
    plc.setInput("I0_0", false);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, true);
    assert.strictEqual(plc.getState().Q0_3, true);
    plc.setInput("I0_0", true);
    plc.setInput("I3_0", false);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, true);
    plc.setInput("I3_0", true);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, false);
    // RUNG_002 may still see pre-reset M in the same scan; one more scan syncs lamp.
    plc.scan();
    assert.strictEqual(plc.getState().Q0_3, false);
  });

  it("mirrors floor sensors to indicator outputs", () => {
    const plc = createPlcEngine();
    plc.setProgram(program);
    plc.setInput("I0_0", true);
    plc.setInput("I0_3", true);
    plc.scan();
    const s = plc.getState();
    assert.strictEqual(s.Q1_2, true);
    assert.strictEqual(s.M3_5, true);
  });
});

describe("default (empty) program", () => {
  it("starts with no rungs and empty process image", () => {
    const plc = createPlcEngine();
    const p = plc.getProgram();
    assert.strictEqual(p.rungs.length, 0);
    assert.deepStrictEqual(plc.getState(), {});
  });

  it("runs explicit legacy ladder after setProgram", () => {
    const plc = createPlcEngine();
    plc.setProgram({
      schemaVersion: 1,
      scanMs: 100,
      rungs: [
        {
          id: "R1",
          output: "Q0",
          branches: [
            {
              contacts: [
                { address: "I0", nc: false },
                { address: "I1", nc: true },
              ],
            },
          ],
        },
      ],
    });
    plc.setInput("I0", true);
    plc.setInput("I1", false);
    plc.scan();
    assert.strictEqual(plc.getState().Q0, true);
  });
});

describe("compare contacts and words", () => {
  it("EQ on MW drives output after MOVE sets the word", () => {
    const plc = createPlcEngine();
    plc.setProgram({
      schemaVersion: 1,
      scanMs: 100,
      rungs: [
        { id: "R1", coilType: "move", dest: "MW10", srcConst: 3 },
        { id: "R2", output: "Q0", contacts: [{ op: "EQ", a: "MW10", bConst: 3 }] },
      ],
    });
    plc.scan();
    assert.strictEqual(plc.getState().MW10, 3);
    assert.strictEqual(plc.getState().Q0, true);
    plc.setProgram({
      schemaVersion: 1,
      scanMs: 100,
      rungs: [
        { id: "R1", coilType: "move", dest: "MW10", srcConst: 1 },
        { id: "R2", output: "Q0", contacts: [{ op: "EQ", a: "MW10", bConst: 3 }] },
      ],
    });
    plc.scan();
    assert.strictEqual(plc.getState().Q0, false);
  });
});

describe("TON", () => {
  it("delays done bit by preset ms", () => {
    const plc = createPlcEngine();
    plc.setProgram({
      schemaVersion: 1,
      scanMs: 100,
      rungs: [
        {
          id: "R1",
          coilType: "ton",
          timerId: "T1",
          preset: 250,
          output: "M0_0",
          contacts: [{ address: "I0", nc: false }],
        },
      ],
    });
    plc.setInput("I0", true);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, false);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, false);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, true);
    plc.setInput("I0", false);
    plc.scan();
    assert.strictEqual(plc.getState().M0_0, false);
  });
});
