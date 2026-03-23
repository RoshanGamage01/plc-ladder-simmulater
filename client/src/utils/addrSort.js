/** Sort I0, I1_2, I2_0 style addresses for display. */
export function comparePlcAddress(a, b) {
  const parse = (x) => {
    const m = String(x).match(/^(I|Q|M)(\d+)(?:_(\d+))?$/);
    if (!m) return [0, 0, x];
    const byte = Number(m[2]);
    const bit = m[3] !== undefined ? Number(m[3]) : -1;
    return [byte, bit, x];
  };
  const [ba, bb] = [parse(a), parse(b)];
  if (ba[0] !== bb[0]) return ba[0] - bb[0];
  if (ba[1] !== bb[1]) return ba[1] - bb[1];
  return String(a).localeCompare(String(b));
}

export function sortAddresses(keys, prefix) {
  return keys.filter((k) => k.startsWith(prefix)).sort(comparePlcAddress);
}
