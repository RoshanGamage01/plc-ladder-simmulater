/** Client-side mirror of plcEngine compare / word reads for ladder highlighting. */

const CMP_OPS = new Set(["EQ", "NE", "LT", "LE", "GT", "GE"]);

export function normalizeWordAddress(s) {
  if (typeof s !== "string") return null;
  const t = s.trim().toUpperCase().replace(/\./g, "_");
  if (/^MW\d+$/.test(t)) return t;
  return null;
}

function getWord(state, addr) {
  const w = normalizeWordAddress(addr);
  if (!w) return 0;
  const v = state?.[w];
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0;
}

export function parseNumericOrWord(state, raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string" && /^-?\d+$/.test(raw.trim())) return Math.trunc(Number(raw));
  const mw = normalizeWordAddress(String(raw));
  if (mw) return getWord(state, mw);
  return 0;
}

export function evalCompareContact(state, contact) {
  const op = String(contact.op || "").toUpperCase();
  if (!CMP_OPS.has(op)) return false;
  const a = parseNumericOrWord(state, contact.a != null ? contact.a : contact.left);
  const b =
    contact.bConst != null
      ? Math.trunc(Number(contact.bConst)) || 0
      : parseNumericOrWord(state, contact.b != null ? contact.b : contact.right);
  switch (op) {
    case "EQ":
      return a === b;
    case "NE":
      return a !== b;
    case "LT":
      return a < b;
    case "LE":
      return a <= b;
    case "GT":
      return a > b;
    case "GE":
      return a >= b;
    default:
      return false;
  }
}

export function isCompareContact(c) {
  return c?.op != null && String(c.op).trim() !== "" && CMP_OPS.has(String(c.op).toUpperCase());
}
