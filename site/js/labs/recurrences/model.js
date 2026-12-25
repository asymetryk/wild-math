// k-step recurrences: a_n = a_(n−1) + a_(n−2) + … + a_(n−k).
//
// Fibonacci is k = 2 starting 0, 1. Tribonacci is k = 3 starting 0, 0, 1.
// Terms are BigInt, so every term is exact however large it gets. Ratios and the roots of
// the characteristic equation x^k = x^(k−1) + … + x + 1 are ordinary decimals.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

export const MIN_ORDER = 2;
export const MAX_ORDER = 8;
export const MAX_TERMS = 60;
export const CUSTOM_LIMIT = 21; // custom starting terms run from −21 to 21
/** Seconds between new terms while playing: 48 steps of 1/120 s. */
export const BEAT = 0.4;
/** How many recent remainders the simulation keeps for the picture. */
export const TAIL = 64;
/** The search for the remainder cycle gives up after this many terms. */
export const PERIOD_LIMIT = 100000;
/** Snapshots claiming more simulated time than this are refused. */
const MAX_TIME = 1e6;

export const START_IDS = ['standard', 'lucas', 'ones', 'custom'];

const clampInt = (value, min, max, fallback) => {
  const v = Math.round(Number(value));
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
};

/**
 * The k starting terms.
 *   standard  0, …, 0, 1          (Fibonacci, Tribonacci, …)
 *   lucas     k, 1, 3, 7, …, 2^(k−1) − 1   (term n is the sum of the n-th powers of the roots; 2, 1 for k = 2)
 *   ones      1, 1, …, 1
 *   custom    the whole numbers given
 */
export function startingTerms(start, k, custom = []) {
  const order = clampInt(k, 1, 64, 2);
  if (start === 'lucas') return Array.from({ length: order }, (_, i) => (i === 0 ? BigInt(order) : 2n ** BigInt(i) - 1n));
  if (start === 'ones') return Array.from({ length: order }, () => 1n);
  if (start === 'custom') {
    return Array.from({ length: order }, (_, i) => {
      const v = custom[i];
      if (typeof v === 'bigint') return v;
      return BigInt(Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
    });
  }
  return Array.from({ length: order }, (_, i) => (i === order - 1 ? 1n : 0n));
}

/** The first `count` terms from the given starting terms (their number is k). Exact. */
export function terms(seeds, count) {
  const k = seeds.length;
  const out = seeds.slice(0, Math.max(0, count)).map((v) => BigInt(v));
  let sum = 0n;
  for (const v of seeds) sum += BigInt(v);
  // `sum` is always the total of the last k terms, so each new term costs two operations.
  for (let n = k; n < count; n++) {
    out.push(sum);
    sum += sum - out[n - k];
  }
  return out;
}

/**
 * a ÷ b as a decimal, or null when b is zero. Never NaN and never infinite. For terms too
 * large to hold exactly as decimals, the whole part and the remainder are divided separately,
 * so the ratio keeps its precision however large the terms are.
 */
const SAFE = BigInt(Number.MAX_SAFE_INTEGER);

export function ratio(a, b) {
  const num = BigInt(a);
  const den = BigInt(b);
  if (den === 0n) return null;
  const safe = (v) => v <= SAFE && v >= -SAFE;
  let value;
  if (safe(num) && safe(den)) {
    value = Number(num) / Number(den); // both exact as decimals, so this is correctly rounded
  } else {
    const whole = num / den;
    // the fractional part to 64 binary places, in whole-number arithmetic
    value = Number(whole) + Number(((num - whole * den) << 64n) / den) / 2 ** 64;
  }
  return Number.isFinite(value) ? value : null;
}

/** ratios[n] = a_n ÷ a_(n−1), null where a_(n−1) is zero. ratios[0] is null: nothing comes before a_0. */
export function successiveRatios(list) {
  return list.map((value, n) => (n === 0 ? null : ratio(value, list[n - 1])));
}

/** x^k − (x^(k−1) + … + x + 1): zero at the roots of the characteristic equation. */
export function characteristic(k, x) {
  let sum = 0;
  let power = 1;
  for (let j = 0; j < k; j++) {
    sum += power;
    power *= x;
  }
  return power - sum;
}

/**
 * The largest root of x^k = x^(k−1) + … + 1, by bisection. For every k ≥ 2 it is the only
 * root above 1 and lies between 2 − 2^(1−k) and 2, so [1.5, 2] always brackets it.
 */
export function dominantRoot(k) {
  const order = Math.max(2, Math.round(k));
  let lo = 1.5;
  let hi = 2;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (characteristic(order, mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** The known lower bound 2 − 2^(1−k) for the largest root (the upper bound is 2). */
export const rootLowerBound = (k) => 2 - 2 ** (1 - k);

/** Remainder of a whole number after division by m, always in 0 … m − 1, also for negative terms. */
export function residue(value, modulus) {
  const m = BigInt(Math.max(1, Math.round(modulus)));
  return Number(((BigInt(value) % m) + m) % m);
}

/** Remainders of the first `count` terms, computed with small numbers only (no big terms needed). */
export function residues(seeds, modulus, count) {
  const m = Math.max(1, Math.round(modulus));
  const k = seeds.length;
  const out = seeds.slice(0, Math.max(0, count)).map((v) => residue(v, m));
  for (let n = k; n < count; n++) {
    let sum = 0;
    for (let j = 1; j <= k; j++) sum += out[n - j];
    out.push(sum % m);
  }
  return out;
}

/**
 * How many terms it takes for the remainders to start again from the beginning. A run of k
 * remainders fixes both the next one and the one before, so the pattern is a pure cycle.
 * Returns null if the cycle is longer than `limit`.
 */
export function residuePeriod(seeds, modulus, limit = PERIOD_LIMIT) {
  const m = Math.max(1, Math.round(modulus));
  const k = seeds.length;
  const first = seeds.map((v) => residue(v, m));
  const window = first.slice();
  let head = 0; // position of the oldest remainder in the ring
  let sum = 0;
  for (const v of window) sum += v;
  for (let step = 1; step <= limit; step++) {
    const next = sum % m;
    sum += next - window[head];
    window[head] = next;
    head = (head + 1) % k;
    let same = true;
    for (let j = 0; j < k; j++) {
      if (window[(head + j) % k] !== first[j]) { same = false; break; }
    }
    if (same) return step;
  }
  return null;
}

/**
 * Decoration: one square per term, side |a_n|, joined by quarter turns. Each square carries a
 * quarter circle from `from` to `to` about `centre`; positive terms turn one way and negative
 * terms the other, and a zero term is a turn on the spot. For Fibonacci the squares tile a
 * rectangle exactly. `sides` are plain numbers (any common scale), `heading` is in radians.
 */
export function spiralSquares(sides, heading = 0) {
  const out = [];
  let px = 0;
  let py = 0;
  let theta = heading;
  for (let i = 0; i < sides.length; i++) {
    const side = Number.isFinite(sides[i]) ? sides[i] : 0;
    const r = Math.abs(side);
    const turn = side < 0 ? -1 : 1;
    const dx = Math.cos(theta);
    const dy = Math.sin(theta);
    const nx = Math.cos(theta + turn * Math.PI / 2);
    const ny = Math.sin(theta + turn * Math.PI / 2);
    const cx = px + r * nx;
    const cy = py + r * ny;
    const ex = cx + r * dx;
    const ey = cy + r * dy;
    out.push({
      index: i, side: r, turn,
      centre: [cx, cy], from: [px, py], corner: [px + r * dx, py + r * dy], to: [ex, ey],
      startAngle: theta - turn * Math.PI / 2, endAngle: theta,
    });
    px = ex;
    py = ey;
    theta += turn * Math.PI / 2;
  }
  return out;
}

/** The box around the first `count` squares: { minX, minY, maxX, maxY }, or null if they have no size. */
export function spiralBounds(squares, count = squares.length) {
  let box = null;
  for (let i = 0; i < Math.min(count, squares.length); i++) {
    const sq = squares[i];
    if (!(sq.side > 0)) continue;
    for (const [x, y] of [sq.centre, sq.from, sq.corner, sq.to]) {
      if (!box) box = { minX: x, minY: y, maxX: x, maxY: y };
      else {
        box.minX = Math.min(box.minX, x);
        box.minY = Math.min(box.minY, y);
        box.maxX = Math.max(box.maxX, x);
        box.maxY = Math.max(box.maxY, y);
      }
    }
  }
  return box;
}

const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
export const superscript = (n) => String(n).replace(/[-0-9]/g, (c) => SUPERSCRIPT[c]);
export const subscript = (n) => String(n).replace(/[0-9]/g, (c) => SUBSCRIPT[c]);
const MINUS = '−';

/** A whole number written out in full with a proper minus sign and commas: −1,234,567. */
export function formatExact(value) {
  const text = BigInt(value).toString();
  const negative = text.startsWith('-');
  const digits = negative ? text.slice(1) : text;
  return (negative ? MINUS : '') + digits.replace(/\B(?=(\d{3})+$)/g, ',');
}

/** As formatExact while it is short, otherwise four significant figures: 1.234 × 10¹⁸. */
export function formatShort(value, maxDigits = 10) {
  const text = BigInt(value).toString();
  const negative = text.startsWith('-');
  const digits = negative ? text.slice(1) : text;
  if (digits.length <= maxDigits) return formatExact(value);
  // round to four significant figures using whole-number arithmetic
  let lead = BigInt(digits.slice(0, 5));
  lead = (lead + 5n) / 10n;
  let exponent = digits.length - 1;
  if (lead >= 10000n) { lead /= 10n; exponent += 1; }
  const s = lead.toString();
  return `${negative ? MINUS : ''}${s[0]}.${s.slice(1)} × 10${superscript(exponent)}`;
}

/** A ratio for display: six decimals with a proper minus sign, or a dash when there is none. */
export function formatRatio(value, decimals = 6) {
  if (value === null || !Number.isFinite(value)) return '–';
  const text = Math.abs(value) >= 1e6 ? value.toExponential(3) : value.toFixed(decimals);
  return text.replace('-', MINUS);
}

/** The characteristic equation written out, for hints: x³ = x² + x + 1. */
export function equationText(k) {
  const power = (j) => (j === 0 ? '1' : j === 1 ? 'x' : `x${superscript(j)}`);
  const right = k <= 4
    ? Array.from({ length: k }, (_, i) => power(k - 1 - i)).join(' + ')
    : `${power(k - 1)} + ${power(k - 2)} + … + x + 1`;
  return `${power(k)} = ${right}`;
}

/**
 * The simulation the lab frame drives. Time only decides how much of the sequence has been
 * reached: the k starting terms at time 0, then one more term every BEAT seconds. The
 * picture shows the first `terms` of them; the remainders (the music) carry on for ever.
 *
 * @param {{params: object}} options  params: order, terms, modulus, start, c0 … c7
 */
export function createRecurrence({ params }) {
  let t = 0;
  let beat = 0; // terms reached beyond the starting ones
  let k = 2;
  let count = 20;
  let modulus = 5;
  let seeds = [0n, 1n];
  let list = [];
  let values = []; // the terms as plain numbers, for drawing only
  let ratioList = [];
  let residueList = [];
  let root = dominantRoot(2);
  let period = null;
  let periodKey = '';
  let key = '';
  // rolling remainders for terms beyond the picture
  let ring = [];
  let ringHead = 0;
  let ringSum = 0;
  let tail = [];

  function rebuildTail() {
    ring = seeds.map((v) => residue(v, modulus));
    ringHead = 0;
    ringSum = 0;
    for (const v of ring) ringSum += v;
    tail = ring.slice(-TAIL);
    for (let i = 0; i < beat; i++) advanceRing();
  }

  function advanceRing() {
    const next = ringSum % modulus;
    ringSum += next - ring[ringHead];
    ring[ringHead] = next;
    ringHead = (ringHead + 1) % k;
    tail.push(next);
    if (tail.length > TAIL) tail.shift();
    return next;
  }

  function apply(next) {
    const p = next ?? {};
    k = clampInt(p.order, MIN_ORDER, MAX_ORDER, 2);
    count = Math.max(k + 1, clampInt(p.terms, 3, MAX_TERMS, 20));
    modulus = clampInt(p.modulus, 2, 64, 5);
    const custom = Array.from({ length: MAX_ORDER }, (_, i) => clampInt(p[`c${i}`], -CUSTOM_LIMIT, CUSTOM_LIMIT, 0));
    seeds = startingTerms(START_IDS.includes(p.start) ? p.start : 'standard', k, custom);
    const nextKey = `${k}|${count}|${modulus}|${seeds.join(',')}`;
    if (nextKey === key) return;
    key = nextKey;
    list = terms(seeds, count);
    values = list.map((v) => Number(v));
    ratioList = successiveRatios(list);
    residueList = list.map((v) => residue(v, modulus));
    root = dominantRoot(k);
    const nextPeriodKey = `${modulus}|${seeds.join(',')}`;
    if (nextPeriodKey !== periodKey) {
      periodKey = nextPeriodKey;
      period = residuePeriod(seeds, modulus);
    }
    rebuildTail();
  }
  apply(params);

  return {
    get time() { return t; },
    /** Terms reached beyond the starting ones. */
    get beat() { return beat; },
    /** Index of the newest term reached (it may lie beyond the picture). */
    get index() { return k - 1 + beat; },
    /** How far through the wait for the next term, 0 to 1. */
    get phase() { return Math.min(1, Math.max(0, t / BEAT - beat)); },
    get order() { return k; },
    get count() { return count; },
    get modulus() { return modulus; },
    /** How many of the picture's terms have been reached. */
    get shown() { return Math.min(count, k + beat); },
    get seeds() { return seeds; },
    get terms() { return list; },
    get values() { return values; },
    get ratios() { return ratioList; },
    get residues() { return residueList; },
    get root() { return root; },
    /** Length of the remainder cycle, or null when it is longer than PERIOD_LIMIT. */
    get period() { return period; },
    /** True when every term is zero: then no ratio exists at all. */
    get allZero() { return seeds.every((v) => v === 0n); },
    /** The latest remainders, oldest first; the last one belongs to term `index`. */
    get tail() { return tail; },

    /** The ratio of the newest term in the picture to the one before it, or null. */
    latestRatio() { return ratioList[this.shown - 1] ?? null; },

    setParams(next) { apply(next); },

    step(dt) {
      t += dt;
      const reached = Math.floor(t / BEAT + 1e-9);
      if (reached <= beat) return null;
      const events = [];
      while (beat < reached) {
        beat++;
        const value = advanceRing();
        const index = k - 1 + beat;
        const inPicture = index < count;
        const r = inPicture ? ratioList[index] : null;
        events.push({
          index,
          residue: value,
          inPicture,
          // distance of this term's ratio from its limit, 0 once the picture has ended
          gap: inPicture && r !== null ? Math.min(1, Math.abs(r - root)) : inPicture ? 1 : 0,
        });
        if (events.length > 8) events.shift();
      }
      return events;
    },

    reset() {
      t = 0;
      beat = 0;
      rebuildTail();
    },

    snapshot() {
      return { t };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
      if (typeof snap.t !== 'number' || !Number.isFinite(snap.t) || snap.t < 0 || snap.t > MAX_TIME) return false;
      t = snap.t;
      beat = Math.floor(t / BEAT + 1e-9);
      rebuildTail();
      return true;
    },
  };
}
