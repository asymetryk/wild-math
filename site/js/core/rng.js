// Seeded random numbers shared by every lab, so a seed always replays the same piece.

/** FNV-1a hash of any text to an unsigned 32-bit integer. */
export function hashText(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for visuals. Returns a function giving [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An independent random stream for one purpose ("omega", "theta", ...) under one seed.
 * Separate streams keep one quantity stable when another one is drawn more or less often.
 */
export function stream(seed, label) {
  return mulberry32(hashText(`${seed}\u0000${label}`));
}

/** One standard normal value (Box–Muller) from a uniform source. */
export function gaussian(rand) {
  let u = 0;
  while (u === 0) u = rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Tidy whatever the person typed into a seed: trimmed text, at most 32 characters, never empty. */
export function normalizeSeed(input, fallback = '1') {
  const s = String(input ?? '').trim().slice(0, 32);
  return s === '' ? String(fallback) : s;
}

/** A fresh seed for the dice button. Not reproducible by design. */
export function randomSeed() {
  return String(Math.floor(Math.random() * 9000) + 1000);
}
