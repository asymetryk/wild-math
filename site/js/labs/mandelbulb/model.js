// Mandelbulb model. A point c of space is tested by the iteration
//
//   v → vⁿ + c, starting from v = 0 (so v₁ = c),
//
// where "v to the n" is the White–Nylander power: write v = (x, y, z) with
//
//   r = |v|,  θ = arccos(z / r)  (the angle measured FROM THE Z AXIS),  φ = atan2(y, x),
//   vⁿ = rⁿ · (sin nθ · cos nφ, sin nθ · sin nφ, cos nθ).
//
// c counts as inside when none of v₁ … v_N is further than 2 from the centre. The surface of
// that solid is found by stepping along rays with an ESTIMATE of the distance to it,
//
//   d ≈ ½ · r · ln(r / 2) / r′,   r′ → n · rⁿ⁻¹ · r′ + 1,
//
// taken at the last step computed (step N, or sooner once r has passed 16). For the
// Mandelbrot set the same formula is half of a proven bound; for this map, which stretches
// by different amounts in different directions, it is a rule of thumb. Dividing r by the
// escape radius 2 makes the estimate fall to zero exactly at the surface of the N-step solid.
// The fragment shader in renderers.js repeats estimateAt(), march() and shadeRay() line for
// line; the constants below are pasted into it so the two cannot drift apart.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

/** Past this distance an orbit never returns (proved in the explorer). */
export const BAILOUT = 2;
/** An orbit is not followed beyond this distance: its powers would overflow 32-bit shader arithmetic. */
export const FAR = 16;
/** The stretching r′ is capped here for the same reason. A capped r′ gives an estimate below a hundred-millionth: on the surface, for drawing. */
export const DR_MAX = 1e24;
/** Below this length a point is treated as the centre: its power is the centre. */
export const TINY = 1e-20;
export const MIN_POWER = 2;
export const MAX_POWER = 12;
export const MIN_ITERATIONS = 2;
export const MAX_ITERATIONS = 16;
/** Share of the estimated distance taken at each step along a ray. */
export const STEP = 0.9;
/** A ray that runs out of steps this close to the surface (in pixels) is drawn as a hit. */
export const NEAR_MISS = 6;
/** How much of the surface colour is left in the darkest shadow. */
export const AMBIENT = 0.24;
/**
 * Colour: the ramp runs from trap = TRAP_LOW · (1 − 1/n) to trap = TRAP_HIGH, where trap is the
 * closest the orbit came back to the centre. Higher powers return less closely, hence the n.
 */
export const TRAP_LOW = 0.55;
export const TRAP_HIGH = 1.2;
/** Height of the light above the line of sight, as sine and cosine of 35°. */
export const LIGHT_UP = Math.sin((35 * Math.PI) / 180);
export const LIGHT_FLAT = Math.cos((35 * Math.PI) / 180);

/** The two picture qualities. `steps` is the most steps along one ray, `detail` the size of the smallest feature in pixels. */
export const QUALITY = {
  reduced: { steps: 72, detail: 1.5, glSize: 448, cpuSize: 240 },
  full: { steps: 180, detail: 0.8, glSize: 1152, cpuSize: 400 },
};

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const whole = (v, low, high, fallback) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), low, high) : fallback);

/** Every point of the Mandelbulb of power n lies within this distance of the centre: 2^(1/(n−1)). */
export const boundRadius = (n) => 2 ** (1 / (n - 1));

/** The pattern repeats this many times around the z axis. */
export const sectors = (n) => n - 1;

/** v to the n, by the convention above. The centre goes to the centre. */
export function bulbPower([x, y, z], n) {
  const r = Math.hypot(x, y, z);
  if (!(r > TINY)) return [0, 0, 0];
  const theta = n * Math.acos(clamp(z / r, -1, 1));
  const phi = n * Math.atan2(y, x);
  const s = r ** n * Math.sin(theta);
  return [s * Math.cos(phi), s * Math.sin(phi), r ** n * Math.cos(theta)];
}

/** The first `count` points v₁, v₂, … of the orbit of c (it stops early once a point passes `stopAt`). */
export function orbit(c, n, count, stopAt = 1e6) {
  const points = [];
  let v = [0, 0, 0];
  for (let k = 0; k < count; k++) {
    const p = bulbPower(v, n);
    v = [p[0] + c[0], p[1] + c[1], p[2] + c[2]];
    points.push(v);
    if (!(Math.hypot(...v) <= stopAt)) break;
  }
  return points;
}

/** The step at which the orbit of c first passes distance 2, or 0 if it has not within N steps. */
export function escapeStep(c, n, N) {
  let v = [0, 0, 0];
  for (let k = 1; k <= N; k++) {
    const p = bulbPower(v, n);
    v = [p[0] + c[0], p[1] + c[1], p[2] + c[2]];
    if (Math.hypot(v[0], v[1], v[2]) > BAILOUT) return k;
  }
  return 0;
}

// Results of the last estimateAt() call, kept outside the function so the inner loop of the
// renderer makes no objects.
let lastTrap = 0;
let lastEscapedAt = 0;

/**
 * The estimated distance from c to the surface of the N-step solid: 0 if c is inside (not
 * past 2 within N steps), positive otherwise. Also records the escape step and, for colour,
 * the closest the orbit came back to the centre after its first step.
 */
export function estimateAt(cx, cy, cz, n, N) {
  let x = cx;
  let y = cy;
  let z = cz;
  let dr = 1;
  let r = Math.sqrt(x * x + y * y + z * z);
  let trap = 4;
  let escapedAt = 0;
  for (let k = 1; ; k++) {
    if (escapedAt === 0) {
      if (r > BAILOUT) escapedAt = k;
      else if (k > 1 && r < trap) trap = r;
    }
    if (k >= N || r > FAR) break;
    let rn1 = 0;
    let px = 0;
    let py = 0;
    let pz = 0;
    if (r > TINY) {
      rn1 = r ** (n - 1);
      const rn = rn1 * r;
      const theta = n * Math.acos(Math.max(-1, Math.min(1, z / r)));
      const phi = n * Math.atan2(y, x);
      const s = rn * Math.sin(theta);
      px = s * Math.cos(phi);
      py = s * Math.sin(phi);
      pz = rn * Math.cos(theta);
    }
    dr = n * rn1 * dr + 1;
    if (dr > DR_MAX) dr = DR_MAX;
    x = px + cx;
    y = py + cy;
    z = pz + cz;
    r = Math.sqrt(x * x + y * y + z * z);
  }
  lastTrap = trap;
  lastEscapedAt = escapedAt;
  if (escapedAt === 0) return 0;
  return (0.5 * r * Math.log(r / BAILOUT)) / dr;
}

/** estimateAt() with its side results, for tests and anything not in a hurry. */
export function distanceEstimate(c, n, N) {
  const distance = estimateAt(c[0], c[1], c[2], n, N);
  return { distance, inside: lastEscapedAt === 0, escapedAt: lastEscapedAt, trap: lastTrap };
}

// Results of the last march() call.
let marchT = 0;
let marchSteps = 0;
let marchD = 0;

/**
 * Step along the ray o + t·d from t0 towards t1, each time by STEP times the estimated
 * distance, until the estimate falls below max(minEps, pixel · t).
 * Returns true for a hit; the distance reached and the steps taken are read with marched().
 */
export function march(ox, oy, oz, dx, dy, dz, t0, t1, n, N, maxSteps, pixel, minEps) {
  let t = t0;
  let d = 0;
  let eps = minEps;
  let hit = false;
  let steps = 0;
  let out = false;
  for (; steps < maxSteps; steps++) {
    d = estimateAt(ox + dx * t, oy + dy * t, oz + dz * t, n, N);
    eps = Math.max(minEps, pixel * t);
    if (d < eps) { hit = true; break; }
    t += d * STEP;
    if (t > t1) { out = true; break; }
  }
  if (!hit && !out && d < NEAR_MISS * eps) hit = true;
  marchT = t;
  marchSteps = steps;
  marchD = d;
  return hit;
}

export const marched = () => ({ t: marchT, steps: marchSteps, estimate: marchD });

// ---------- the picture: one ray per pixel

/** Position t in [0, 1] along a ramp of colour stops (each [r, g, b] in 0–1), written into out. */
function rampAt(stops, t, out) {
  const x = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * f;
  out[1] = a[1] + (b[1] - a[1]) * f;
  out[2] = a[2] + (b[2] - a[2]) * f;
}

const hexToUnit = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/**
 * Everything a renderer needs for one picture, worked out once.
 *
 * @param {object} o
 * @param {{eye: number[], right: number[], up: number[]}} o.basis  the camera's unit vectors
 * @param {number} o.zoom
 * @param {number} o.power  n
 * @param {number} o.iterations  N
 * @param {number} o.light  degrees round from the line of sight: 0 lights the front, 90 comes from the right, 180 from behind
 * @param {number} o.shade  0–1, how strongly crevices are darkened
 * @param {'reduced'|'full'} o.quality
 * @param {number} o.size  pixels along one side of the picture
 * @param {{bg: string, stops: string[]}} o.palette
 */
export function makeScene({ basis, zoom, power, iterations, light, shade, quality, size, palette }) {
  const n = whole(power, MIN_POWER, MAX_POWER, 8);
  const N = whole(iterations, MIN_ITERATIONS, MAX_ITERATIONS, 8);
  const q = QUALITY[quality] ?? QUALITY.reduced;
  const bound = boundRadius(n);
  const frame = 1.12 * bound; // the radius that fills the picture at zoom 1
  const dist = 3 * frame;
  const tan = frame / (dist * Math.max(0.05, zoom));
  const a = (clamp(Number(light) || 0, -180, 180) * Math.PI) / 180;
  const lx = Math.sin(a) * LIGHT_FLAT;
  const ly = LIGHT_UP;
  const lz = Math.cos(a) * LIGHT_FLAT;
  const { eye, right, up } = basis;
  return {
    n, N, bound, dist, tan, size,
    eye, right, up,
    steps: q.steps,
    pixel: (q.detail * 2 * tan) / size,
    minEps: 2e-6,
    light: [0, 1, 2].map((k) => right[k] * lx + up[k] * ly + eye[k] * lz),
    shade: clamp(Number(shade) || 0, 0, 1),
    bg: hexToUnit(palette.bg),
    stops: palette.stops.map(hexToUnit),
  };
}

const colour = [0, 0, 0];
const TETRA = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]];

/**
 * The colour seen along the ray through (u, v), each from −1 to 1 with v upwards, written
 * into out as red, green and blue in 0–1. Returns true if the ray met the surface.
 */
export function shadeRay(scene, u, v, out) {
  const { n, N, eye, right, up, dist, tan, bound, bg } = scene;
  let dx = -eye[0] + (u * right[0] + v * up[0]) * tan;
  let dy = -eye[1] + (u * right[1] + v * up[1]) * tan;
  let dz = -eye[2] + (u * right[2] + v * up[2]) * tan;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  dx /= len;
  dy /= len;
  dz /= len;
  const ox = eye[0] * dist;
  const oy = eye[1] * dist;
  const oz = eye[2] * dist;
  out[0] = bg[0];
  out[1] = bg[1];
  out[2] = bg[2];
  // Only the part of the ray inside the ball that holds the whole shape needs testing.
  const b = ox * dx + oy * dy + oz * dz;
  const disc = b * b - (dist * dist - bound * bound);
  if (!(disc > 0)) return false;
  const root = Math.sqrt(disc);
  const t0 = Math.max(0, -b - root);
  const t1 = -b + root;
  if (!march(ox, oy, oz, dx, dy, dz, t0, t1, n, N, scene.steps, scene.pixel, scene.minEps)) return false;
  const t = marchT;
  const eps = Math.max(scene.minEps, scene.pixel * t);
  // Stand back one pixel from the surface, so the samples around the point are mostly outside.
  const px = ox + dx * (t - eps);
  const py = oy + dy * (t - eps);
  const pz = oz + dz * (t - eps);
  estimateAt(px, py, pz, n, N);
  const trap = lastTrap;
  // The surface normal: the direction in which the estimated distance grows fastest.
  const hh = 0.7 * eps;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let k = 0; k < 4; k++) {
    const e = TETRA[k];
    const d = estimateAt(px + e[0] * hh, py + e[1] * hh, pz + e[2] * hh, n, N);
    nx += e[0] * d;
    ny += e[1] * d;
    nz += e[2] * d;
  }
  const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (nl > 0) {
    nx /= nl;
    ny /= nl;
    nz /= nl;
  } else {
    nx = -dx;
    ny = -dy;
    nz = -dz;
  }
  // Crevices: a little way out along the normal, open space would give an estimate about as
  // large as the distance walked. Where it gives much less, something is close by.
  const reach = 0.02 * bound + 3 * eps;
  let occluded = 0;
  let weight = 1;
  for (let k = 1; k <= 4; k++) {
    const far = k * reach;
    const d = estimateAt(px + nx * far, py + ny * far, pz + nz * far, n, N);
    occluded += weight * Math.max(0, 1 - (2 * d) / far);
    weight *= 0.6;
  }
  const open = clamp(1 - scene.shade * 0.6 * occluded, 0.04, 1);
  const L = scene.light;
  const lit = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  // a small highlight where the surface mirrors the light towards the eye
  let hx = L[0] - dx;
  let hy = L[1] - dy;
  let hz = L[2] - dz;
  const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
  hx /= hl;
  hy /= hl;
  hz /= hl;
  const gloss = 0.22 * Math.max(0, nx * hx + ny * hy + nz * hz) ** 24;
  const low = TRAP_LOW * (1 - 1 / scene.n);
  rampAt(scene.stops, (trap - low) / (TRAP_HIGH - low), colour);
  const bright = (AMBIENT + (1 - AMBIENT) * lit) * open;
  // Far parts sink a little into the background, as a cue to depth.
  const fog = 0.3 * clamp((t - t0) / Math.max(1e-9, t1 - t0), 0, 1);
  for (let k = 0; k < 3; k++) {
    const c = Math.min(1, colour[k] * bright + gloss * open);
    out[k] = c + (bg[k] - c) * fog;
  }
  return true;
}

// ---------- the scanning ray, for Play and the music

/** Simulation steps between two scanning rays: four a second. */
export const PROBE_EVERY = 30;
/** Scanning rays in each of the n − 1 matching sectors around the z axis. */
export const PER_SECTOR = 8;
/** The latitude of the scan, in degrees, for each lap in turn. */
export const LAP_LATITUDES = [0, 30, -30, 60];
const PROBE_STEPS = 220;
const PROBE_EPS = 1e-4;

/**
 * Scanning ray number k for power n: it starts outside the shape and travels straight at the
 * centre, which is always inside, so it always arrives somewhere. Reports where.
 */
export function probe(k, n, N) {
  const perLap = PER_SECTOR * sectors(n);
  const lap = Math.floor(k / perLap);
  const j = k - lap * perLap;
  const latitude = LAP_LATITUDES[lap % LAP_LATITUDES.length];
  const longitude = (360 * j) / perLap;
  const lat = (latitude * Math.PI) / 180;
  const lon = (longitude * Math.PI) / 180;
  const u = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const start = boundRadius(n) + 0.25;
  march(u[0] * start, u[1] * start, u[2] * start, -u[0], -u[1], -u[2], 0, start, n, N, PROBE_STEPS, 0, PROBE_EPS);
  const radius = clamp(start - marchT, 0, start);
  return {
    k, lap, j, perLap,
    sector: Math.floor(j / PER_SECTOR), inSector: j % PER_SECTOR,
    latitude, longitude,
    radius, steps: marchSteps,
    point: [u[0] * radius, u[1] * radius, u[2] * radius],
  };
}

const DEFAULTS = { power: 8, iterations: 8 };

/**
 * The lab's simulation. The shape itself does not move; time drives the scanning ray, four
 * rays a second, each lap going once around the z axis at one latitude.
 */
export function createMandelbulb({ power = 8, iterations = 8 } = {}) {
  let n = DEFAULTS.power;
  let N = DEFAULTS.iterations;
  let t = 0; // seconds on screen
  let count = 0; // steps taken
  let cache = null; // the rays of the current lap, worked out when asked for

  function setParams(p = {}) {
    const nextN = p.power === undefined ? n : whole(p.power, MIN_POWER, MAX_POWER, n);
    const nextIterations = p.iterations === undefined ? N : whole(p.iterations, MIN_ITERATIONS, MAX_ITERATIONS, N);
    if (nextN !== n || nextIterations !== N) cache = null;
    n = nextN;
    N = nextIterations;
  }
  setParams({ power, iterations });

  /** Index of the latest scanning ray: ray 0 is sent at time 0. */
  const current = () => Math.floor(count / PROBE_EVERY);

  /** The rays of the current lap so far, oldest first. The last one is the current ray. */
  function lapSoFar() {
    const k = current();
    const perLap = PER_SECTOR * sectors(n);
    const first = Math.floor(k / perLap) * perLap;
    const key = `${n}:${N}:${first}`;
    if (!cache || cache.key !== key) cache = { key, rays: [] };
    while (cache.rays.length < k - first + 1) cache.rays.push(probe(first + cache.rays.length, n, N));
    if (cache.rays.length > k - first + 1) cache.rays.length = k - first + 1;
    return cache.rays;
  }

  return {
    setParams,
    get time() { return t; },
    get steps() { return count; },
    get power() { return n; },
    get iterations() { return N; },
    get probeIndex() { return current(); },
    lapSoFar,
    /** The current scanning ray. */
    probe: () => lapSoFar().at(-1),

    /** One tick. Every PROBE_EVERY ticks a new scanning ray is sent and reported. */
    step(dt) {
      t += Number.isFinite(dt) && dt > 0 ? dt : 0;
      count++;
      if (count % PROBE_EVERY !== 0) return null;
      return [{ type: 'probe', ...lapSoFar().at(-1) }];
    },

    reset() {
      t = 0;
      count = 0;
      cache = null;
    },

    snapshot: () => ({ t, n: count }),

    restore(snap) {
      try {
        if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
        const time = Number(snap.t);
        const steps = Number(snap.n);
        if (!Number.isFinite(time) || time < 0 || !Number.isInteger(steps) || steps < 0 || steps > 1e12) return false;
        t = time;
        count = steps;
        cache = null;
        return true;
      } catch {
        return false;
      }
    },
  };
}
