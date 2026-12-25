// Kuramoto model: N oscillators on a circle, each pulled toward the others.
//
//   dθ_i/dt = ω_i + (K/N) Σ_j sin(θ_j − θ_i)
//           = ω_i + K·R·sin(ψ − θ_i)          with  R·e^{iψ} = (1/N) Σ_j e^{iθ_j}
//
// The second form is exact and costs O(N) per step, so that is what step() uses.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { stream, gaussian } from '../../core/rng.js';

export const TAU = Math.PI * 2;
export const MAX_COUNT = 300;
/** Mean natural frequency in rad/s: three quarters of a turn per second. */
export const MEAN_FREQUENCY = TAU * 0.75;

/** Wrap an angle into [0, 2π). */
export function wrap(angle) {
  const a = angle % TAU;
  return a < 0 ? a + TAU : a;
}

/**
 * Order parameter of the first n phases: R = |mean(exp(iθ))| and the mean phase ψ.
 * R is 1 when every phase is equal and 0 when they cancel exactly.
 */
export function orderParameter(theta, n = theta.length) {
  if (n <= 0) return { r: 0, psi: 0 };
  let c = 0;
  let s = 0;
  for (let i = 0; i < n; i++) {
    c += Math.cos(theta[i]);
    s += Math.sin(theta[i]);
  }
  c /= n;
  s /= n;
  return { r: Math.hypot(c, s), psi: Math.atan2(s, c) };
}

/**
 * Coupling at which sync starts for infinitely many oscillators with normally
 * distributed frequencies of standard deviation `spread`: Kc = 2 / (π·g(0)) = spread·√(8/π).
 */
export function criticalCoupling(spread) {
  return spread * Math.sqrt(8 / Math.PI);
}

/**
 * @param {{seed: string|number, count: number, coupling: number, spread: number}} options
 */
export function createKuramoto({ seed, count, coupling, spread }) {
  // Oscillator i always gets the i-th value of each stream, so changing the
  // count adds or removes lights without disturbing the others.
  const omegaRand = stream(seed, 'omega');
  const thetaRand = stream(seed, 'theta');
  const z = new Float64Array(MAX_COUNT); // unit-variance frequency offsets
  const theta0 = new Float64Array(MAX_COUNT);
  for (let i = 0; i < MAX_COUNT; i++) {
    z[i] = gaussian(omegaRand);
    theta0[i] = thetaRand() * TAU;
  }

  const theta = Float64Array.from(theta0);
  const k1 = new Float64Array(MAX_COUNT);
  const trial = new Float64Array(MAX_COUNT);
  let n = 0;
  let K = 0;
  let sigma = 0;
  let t = 0;
  let pinned = -1;
  let rank = new Float64Array(0);

  function setParams(p) {
    if (p.count !== undefined) {
      const next = Math.max(1, Math.min(MAX_COUNT, Math.round(p.count)));
      if (next !== n) {
        n = next;
        if (pinned >= n) pinned = -1;
        // Rank of each oscillator by natural frequency, 0 (slowest) to just under 1.
        const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => z[a] - z[b]);
        rank = new Float64Array(n);
        order.forEach((index, position) => { rank[index] = position / n; });
      }
    }
    if (p.coupling !== undefined) K = Math.max(0, Number(p.coupling) || 0);
    if (p.spread !== undefined) sigma = Math.max(0, Number(p.spread) || 0);
  }
  setParams({ count, coupling, spread });

  const omega = (i) => MEAN_FREQUENCY + sigma * z[i];

  function slopes(phases, out) {
    const { r, psi } = orderParameter(phases, n);
    const pull = K * r;
    for (let i = 0; i < n; i++) {
      out[i] = i === pinned ? 0 : omega(i) + pull * Math.sin(psi - phases[i]);
    }
  }

  /**
   * Advance by dt seconds (Heun's method).
   * Returns the indices of oscillators that passed phase 0 going forward: the beats.
   */
  function step(dt) {
    slopes(theta, k1);
    for (let i = 0; i < n; i++) trial[i] = theta[i] + dt * k1[i];
    const crossings = [];
    const { r, psi } = orderParameter(trial, n);
    const pull = K * r;
    for (let i = 0; i < n; i++) {
      if (i === pinned) continue;
      const k2 = omega(i) + pull * Math.sin(psi - trial[i]);
      let next = theta[i] + 0.5 * dt * (k1[i] + k2);
      if (next >= TAU) {
        next -= TAU;
        crossings.push(i);
      } else if (next < 0) {
        next += TAU;
      }
      theta[i] = next;
    }
    t += dt;
    return crossings;
  }

  return {
    step,
    setParams,
    get count() { return n; },
    get time() { return t; },
    get pinned() { return pinned; },
    /** Live phases. Read the first `count` entries; do not write. */
    theta,
    omega,
    /** 0..1 position of oscillator i when sorted by natural frequency. */
    rank: (i) => rank[i],
    order: () => orderParameter(theta, n),

    /** Back to the seed's starting phases at time zero. */
    reset() {
      theta.set(theta0);
      t = 0;
      pinned = -1;
    },

    /** Set every phase from a function of (index, count). Used by the lesson. */
    setPhases(fn) {
      for (let i = 0; i < n; i++) theta[i] = wrap(fn(i, n));
    },

    /** Hold one oscillator at an angle (a finger on a light). It stops following the others. */
    pin(index, angle) {
      if (index < 0 || index >= n) return;
      pinned = index;
      theta[index] = wrap(angle);
    },
    unpin() { pinned = -1; },

    /** Index of the oscillator closest to an angle, and how far away it is in radians. */
    nearest(angle) {
      let best = -1;
      let bestDistance = Infinity;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(wrap(theta[i] - angle + Math.PI) - Math.PI);
        if (d < bestDistance) { bestDistance = d; best = i; }
      }
      return { index: best, distance: bestDistance };
    },

    /** Everything needed to continue this exact run later (with the same seed and settings). */
    snapshot() {
      return { t, theta: Array.from(theta.subarray(0, n)) };
    },
    restore(snap) {
      if (!snap || !Array.isArray(snap.theta)) return false;
      const m = Math.min(n, snap.theta.length);
      for (let i = 0; i < m; i++) {
        const value = Number(snap.theta[i]);
        if (!Number.isFinite(value)) return false;
        theta[i] = wrap(value);
      }
      t = Number.isFinite(Number(snap.t)) ? Math.max(0, Number(snap.t)) : 0;
      pinned = -1;
      return true;
    },
  };
}
