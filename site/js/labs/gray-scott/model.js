// Gray–Scott reaction and diffusion on a square grid.
//
//   ∂u/∂t = Du·∇²u − u·v² + F·(1 − u)
//   ∂v/∂t = Dv·∇²v + u·v² − (F + k)·v
//
// Numerical scheme, fixed: forward Euler with time step 1 on cells of width 1, the five-point
// Laplacian (four neighbours minus four times the cell), and edges that wrap around, so the
// left column touches the right one and the top row touches the bottom one.
//
// The amounts are kept as 32-bit floats. Each new value is worked out in double precision and
// then rounded to 32 bits when stored, which every browser does the same way, so a saved grid
// (the raw 32-bit values) continues exactly as the original would have.
// After every step both amounts are clamped to the range 0 to 1, and a value that is not a
// number becomes 0, so nothing non-finite can spread.
//
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { stream } from '../../core/rng.js';
import { bytesToBase64, base64ToBytes } from '../../core/codec.js';

export const SIZE = 128;
export const CELLS = SIZE * SIZE;
/** The fixed time step and cell width. */
export const TIME_STEP = 1;
/** Forward Euler with time step 1 is stable for diffusion alone only up to D = 1/4. */
export const MAX_DIFFUSION = 0.25;
export const MAX_SPEED = 16;

/** Music: a playhead crosses the grid in COLUMN_BANDS strides, reading ROW_BANDS blocks each time. */
export const COLUMN_BANDS = 16;
export const ROW_BANDS = 8;
export const BEAT_TICKS = 30; // simulation ticks (of 1/120 s) per stride: four strides a second

/** Cells holding more than this much V count as part of a patch. */
export const PATCH_LEVEL = 0.1;

const finiteOr = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const mod = (a, n) => ((a % n) + n) % n;

/**
 * One forward Euler step of size 1 from (u, v) into (u2, v2) on a wrapped size × size grid.
 * Exported so the tests can check single steps against numbers worked out by hand.
 */
export function stepGrid(u, v, u2, v2, size, F, k, Du, Dv) {
  const drain = F + k;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    const up = (y === 0 ? size - 1 : y - 1) * size;
    const down = (y === size - 1 ? 0 : y + 1) * size;
    for (let x = 0; x < size; x++) {
      const i = row + x;
      const left = row + (x === 0 ? size - 1 : x - 1);
      const right = row + (x === size - 1 ? 0 : x + 1);
      const a = u[i];
      const b = v[i];
      const reaction = a * b * b;
      const na = a + Du * (u[left] + u[right] + u[up + x] + u[down + x] - 4 * a) - reaction + F * (1 - a);
      const nb = b + Dv * (v[left] + v[right] + v[up + x] + v[down + x] - 4 * b) + reaction - drain * b;
      u2[i] = na >= 0 ? (na > 1 ? 1 : na) : 0;
      v2[i] = nb >= 0 ? (nb > 1 ? 1 : nb) : 0;
    }
  }
}

/** The five-point Laplacian of one cell on a wrapped grid. */
export function laplacianAt(field, size, x, y) {
  const at = (cx, cy) => field[mod(cy, size) * size + mod(cx, size)];
  return at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) - 4 * at(x, y);
}

/**
 * Patches of V: groups of cells above `level` joined edge to edge, counted across the wrapped
 * edges. Returns how many there are, the share of the grid they cover and the largest one's
 * share of the grid.
 */
export function patches(v, size = SIZE, level = PATCH_LEVEL) {
  const cells = size * size;
  const seen = new Uint8Array(cells);
  const stack = new Int32Array(cells);
  let count = 0;
  let covered = 0;
  let largest = 0;
  for (let start = 0; start < cells; start++) {
    if (seen[start] || !(v[start] > level)) continue;
    count++;
    let area = 0;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top > 0) {
      const i = stack[--top];
      area++;
      const x = i % size;
      const row = i - x;
      for (let n = 0; n < 4; n++) {
        const j = n === 0 ? row + (x === 0 ? size - 1 : x - 1)
          : n === 1 ? row + (x === size - 1 ? 0 : x + 1)
            : n === 2 ? (row === 0 ? cells - size : row - size) + x
              : (row === cells - size ? 0 : row + size) + x;
        if (!seen[j] && v[j] > level) { seen[j] = 1; stack[top++] = j; }
      }
    }
    covered += area;
    if (area > largest) largest = area;
  }
  return { count, cover: covered / cells, largest: largest / cells };
}

/** The mean of a field. */
export function mean(field) {
  let sum = 0;
  for (let i = 0; i < field.length; i++) sum += field[i];
  return sum / field.length;
}

const floatsToText = (values) => bytesToBase64(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));

/** Reverse of floatsToText. Null unless the text holds exactly `length` amounts between 0 and 1. */
function textToFloats(text, length) {
  const bytes = base64ToBytes(text);
  if (!bytes || bytes.length !== length * 4) return null;
  const values = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  for (let i = 0; i < values.length; i++) if (!(values[i] >= 0 && values[i] <= 1)) return null;
  return values;
}

export const STARTS = ['scatter', 'centre', 'few', 'crowd'];
const DABS = { scatter: 14, centre: 1, few: 4, crowd: 60 };

/**
 * @param {{seed: string|number, params: {feed: number, kill: number, diffusionU: number, diffusionV: number, speed?: number, start?: string}}} options
 */
export function createGrayScott({ seed, params }) {
  let u = new Float32Array(CELLS);
  let v = new Float32Array(CELLS);
  let u2 = new Float32Array(CELLS);
  let v2 = new Float32Array(CELLS);
  let F = 0.0367;
  let k = 0.0649;
  let Du = 0.16;
  let Dv = 0.08;
  let speed = 8;
  let start = null;
  let t = 0;
  let ticks = 0; // calls of step() since the start
  let steps = 0; // Euler steps since the start
  let scatters = 0; // presses of "Scatter seeds", so each press lands somewhere new

  function blank() {
    u.fill(1);
    v.fill(0);
  }

  /** A round dab: food down to a half, V up to a quarter, with a little unevenness from the seed. */
  function dab(cx, cy, radius, rand) {
    const reach = Math.ceil(radius);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = mod(Math.round(cy) + dy, SIZE) * SIZE + mod(Math.round(cx) + dx, SIZE);
        u[i] = 0.5 + 0.04 * (rand() - 0.5);
        v[i] = 0.25 + 0.04 * (rand() - 0.5);
      }
    }
  }

  function seedGrid() {
    blank();
    const rand = stream(seed, `start:${start}`);
    if (start === 'centre') {
      dab(SIZE / 2, SIZE / 2, 4, rand);
    } else {
      const count = DABS[start] ?? DABS.scatter;
      for (let n = 0; n < count; n++) dab(rand() * SIZE, rand() * SIZE, 3 + rand() * 3, rand);
    }
    steps = 0;
  }

  function setParams(p = {}) {
    if (p.feed !== undefined) F = Math.min(0.2, Math.max(0, finiteOr(p.feed, F)));
    if (p.kill !== undefined) k = Math.min(0.2, Math.max(0, finiteOr(p.kill, k)));
    if (p.diffusionU !== undefined) Du = Math.min(MAX_DIFFUSION, Math.max(0, finiteOr(p.diffusionU, Du)));
    if (p.diffusionV !== undefined) Dv = Math.min(MAX_DIFFUSION, Math.max(0, finiteOr(p.diffusionV, Dv)));
    if (p.speed !== undefined) speed = Math.min(MAX_SPEED, Math.max(1, Math.round(finiteOr(p.speed, speed))));
    const nextStart = STARTS.includes(p.start) ? p.start : (start ?? 'scatter');
    if (nextStart !== start) {
      start = nextStart;
      seedGrid(); // a different starting pattern begins the picture again
    }
  }
  setParams(params);

  /** Run `count` Euler steps without touching the clock. */
  function advance(count) {
    for (let n = 0; n < count; n++) {
      stepGrid(u, v, u2, v2, SIZE, F, k, Du, Dv);
      let swap = u; u = u2; u2 = swap;
      swap = v; v = v2; v2 = swap;
    }
    steps += count;
  }

  /** Mean amount of V in each of the ROW_BANDS blocks of one playhead stride, top to bottom. */
  function bandLevels(band) {
    const width = SIZE / COLUMN_BANDS;
    const height = SIZE / ROW_BANDS;
    const x0 = mod(band, COLUMN_BANDS) * width;
    const levels = [];
    for (let r = 0; r < ROW_BANDS; r++) {
      let sum = 0;
      for (let y = r * height; y < (r + 1) * height; y++) {
        for (let x = x0; x < x0 + width; x++) sum += v[y * SIZE + x];
      }
      levels.push(sum / (width * height));
    }
    return levels;
  }

  /**
   * One tick of the frame's clock: `speed` Euler steps. Every BEAT_TICKS ticks the playhead
   * moves one stride to the right and the tick returns what it reads there, for the music.
   */
  function step(dt) {
    advance(speed);
    t += dt;
    ticks++;
    if (ticks % BEAT_TICKS !== 0) return null;
    const band = (ticks / BEAT_TICKS - 1) % COLUMN_BANDS;
    return { band, levels: bandLevels(band), meanV: mean(v) };
  }

  return {
    step,
    advance,
    setParams,
    size: SIZE,
    get time() { return t; },
    get steps() { return steps; },
    /** Live fields, row by row. Read only: they are swapped at every step, so fetch them each time. */
    get u() { return u; },
    get v() { return v; },
    /** The stride the playhead is reading, 0 at the left, and how far through it the clock is. */
    get playhead() { return (ticks / BEAT_TICKS) % COLUMN_BANDS; },
    bandLevels,
    meanV: () => mean(v),
    patches: (level = PATCH_LEVEL) => patches(v, SIZE, level),

    reset() {
      seedGrid();
      t = 0;
      ticks = 0;
      scatters = 0;
    },

    /** Blank grid: food everywhere, no V. It stays blank until some V is added. */
    clear() {
      blank();
    },

    /** Add V with a soft round brush centred on a point given in cells (fractions allowed). */
    paint(x, y, radius = 3.5, strength = 0.5) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const reach = Math.ceil(radius);
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const d2 = (dx * dx + dy * dy) / (radius * radius);
          if (d2 >= 1) continue;
          const i = mod(cy + dy, SIZE) * SIZE + mod(cx + dx, SIZE);
          const amount = strength * (1 - d2);
          if (amount > v[i]) v[i] = amount;
        }
      }
    },

    /** One dab in the middle of the grid. */
    dropCentre(radius = 4) {
      dab(SIZE / 2, SIZE / 2, radius, stream(seed, `centre:${steps}`));
    },

    /** A handful of dabs at places chosen by the seed; each press lands somewhere new. */
    scatter(count = 8) {
      const rand = stream(seed, `scatter:${scatters++}`);
      for (let n = 0; n < count; n++) dab(rand() * SIZE, rand() * SIZE, 3 + rand() * 3, rand);
    },

    /** Everything needed to continue this exact run: both grids as raw 32-bit values. */
    snapshot() {
      return { kind: 'gray-scott-1', size: SIZE, t, ticks, steps, scatters, u: floatsToText(u), v: floatsToText(v) };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || snap.kind !== 'gray-scott-1' || snap.size !== SIZE) return false;
      const nextU = textToFloats(snap.u, CELLS);
      const nextV = textToFloats(snap.v, CELLS);
      if (!nextU || !nextV) return false;
      const whole = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
      const nextTicks = whole(snap.ticks);
      const nextSteps = whole(snap.steps);
      if (nextTicks === null || nextSteps === null || !Number.isFinite(snap.t) || snap.t < 0) return false;
      u = nextU;
      v = nextV;
      t = snap.t;
      ticks = nextTicks;
      steps = nextSteps;
      scatters = whole(snap.scatters) ?? 0;
      return true;
    },
  };
}
