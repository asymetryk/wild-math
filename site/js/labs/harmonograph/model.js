// Harmonograph: two pendulums at right angles move one pen.
//
//   x(t) = sin(f1·t + p) · e^(−d·t)
//   y(t) = sin((f2 + δ)·t) · e^(−d·t)
//
// Both swings have size 1. The phase p is given in degrees and applies to x; the detuning δ
// is added to the second frequency. Frequencies are held as whole thousandths, which is as
// fine as the sliders go, so the closing time is exact arithmetic and never a division by 0.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

export const TAU = Math.PI * 2;
/** Formula time drawn per second of play: frequency 2 swings about once a second. */
export const SPEED = 4;
/** The longest stretch of formula time the lab draws: one hundred circuits of 2π. */
export const MAX_SPAN = TAU * 100;
/** A damped curve is drawn until its swings are this fraction of their first size. */
export const FADE = 0.01;
/** The most points in one drawing. */
const MAX_POINTS = 30000;
/** Snapshots claiming more simulated time than this are refused. */
const MAX_TIME = 1e6;

const gcd = (a, b) => { let x = Math.abs(a); let y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x; };
const finite = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

function clean(params = {}) {
  const range = (v, lo, hi, fallback) => Math.min(hi, Math.max(lo, finite(v, fallback)));
  const thousandth = (v) => Math.round(v * 1000) / 1000;
  return {
    freqX: thousandth(range(params.freqX, 0, 64, 2)),
    freqY: thousandth(range(params.freqY, 0, 64, 3)),
    phase: range(params.phase, -3600, 3600, 0),
    damping: Math.max(0, thousandth(range(params.damping, 0, 10, 0))),
    detune: thousandth(range(params.detune, -10, 10, 0)),
  };
}

/** The two frequencies actually swung: f1, and f2 with the detuning added. */
export const frequencies = (p) => [p.freqX, p.freqY + p.detune];

/** The pen at formula time t: [x, y], each between −1 and 1. */
export function pen(t, p) {
  const [fx, fy] = frequencies(p);
  const size = Math.exp(-p.damping * t);
  return [
    Math.sin(fx * t + (p.phase * Math.PI) / 180) * size,
    Math.sin(fy * t) * size,
  ];
}

/**
 * Does the curve close, and when?
 *   still   both frequencies are 0: neither pendulum swings.
 *   damped  damping above 0: every swing is smaller than the last, so it never repeats.
 *   closed  otherwise. `period` is the exact repeat time 2π / gcd(f1, f2), with the gcd taken
 *           in thousandths, and `circuits` is that time in units of 2π. A pendulum with
 *           frequency 0 stands still and the other one alone sets the period.
 */
export function closure(params) {
  const p = clean(params);
  const [fx, fy] = frequencies(p);
  const a = Math.round(Math.abs(fx) * 1000);
  const b = Math.round(Math.abs(fy) * 1000);
  const g = gcd(a, b);
  if (g === 0) return { kind: 'still', period: null, circuits: null };
  if (p.damping > 0) return { kind: 'damped', period: null, circuits: null };
  return { kind: 'closed', period: (TAU * 1000) / g, circuits: 1000 / g };
}

/**
 * The stretch of formula time the lab draws. A closed figure is drawn for exactly one period
 * if that is no longer than MAX_SPAN. A damped one is drawn until its swings have shrunk to
 * FADE of their size. Anything longer stops at MAX_SPAN, and `cut` says so.
 */
export function span(params) {
  const p = clean(params);
  const c = closure(p);
  if (c.kind === 'still') return { length: TAU, cut: false };
  const wanted = c.kind === 'closed' ? c.period : Math.log(1 / FADE) / p.damping;
  return wanted <= MAX_SPAN * (1 + 1e-12) ? { length: wanted, cut: false } : { length: MAX_SPAN, cut: true };
}

/** The curve as points: x0, y0, x1, y1, … at equal steps of formula time from 0 to the span. */
export function curve(params) {
  const p = clean(params);
  const { length, cut } = span(p);
  const fastest = Math.max(1, ...frequencies(p).map(Math.abs));
  // 96 points for each swing of the faster pendulum, unless that would be too many
  const n = Math.max(256, Math.min(MAX_POINTS, Math.ceil((length * fastest * 96) / TAU)));
  const points = new Float32Array(2 * (n + 1));
  for (let i = 0; i <= n; i++) {
    const [x, y] = pen((i / n) * length, p);
    points[2 * i] = x;
    points[2 * i + 1] = y;
  }
  return { points, n, length, cut };
}

/**
 * A pendulum's pitch, in semitones above the lower pendulum's octave: 12·log2 of the
 * frequency ratio, rounded. Frequencies 2 and 3 give 0 and 7, a perfect fifth. A frequency
 * of 0 has no pitch (null).
 */
export function semitones(params) {
  const p = clean(params);
  const f = frequencies(p).map(Math.abs);
  const positive = f.filter((v) => v > 0);
  if (positive.length === 0) return [null, null];
  const octave = 2 ** Math.floor(Math.log2(Math.min(...positive)) + 1e-9);
  return f.map((v) => {
    if (!(v > 0)) return null;
    let s = Math.round(12 * Math.log2(v / octave));
    while (s > 36) s -= 12;
    return Math.max(0, s);
  });
}

const INTERVALS = {
  '1:1': 'unison', '1:2': 'an octave', '2:3': 'a perfect fifth', '3:4': 'a perfect fourth', '4:5': 'a major third',
  '5:6': 'a minor third', '3:5': 'a major sixth', '5:8': 'a minor sixth', '8:9': 'a whole tone', '1:3': 'an octave and a fifth',
  '1:4': 'two octaves', '2:5': 'an octave and a major third', '4:7': 'a narrow minor seventh', '5:9': 'a minor seventh', '8:15': 'a major seventh',
};

/** The musical interval of two whole-number frequencies, or '' if it has no common name. */
export function intervalName(f1, f2) {
  const a = Math.round(Math.abs(f1));
  const b = Math.round(Math.abs(f2));
  const g = gcd(a, b);
  if (g === 0 || a === 0 || b === 0) return '';
  const lo = Math.min(a, b) / g;
  const hi = Math.max(a, b) / g;
  return INTERVALS[`${lo}:${hi}`] ?? '';
}

/**
 * The simulation the frame drives. The curve is fixed by the five dials; Play moves the pen
 * along it, SPEED units of formula time a second. Each time a pendulum starts a new swing
 * (its sine passes 0 going up) the step reports it, for the music. Nothing is random.
 */
export function createHarmonograph({ params } = {}) {
  let p = clean(params);
  let t = 0;
  let swings = [0, 0];
  let shape = null;

  const count = (time) => {
    const tau = time * SPEED;
    const [fx, fy] = frequencies(p);
    return [
      Math.floor((Math.abs(fx) * tau + (p.phase * Math.PI) / 180) / TAU + 1e-9),
      Math.floor((Math.abs(fy) * tau) / TAU + 1e-9),
    ];
  };
  swings = count(0);

  return {
    get time() { return t; },
    get params() { return p; },
    /** Formula time reached by the pen. */
    get tau() { return t * SPEED; },
    /** The swings' present size, 1 at the start. */
    get size() { return Math.exp(-p.damping * t * SPEED); },
    get pen() { return pen(t * SPEED, p); },
    get curve() { return shape ?? (shape = curve(p)); },
    get closure() { return closure(p); },

    setParams(next) {
      p = clean(next);
      shape = null;
      swings = count(t);
    },

    step(dt) {
      t += dt;
      const now = count(t);
      const events = [];
      const size = Math.exp(-p.damping * t * SPEED);
      if (now[0] !== swings[0]) events.push({ axis: 'x', size });
      if (now[1] !== swings[1]) events.push({ axis: 'y', size });
      swings = now;
      return events.length ? events : null;
    },

    reset() {
      t = 0;
      swings = count(0);
    },

    snapshot() {
      return { t };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
      if (typeof snap.t !== 'number' || !Number.isFinite(snap.t) || snap.t < 0 || snap.t > MAX_TIME) return false;
      t = snap.t;
      swings = count(t);
      return true;
    },
  };
}
