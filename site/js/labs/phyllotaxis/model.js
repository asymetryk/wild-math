// Phyllotaxis: Vogel's model of a seed head.
//
// Seed n sits at angle n·α and distance c·√n from the centre. Seed 0 is the centre itself.
// Angles are held as whole thousandths of a degree, so "90°" is exactly a quarter turn, the
// spoke counts are exact, and no rounding drifts in as n grows.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

const PHI = (1 + Math.sqrt(5)) / 2;
/** 360° / φ², about 137.5078°. */
export const GOLDEN_ANGLE = 360 / (PHI * PHI);
/** The golden angle to the slider's three decimal places. 137.5 would not do: it is 55/144 of a turn. */
export const GOLDEN_PRESET = 137.508;

export const MIN_COUNT = 10;
export const MAX_COUNT = 2000;
/** Thousandths of a degree in a full turn. */
const TURN = 360000;
/** Seconds between notes, and between seeds at the very start of a run. */
export const BEAT = 0.25;
/** Seeds placed per second at the start; growth then speeds up steadily. */
export const FIRST_RATE = 1 / BEAT;
/** A head too large to finish at the first rate is finished in this many seconds. */
export const GROW_SECONDS = 12;
/** Snapshots claiming more simulated time than this are refused. */
const MAX_TIME = 1e6;

const gcd = (a, b) => { let x = Math.abs(a); let y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x; };
const finite = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/** The angle as whole thousandths of a degree, within one turn: 0 to 359999. */
export function angleStep(angleDegrees) {
  const step = Math.round(finite(angleDegrees, 0) * 1000) % TURN;
  return step < 0 ? step + TURN : step;
}

/**
 * The angle as a fraction p/q of a full turn in lowest terms. Every slider value is such a
 * fraction, because it is a decimal. 0° and 360° are 0/1.
 */
export function turnFraction(angleDegrees) {
  const step = angleStep(angleDegrees);
  const g = gcd(step, TURN);
  return { p: step / g, q: TURN / g };
}

/**
 * Spokes in a head of `count` seeds (seed 0 is the centre and has no direction).
 * `directions` is how many different directions the other seeds use: min(q, count − 1).
 * `spokes` is q when every direction holds at least two seeds on average, and 0 otherwise:
 * a direction with one seed in it is not a spoke.
 */
export function spokeCount(angleDegrees, count) {
  const { q } = turnFraction(angleDegrees);
  const outer = Math.max(0, Math.round(count) - 1);
  return { q, directions: Math.min(q, outer), spokes: q * 2 <= outer ? q : 0 };
}

/** Direction of seed n in degrees, within one turn. Exact to a thousandth of a degree. */
export function seedDirection(n, angleDegrees) {
  return ((n * angleStep(angleDegrees)) % TURN) / 1000;
}

/** Seed n with spacing c: [x, y], y pointing up, so the seeds turn anticlockwise. */
export function seedPosition(n, angleDegrees, spacing = 1) {
  const theta = (seedDirection(n, angleDegrees) * Math.PI) / 180;
  const r = spacing * Math.sqrt(n);
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

/** Positions of seeds 0 … count − 1 with spacing 1, as x0, y0, x1, y1, … */
export function layout(angleDegrees, count) {
  const n = Math.max(0, Math.round(finite(count, 0)));
  const out = new Float64Array(2 * n);
  const step = angleStep(angleDegrees);
  for (let i = 0; i < n; i++) {
    const theta = ((((i * step) % TURN) / 1000) * Math.PI) / 180;
    const r = Math.sqrt(i);
    out[2 * i] = r * Math.cos(theta);
    out[2 * i + 1] = r * Math.sin(theta);
  }
  return out;
}

/**
 * How evenly the seeds are spread: each seed's distance to its nearest neighbour, in units of
 * the spacing c. `closest` is the smallest of them (the tightest pair in the head) and
 * `typical` is the middle one. Seeds queueing on a spoke give a small `closest`.
 */
export function packing(points) {
  const n = points.length / 2;
  if (n < 2) return { closest: null, typical: null };
  const nearest = new Float64Array(n).fill(Infinity);
  for (let i = 0; i < n; i++) {
    const x = points[2 * i];
    const y = points[2 * i + 1];
    for (let j = i + 1; j < n; j++) {
      const dx = points[2 * j] - x;
      const dy = points[2 * j + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < nearest[i]) nearest[i] = d;
      if (d < nearest[j]) nearest[j] = d;
    }
  }
  const sorted = Array.from(nearest, Math.sqrt).sort((a, b) => a - b);
  return { closest: sorted[0], typical: sorted[Math.floor(n / 2)] };
}

/** How many seeds have been placed after `time` seconds of play: 1 at the start, then faster and faster. */
export function placedAt(time, count) {
  const n = Math.max(1, Math.round(count));
  const t = Math.max(0, time);
  const k = 1 + Math.floor(FIRST_RATE * t + acceleration(n) * t * t * t + 1e-9);
  return Math.min(n, k);
}

// The extra seeds a large head needs arrive as t³: hardly any in the first two seconds, so
// the first turns can be watched one by one, and most of them near the end.
const acceleration = (n) => Math.max(0, (n - 1 - FIRST_RATE * GROW_SECONDS) / GROW_SECONDS ** 3);

/** Seconds of play until the head is complete. */
export function growTime(count) {
  const n = Math.max(1, Math.round(count));
  return acceleration(n) > 0 ? GROW_SECONDS : (n - 1) / FIRST_RATE;
}

function clean(params = {}) {
  const angle = (v) => Number((Math.min(360, Math.max(0, finite(v, GOLDEN_PRESET)))).toFixed(3));
  return {
    angle: angle(params.angle),
    count: Math.min(MAX_COUNT, Math.max(1, Math.round(finite(params.count, 600)))),
    spacing: Math.min(50, Math.max(0.1, finite(params.spacing, 3.8))),
    compare: params.compare === true,
    angleB: angle(params.angleB ?? 90),
    colour: ['order', 'direction', 'arms'].includes(params.colour) ? params.colour : 'order',
  };
}

/**
 * The simulation the frame drives. Play places the seeds one at a time, slowly at first so
 * that each turn of the angle can be seen, then faster. Once the head is complete a marker
 * keeps walking through the seeds in the order they were placed. Nothing is random.
 */
export function createPhyllotaxis({ params } = {}) {
  let p = clean(params);
  let t = 0;
  let beat = 0;
  const cache = {};

  function head(which) {
    const angle = which === 'b' ? p.angleB : p.angle;
    const key = `${angle}|${p.count}`;
    if (cache[which]?.key !== key) cache[which] = { key, angle, points: layout(angle, p.count), stats: null };
    return cache[which];
  }

  /** The seed the marker is on: the newest while the head grows, then each seed in turn again. */
  function markerAt(time) {
    const full = growTime(p.count);
    if (time <= full) return placedAt(time, p.count) - 1;
    return (p.count - 1 + Math.floor((time - full) * FIRST_RATE + 1e-9)) % p.count;
  }

  return {
    get time() { return t; },
    get angle() { return p.angle; },
    get angleB() { return p.angleB; },
    get compare() { return p.compare; },
    get count() { return p.count; },
    get spacing() { return p.spacing; },
    get colour() { return p.colour; },
    /** Seeds placed so far. */
    get shown() { return placedAt(t, p.count); },
    get marker() { return markerAt(t); },
    get complete() { return t >= growTime(p.count) - 1e-9; },

    /** Seed positions with spacing 1 for the main angle, or for the second angle with 'b'. */
    points(which = 'a') { return head(which).points; },
    /** Spokes and nearest-neighbour spacing of the whole head, not only the part placed so far. */
    stats(which = 'a') {
      const h = head(which);
      if (!h.stats) h.stats = { ...spokeCount(h.angle, p.count), ...packing(h.points), fraction: turnFraction(h.angle) };
      return h.stats;
    },

    setParams(next) { p = clean(next); },

    /** One step. On each beat it reports the seed under the marker, for the music. */
    step(dt) {
      t += dt;
      const b = Math.floor(t / BEAT + 1e-9);
      if (b === beat) return null;
      beat = b;
      const n = markerAt(t);
      const direction = seedDirection(n, p.angle);
      const radial = p.count > 1 ? Math.sqrt(n / (p.count - 1)) : 0;
      return [{ n, turn: direction / 360, radial, x: radial * Math.cos((direction * Math.PI) / 180) }];
    },

    reset() {
      t = 0;
      beat = 0;
    },

    snapshot() {
      return { t };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
      if (typeof snap.t !== 'number' || !Number.isFinite(snap.t) || snap.t < 0 || snap.t > MAX_TIME) return false;
      t = snap.t;
      beat = Math.floor(t / BEAT + 1e-9);
      return true;
    },
  };
}
