// Clifford attractor: one point hopping round the plane by
//
//   x′ = sin(a·y) + c·cos(a·x)        y′ = sin(b·x) + d·cos(b·y)
//
// The picture is a count of landings: the plane is cut into GRID × GRID cells and every
// landing after the first `transient` hops adds one to its cell. Nothing else is drawn.
//
// The count grid is never saved. A run is fixed by where it started, the settings and how
// many hops it has made, so a saved run stores only those and the grid is rebuilt by making
// the same hops again (a little at a time, see catchUp). Counting stops after CAP hops so
// that the rebuild stays short.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { stream } from '../../core/rng.js';

/** Cells along each side of the count grid. */
export const GRID = 512;
/** Hops counted into the picture. After this many the picture is complete. */
export const CAP = 16000000;
/** Hops made at once whenever the picture starts again, so there is always something to see. */
export const BURST = 16384;
/** Most hops in one step (the frame takes 120 steps a second). */
export const MAX_RATE = 8000;
/** Hops per step once the picture is complete: enough to keep the point and the music moving. */
export const IDLE_RATE = 64;
/** Steps between music beats: an eighth of a second. */
export const BEAT = 15;
/** How many of the latest landings are kept for the view to show as sparks. */
export const RECENT = 12;

/** One hop of the map. */
export function hop([x, y], { a, b, c, d }) {
  return [Math.sin(a * y) + c * Math.cos(a * x), Math.sin(b * x) + d * Math.cos(b * y)];
}

/** One hop that can never hand back a non-finite point: such a point is put back at (0, 0). */
export function guardedHop(point, params) {
  const next = hop(point, params);
  if (Number.isFinite(next[0]) && Number.isFinite(next[1])) return { point: next, reset: false };
  return { point: [0, 0], reset: true };
}

/** The box no landing can leave: |x| ≤ 1 + |c| and |y| ≤ 1 + |d|. */
export function box({ c, d }) {
  return [1 + Math.abs(c), 1 + Math.abs(d)];
}

/** How many hops a step makes when `n` have been made so far: a quick ramp, then steady. */
export function hopsForTick(n) {
  if (n >= CAP) return IDLE_RATE;
  return Math.min(MAX_RATE, Math.max(200, Math.floor(n / 20)));
}

/** Brightness of a cell, 0 to 1, on a logarithmic scale: more landings, brighter. */
export function brightness(count, max) {
  if (!(count > 0) || !(max > 0)) return 0;
  return Math.min(1, Math.log1p(count) / Math.log1p(max));
}

const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

/**
 * @param {{seed: string|number, a: number, b: number, c: number, d: number, transient: number}} options
 */
export function createClifford({ seed = '1', a = -1.4, b = 1.6, c = 1, d = 0.7, transient = 100 } = {}) {
  const rand = stream(seed, 'start');
  const seedStart = [rand() * 2 - 1, rand() * 2 - 1];

  const p = { a: -1.4, b: 1.6, c: 1, d: 0.7 };
  let cutoff = 100;
  let extent = 2.08; // half the width of the square the grid covers
  const hist = new Uint32Array(GRID * GRID);
  let max = 0;
  let occupied = 0;
  let origin = [...seedStart]; // where the picture now on screen started
  let x = origin[0];
  let y = origin[1];
  let lastX = x; // the point before the latest hop
  let lastY = y;
  let n = 0; // hops made since `origin`
  let t = 0;
  let ticks = 0;
  let guards = 0;
  // rebuilding after restore(): hops 1 … replayTarget are made again from `origin`
  let replayed = 0;
  let replayTarget = 0;
  let replayX = 0;
  let replayY = 0;
  const recent = new Float32Array(RECENT * 2);
  let recentCount = 0;

  const cell = (px, py) => {
    const ix = Math.min(GRID - 1, Math.max(0, Math.floor(((px + extent) / (2 * extent)) * GRID)));
    const iy = Math.min(GRID - 1, Math.max(0, Math.floor(((extent - py) / (2 * extent)) * GRID)));
    return iy * GRID + ix;
  };

  let outX = 0;
  let outY = 0;
  /**
   * Make `count` hops from (px, py); the first of them is hop number `index` + 1.
   * Landings numbered above the cutoff and up to CAP are counted. Leaves the end in outX, outY.
   */
  function hopMany(px, py, index, count, live) {
    const { a: pa, b: pb, c: pc, d: pd } = p;
    const scale = GRID / (2 * extent);
    for (let i = 0; i < count; i++) {
      const nx = Math.sin(pa * py) + pc * Math.cos(pa * px);
      const ny = Math.sin(pb * px) + pd * Math.cos(pb * py);
      if (live) { lastX = px; lastY = py; }
      if (Number.isFinite(nx) && Number.isFinite(ny)) {
        px = nx;
        py = ny;
      } else {
        px = 0;
        py = 0;
        if (live) guards++;
      }
      const k = index + i + 1;
      if (k > cutoff && k <= CAP) {
        let ix = Math.floor((px + extent) * scale);
        let iy = Math.floor((extent - py) * scale);
        ix = ix < 0 ? 0 : ix >= GRID ? GRID - 1 : ix;
        iy = iy < 0 ? 0 : iy >= GRID ? GRID - 1 : iy;
        const v = ++hist[iy * GRID + ix];
        if (v === 1) occupied++;
        if (v > max) max = v;
      }
      if (live && count - i <= RECENT) {
        const slot = RECENT - (count - i);
        recent[slot * 2] = px;
        recent[slot * 2 + 1] = py;
      }
    }
    if (live) recentCount = Math.min(RECENT, count);
    outX = px;
    outY = py;
  }

  function advance(count) {
    hopMany(x, y, n, count, true);
    x = outX;
    y = outY;
    n += count;
  }

  /** Clear the picture and start counting again, from the seed's start or from the point now. */
  function restart(fromHere) {
    origin = fromHere ? [x, y] : [...seedStart];
    x = origin[0];
    y = origin[1];
    lastX = x;
    lastY = y;
    n = 0;
    hist.fill(0);
    max = 0;
    occupied = 0;
    replayed = 0;
    replayTarget = 0;
    recentCount = 0;
    extent = 1.04 * Math.max(...box(p));
    advance(BURST);
  }

  function setParams(next = {}) {
    const before = `${p.a},${p.b},${p.c},${p.d},${cutoff}`;
    for (const key of ['a', 'b', 'c', 'd']) {
      if (next[key] !== undefined) p[key] = Math.max(-10, Math.min(10, number(next[key], p[key])));
    }
    if (next.transient !== undefined) cutoff = Math.max(0, Math.min(BURST - 1, Math.round(number(next.transient, cutoff))));
    return `${p.a},${p.b},${p.c},${p.d},${cutoff}` !== before;
  }
  setParams({ a, b, c, d, transient });
  restart(false);

  return {
    /**
     * One step: a batch of hops. Every BEAT steps it reports the latest hop for the music:
     * { x, y, crossed, density }, where `crossed` says the hop changed sides (x changed sign)
     * and `density` is the brightness of the cell it landed in. Otherwise null.
     */
    step(dt) {
      advance(hopsForTick(n));
      t += Number.isFinite(dt) && dt > 0 ? dt : 0;
      ticks++;
      if (ticks % BEAT !== 0) return null;
      return {
        x, y,
        crossed: (lastX < 0 && x > 0) || (lastX > 0 && x < 0),
        density: brightness(hist[cell(x, y)], max),
      };
    },

    /** New settings clear the picture and start it again from the seed's starting point. */
    setParams(next) {
      if (setParams(next)) restart(false);
    },

    /** Clear the picture and count again from where the point is now, cutoff included. */
    clearFromHere() { restart(true); },

    /**
     * After restore(): make up to `budget` of the hops that rebuild the picture.
     * Returns how many are still to do.
     */
    catchUp(budget = Infinity) {
      const todo = Math.min(budget, replayTarget - replayed);
      if (todo > 0) {
        hopMany(replayX, replayY, replayed, todo, false);
        replayX = outX;
        replayY = outY;
        replayed += todo;
      }
      return replayTarget - replayed;
    },
    get pending() { return replayTarget - replayed; },

    get time() { return t; },
    /** Hops made since the picture was last started. */
    get hops() { return n; },
    /** Landings that should be in the picture (all of them are once `pending` is 0). */
    get landings() { return Math.max(0, Math.min(n, CAP) - cutoff); },
    get complete() { return n >= CAP; },
    get point() { return [x, y]; },
    get origin() { return [...origin]; },
    get params() { return { ...p, transient: cutoff }; },
    get extent() { return extent; },
    get max() { return max; },
    get occupied() { return occupied; },
    get guards() { return guards; },
    /** The live grid of counts, row by row from the top. Read only. */
    hist,
    /** The latest landings as x, y pairs, and how many of them are valid. */
    recent,
    get recentCount() { return recentCount; },
    /** The count in the cell holding the point (px, py). */
    countAt: (px, py) => hist[cell(px, py)],

    /** Back to the seed's starting point at time zero. */
    reset() {
      t = 0;
      ticks = 0;
      guards = 0;
      restart(false);
    },

    /** Everything needed to continue this exact run later (with the same seed and settings). */
    snapshot() {
      return { t, k: ticks, n, x, y, ox: origin[0], oy: origin[1] };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object') return false;
      const values = ['t', 'k', 'n', 'x', 'y', 'ox', 'oy'].map((key) => (typeof snap[key] === 'number' ? snap[key] : NaN));
      if (!values.every(Number.isFinite)) return false;
      const [st, sk, sn, sx, sy, sox, soy] = values;
      if (st < 0 || sk < 0 || sn < 0 || sn > 1e13 || Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sox), Math.abs(soy)) > 1e6) return false;
      t = st;
      ticks = Math.round(sk);
      n = Math.round(sn);
      x = sx;
      y = sy;
      lastX = x;
      lastY = y;
      origin = [sox, soy];
      hist.fill(0);
      max = 0;
      occupied = 0;
      recentCount = 0;
      extent = 1.04 * Math.max(...box(p));
      replayed = 0;
      replayTarget = Math.min(n, CAP);
      replayX = sox;
      replayY = soy;
      return true;
    },
  };
}
