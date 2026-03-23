/**
 * Canonical interchange: JSON with wrapper.
 * Exports: .json (canonical), .xml (PLCopen-inspired LD subset), .lad (ASCII LD).
 */

export const FORMAT_ID = "plc-simulator-program-v1";
export const FORMAT_VERSION = 1;

export function wrapCanonicalProgram(program) {
  return {
    format: FORMAT_ID,
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    program: stripVolatile(program),
  };
}

function stripVolatile(p) {
  if (!p || typeof p !== "object") return p;
  const { schemaVersion, scanMs, meta, rungs } = p;
  return {
    schemaVersion: schemaVersion ?? 1,
    scanMs,
    meta: meta && typeof meta === "object" ? { ...meta } : undefined,
    rungs: Array.isArray(rungs) ? rungs.map((r) => ({ ...r })) : [],
  };
}

/** Unwrap import: accepts raw program or canonical wrapper. */
export function unwrapImportedProgram(data) {
  if (!data || typeof data !== "object") throw new Error("Invalid JSON");
  if (data.format === FORMAT_ID && data.program) return data.program;
  if (Array.isArray(data.rungs)) {
    return {
      schemaVersion: data.schemaVersion ?? 1,
      scanMs: data.scanMs ?? 100,
      meta: data.meta,
      rungs: data.rungs,
    };
  }
  throw new Error("Unrecognized JSON program shape (need rungs array)");
}

export function parseImportedText(text, filename = "") {
  const t = text.trim();
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json") || t.startsWith("{")) {
    return unwrapImportedProgram(JSON.parse(t));
  }
  if (lower.endsWith(".xml") || t.startsWith("<")) {
    return parsePlcopenLdXml(t);
  }
  if (lower.endsWith(".lad") || t.includes("RUNG_")) {
    return parseLadSubset(t);
  }
  try {
    return unwrapImportedProgram(JSON.parse(t));
  } catch {
    return parseLadSubset(t);
  }
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** PLCopen-inspired XML (subset). Not a full TC6 instance; valid XML for interchange. */
export function exportPlcopenLdXml(program) {
  const p = stripVolatile(program);
  const rungsXml = (p.rungs || [])
    .map((r, i) => {
      const branches = r.branches?.length ? r.branches : [{ contacts: r.contacts || [] }];
      const brXml = branches
        .map((b, j) => {
          const cXml = (b.contacts || [])
            .map(
              (c) =>
                `          <contact variable="${escapeXml(c.address)}" negated="${c.nc ? "true" : "false"}"/>`,
            )
            .join("\n");
          return `        <branch index="${j}">\n${cXml || '          <contact variable="__empty" negated="false"/>'}\n        </branch>`;
        })
        .join("\n");
      return `      <rung id="${escapeXml(r.id || `R${i + 1}`)}" coilType="${escapeXml(r.coilType || "out")}" output="${escapeXml(r.output)}">\n${brXml}\n      </rung>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<plcOpenXml xmlns="http://www.plcopen.org/xml/tc6_0201" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.plcopen.org/xml/tc6_0201">
  <fileHeader companyName="PLC Simulator" productName="LD export" creationDateTime="${escapeXml(new Date().toISOString())}"/>
  <contentHeader name="Main" modificationDateTime="${escapeXml(new Date().toISOString())}"/>
  <types/>
  <instances>
    <configurations/>
    <pou name="Main" pouType="program">
      <interface/>
      <body>
        <LD>
          <documentation>PLCopen-inspired ladder subset (contacts + coil per rung). Import supported by PLC Simulator.</documentation>
${rungsXml}
        </LD>
      </body>
    </pou>
  </instances>
</plcOpenXml>
`;
}

export function parsePlcopenLdXml(text) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error("Invalid XML");
  const rungEls = doc.getElementsByTagName("rung");
  const rungs = [];
  for (let i = 0; i < rungEls.length; i++) {
    const el = rungEls[i];
    const id = el.getAttribute("id") || `R${i + 1}`;
    const output = el.getAttribute("output");
    const coilType = el.getAttribute("coilType") || "out";
    if (!output) continue;
    const branchEls = el.getElementsByTagName("branch");
    const branches = [];
    if (branchEls.length === 0) {
      const contacts = [];
      el.querySelectorAll("contact").forEach((c) => {
        const v = c.getAttribute("variable");
        if (!v || v === "__empty") return;
        contacts.push({ address: v, nc: c.getAttribute("negated") === "true" });
      });
      rungs.push({ id, output, coilType, contacts });
    } else {
      for (let j = 0; j < branchEls.length; j++) {
        const be = branchEls[j];
        const contacts = [];
        be.querySelectorAll("contact").forEach((c) => {
          const v = c.getAttribute("variable");
          if (!v || v === "__empty") return;
          contacts.push({ address: v, nc: c.getAttribute("negated") === "true" });
        });
        branches.push({ contacts });
      }
      rungs.push({ id, output, coilType, branches });
    }
  }
  if (!rungs.length) throw new Error("No rungs found in XML");
  return { schemaVersion: 1, scanMs: 100, rungs };
}

/** ASCII .lad export (human-readable, similar to samples/elevator_5stop.lad style). */
export function exportLad(program) {
  const p = stripVolatile(program);
  const lines = [];
  lines.push("; =============================================================================");
  lines.push(";  PLC Simulator LD export (subset)");
  lines.push(`;  scanMs: ${p.scanMs}`);
  lines.push("; =============================================================================");
  lines.push("");
  (p.rungs || []).forEach((r) => {
    lines.push(`${r.id}:`);
    lines.push("    L+");
    const branches = r.branches?.length ? r.branches : [{ contacts: r.contacts || [] }];
    branches.forEach((b) => {
      const parts = (b.contacts || []).map((c) => (c.nc ? `[/${c.address}]` : `[${c.address}]`));
      const coil =
        r.coilType === "set" ? `(S ${r.output})` : r.coilType === "reset" ? `(R ${r.output})` : `(${r.output})`;
      if (parts.length === 0) lines.push(`    | ${coil}`);
      else lines.push(`    | ${parts.join("--")}--${coil}`);
    });
    lines.push("    L-");
    lines.push("");
  });
  return lines.join("\n");
}

/** Best-effort .lad import: RUNG id lines and | ... branches. */
export function parseLadSubset(text) {
  const rungs = [];
  const blocks = text.split(/\n(?=[A-Za-z0-9_]+:\s*\n)/);
  for (const block of blocks) {
    const first = block.match(/^([A-Za-z0-9_]+):/);
    if (!first) continue;
    const id = first[1];
    const body = block.slice(first[0].length);
    const lines = body.split("\n").map((l) => l.trim());
    const coilType = body.includes("(S ") ? "set" : body.includes("(R ") ? "reset" : "out";
    let output = "";
    const mOut = body.match(/\((S|R)\s+([^)]+)\)/);
    const mSimple = body.match(/\(([^)S][^)]*)\)\s*$/m) || body.match(/\(([A-Za-z0-9_.]+)\)/);
    if (mOut) output = mOut[2].trim();
    else if (mSimple) output = mSimple[1].trim().replace(/\s/g, "");
    if (!output) continue;

    const branches = [];
    for (const line of lines) {
      if (!line.startsWith("|")) continue;
      const rest = line.slice(1).trim();
      if (!rest || rest === "L+" || rest === "L-") continue;
      const seg = rest.split("--");
      const contacts = [];
      for (const s of seg) {
        const t = s.trim();
        if (t.startsWith("(S") || t.startsWith("(R") || /^\([A-Za-z0-9_.]+\)$/.test(t)) break;
        const nc = t.startsWith("[/");
        const inner = t.replace(/^\[\/?/, "").replace(/\]$/, "").trim();
        if (inner && !inner.includes("(")) contacts.push({ address: inner.replace(/\./g, "_"), nc });
      }
      if (contacts.length || rest.includes("(")) branches.push({ contacts });
    }
    if (branches.length === 0) branches.push({ contacts: [] });
    if (branches.length === 1 && branches[0].contacts.length) {
      rungs.push({ id, output, coilType, contacts: branches[0].contacts });
    } else {
      rungs.push({ id, output, coilType, branches });
    }
  }
  if (!rungs.length) throw new Error("Could not parse .lad rungs");
  return { schemaVersion: 1, scanMs: 100, rungs };
}

export function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
