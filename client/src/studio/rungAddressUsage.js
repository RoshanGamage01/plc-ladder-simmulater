/** True if a normalized address string appears on this rung (contacts, output, math/move). */
export function rungUsesAddress(rung, addr) {
  if (!rung || !addr) return false;
  const a = String(addr).trim();
  if (!a) return false;
  const match = (x) => x != null && String(x).trim() === a;
  const walkContacts = (contacts) => {
    for (const c of contacts || []) {
      if (c?.op != null && String(c.op).trim() !== "") {
        if (match(c.a) || match(c.left) || match(c.b) || match(c.right)) return true;
      } else if (match(c?.address)) return true;
    }
    return false;
  };
  const ct = rung.coilType || "out";
  if (ct === "ton" || ct === "ctu" || ct === "out" || ct === "set" || ct === "reset") {
    if (match(rung.output)) return true;
  }
  if (ct === "math" || ct === "move") {
    if (match(rung.dest) || match(rung.inA) || match(rung.inB) || match(rung.src)) return true;
  }
  if (walkContacts(rung.contacts)) return true;
  for (const b of rung.branches || []) {
    if (walkContacts(b.contacts)) return true;
  }
  for (const b of rung.cuBranches || []) {
    if (walkContacts(b.contacts)) return true;
  }
  for (const b of rung.rBranches || []) {
    if (walkContacts(b.contacts)) return true;
  }
  return false;
}
