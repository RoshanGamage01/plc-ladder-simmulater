/**
 * Ladder PLC model — booleans (I/Q/M), words (MW*), compare contacts,
 * TON, CTU, math (ADD/SUB/MUL/DIV), MOVE. Single scan, top-to-bottom rungs.
 */

const COIL_TYPES = new Set(["out", "set", "reset", "ton", "ctu", "math", "move"]);
const CMP_OPS = new Set(["EQ", "NE", "LT", "LE", "GT", "GE"]);
const MATH_OPS = new Set(["ADD", "SUB", "MUL", "DIV"]);

/** Bit: I0, I0_0, Q1, M2_3 */
export function normalizeAddress(s) {
  if (typeof s !== "string") return null;
  const t = s.trim().replace(/\./g, "_");
  if (/^[IMQ]\d+_\d+$/.test(t)) return t;
  if (/^[IMQ]\d+$/.test(t)) return t;
  return null;
}

export function normalizeWordAddress(s) {
  if (typeof s !== "string") return null;
  const t = s.trim().toUpperCase().replace(/\./g, "_");
  if (/^MW\d+$/.test(t)) return t;
  return null;
}

function getBit(state, addr) {
  const v = state[addr];
  return typeof v === "boolean" ? v : Boolean(v);
}

function getWord(state, addr) {
  const w = normalizeWordAddress(addr);
  if (!w) return 0;
  const v = state[w];
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0;
}

function setWord(next, addr, value) {
  const w = normalizeWordAddress(addr);
  if (!w) return;
  next[w] = Math.trunc(Number(value)) || 0;
}

function parseNumericOrWord(state, raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string" && /^-?\d+$/.test(raw.trim())) return Math.trunc(Number(raw));
  const mw = normalizeWordAddress(String(raw));
  if (mw) return getWord(state, mw);
  return 0;
}

function evalCompare(state, contact) {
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

function evalContact(state, contact) {
  if (contact.op && CMP_OPS.has(String(contact.op).toUpperCase())) {
    return evalCompare(state, contact);
  }
  const addr = normalizeAddress(contact.address);
  if (!addr) return false;
  const v = getBit(state, addr);
  return contact.nc ? !v : v;
}

function evalBranch(state, contacts) {
  if (!Array.isArray(contacts) || contacts.length === 0) return true;
  return contacts.every((c) => evalContact(state, c));
}

function evalRungBranches(state, rung) {
  const branches = rung.branches;
  if (Array.isArray(branches) && branches.length > 0) {
    return branches.some((b) => evalBranch(state, b.contacts));
  }
  return evalBranch(state, rung.contacts);
}

function defaultProgram() {
  return {
    schemaVersion: 1,
    scanMs: 100,
    meta: {},
    rungs: [],
  };
}

function collectAddressesFromProgram(program, bitAddrs, wordAddrs) {
  const addBit = (a) => {
    const x = normalizeAddress(a);
    if (x) bitAddrs.add(x);
  };
  const addWord = (a) => {
    const x = normalizeWordAddress(a);
    if (x) wordAddrs.add(x);
  };

  const walkContacts = (contacts) => {
    if (!contacts) return;
    for (const c of contacts) {
      if (c.op && CMP_OPS.has(String(c.op).toUpperCase())) {
        if (c.a != null && typeof c.a === "string") addWord(c.a);
        if (c.left != null && typeof c.left === "string") addWord(c.left);
        if (c.b != null && typeof c.b === "string") addWord(c.b);
        if (c.right != null && typeof c.right === "string") addWord(c.right);
        continue;
      }
      addBit(c.address);
    }
  };

  for (const r of program?.rungs || []) {
    const ct = r.coilType || "out";
    if (ct === "ton" || ct === "ctu") {
      addBit(r.output);
    } else if (ct === "math" || ct === "move") {
      addWord(r.dest);
      if (ct === "math") {
        if (typeof r.inA === "string") addWord(r.inA);
        if (typeof r.inB === "string") addWord(r.inB);
      }
      if (ct === "move" && typeof r.src === "string" && !/^-?\d+$/.test(r.src.trim())) addWord(r.src);
    } else {
      addBit(r.output);
    }
    walkContacts(r.contacts);
    if (r.branches) for (const b of r.branches) walkContacts(b.contacts);
    if (r.cuBranches) for (const b of r.cuBranches) walkContacts(b.contacts);
    if (r.rBranches) for (const b of r.rBranches) walkContacts(b.contacts);
  }
}

function emptyStateForProgram(program) {
  const bits = new Set();
  const words = new Set();
  collectAddressesFromProgram(program, bits, words);
  const state = {};
  for (const b of bits) state[b] = false;
  for (const w of words) state[w] = 0;
  return state;
}

function validateRung(r, idx) {
  const coilType = r.coilType || "out";
  if (!COIL_TYPES.has(coilType)) throw new Error(`Invalid coilType in rung ${r.id || idx}`);

  const walkBranchList = (list, label) => {
    if (!Array.isArray(list)) return;
    for (const b of list) {
      if (!Array.isArray(b.contacts)) throw new Error(`${label}: branch.contacts must be an array`);
      for (const c of b.contacts) validateContact(c);
    }
  };

  const validateContact = (c) => {
    if (c.op != null && String(c.op).trim() !== "") {
      const op = String(c.op).toUpperCase();
      if (!CMP_OPS.has(op)) throw new Error(`Invalid compare op ${c.op}`);
      return;
    }
    if (!normalizeAddress(c.address)) throw new Error(`Invalid contact address ${c.address}`);
  };

  const walkContacts = (contacts, label) => {
    if (!Array.isArray(contacts)) throw new Error(`${label} contacts must be an array`);
    for (const c of contacts) validateContact(c);
  };

  if (coilType === "ton") {
    if (!r.timerId || typeof r.timerId !== "string") throw new Error(`TON rung ${r.id}: timerId required`);
    if (!normalizeAddress(r.output)) throw new Error(`TON rung ${r.id}: invalid output bit`);
    const pt = Number(r.preset);
    if (!Number.isFinite(pt) || pt < 0) throw new Error(`TON rung ${r.id}: preset ms required`);
    if (r.branches?.length) walkBranchList(r.branches, "TON");
    else walkContacts(r.contacts || [], "TON");
    return;
  }

  if (coilType === "ctu") {
    if (!r.counterId || typeof r.counterId !== "string") throw new Error(`CTU rung ${r.id}: counterId required`);
    if (!normalizeAddress(r.output)) throw new Error(`CTU rung ${r.id}: invalid output (done bit)`);
    const pr = Number(r.preset);
    if (!Number.isFinite(pr) || pr < 0) throw new Error(`CTU rung ${r.id}: preset required`);
    walkBranchList(r.cuBranches || [], "CTU CU");
    walkBranchList(r.rBranches || [{ contacts: [] }], "CTU R");
    return;
  }

  if (coilType === "math") {
    const op = String(r.op || "").toUpperCase();
    if (!MATH_OPS.has(op)) throw new Error(`Math rung ${r.id}: op ADD|SUB|MUL|DIV`);
    if (!normalizeWordAddress(r.dest)) throw new Error(`Math rung ${r.id}: dest MW* required`);
    return;
  }

  if (coilType === "move") {
    if (!normalizeWordAddress(r.dest)) throw new Error(`Move rung ${r.id}: dest MW* required`);
    return;
  }

  if (!normalizeAddress(r.output)) throw new Error(`Invalid output in rung ${r.id || idx}`);
  if (r.branches?.length) {
    for (const b of r.branches) {
      if (!Array.isArray(b.contacts)) throw new Error("branch.contacts must be an array");
      for (const c of b.contacts) validateContact(c);
    }
  } else {
    walkContacts(r.contacts || [], "rung");
  }
}

export function createPlcEngine() {
  let program = defaultProgram();
  let state = emptyStateForProgram(program);

  function validateProgram(p) {
    if (!p || typeof p !== "object") throw new Error("Program must be an object");
    const scanMsRaw = Number(p.scanMs);
    const scanMs = Number.isFinite(scanMsRaw) ? scanMsRaw : 100;
    if (scanMs < 20 || scanMs > 2000) throw new Error("scanMs must be between 20 and 2000");
    if (!Array.isArray(p.rungs)) throw new Error("rungs must be an array");
    p.rungs.forEach((r, i) => validateRung(r, i));
    const schemaVersion = p.schemaVersion != null ? Number(p.schemaVersion) : 1;
    if (!Number.isFinite(schemaVersion) || schemaVersion < 1) throw new Error("schemaVersion must be >= 1");
    return { ...p, scanMs, schemaVersion };
  }

  function evalCuRung(stateIn, rung) {
    const cuB = rung.cuBranches?.length ? rung.cuBranches : [{ contacts: rung.cuContacts || [] }];
    const rB = rung.rBranches?.length ? rung.rBranches : [{ contacts: rung.rContacts || [] }];
    const cu = cuB.some((b) => evalBranch(stateIn, b.contacts));
    const rst = rB.some((b) => evalBranch(stateIn, b.contacts));
    return { cu, rst };
  }

  function scan() {
    const next = { ...state };
    const scanMs = program.scanMs;

    for (const rung of program.rungs) {
      const coilType = rung.coilType || "out";

      if (coilType === "ton") {
        const enable = rung.branches?.length ? evalRungBranches(next, rung) : evalBranch(next, rung.contacts || []);
        const tid = String(rung.timerId).replace(/\W/g, "_");
        const accKey = `__ton_${tid}_acc`;
        const out = normalizeAddress(rung.output);
        const preset = Number(rung.preset) || 0;
        if (!enable) {
          next[accKey] = 0;
          if (out) next[out] = false;
        } else {
          const acc = (Number(next[accKey]) || 0) + scanMs;
          next[accKey] = acc;
          if (out) next[out] = acc >= preset;
        }
        continue;
      }

      if (coilType === "ctu") {
        const { cu, rst } = evalCuRung(next, rung);
        const cid = String(rung.counterId).replace(/\W/g, "_");
        const cvKey = `__ctu_${cid}_cv`;
        const prevKey = `__ctu_${cid}_prevCu`;
        const out = normalizeAddress(rung.output);
        const preset = Number(rung.preset) || 0;
        let cv = Number(next[cvKey]) || 0;
        const prevCu = Boolean(next[prevKey]);
        if (rst) cv = 0;
        else if (cu && !prevCu) cv += 1;
        next[cvKey] = cv;
        next[prevKey] = cu;
        if (out) next[out] = cv >= preset;
        continue;
      }

      if (coilType === "math") {
        const op = String(rung.op || "").toUpperCase();
        const a = parseNumericOrWord(next, rung.inA);
        const b =
          rung.inBConst != null
            ? Math.trunc(Number(rung.inBConst)) || 0
            : parseNumericOrWord(next, rung.inB);
        let res = 0;
        if (op === "ADD") res = a + b;
        else if (op === "SUB") res = a - b;
        else if (op === "MUL") res = a * b;
        else if (op === "DIV") res = b === 0 ? 0 : Math.trunc(a / b);
        setWord(next, rung.dest, res);
        continue;
      }

      if (coilType === "move") {
        const v =
          rung.srcConst != null
            ? Math.trunc(Number(rung.srcConst)) || 0
            : parseNumericOrWord(next, rung.src);
        setWord(next, rung.dest, v);
        continue;
      }

      const out = normalizeAddress(rung.output);
      if (!out) continue;
      const cond = evalRungBranches(next, rung);
      if (coilType === "set") {
        if (cond) next[out] = true;
      } else if (coilType === "reset") {
        if (cond) next[out] = false;
      } else {
        next[out] = cond;
      }
    }

    state = next;
    return state;
  }

  return {
    getProgram() {
      return JSON.parse(JSON.stringify(program));
    },
    setProgram(p) {
      program = validateProgram(p);
      state = emptyStateForProgram(program);
      for (const k of Object.keys(state)) {
        if (k.startsWith("I")) state[k] = false;
      }
      return program;
    },
    getState() {
      return { ...state };
    },
    setInput(addr, value) {
      const a = normalizeAddress(addr);
      if (!a || !a.startsWith("I")) throw new Error("Only I addresses can be set from HMI");
      state = { ...state, [a]: Boolean(value) };
      return state;
    },
    resetOutputsAndMemory() {
      const next = { ...state };
      for (const k of Object.keys(next)) {
        if (k.startsWith("Q") || k.startsWith("M")) next[k] = false;
        if (k.startsWith("MW")) next[k] = 0;
        if (k.startsWith("__ton_") && k.endsWith("_acc")) next[k] = 0;
        if (k.startsWith("__ctu_") && (k.endsWith("_cv") || k.endsWith("_prevCu"))) next[k] = k.endsWith("_prevCu") ? false : 0;
      }
      state = next;
      return state;
    },
    scan,
    getScanMs() {
      return program.scanMs;
    },
  };
}
