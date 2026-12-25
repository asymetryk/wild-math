// Three-body model: three point masses in a plane, each pulled by the other two with
// Newton's gravity (G = 1), seen from the frame in which their centre of mass is at rest.
//
//   acceleration of body i = Σ over the other two of  m_j · (r_j − r_i) / |r_j − r_i|³
//
// Time moves in fixed internal steps of H = 0.0025 with a fourth-order rule that keeps the
// energy error bounded on calm orbits (Yoshida's composition of the leapfrog step). When two
// bodies come close the step is halved, again and again, and joins the H grid afterwards.
// Gravity is never softened: if even the smallest step is too coarse the run is declared a
// collision, held for a moment and launched again.
//
// A twin system can start a tiny distance away, so the two futures can be compared.
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { bytesToBase64, base64ToBytes } from '../../core/codec.js';

/** Model time covered by one internal step on a calm orbit. */
export const H = 0.0025;
/** A step may be halved this many times before the run counts as a collision. */
export const K_MAX = 24;
/** The step is kept below this fraction of the shortest free-fall time of any pair. */
export const ETA = 0.01;
/** No more than this many reduced steps inside one H. */
export const MAX_SUBSTEPS = 20000;
/** Trail samples kept (one every RECORD_EVERY internal steps, for both systems). */
export const TRAIL = 1500;
export const RECORD_EVERY = 4;
/** Trail coordinates are stored as 16-bit integers, this many to the unit. */
export const TRAIL_SCALE = 1000;
/** A coordinate beyond this is treated as lost and the run is launched again. */
export const LIMIT = 1e5;
/** Frame steps a collision is held on screen before the relaunch (3 seconds). */
export const COLLISION_HOLD = 360;
/** Frame steps the run continues after an escape before the relaunch (8 seconds). */
export const ESCAPE_HOLD = 960;
/** Line-ups remembered for the readout. */
export const WORD = 24;

const PAIRS = [[0, 1], [0, 2], [1, 2]];
const ECLIPSE_ARM = 0.01; // the triangle must have opened this far (scaled area) to line up again
const NEAR_FRACTION = 0.5; // a close pass is closer than this fraction of the mean distance
const NEAR_GAP = 48; // internal steps between two close-pass events of the same pair
const ESCAPE_RATIO = 5;

export const SCENES = ['eight', 'lagrange', 'euler', 'pythagoras', 'moon', 'scatter'];

/** The masses each starting arrangement was designed for. */
export const SCENE_MASSES = {
  eight: [1, 1, 1],
  lagrange: [1, 1, 1],
  euler: [1, 1, 1],
  pythagoras: [3, 4, 5],
  moon: [5, 0.05, 0.01],
  scatter: [1, 1, 1],
};

/** One period of the figure-eight with equal masses and speed 1 (model time). */
export const EIGHT_PERIOD = 6.32591398;

// ---------- the equations

/**
 * Accelerations of the three bodies. `y` holds x1, y1, x2, y2, x3, y3 (and anything after),
 * `m` the three masses; the six accelerations are written to `out`.
 * Returns the smallest r³ / (m_i + m_j) over the pairs: the square of the shortest
 * free-fall time scale, which sets how small the step must be.
 */
export function accelerations(y, m, out = new Float64Array(6)) {
  out[0] = out[1] = out[2] = out[3] = out[4] = out[5] = 0;
  let least = Infinity;
  for (let p = 0; p < 3; p++) {
    const i = PAIRS[p][0];
    const j = PAIRS[p][1];
    const dx = y[2 * j] - y[2 * i];
    const dy = y[2 * j + 1] - y[2 * i + 1];
    const r2 = dx * dx + dy * dy;
    const r3 = r2 * Math.sqrt(r2);
    const tau2 = r3 / (m[i] + m[j]);
    if (tau2 < least) least = tau2;
    out[2 * i] += (m[j] * dx) / r3;
    out[2 * i + 1] += (m[j] * dy) / r3;
    out[2 * j] -= (m[i] * dx) / r3;
    out[2 * j + 1] -= (m[i] * dy) / r3;
  }
  return least;
}

function leastTau2(y, m) {
  let least = Infinity;
  for (let p = 0; p < 3; p++) {
    const i = PAIRS[p][0];
    const j = PAIRS[p][1];
    const dx = y[2 * j] - y[2 * i];
    const dy = y[2 * j + 1] - y[2 * i + 1];
    const r2 = dx * dx + dy * dy;
    const tau2 = (r2 * Math.sqrt(r2)) / (m[i] + m[j]);
    if (tau2 < least) least = tau2;
  }
  return least;
}

/** Distance between the two bodies of pair p (0: 1 and 2, 1: 1 and 3, 2: 2 and 3). */
function pairDistance(y, p) {
  const dx = y[2 * PAIRS[p][1]] - y[2 * PAIRS[p][0]];
  const dy = y[2 * PAIRS[p][1] + 1] - y[2 * PAIRS[p][0] + 1];
  return Math.sqrt(dx * dx + dy * dy);
}

/** Total energy: energy of motion minus the three pair terms m_i·m_j / distance. */
export function energy(y, m) {
  let e = 0;
  for (let i = 0; i < 3; i++) e += 0.5 * m[i] * (y[6 + 2 * i] * y[6 + 2 * i] + y[7 + 2 * i] * y[7 + 2 * i]);
  for (let p = 0; p < 3; p++) e -= (m[PAIRS[p][0]] * m[PAIRS[p][1]]) / pairDistance(y, p);
  return e;
}

/** Total angular momentum about the origin. */
export function angularMomentum(y, m) {
  let l = 0;
  for (let i = 0; i < 3; i++) l += m[i] * (y[2 * i] * y[7 + 2 * i] - y[2 * i + 1] * y[6 + 2 * i]);
  return l;
}

/** Centre of mass (x, y) and its velocity (vx, vy). */
export function centreOfMass(y, m) {
  const total = m[0] + m[1] + m[2];
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[0] += (m[i] * y[2 * i]) / total;
    out[1] += (m[i] * y[2 * i + 1]) / total;
    out[2] += (m[i] * y[6 + 2 * i]) / total;
    out[3] += (m[i] * y[7 + 2 * i]) / total;
  }
  return out;
}

// Yoshida's fourth-order composition: three leapfrog steps of sizes w1, w0, w1.
// Only +, −, ×, ÷ and square roots are used on the path, so every browser computes the same run.
const CBRT2 = 1.2599210498948732;
const W1 = 1 / (2 - CBRT2);
const W0 = -CBRT2 * W1;
const DRIFT = [W1 / 2, (W0 + W1) / 2, (W0 + W1) / 2, W1 / 2];
const KICK = [W1, W0, W1];

/** One fourth-order step of size h, in place. `acc` is scratch space for six numbers. */
export function yoshidaStep(y, m, h, acc) {
  for (let s = 0; s < 4; s++) {
    const d = DRIFT[s] * h;
    for (let k = 0; k < 6; k++) y[k] += d * y[6 + k];
    if (s === 3) break;
    accelerations(y, m, acc);
    const kick = KICK[s] * h;
    for (let k = 0; k < 6; k++) y[6 + k] += kick * acc[k];
  }
}

/** `steps` fixed steps of size h from `state` (twelve numbers). Returns a new array. */
export function integrate(state, masses, h, steps) {
  const y = Float64Array.from(state);
  const acc = new Float64Array(6);
  for (let i = 0; i < steps; i++) yoshidaStep(y, masses, h, acc);
  return y;
}

const UNITS = 2 ** K_MAX;

/**
 * Advance by exactly H, halving the step wherever a pair is close. Returns false, leaving
 * `y` partly advanced, if the bodies come too close for even the smallest step.
 */
export function advance(y, m, acc, eta = ETA) {
  let done = 0; // in units of H / 2^K_MAX
  let count = 0;
  while (done < UNITS) {
    const need = eta * Math.sqrt(leastTau2(y, m));
    if (!(need > 0)) return false;
    let unit = UNITS;
    let h = H;
    while (h > need) {
      if (unit === 1) return false;
      unit /= 2;
      h /= 2;
    }
    while (done % unit !== 0) unit /= 2; // stay on the grid of the larger steps
    yoshidaStep(y, m, (H * unit) / UNITS, acc);
    done += unit;
    if (++count > MAX_SUBSTEPS) return false;
  }
  return true;
}

// ---------- starting arrangements

const number = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

/** Euler's line: the spacing ratio (2 to 3 over 1 to 2) at which three masses in a row can turn rigidly. */
export function eulerRatio(m) {
  // With body 1 at 0 and body 2 at 1, body 3 at 1 + q. Rigid turning needs every body's
  // acceleration to be the same multiple of its position, so the two gaps must shrink at
  // the same relative rate. balance(q) is the difference between those two rates.
  const balance = (q) => {
    const a1 = m[1] + m[2] / ((1 + q) * (1 + q));
    const a2 = -m[0] + m[2] / (q * q);
    const a3 = -m[0] / ((1 + q) * (1 + q)) - m[1] / (q * q);
    return (a2 - a1) - (a3 - a2) / q;
  };
  let low = 1e-4;
  let high = 1e4;
  for (let i = 0; i < 200; i++) {
    const mid = Math.sqrt(low * high);
    if (balance(mid) > 0) low = mid; else high = mid;
  }
  return Math.sqrt(low * high);
}

function sceneState(scene, m) {
  const total = m[0] + m[1] + m[2];
  switch (scene) {
    case 'lagrange': {
      // Corners of an equilateral triangle of side √3, turning about the centre of mass.
      const r = [0, 1, -Math.sqrt(3) / 2, -0.5, Math.sqrt(3) / 2, -0.5];
      const omega = Math.sqrt(total / (3 * Math.sqrt(3)));
      const cx = (m[0] * r[0] + m[1] * r[2] + m[2] * r[4]) / total;
      const cy = (m[0] * r[1] + m[1] * r[3] + m[2] * r[5]) / total;
      const v = [];
      for (let i = 0; i < 3; i++) v.push(-omega * (r[2 * i + 1] - cy), omega * (r[2 * i] - cx));
      return [...r, ...v];
    }
    case 'euler': {
      // Three in a row, two units from end to end, turning about the centre of mass.
      const q = eulerRatio(m);
      const x = [0, 2 / (1 + q), 2];
      const inv2 = (d) => 1 / (d * d);
      const a1 = m[1] * inv2(x[1] - x[0]) + m[2] * inv2(x[2] - x[0]);
      const a2 = -m[0] * inv2(x[1] - x[0]) + m[2] * inv2(x[2] - x[1]);
      const omega = Math.sqrt(-(a2 - a1) / (x[1] - x[0]));
      const cx = (m[0] * x[0] + m[1] * x[1] + m[2] * x[2]) / total;
      return [x[0], 0, x[1], 0, x[2], 0, 0, omega * (x[0] - cx), 0, omega * (x[1] - cx), 0, omega * (x[2] - cx)];
    }
    case 'pythagoras':
      // Burrau's problem: masses 3, 4, 5 at rest at the corners of a 3-4-5 triangle.
      return [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0];
    case 'moon': {
      // A star, a planet on a circle of radius 3 and a moon on a circle of radius 0.12 round the planet.
      const pair = m[1] + m[2];
      const around = Math.sqrt(total / 3);
      const within = Math.sqrt(pair / 0.12);
      return [0, 0, 3, 0, 3.12, 0, 0, 0, 0, around - (within * m[2]) / pair, 0, around + (within * m[1]) / pair];
    }
    case 'scatter': {
      // Bodies 1 and 2 circle each other; body 3 falls in from above.
      const v = Math.sqrt((m[0] + m[1]) / 1) * 0.5;
      return [-0.5, 0, 0.5, 0, SCATTER.x, SCATTER.y, 0, -v, 0, v, SCATTER.vx, SCATTER.vy];
    }
    default: {
      // The figure-eight of Moore, Chenciner and Montgomery, with Simó's digits.
      const x = 0.97000436;
      const y = -0.24308753;
      const vx = -0.93240737;
      const vy = -0.86473146;
      return [x, y, -x, -y, 0, 0, -vx / 2, -vy / 2, -vx / 2, -vy / 2, vx, vy];
    }
  }
}

/** Where the third body of the scatter arrangement starts and how it moves. */
export const SCATTER = { x: 0.35, y: 5, vx: 0, vy: -0.3 };

/**
 * The starting positions and velocities (twelve numbers) for an arrangement and three masses.
 * Every velocity is multiplied by `speed`, then `kicks` (vx, vy for each body) are added, and
 * the result is shifted so the centre of mass sits still at the origin.
 */
export function startOf(scene, masses, { speed = 1, kicks = null } = {}) {
  const m = masses.map((value) => clamp(number(value, 1), 1e-6, 1e6));
  const y = Float64Array.from(sceneState(SCENES.includes(scene) ? scene : 'eight', m));
  const s = clamp(number(speed, 1), 0, 100);
  for (let k = 6; k < 12; k++) y[k] = y[k] * s + (kicks ? number(kicks[k - 6], 0) : 0);
  const c = centreOfMass(y, m);
  for (let i = 0; i < 3; i++) {
    y[2 * i] -= c[0];
    y[2 * i + 1] -= c[1];
    y[6 + 2 * i] -= c[2];
    y[7 + 2 * i] -= c[3];
  }
  return y;
}

// ---------- the running simulation

const finite = (y) => {
  for (let k = 0; k < y.length; k++) if (!Number.isFinite(y[k]) || Math.abs(y[k]) > LIMIT) return false;
  return true;
};
const quantise = (v) => Math.max(-32768, Math.min(32767, Math.round(v * TRAIL_SCALE)));
const STATUSES = ['running', 'escaped', 'collided'];

const LAUNCH_KEYS = ['scene', 'm1', 'm2', 'm3', 'speed', 'kx1', 'ky1', 'kx2', 'ky2', 'kx3', 'ky3'];

/** Which body lies between the other two when the three are in line (0, 1 or 2). */
export function middleBody(y) {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const k = (i + 2) % 3;
    const dot = (y[2 * j] - y[2 * i]) * (y[2 * k] - y[2 * i]) + (y[2 * j + 1] - y[2 * i + 1]) * (y[2 * k + 1] - y[2 * i + 1]);
    if (dot < least) { least = dot; best = i; }
  }
  return best;
}

/** Twice the signed area of the triangle, divided by the sum of its squared sides. */
export function scaledArea(y) {
  const ax = y[2] - y[0];
  const ay = y[3] - y[1];
  const bx = y[4] - y[0];
  const by = y[5] - y[1];
  const cx = y[4] - y[2];
  const cy = y[5] - y[3];
  const sides = ax * ax + ay * ay + bx * bx + by * by + cx * cx + cy * cy;
  return sides > 0 ? (ax * by - ay * bx) / sides : 0;
}

/** Negative while the two bodies of a pair are getting closer. */
const closing = (y, p) => {
  const [i, j] = PAIRS[p];
  return (y[2 * j] - y[2 * i]) * (y[6 + 2 * j] - y[6 + 2 * i]) + (y[2 * j + 1] - y[2 * i + 1]) * (y[7 + 2 * j] - y[7 + 2 * i]);
};

/**
 * @param {object} options the lab's controls: scene, m1, m2, m3, speed, kx1 … ky3, pace, twin, gap
 */
export function createThreeBody(options = {}) {
  const settings = {
    scene: 'eight', m1: 1, m2: 1, m3: 1, speed: 1,
    kx1: 0, ky1: 0, kx2: 0, ky2: 0, kx3: 0, ky3: 0,
    pace: 4, twin: false, gap: -6,
  };
  const m = [1, 1, 1];
  const a = new Float64Array(12); // the system on show
  const b = new Float64Array(12); // its twin
  const before = new Float64Array(12);
  const acc = new Float64Array(6);
  let launchKey = '';
  let t = 0; // seconds on screen
  let n = 0; // internal steps since the launch
  let launches = 0;
  let e0 = -1;
  let armed = 0; // sign of the triangle's area when it was last clearly open; 0 = not yet
  let word = []; // middle bodies of the most recent line-ups
  let eclipses = 0;
  let status = 'running';
  let who = 0; // the pair that collided or the body that escaped
  let hold = 0; // frame steps until the relaunch
  let twinAlive = true;
  let closest = 1e9; // smallest pair distance since the launch
  const lastNear = [-1e6, -1e6, -1e6];
  // The last TRAIL samples of both systems as a ring of 16-bit integers, twelve per sample.
  const ring = new Int16Array(TRAIL * 12);
  let head = 0;
  let count = 0;

  function record() {
    const o = head * 12;
    for (let k = 0; k < 6; k++) {
      ring[o + k] = quantise(a[k]);
      ring[o + 6 + k] = quantise(b[k]);
    }
    head = (head + 1) % TRAIL;
    if (count < TRAIL) count++;
  }

  /** Put the twin beside the system: the same in everything except body 1, moved 10^gap to the right. */
  function reseed() {
    b.set(a);
    if (settings.twin) b[0] += Number(`1e${settings.gap}`);
    twinAlive = true;
  }

  const kicks = () => [settings.kx1, settings.ky1, settings.kx2, settings.ky2, settings.kx3, settings.ky3];
  const startState = () => startOf(settings.scene, m, { speed: settings.speed, kicks: kicks() });

  /** Put the bodies back at the start of the current settings. Screen time keeps counting. */
  function launch() {
    a.set(startState());
    reseed();
    const e = energy(a, m);
    e0 = Number.isFinite(e) ? e : -1;
    n = 0;
    armed = 0;
    word = [];
    eclipses = 0;
    status = 'running';
    who = 0;
    hold = 0;
    closest = 1e9;
    lastNear[0] = lastNear[1] = lastNear[2] = -1e6;
    head = 0;
    count = 0;
    record();
  }

  function setParams(p = {}) {
    if (SCENES.includes(p.scene)) settings.scene = p.scene;
    for (const key of ['m1', 'm2', 'm3']) if (p[key] !== undefined) settings[key] = clamp(number(p[key], settings[key]), 0.001, 1000);
    if (p.speed !== undefined) settings.speed = clamp(number(p.speed, settings.speed), 0, 10);
    for (const key of ['kx1', 'ky1', 'kx2', 'ky2', 'kx3', 'ky3']) if (p[key] !== undefined) settings[key] = clamp(number(p[key], settings[key]), -10, 10);
    if (p.pace !== undefined) settings.pace = clamp(Math.round(number(p.pace, settings.pace)), 1, 16);
    const hadTwin = settings.twin;
    const hadGap = settings.gap;
    if (p.twin !== undefined) settings.twin = p.twin === true || p.twin === 'true';
    if (p.gap !== undefined) settings.gap = clamp(Math.round(number(p.gap, settings.gap)), -14, 0);
    m[0] = settings.m1;
    m[1] = settings.m2;
    m[2] = settings.m3;
    const key = LAUNCH_KEYS.map((k) => settings[k]).join('|');
    if (key !== launchKey) {
      launchKey = key;
      launches = 0;
      launch();
    } else if (settings.twin !== hadTwin || settings.gap !== hadGap) {
      reseed();
    }
  }

  function end(kind, which, holdFor, events) {
    status = kind;
    who = which;
    hold = holdFor;
    events.push(kind === 'collided' ? { type: 'collision', pair: which } : { type: 'escape', body: which });
  }

  function closestPair(y) {
    let best = 0;
    for (let p = 1; p < 3; p++) if (pairDistance(y, p) < pairDistance(y, best)) best = p;
    return best;
  }

  /** The body that is leaving for good, or −1. A practical test, not a theorem. */
  function escaper() {
    const total = m[0] + m[1] + m[2];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const k = (i + 2) % 3;
      const mp = m[j] + m[k];
      const dx = a[2 * i] - (m[j] * a[2 * j] + m[k] * a[2 * k]) / mp;
      const dy = a[2 * i + 1] - (m[j] * a[2 * j + 1] + m[k] * a[2 * k + 1]) / mp;
      const vx = a[6 + 2 * i] - (m[j] * a[6 + 2 * j] + m[k] * a[6 + 2 * k]) / mp;
      const vy = a[7 + 2 * i] - (m[j] * a[7 + 2 * j] + m[k] * a[7 + 2 * k]) / mp;
      const d = Math.sqrt(dx * dx + dy * dy);
      const inner = Math.sqrt((a[2 * j] - a[2 * k]) * (a[2 * j] - a[2 * k]) + (a[2 * j + 1] - a[2 * k + 1]) * (a[2 * j + 1] - a[2 * k + 1]));
      if (dx * vx + dy * vy <= 0 || d < ESCAPE_RATIO * inner) continue;
      const spare = (0.5 * m[i] * mp * (vx * vx + vy * vy)) / total - (m[i] * mp) / d;
      if (spare > 0) return i;
    }
    return -1;
  }

  /** One internal step of H for the system and its twin, with everything that is watched for. */
  function internal(events) {
    before.set(a);
    if (!advance(a, m, acc) || !finite(a)) {
      a.set(before);
      end('collided', closestPair(a), COLLISION_HOLD, events);
      return;
    }
    n++;
    if (!settings.twin) {
      b.set(a);
    } else if (twinAlive) {
      const keep = Float64Array.from(b);
      if (!advance(b, m, acc) || !finite(b)) {
        b.set(keep);
        twinAlive = false;
      }
    }

    // line-ups: the triangle's area changes sign after having been clearly open
    const area = scaledArea(a);
    const sign = Math.sign(area);
    if (armed !== 0 && sign !== 0 && sign !== armed) {
      const middle = middleBody(a);
      let size = 0;
      for (let p = 0; p < 3; p++) size = Math.max(size, pairDistance(a, p));
      word.push(middle);
      if (word.length > WORD) word.shift();
      eclipses++;
      armed = 0;
      events.push({ type: 'eclipse', middle, size, x: a[2 * middle] });
    }
    if (Math.abs(area) > ECLIPSE_ARM) armed = sign;

    // close passes: a pair stops closing while nearer than half the mean distance
    let mean = 0;
    for (let p = 0; p < 3; p++) mean += pairDistance(a, p) / 3;
    for (let p = 0; p < 3; p++) {
      const d = pairDistance(a, p);
      if (d < closest) closest = d;
      if (closing(before, p) < 0 && closing(a, p) >= 0 && d < NEAR_FRACTION * mean && n - lastNear[p] >= NEAR_GAP) {
        lastNear[p] = n;
        events.push({ type: 'approach', pair: p, distance: d, closeness: 1 - d / (NEAR_FRACTION * mean), x: (a[2 * PAIRS[p][0]] + a[2 * PAIRS[p][1]]) / 2 });
      }
    }

    // crossings of the horizontal line through the centre of mass
    for (let i = 0; i < 3; i++) {
      const was = Math.sign(before[2 * i + 1]);
      const now = Math.sign(a[2 * i + 1]);
      if (was !== 0 && now !== 0 && was !== now) events.push({ type: 'cross', body: i, side: now, x: a[2 * i] });
    }

    if (status === 'running') {
      const gone = escaper();
      if (gone >= 0) end('escaped', gone, ESCAPE_HOLD, events);
    }
    if (n % RECORD_EVERY === 0) record();
  }

  /**
   * One frame step: `pace` internal steps. Returns what happened, for the music and the view:
   *   { type: 'eclipse', middle, size, x }       the three lined up; `middle` is the body between
   *   { type: 'approach', pair, distance, closeness, x }   a close pass at its nearest
   *   { type: 'cross', body, side, x }           a body crossed the centre line
   *   { type: 'escape', body }                   a body is leaving for good
   *   { type: 'collision', pair }                two bodies came too close to follow
   *   { type: 'relaunch' }                       the run was started again
   */
  function step(dt) {
    t += Number.isFinite(dt) && dt > 0 ? dt : 0;
    const events = [];
    if (status !== 'running') {
      hold--;
      if (hold <= 0) {
        launches++;
        launch();
        events.push({ type: 'relaunch' });
        return events;
      }
      if (status === 'collided') return events;
    }
    for (let i = 0; i < settings.pace; i++) {
      internal(events);
      if (status === 'collided') break;
    }
    return events;
  }

  setParams(options);

  return {
    step,
    setParams,
    /** Put the twin back beside the system. */
    reseed,
    /** Start the current settings again without resetting the clock: used to edit the launch. */
    rewind() { launch(); },
    get time() { return t; },
    /** Model time since the launch: internal steps times H. */
    get modelTime() { return n * H; },
    get steps() { return n; },
    /** True until the first step after a launch. */
    get fresh() { return n === 0 && status === 'running'; },
    get launches() { return launches; },
    get status() { return status; },
    /** The pair (0: 1 and 2, 1: 1 and 3, 2: 2 and 3) that collided, or the body (0–2) that escaped. */
    get who() { return who; },
    get holdSeconds() { return hold / 120; },
    get masses() { return [...m]; },
    get settings() { return { ...settings }; },
    /** Positions and velocities of the system and of its twin (copies). */
    get state() { return Float64Array.from(a); },
    get twinState() { return Float64Array.from(b); },
    get twinOn() { return settings.twin; },
    get twinAlive() { return twinAlive; },
    /** The start the current settings launch from. */
    start: startState,
    /** Middle bodies (0–2) of the most recent line-ups, oldest first. */
    get word() { return [...word]; },
    get eclipses() { return eclipses; },
    get closest() { return closest; },
    energy: () => energy(a, m),
    angularMomentum: () => angularMomentum(a, m),
    /** Relative change in energy since the launch. */
    energyDrift() {
      const drift = Math.abs(energy(a, m) - e0) / Math.max(1e-9, Math.abs(e0));
      return Number.isFinite(drift) ? drift : 0;
    },
    /** Distances 1–2, 1–3 and 2–3. */
    pairDistances: () => [pairDistance(a, 0), pairDistance(a, 1), pairDistance(a, 2)],
    /** How far the twin has drifted: the root of the summed squared distances between matching bodies. */
    twinGap() {
      let sum = 0;
      for (let k = 0; k < 6; k++) sum += (a[k] - b[k]) * (a[k] - b[k]);
      return Math.sqrt(sum);
    },
    get trailLength() { return count; },
    /**
     * Copy the trail into `out`, oldest first, twelve numbers per sample: x and y of bodies
     * 1 to 3, then the same for the twin. Returns the number of samples written.
     */
    trail(out) {
      const first = (head - count + TRAIL) % TRAIL;
      for (let i = 0; i < count; i++) {
        const o = ((first + i) % TRAIL) * 12;
        for (let k = 0; k < 12; k++) out[i * 12 + k] = ring[o + k] / TRAIL_SCALE;
      }
      return count;
    },

    /** Back to the start at time zero. */
    reset() {
      t = 0;
      launches = 0;
      launch();
    },

    /** Everything needed to continue this exact run later (with the same settings). */
    snapshot() {
      const ordered = new Int16Array(count * 12);
      const first = (head - count + TRAIL) % TRAIL;
      for (let i = 0; i < count; i++) {
        const o = ((first + i) % TRAIL) * 12;
        for (let k = 0; k < 12; k++) ordered[i * 12 + k] = ring[o + k];
      }
      return {
        t, n, a: [...a], b: [...b], e0, armed, word: [...word], eclipses, status, who, hold,
        twin: twinAlive ? 1 : 0, closest, near: [...lastNear], launches,
        trail: bytesToBase64(new Uint8Array(ordered.buffer)),
      };
    },

    restore(snap) {
      try {
        if (!snap || typeof snap !== 'object' || !Array.isArray(snap.a) || !Array.isArray(snap.b)) return false;
        if (snap.a.length !== 12 || snap.b.length !== 12) return false;
        const nextA = Float64Array.from(snap.a, Number);
        const nextB = Float64Array.from(snap.b, Number);
        if (!finite(nextA) || !finite(nextB)) return false;
        if (!Number.isFinite(Number(snap.t)) || Number(snap.t) < 0) return false;
        if (!STATUSES.includes(snap.status)) return false;
        const whole = (value, low, high, fallback) => clamp(Math.round(number(value, fallback)), low, high);
        a.set(nextA);
        b.set(nextB);
        t = Number(snap.t);
        n = whole(snap.n, 0, 1e12, 0);
        e0 = number(snap.e0, energy(a, m));
        if (!Number.isFinite(e0)) e0 = -1;
        armed = whole(snap.armed, -1, 1, 0);
        word = Array.isArray(snap.word) ? snap.word.slice(-WORD).map((v) => whole(v, 0, 2, 0)) : [];
        eclipses = whole(snap.eclipses, 0, 1e12, word.length);
        status = snap.status;
        who = whole(snap.who, 0, 2, 0);
        hold = status === 'running' ? 0 : whole(snap.hold, 1, ESCAPE_HOLD, 1);
        twinAlive = snap.twin !== 0;
        closest = Math.max(0, number(snap.closest, 1e9));
        for (let p = 0; p < 3; p++) lastNear[p] = whole(Array.isArray(snap.near) ? snap.near[p] : -1e6, -1e6, 1e12, -1e6);
        launches = whole(snap.launches, 0, 1e9, 0);
        head = 0;
        count = 0;
        const bytes = base64ToBytes(snap.trail);
        if (bytes && bytes.length % 24 === 0 && bytes.length > 0 && bytes.length <= TRAIL * 24) {
          const stored = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
          ring.set(stored);
          count = stored.length / 12;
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
