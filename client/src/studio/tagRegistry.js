const KEY = "plc-studio-tag-registry-v1";

/** @returns {Record<string, { name?: string, desc?: string, type?: string }>} */
export function loadTagRegistry() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const o = JSON.parse(raw);
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

export function saveTagRegistry(map) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}
