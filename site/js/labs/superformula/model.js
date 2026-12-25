// The superformula (Gielis 2003):
//
//   r(φ) = ( |cos(m·φ/4) / a|^n2 + |sin(m·φ/4) / b|^n3 )^(−1/n1)
//
// The formula has no value when n1, a or b is 0, and it can be infinite where a negative
// exponent meets a cosine or sine of 0. Every function here reports such a radius as NaN
// ("skip this point") and never as Infinity, so nothing downstream has to guard again.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

export const TAU = Math.PI * 2;
/** Points computed per full turn of φ. A multiple of 360, so whole degrees are sampled exactly. */
export const PER_TURN = 1440;
/** Seconds the pen takes to sweep one full turn while playing. */
export const TURN_SECONDS = 4;
/** Notes per full turn: one every 22.5°. */
export const TICKS_PER_TURN = 16;
/** Snapshots claiming more simulated time than this are refused. */
const MAX_TIME = 1e6;

const gcd = (a, b) => { let x = Math.abs(a); let y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x; };
const finite = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/**
 * The radius in direction φ (radians), or NaN when the formula gives no finite number there.
 * A radius of exactly 0 is a real value (the outline touches the centre) and is returned.
 */
export function radius(phi, { m, n1, n2, n3, a, b }) {
  if (!(n1 !== 0) || !(a !== 0) || !(b !== 0)) return NaN;
  const x = (m * phi) / 4;
  const bracket = Math.abs(Math.cos(x) / a) ** n2 + Math.abs(Math.sin(x) / b) ** n3;
  const r = bracket ** (-1 / n1);
  return Number.isFinite(r) ? r : NaN;
}

/** True when the cosine half and the sine half of the formula are treated alike. */
export const equalHalves = ({ n2, n3, a, b }) => n2 === n3 && a === b;

/** m in whole halves, the finest the lab's slider allows. */
const halves = (m) => Math.round(Math.abs(finite(m, 0)) * 2);

/**
 * Full turns of φ after which the outline is back where it started and repeats.
 * |cos| and |sin| repeat when m·φ/4 grows by π, and merely swap when it grows by π/2, which
 * is invisible if the halves are alike. So the radius repeats every 4π/m, or every 2π/m with
 * equal halves, and the answer is the smallest whole number of turns that is a whole number
 * of those: 1, 2 or 4 for m in halves.
 */
export function turnsToClose(p) {
  const need = equalHalves(p) ? 2 : 4;
  return need / gcd(halves(p.m), need);
}

/**
 * The order of rotational symmetry the formula guarantees for the finished figure: it looks
 * the same after a turn of 360°/order. 0 means every rotation (m = 0: a circle). A figure
 * can have more symmetry than this, as the circle preset shows.
 */
export function symmetryOrder(p) {
  const need = equalHalves(p) ? 2 : 4;
  const h = halves(p.m);
  return h / gcd(h, need);
}

/**
 * The outline as a polygon: PER_TURN points for each turn needed to close, plus the closing
 * point. Radii that are not finite are NaN in `r` and counted in `skipped`. `max` and `min`
 * are over the finite radii only, and `empty` is true when there is nothing to draw (no
 * finite radius, or every radius 0).
 */
export function outline(p, perTurn = PER_TURN) {
  const turns = turnsToClose(p);
  const n = perTurn * turns;
  const r = new Float64Array(n + 1);
  let max = 0;
  let min = Infinity;
  let skipped = 0;
  for (let i = 0; i <= n; i++) {
    const value = radius((i * TAU) / perTurn, p);
    r[i] = value;
    if (Number.isNaN(value)) { skipped++; continue; }
    if (value > max) max = value;
    if (value < min) min = value;
  }
  const empty = !(max > 0);
  return { r, n, perTurn, turns, max: empty ? 0 : max, min: empty ? 0 : min, skipped, empty };
}

function clean(params = {}) {
  const range = (v, lo, hi, fallback) => Math.min(hi, Math.max(lo, finite(v, fallback)));
  return {
    m: Math.round(range(params.m, 0, 64, 5) * 2) / 2,
    n1: finite(params.n1, 2),
    n2: finite(params.n2, 7),
    n3: finite(params.n3, 7),
    a: finite(params.a, 1),
    b: finite(params.b, 1),
  };
}

/**
 * The simulation the frame drives. The outline itself is fixed by the six dials. Play sweeps
 * a pen round it from φ = 0, one full turn every TURN_SECONDS, and keeps going round once
 * the outline is complete. Nothing is random.
 */
export function createSuperformula({ params } = {}) {
  let p = clean(params);
  let t = 0;
  let tick = 0;
  let shape = null;

  const tickAt = (time) => Math.floor((time * TICKS_PER_TURN) / TURN_SECONDS + 1e-9);
  const current = () => shape ?? (shape = outline(p));

  return {
    get time() { return t; },
    get params() { return p; },
    /** The computed outline for the current dials. */
    get shape() { return current(); },
    /** How far round the pen has gone, in radians from the start. It never wraps. */
    get phi() { return (t / TURN_SECONDS) * TAU; },
    /** Index of the last outline point the pen has passed, at most the closing point. */
    get drawn() { return Math.min(current().n, Math.floor((t / TURN_SECONDS) * current().perTurn + 1e-9)); },
    get complete() { return t >= TURN_SECONDS * current().turns - 1e-9; },
    /** The radius under the pen right now, or NaN. */
    get penRadius() { return radius((t / TURN_SECONDS) * TAU, p); },

    setParams(next) {
      p = clean(next);
      shape = null;
    },

    /** One step. Sixteen times a turn it reports the radius under the pen, for the music. */
    step(dt) {
      t += dt;
      const k = tickAt(t);
      if (k === tick) return null;
      tick = k;
      const s = current();
      const phi = (k * TAU) / TICKS_PER_TURN;
      const r = radius(phi, p);
      if (Number.isNaN(r) || s.empty) return [{ phi, r: null, level: null, slope: 0 }];
      const span = s.max - s.min;
      // a span this small is rounding error: the outline is a circle
      const flat = !(span > 1e-9 * s.max);
      const before = radius(phi - TAU / PER_TURN, p);
      const after = radius(phi + TAU / PER_TURN, p);
      const change = flat || Number.isNaN(before) || Number.isNaN(after) ? 0 : Math.abs(after - before) / span;
      return [{ phi, r, level: flat ? 0 : Math.min(1, Math.max(0, (r - s.min) / span)), slope: Math.min(1, change * 40) }];
    },

    reset() {
      t = 0;
      tick = 0;
    },

    snapshot() {
      return { t };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
      if (typeof snap.t !== 'number' || !Number.isFinite(snap.t) || snap.t < 0 || snap.t > MAX_TIME) return false;
      t = snap.t;
      tick = tickAt(t);
      return true;
    },
  };
}
