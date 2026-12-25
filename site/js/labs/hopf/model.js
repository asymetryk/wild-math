// Hopf fibration model.
//
// A point of the 3-sphere is p = [x1, x2, x3, x4] with z1 = x1 + i·x2, z2 = x3 + i·x4 and
// |z1|² + |z2|² = 1. The Hopf map sends it to the ordinary sphere:
//
//   h(z1, z2) = (2·Re(z1·conj z2), 2·Im(z1·conj z2), |z1|² − |z2|²).
//
// The fibre through p is the circle (e^{it}·z1, e^{it}·z2); h is the same all along it.
// For the picture the 3-sphere is projected from the pole (0, 0, 0, 1):
//
//   (x1, x2, x3, x4) → (x1, x2, x3) / (1 − x4).
//
// That projection turns every fibre into a true circle, except the one fibre through the
// pole itself (the fibre over the south pole of the base sphere), which becomes the z axis:
// a straight line running to infinity. Fibres near it become huge circles. Nothing here ever
// divides by 1 − x4 without checking it: circles are built from their centre and radius,
// the line is reported as a line, and what is drawn is clipped to a ball (see visibleArc).
// No DOM in this file: it runs unchanged in the browser and in Node tests.

/** Closer than this to the projection pole, a point has no usable image. */
export const POLE_EPS = 1e-9;
/** A fibre whose |z1|² is below this is treated as the straight line. */
export const LINE_EPS = 1e-12;
/** Fibres fade out between these two distances from the centre and are not drawn beyond. */
export const FADE_START = 4.2;
export const FADE_END = 6.5;
export const MIN_FIBRES = 2;
export const MAX_FIBRES = 96;
export const MAX_LATITUDE = 80;
/** Seconds for a bead to go once round its fibre. */
export const PERIOD = 8;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

/** The Hopf map. */
export const hopfMap = ([a, b, c, d]) => [2 * (a * c + b * d), 2 * (b * c - a * d), a * a + b * b - c * c - d * d];

/** Move along the fibre: multiply both complex numbers by e^{it}. */
export function along([a, b, c, d], t) {
  const k = Math.cos(t);
  const s = Math.sin(t);
  return [a * k - b * s, a * s + b * k, c * k - d * s, c * s + d * k];
}

/** Stereographic projection from (0, 0, 0, 1), or null at (and right beside) the pole. */
export function project([a, b, c, d]) {
  const bottom = 1 - d;
  if (!(bottom > POLE_EPS)) return null;
  return [a / bottom, b / bottom, c / bottom];
}

/** The point of the base sphere at a latitude (degrees) and longitude (radians). */
export function basePoint(latitude, longitude) {
  const lat = (latitude * Math.PI) / 180;
  return [Math.cos(lat) * Math.cos(longitude), Math.cos(lat) * Math.sin(longitude), Math.sin(lat)];
}

/**
 * One point of the 3-sphere above the base point (a, b, s), as in the explorer's proof:
 * z1 = √((1 + s)/2), z2 = (a − ib)/(2·z1), and (0, 1) for the south pole.
 */
export function lift([a, b, s]) {
  const size = (1 + s) / 2; // |z1|²
  if (!(size > LINE_EPS)) return [0, 0, 1, 0];
  const z1 = Math.sqrt(size);
  return [z1, 0, a / (2 * z1), -b / (2 * z1)];
}

/**
 * The projected fibre through p, as exact geometry.
 *   { line: false, centre, radius, u, v }  the circle centre + radius·(cos ψ·u + sin ψ·v),
 *                                          going the same way round as t does;
 *   { line: true, point, direction }       the straight line, for the fibre through the pole.
 *
 * Why this works: the fibre is the great circle cos t·p + sin t·ip. Its fourth coordinate is
 * ρ·cos(t − t0) with ρ = |z2|, so the points nearest to and furthest from the pole are
 * e1 = (a, ρ) and −e1, and a quarter turn on is e2 = (b, 0), with |a|² = 1 − ρ², |b| = 1 and
 * a ⟂ b. Those two extreme points project to the ends of a diameter: a/(1 − ρ) and −a/(1 + ρ).
 * So the radius is 1/√(1 − ρ²) = 1/|z1| and the centre is ρ/√(1 − ρ²) along a.
 */
export function fibreCircle(p) {
  const q = [-p[1], p[0], -p[3], p[2]]; // i·p
  const rho = Math.hypot(p[3], q[3]); // |z2|
  const rest = p[0] * p[0] + p[1] * p[1]; // |z1|² = 1 − ρ²
  if (!(rest > LINE_EPS)) return { line: true, point: [0, 0, 0], direction: [0, 0, 1] };
  const radius = 1 / Math.sqrt(rest);
  if (rho < 1e-12) {
    // x4 is zero all along: the fibre already lies in our space, as a unit circle.
    return { line: false, centre: [0, 0, 0], radius, u: [p[0], p[1], p[2]], v: [q[0], q[1], q[2]] };
  }
  const k = p[3] / rho; // cos t0
  const s = q[3] / rho; // sin t0
  const scale = Math.sqrt(rest);
  const u = [0, 1, 2].map((i) => (k * p[i] + s * q[i]) / scale);
  const v = [0, 1, 2].map((i) => -s * p[i] + k * q[i]);
  const offset = rho * radius;
  return { line: false, centre: u.map((x) => x * offset), radius, u, v };
}

/** The point of a fibre circle at angle ψ. */
export function circlePoint({ centre, radius, u, v }, psi) {
  const k = radius * Math.cos(psi);
  const s = radius * Math.sin(psi);
  return [centre[0] + k * u[0] + s * v[0], centre[1] + k * u[1] + s * v[1], centre[2] + k * u[2] + s * v[2]];
}

/**
 * The part of a fibre circle within `limit` of the centre of the scene, as a range of ψ.
 * The squared distance of the point at ψ is R²·(1 + ρ² + 2ρ·cos ψ) with ρ = |centre|/R, so
 * the circle is nearest at ψ = π. Returns { from, to, whole } or null if none of it is inside.
 */
export function visibleArc(circle, limit) {
  const R = circle.radius;
  const rho = Math.hypot(...circle.centre) / R;
  if (R * (1 + rho) <= limit) return { from: 0, to: 2 * Math.PI, whole: true };
  if (R * Math.abs(1 - rho) >= limit) return null;
  const cos = clamp(((limit * limit) / (R * R) - 1 - rho * rho) / (2 * rho), -1, 1);
  const edge = Math.acos(cos);
  return { from: edge, to: 2 * Math.PI - edge, whole: false };
}

/** 1 inside FADE_START, 0 beyond FADE_END, smooth between: how strongly a point is drawn. */
export function fade(distance) {
  if (!(distance < FADE_END)) return 0;
  if (distance <= FADE_START) return 1;
  const x = (FADE_END - distance) / (FADE_END - FADE_START);
  return x * x * (3 - 2 * x);
}

/** The torus holding every fibre of one latitude: radius of its centre line and of its tube. */
export function torus(latitude) {
  const size = (1 + Math.sin((clamp(latitude, -90, 90) * Math.PI) / 180)) / 2; // |z1|²
  if (!(size > LINE_EPS)) return null;
  return { centreLine: 1 / Math.sqrt(size), tube: Math.sqrt((1 - size) / size) };
}

/** `count` points of a closed curve given by point(ψ), ψ from 0 to 2π. */
export const sampleLoop = (point, count) => Array.from({ length: count }, (_, i) => point((2 * Math.PI * i) / count));

/**
 * The Gauss linking integral of two closed curves given as lists of points,
 *
 *   (1 / 4π) ∮∮ (r1 − r2) · (dr1 × dr2) / |r1 − r2|³,
 *
 * by the midpoint rule on their chords. For two curves that do not touch it tends to a whole
 * number, the linking number, as the points get denser.
 */
export function gaussLinking(A, B) {
  const mid = (P) => P.map((p, i) => {
    const q = P[(i + 1) % P.length];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  });
  const a = mid(A);
  const b = mid(B);
  let sum = 0;
  for (const [ax, ay, az, adx, ady, adz] of a) {
    for (const [bx, by, bz, bdx, bdy, bdz] of b) {
      const rx = ax - bx;
      const ry = ay - by;
      const rz = az - bz;
      const d2 = rx * rx + ry * ry + rz * rz;
      if (!(d2 > 0)) continue;
      const cx = ady * bdz - adz * bdy;
      const cy = adz * bdx - adx * bdz;
      const cz = adx * bdy - ady * bdx;
      sum += (rx * cx + ry * cy + rz * cz) / (d2 * Math.sqrt(d2));
    }
  }
  return sum / (4 * Math.PI);
}

/**
 * Signed crossings between two closed curves already flattened to [x, y, height] with x to
 * the right, y up and height towards the viewer. Each place where a chord of one crosses a
 * chord of the other counts +1 or −1 by the right-hand rule. Returns { crossings, total };
 * the linking number is total / 2.
 */
export function crossingsOfFlat(a, b) {
  let crossings = 0;
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = a[(i + 1) % a.length];
    const rx = q[0] - p[0];
    const ry = q[1] - p[1];
    for (let j = 0; j < b.length; j++) {
      const m = b[j];
      const n = b[(j + 1) % b.length];
      const sx = n[0] - m[0];
      const sy = n[1] - m[1];
      const cross = rx * sy - ry * sx;
      if (cross === 0) continue;
      const s = ((m[0] - p[0]) * sy - (m[1] - p[1]) * sx) / cross;
      const t = ((m[0] - p[0]) * ry - (m[1] - p[1]) * rx) / cross;
      if (!(s >= 0 && s < 1 && t >= 0 && t < 1)) continue;
      // heights of the two chords at the crossing: the nearer one passes over
      const over = p[2] + s * (q[2] - p[2]) - (m[2] + t * (n[2] - m[2]));
      crossings++;
      total += Math.sign(cross) * Math.sign(over);
    }
  }
  return { crossings, total };
}

/**
 * The linking number counted from a flat picture of two curves in space, looking along
 * `eye` (which points at the viewer) with `right` and `up` spanning the picture.
 */
export function crossingCount(A, B, { right, up, eye }) {
  const flat = (P) => P.map((p) => [
    p[0] * right[0] + p[1] * right[1] + p[2] * right[2],
    p[0] * up[0] + p[1] * up[1] + p[2] * up[2],
    p[0] * eye[0] + p[1] * eye[1] + p[2] * eye[2],
  ]);
  return crossingsOfFlat(flat(A), flat(B));
}

/** Fewest and most points the lab puts on each circle for the linking integral. */
export const LINK_POINTS_MIN = 192;
export const LINK_POINTS_MAX = 1024;
/** Points on each circle, times the distance between the two fibres on the 3-sphere. */
export const LINK_DENSITY = 24;

/**
 * The linking number of the projected fibres through two points of the 3-sphere.
 *
 * It is computed from the Gauss integral. The points on each circle are spaced evenly in the
 * fibre's own angle t, which puts them closest together where the two circles run closest.
 * Two fibres stay a fixed distance apart on the 3-sphere, half the angle between their base
 * points, and the number of points is chosen from that distance. If the fibres are so close
 * that more than LINK_POINTS_MAX points would be needed, the integral is not attempted and
 * the number is counted from the crossings of a flat picture instead.
 *
 * Returns { rounded, value, points, method: 'integral' | 'crossings' }; `value` is the raw
 * sum for the integral and null otherwise. Returns null if either fibre is the straight
 * line, which is not a closed curve of finite length.
 */
export function linkingOfFibres(p, q) {
  if (fibreCircle(p).line || fibreCircle(q).line) return null;
  const a = hopfMap(p);
  const b = hopfMap(q);
  const apart = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / 2;
  const wanted = Math.ceil(LINK_DENSITY / Math.max(apart, 1e-9) / 8) * 8;
  const loop = (start, points) => sampleLoop((t) => project(along(start, t)), points);
  if (wanted <= LINK_POINTS_MAX) {
    const points = Math.max(LINK_POINTS_MIN, wanted);
    const value = gaussLinking(loop(p, points), loop(q, points));
    if (Number.isFinite(value)) return { rounded: Math.round(value), value, points, method: 'integral' };
  }
  // A fixed direction that is not special for any fibre.
  const view = { right: [0.8, -0.6, 0], up: [0.36, 0.48, 0.8], eye: [-0.48, -0.64, 0.6] };
  const { total } = crossingCount(loop(p, 720), loop(q, 720), view);
  return { rounded: total / 2, value: null, points: 720, method: 'crossings' };
}

const whole = (v, low, high, fallback) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), low, high) : fallback);

/** The default pair to highlight among `count` fibres: the first, and one about a third of the way round. */
export const defaultPair = (count) => [0, Math.max(1, Math.round(count / 3)) % count];

/**
 * The lab's simulation. `fibres` base points sit evenly round the circle of `latitude` on
 * the base sphere; a bead runs round each fibre, all of them at the same speed. Time only
 * moves the beads. The pair of fibres picked for highlighting is part of the state.
 */
export function createHopf({ fibres = 24, latitude = 0 } = {}) {
  let count = 24;
  let lat = 0;
  let t = 0; // seconds on screen
  let n = 0; // steps taken
  let pair = defaultPair(count);
  let circles = null; // worked out when asked for
  let linked = null; // the linking number of the pair, worked out when asked for

  function setParams(p = {}) {
    const nextCount = p.fibres === undefined ? count : whole(p.fibres, MIN_FIBRES, MAX_FIBRES, count);
    const nextLat = p.latitude === undefined ? lat : clamp(Number.isFinite(Number(p.latitude)) ? Number(p.latitude) : lat, -MAX_LATITUDE, MAX_LATITUDE);
    if (nextCount !== count) pair = defaultPair(nextCount);
    if (nextCount !== count || nextLat !== lat) circles = null;
    count = nextCount;
    lat = nextLat;
  }
  setParams({ fibres, latitude });

  const longitude = (j) => (2 * Math.PI * j) / count;
  /** The bead's position along every fibre, an angle that grows by 2π each PERIOD seconds. */
  const phaseAt = (steps) => (2 * Math.PI * steps) / (PERIOD * 120);

  function fibreList() {
    if (!circles) {
      circles = Array.from({ length: count }, (_, j) => {
        const base = basePoint(lat, longitude(j));
        const start = lift(base);
        return { j, longitude: longitude(j), base, start, circle: fibreCircle(start) };
      });
    }
    return circles;
  }

  return {
    setParams,
    get time() { return t; },
    get steps() { return n; },
    get count() { return count; },
    get latitude() { return lat; },
    get phase() { return phaseAt(n); },
    /** The fibres: { j, longitude, base, start, circle }. */
    fibres: fibreList,
    /** Where the bead of fibre j is now, in space, or null if it is at the projection pole. */
    bead: (j) => project(along(fibreList()[j].start, phaseAt(n))),
    get pair() { return [...pair]; },
    /** The Gauss linking integral of the picked pair: { value, rounded, points }. */
    linking() {
      const key = `${count}:${lat}:${pair[0]}:${pair[1]}`;
      if (!linked || linked.key !== key) {
        const list = fibreList();
        linked = { key, result: linkingOfFibres(list[pair[0]].start, list[pair[1]].start) };
      }
      return linked.result;
    },

    /** Pick the two fibres to highlight. Indices wrap round; the two are kept different. */
    setPair(first, second) {
      const wrap = (v) => ((Math.round(Number(v) || 0) % count) + count) % count;
      const a = wrap(first);
      let b = wrap(second);
      if (b === a) b = (a + 1) % count;
      pair = [a, b];
    },

    /**
     * One tick: the beads move on. Reports each bead that crossed the horizontal plane
     * z = 0 during the tick: { type: 'cross', j, longitude, up }.
     * The height of bead j has the sign of cos(phase − longitude j), so no projection is needed.
     */
    step(dt) {
      const before = phaseAt(n);
      t += Number.isFinite(dt) && dt > 0 ? dt : 0;
      n++;
      const after = phaseAt(n);
      const events = [];
      for (let j = 0; j < count; j++) {
        const was = Math.cos(before - longitude(j));
        const now = Math.cos(after - longitude(j));
        if ((was > 0) !== (now > 0)) events.push({ type: 'cross', j, longitude: longitude(j), up: now > 0 });
      }
      return events.length ? events : null;
    },

    reset() {
      t = 0;
      n = 0;
      pair = defaultPair(count);
    },

    snapshot: () => ({ t, n, pair: [...pair] }),

    restore(snap) {
      try {
        if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
        const time = Number(snap.t);
        const steps = Number(snap.n);
        if (!Number.isFinite(time) || time < 0 || !Number.isInteger(steps) || steps < 0 || steps > 1e12) return false;
        t = time;
        n = steps;
        pair = defaultPair(count);
        if (Array.isArray(snap.pair) && snap.pair.length === 2 && snap.pair.every((v) => Number.isInteger(v) && v >= 0 && v < count) && snap.pair[0] !== snap.pair[1]) {
          pair = [snap.pair[0], snap.pair[1]];
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}
