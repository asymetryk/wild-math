// Lorenz model: one point moving in three dimensions under
//
//   dx/dt = σ·(y − x)      dy/dt = x·(ρ − z) − y      dz/dt = x·y − β·z
//
// and a second point started a tiny distance away, so the two paths can be compared.
// Each call to step() takes ONE classical fourth-order Runge–Kutta step of fixed size
// H = 0.01 model time units. The frame calls step 120 times a second, so the model runs at
// 1.2 time units per second on screen.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { bytesToBase64, base64ToBytes } from '../../core/codec.js';

/** Model time covered by one step. Fixed: it does not depend on the frame's tick. */
export const H = 0.01;
/** Both the worked example and the lab start here. */
export const START = [1, 1, 1];
/** Points of trail kept for each path (20 model time units). */
export const TRAIL = 2000;
/** Trail coordinates are stored as 16-bit integers, this many to the unit. */
export const TRAIL_SCALE = 128;
/** A coordinate beyond this is treated as a runaway and the run is put back. */
export const LIMIT = 1e4;

/** The Lorenz velocity at a point. */
export function velocity([x, y, z], { sigma, rho, beta }) {
  return [sigma * (y - x), x * (rho - z) - y, x * y - beta * z];
}

const move = (p, v, h) => [p[0] + h * v[0], p[1] + h * v[1], p[2] + h * v[2]];

/** One Euler step: follow the velocity in a straight line for a time h. */
export function eulerStep(p, params, h = H) {
  return move(p, velocity(p, params), h);
}

/** One classical fourth-order Runge–Kutta step of size h. */
export function rk4Step(p, params, h = H) {
  const k1 = velocity(p, params);
  const k2 = velocity(move(p, k1, h / 2), params);
  const k3 = velocity(move(p, k2, h / 2), params);
  const k4 = velocity(move(p, k3, h), params);
  return [
    p[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    p[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    p[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
  ];
}

/** `steps` Runge–Kutta steps of size h from `start`. */
export function integrate(start, params, h, steps) {
  let p = [start[0], start[1], start[2]];
  for (let i = 0; i < steps; i++) p = rk4Step(p, params, h);
  return p;
}

/** The points where all three velocities are zero: the origin, and two more when ρ > 1. */
export function restingPoints({ rho, beta }) {
  const points = [[0, 0, 0]];
  if (rho > 1 && beta > 0) {
    const r = Math.sqrt(beta * (rho - 1));
    points.push([r, r, rho - 1], [-r, -r, rho - 1]);
  }
  return points;
}

export const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

const isSafe = (p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])
  && Math.abs(p[0]) < LIMIT && Math.abs(p[1]) < LIMIT && Math.abs(p[2]) < LIMIT;

const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const quantise = (v) => Math.max(-32768, Math.min(32767, Math.round(v * TRAIL_SCALE)));

/**
 * @param {{sigma: number, rho: number, beta: number, gap: number}} options
 *   `gap` is the power of ten of the starting distance between the two points.
 */
export function createLorenz({ sigma = 10, rho = 28, beta = 8 / 3, gap = -5 } = {}) {
  const params = { sigma: 10, rho: 28, beta: 8 / 3 };
  let gapPower = -5;
  let a = [...START];
  let b = [...START];
  let t = 0; // seconds on screen
  let n = 0; // steps taken
  let loops = 0; // z maxima since the last change of wing
  let resets = 0; // times a runaway was caught
  // The last TRAIL positions of both points, as a ring of 16-bit integers: x, y, z, x, y, z.
  const ring = new Int16Array(TRAIL * 6);
  let head = 0; // next slot to write
  let count = 0;

  function record() {
    const o = head * 6;
    for (let k = 0; k < 3; k++) {
      ring[o + k] = quantise(a[k]);
      ring[o + 3 + k] = quantise(b[k]);
    }
    head = (head + 1) % TRAIL;
    if (count < TRAIL) count++;
  }

  /** Put the second point beside the first, 10^gap away along x. */
  function reseed() {
    b = [a[0] + 10 ** gapPower, a[1], a[2]];
  }

  function restart() {
    a = [...START];
    reseed();
    loops = 0;
    head = 0;
    count = 0;
    record();
  }

  function setParams(p = {}) {
    if (p.sigma !== undefined) params.sigma = number(p.sigma, params.sigma);
    if (p.rho !== undefined) params.rho = number(p.rho, params.rho);
    if (p.beta !== undefined) params.beta = number(p.beta, params.beta);
    if (p.gap !== undefined) {
      const next = Math.max(-12, Math.min(0, number(p.gap, gapPower)));
      if (next !== gapPower) {
        gapPower = next;
        reseed();
      }
    }
  }
  setParams({ sigma, rho, beta, gap });
  restart();

  /**
   * One Runge–Kutta step of size H for both points.
   * Returns what happened to the first point, for the music and the view:
   *   { type: 'switch', side, loops }  x changed sign: it crossed to the other wing
   *   { type: 'peak', z, x }           z stopped rising: the top of a loop
   *   { type: 'restart' }              a value ran away and the run was put back at its start
   */
  function step(dt) {
    const events = [];
    const rising = velocity(a, params)[2] > 0;
    const side = Math.sign(a[0]);
    const nextA = rk4Step(a, params, H);
    const nextB = rk4Step(b, params, H);
    t += Number.isFinite(dt) && dt > 0 ? dt : 0;
    n++;
    if (!isSafe(nextA)) {
      resets++;
      restart();
      events.push({ type: 'restart' });
      return events;
    }
    a = nextA;
    if (isSafe(nextB)) b = nextB;
    else { resets++; reseed(); }
    if (rising && velocity(a, params)[2] <= 0) {
      loops++;
      events.push({ type: 'peak', z: a[2], x: a[0] });
    }
    const now = Math.sign(a[0]);
    if (side !== 0 && now !== 0 && now !== side) {
      events.push({ type: 'switch', side: now, loops });
      loops = 0;
    }
    record();
    return events;
  }

  return {
    step,
    setParams,
    reseed,
    get time() { return t; },
    /** Model time: steps taken times H. */
    get modelTime() { return n * H; },
    get steps() { return n; },
    get resets() { return resets; },
    get gap() { return 10 ** gapPower; },
    get params() { return { ...params }; },
    /** Current positions of the two points (copies). */
    get first() { return [...a]; },
    get second() { return [...b]; },
    separation: () => distance(a, b),
    restingPoints: () => restingPoints(params),
    get trailLength() { return count; },

    /**
     * Copy the trail of one point (0 or 1) into `out` as x, y, z triples, oldest first.
     * Returns the number of points written.
     */
    trail(which, out) {
      const offset = which ? 3 : 0;
      const first = (head - count + TRAIL) % TRAIL;
      for (let i = 0; i < count; i++) {
        const o = ((first + i) % TRAIL) * 6 + offset;
        out[i * 3] = ring[o] / TRAIL_SCALE;
        out[i * 3 + 1] = ring[o + 1] / TRAIL_SCALE;
        out[i * 3 + 2] = ring[o + 2] / TRAIL_SCALE;
      }
      return count;
    },

    /** Back to the start (1, 1, 1) at time zero. */
    reset() {
      t = 0;
      n = 0;
      resets = 0;
      restart();
    },

    /** Everything needed to continue this exact run later (with the same settings). */
    snapshot() {
      const ordered = new Int16Array(count * 6);
      const first = (head - count + TRAIL) % TRAIL;
      for (let i = 0; i < count; i++) {
        const o = ((first + i) % TRAIL) * 6;
        for (let k = 0; k < 6; k++) ordered[i * 6 + k] = ring[o + k];
      }
      return {
        t, n, a: [...a], b: [...b], loops, resets,
        trail: bytesToBase64(new Uint8Array(ordered.buffer)),
      };
    },

    restore(snap) {
      try {
        if (!snap || typeof snap !== 'object' || !Array.isArray(snap.a) || !Array.isArray(snap.b)) return false;
        const nextA = snap.a.slice(0, 3).map(Number);
        const nextB = snap.b.slice(0, 3).map(Number);
        if (nextA.length !== 3 || nextB.length !== 3 || !isSafe(nextA) || !isSafe(nextB)) return false;
        if (!Number.isFinite(Number(snap.t)) || Number(snap.t) < 0) return false;
        a = nextA;
        b = nextB;
        t = Number(snap.t);
        n = Math.max(0, Math.round(number(snap.n, 0)));
        loops = Math.max(0, Math.round(number(snap.loops, 0)));
        resets = Math.max(0, Math.round(number(snap.resets, 0)));
        head = 0;
        count = 0;
        const bytes = base64ToBytes(snap.trail);
        if (bytes && bytes.length % 12 === 0 && bytes.length > 0 && bytes.length <= TRAIL * 12) {
          const stored = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
          ring.set(stored);
          count = stored.length / 6;
          head = count % TRAIL;
        } else {
          record();
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}
