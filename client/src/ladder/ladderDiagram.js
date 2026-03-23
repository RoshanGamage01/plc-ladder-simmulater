/** Layout constants for IEC ladder SVG rows */
import { evalCompareContact, isCompareContact } from "./compareEval.js";

export const CONTACT_SLOT = 36;
export const CONTACT_WIDTH = 32;
export const COIL_WIDTH = 36;
export const RAIL_X = 6;
export const ROW_H = 52;
export const TOP_PAD = 14;

export function contactConducts(state, contact) {
  if (isCompareContact(contact)) return evalCompareContact(state, contact);
  const addr = contact.address;
  if (!addr) return false;
  const v = Boolean(state?.[addr]);
  return contact.nc ? !v : v;
}

export function branchConducting(state, contacts) {
  if (!contacts?.length) return true;
  return contacts.every((c) => contactConducts(state, c));
}

export function rungInputActive(state, rung) {
  const coilType = rung.coilType || "out";
  if (coilType === "ton") {
    if (rung.branches?.length) {
      return rung.branches.some((b) => branchConducting(state, b.contacts));
    }
    return branchConducting(state, rung.contacts);
  }
  if (rung.branches?.length) {
    return rung.branches.some((b) => branchConducting(state, b.contacts));
  }
  return branchConducting(state, rung.contacts);
}

export function ctuCuActive(state, rung) {
  const cuB = rung.cuBranches?.length ? rung.cuBranches : [{ contacts: rung.cuContacts || [] }];
  return cuB.some((b) => branchConducting(state, b.contacts));
}

export function ctuRActive(state, rung) {
  const rB = rung.rBranches?.length ? rung.rBranches : [{ contacts: rung.rContacts || [] }];
  return rB.some((b) => branchConducting(state, b.contacts));
}
