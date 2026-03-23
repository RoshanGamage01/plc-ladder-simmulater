/** Collect I / Q / M / MW addresses referenced in a program (for test templates). */
export function collectAddressesFromProgram(program) {
  const I = new Set();
  const Q = new Set();
  const M = new Set();
  const W = new Set();
  const add = (a) => {
    if (!a || typeof a !== "string") return;
    const u = a.trim().toUpperCase();
    if (u.startsWith("MW") && /^MW\d+$/.test(u)) W.add(u);
    else if (a.startsWith("I")) I.add(a);
    else if (a.startsWith("Q")) Q.add(a);
    else if (a.startsWith("M")) M.add(a);
  };
  const walk = (contacts) => {
    contacts?.forEach((c) => {
      if (c?.op != null && String(c.op).trim() !== "") {
        add(c.a);
        add(c.left);
        add(c.b);
        add(c.right);
        return;
      }
      add(c.address);
    });
  };
  for (const r of program?.rungs || []) {
    const ct = r.coilType || "out";
    if (ct === "ton" || ct === "ctu" || ct === "out" || ct === "set" || ct === "reset") add(r.output);
    if (ct === "math" || ct === "move") {
      add(r.dest);
      add(r.inA);
      add(r.inB);
      add(r.src);
    }
    walk(r.contacts);
    r.branches?.forEach((b) => walk(b.contacts));
    r.cuBranches?.forEach((b) => walk(b.contacts));
    r.rBranches?.forEach((b) => walk(b.contacts));
  }
  return {
    inputs: [...I].sort(),
    outputs: [...Q].sort(),
    memory: [...M].sort(),
    words: [...W].sort(),
  };
}

/**
 * Starter scenario for "test my diagram" — user edits expect[] per step.
 * First step clears listed inputs; second toggles first input — expectations left empty to avoid false fails.
 */
export function buildDiagramTestTemplate(program, projectName = "Ladder") {
  const { inputs, outputs, memory, words } = collectAddressesFromProgram(program);
  const lines = [];
  if (inputs.length) lines.push(`Inputs in diagram: ${inputs.join(", ")}`);
  if (outputs.length) lines.push(`Outputs: ${outputs.join(", ")}`);
  if (memory.length) lines.push(`Memory: ${memory.join(", ")}`);
  if (words.length) lines.push(`Words: ${words.join(", ")}`);

  const clearSet = {};
  inputs.slice(0, 12).forEach((a) => {
    clearSet[a] = false;
  });

  const firstIn = inputs[0];
  const steps = [
    {
      label: "Reset inputs (all listed addresses to false)",
      set: clearSet,
      afterScans: 3,
      expect: {},
    },
  ];
  if (firstIn) {
    steps.push({
      label: `Turn ${firstIn} ON — add expect{} checks below (e.g. output bits)`,
      set: { [firstIn]: true },
      afterScans: 4,
      expect: {},
    });
  }

  return {
    name: `Diagram test: ${projectName}`,
    description: lines.join(" · ") || "Add addresses in the ladder, then add expect bits per step.",
    steps,
  };
}
