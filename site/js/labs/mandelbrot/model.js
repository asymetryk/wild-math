// The mathematics shared by the Mandelbrot and Julia labs: the rule z → z² + c, the escape
// test, smooth escape counts for colouring, the camera that maps pixels to complex numbers,
// and the small simulation that walks along one orbit. No DOM, so it runs in Node tests.
//
// Conventions, the same as in site/js/explore/mandelbrot.js and julia.js:
//   - an orbit is z_0, z_1, z_2, … with z_{n+1} = z_n² + c;
//   - it has escaped at step n when n is the first index with |z_n| strictly greater than
//     the escape radius (2 for the Mandelbrot set, max(2, |c|) for a Julia set);
//   - with an iteration limit N the points z_0 … z_N are tested, and a point whose orbit has
//     not escaped by step N is drawn as inside. That is all "inside" ever means here.

export const ESCAPE_RADIUS = 2;
export const MAX_ITERATIONS = 5000;

/** Zoom is clamped here: beyond it neighbouring pixels are the same 64-bit number. */
export const MAX_ZOOM = 1e13;
export const MIN_ZOOM = 0.25;
/** Centres and selected points are kept inside this square, far outside both sets. */
export const PLANE_LIMIT = 4;

/** Width of the plane shown at zoom 1, and the default views. */
export const MANDELBROT_HOME = Object.freeze({ x: -0.6, y: 0, zoom: 1, span: 3.4 });
export const JULIA_HOME = Object.freeze({ x: 0, y: 0, zoom: 1, span: 3.6 });

/** After an orbit ends (escape, or the iteration limit) it rests this many beats, then replays. */
export const REST_BEATS = 4;
const STEPS_PER_SECOND = 120;

/** The proven escape radius for the Julia set of c: the larger of 2 and |c|. */
export const juliaRadius = (cRe, cIm) => Math.max(ESCAPE_RADIUS, Math.hypot(cRe, cIm));
/** The same radius squared, computed without a square root. */
export const juliaRadius2 = (cRe, cIm) => Math.max(ESCAPE_RADIUS * ESCAPE_RADIUS, cRe * cRe + cIm * cIm);

/**
 * The first n in 0 … limit with |z_n| > radius, or -1 if the orbit is still within the
 * radius at step `limit`. `radius2` is the radius squared.
 */
export function escapeStep(zRe, zIm, cRe, cIm, limit, radius2 = 4) {
  let x = zRe;
  let y = zIm;
  for (let n = 0; ; n++) {
    const x2 = x * x;
    const y2 = y * y;
    if (x2 + y2 > radius2) return n;
    if (n >= limit) return -1;
    y = 2 * x * y + cIm;
    x = x2 - y2 + cRe;
  }
}

/**
 * The orbit z_0 … z_last. It stops at the first point beyond the radius (that point is
 * kept, so every stored value is finite) or at step `limit`.
 * Returns { re, im, last, escapedAt } with escapedAt = -1 when it has not escaped.
 */
export function orbitOf(zRe, zIm, cRe, cIm, limit, radius2 = 4) {
  const cap = Math.max(0, Math.min(MAX_ITERATIONS, Math.floor(limit)));
  const re = new Float64Array(cap + 1);
  const im = new Float64Array(cap + 1);
  let x = zRe;
  let y = zIm;
  let escapedAt = -1;
  let last = 0;
  for (let n = 0; ; n++) {
    re[n] = x;
    im[n] = y;
    last = n;
    const x2 = x * x;
    const y2 = y * y;
    if (x2 + y2 > radius2) { escapedAt = n; break; }
    if (n >= cap) break;
    y = 2 * x * y + cIm;
    x = x2 - y2 + cRe;
  }
  return { re, im, last, escapedAt };
}

/**
 * True for constants in the main heart shape or the disc to its left. Both are known in
 * closed form and lie inside the Mandelbrot set, so their orbits never escape and the
 * picture skips iterating them. The answer is the same as iterating; it is only faster.
 */
export function inMainBody(cRe, cIm) {
  const y2 = cIm * cIm;
  const xm = cRe - 0.25;
  const q = xm * xm + y2;
  if (q * (q + xm) <= 0.25 * y2) return true;
  const xp = cRe + 1;
  return xp * xp + y2 <= 0.0625;
}

const SMOOTH_RADIUS2 = 65536; // 256², used for shading only
const LOG_SMOOTH = Math.log(256);

/**
 * Escape count for colouring: -1 if the orbit has not passed the radius by step `limit`,
 * otherwise a number of steps that varies smoothly from point to point.
 *
 * Whether a point escapes is decided at the proven radius, exactly as in escapeStep. Only
 * once that is settled does the orbit run a few steps further, to distance 256, where the
 * usual formula n − log2(ln|z_n| / ln 256) blends one step count into the next.
 */
export function smoothEscape(zRe, zIm, cRe, cIm, limit, radius2 = 4) {
  let x = zRe;
  let y = zIm;
  let x2 = x * x;
  let y2 = y * y;
  let n = 0;
  while (x2 + y2 <= radius2) {
    if (n >= limit) return -1;
    y = 2 * x * y + cIm;
    x = x2 - y2 + cRe;
    x2 = x * x;
    y2 = y * y;
    n++;
  }
  // Escaped at step n. Extra steps are for shading; 64 is far more than is ever needed.
  for (let extra = 0; x2 + y2 < SMOOTH_RADIUS2 && extra < 64; extra++) {
    y = 2 * x * y + cIm;
    x = x2 - y2 + cRe;
    x2 = x * x;
    y2 = y * y;
    n++;
  }
  const value = n - Math.log2((0.5 * Math.log(x2 + y2)) / LOG_SMOOTH);
  return value > 0 ? value : 0;
}

// ---------- camera: which part of the plane the square picture shows

/** A finite number from a number or a numeric string; anything else gives the fallback. */
function finite(value, fallback) {
  const v = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

/** A usable camera from anything: missing or odd fields fall back to `home`, values are clamped. */
export function cleanCamera(camera, home) {
  const c = camera && typeof camera === 'object' ? camera : {};
  return {
    x: clamp(finite(c.x, home.x), -PLANE_LIMIT, PLANE_LIMIT),
    y: clamp(finite(c.y, home.y), -PLANE_LIMIT, PLANE_LIMIT),
    zoom: clamp(finite(c.zoom, home.zoom), MIN_ZOOM, MAX_ZOOM),
  };
}

/** A selected point [re, im] from anything, or null if it is not two finite numbers. */
export function cleanPoint(point) {
  if (!Array.isArray(point) || point.length !== 2) return null;
  if (typeof point[0] !== 'number' || typeof point[1] !== 'number') return null;
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  return [clamp(point[0], -PLANE_LIMIT, PLANE_LIMIT), clamp(point[1], -PLANE_LIMIT, PLANE_LIMIT)];
}

/**
 * The complex number under pixel position (px, py) of a square picture `size` pixels wide.
 * The camera's centre is in the middle, the real axis runs to the right and the imaginary
 * axis runs up. `span` is the width of plane shown at zoom 1.
 */
export function pixelToComplex(camera, px, py, size, span) {
  const scale = span / camera.zoom;
  return [camera.x + (px / size - 0.5) * scale, camera.y - (py / size - 0.5) * scale];
}

/** The reverse of pixelToComplex. */
export function complexToPixel(camera, re, im, size, span) {
  const scale = span / camera.zoom;
  return [((re - camera.x) / scale + 0.5) * size, (0.5 - (im - camera.y) / scale) * size];
}

/** Zoom by `factor` keeping the complex number under pixel (px, py) where it is. */
export function zoomAbout(camera, factor, px, py, size, span) {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const [re, im] = pixelToComplex(camera, px, py, size, span);
  const scale = span / zoom;
  return {
    x: clamp(re - (px / size - 0.5) * scale, -PLANE_LIMIT, PLANE_LIMIT),
    y: clamp(im + (py / size - 0.5) * scale, -PLANE_LIMIT, PLANE_LIMIT),
    zoom,
  };
}

/**
 * Smooth escape counts for part of a square picture `edge` pixels wide, written into `out`
 * (edge × edge values, -1 for inside). Pixels are sampled at their centres.
 *
 * spec: { julia, cRe, cIm, limit, x, y, zoom, span }. For the Mandelbrot picture each pixel
 * is a constant c and the orbit starts at 0; for a Julia picture each pixel is a start and
 * the constant is (cRe, cIm).
 *
 * Rows yFrom … yTo − 1 are visited in steps of `stride`, and each sample fills a block
 * stride × stride, so a coarse pass already covers the picture. With `refine` set, samples
 * a coarser pass (stride × 2) has already computed are left alone.
 */
export function fillField(out, edge, spec, stride, yFrom, yTo, refine = false) {
  const scale = spec.span / spec.zoom;
  const julia = Boolean(spec.julia);
  const limit = spec.limit;
  const radius2 = julia ? juliaRadius2(spec.cRe, spec.cIm) : 4;
  const coarse = stride * 2;
  const yEnd = Math.min(edge, yTo);
  for (let py = Math.ceil(yFrom / stride) * stride; py < yEnd; py += stride) {
    const im = spec.y - ((py + 0.5) / edge - 0.5) * scale;
    const rowDone = refine && py % coarse === 0;
    for (let px = 0; px < edge; px += stride) {
      if (rowDone && px % coarse === 0) continue;
      const re = spec.x + ((px + 0.5) / edge - 0.5) * scale;
      let value;
      if (julia) value = smoothEscape(re, im, spec.cRe, spec.cIm, limit, radius2);
      else value = inMainBody(re, im) ? -1 : smoothEscape(0, 0, re, im, limit, 4);
      if (stride === 1) {
        out[py * edge + px] = value;
      } else {
        const bx = Math.min(edge, px + stride);
        const by = Math.min(edge, py + stride);
        for (let y = py; y < by; y++) {
          const row = y * edge;
          for (let x = px; x < bx; x++) out[row + x] = value;
        }
      }
    }
  }
}

// ---------- text

const MINUS = '−';

/** A real number to `digits` decimal places with a proper minus sign; a dash if it is not finite. */
export function formatReal(value, digits = 3) {
  if (!Number.isFinite(value)) return '–';
  const text = Math.abs(value).toFixed(digits);
  return (value < 0 && Number(text) !== 0 ? MINUS : '') + text;
}

/** A complex number such as "−0.750 + 0.100i". */
export function formatComplex(re, im, digits = 3) {
  if (!Number.isFinite(re) || !Number.isFinite(im)) return '–';
  const imag = Math.abs(im).toFixed(digits);
  return `${formatReal(re, digits)} ${im < 0 && Number(imag) !== 0 ? MINUS : '+'} ${imag}i`;
}

/** Decimal places worth showing at a zoom level: more as the view gets smaller. */
export const digitsForZoom = (zoom) => clamp(3 + Math.ceil(Math.log10(Math.max(1, finite(zoom, 1)))), 3, 16);

/** Zoom as text: "×1", "×12.5", "×3.2e6". */
export function formatZoom(zoom) {
  if (!Number.isFinite(zoom) || zoom <= 0) return '–';
  if (zoom < 10) return `×${Number(zoom.toFixed(2))}`;
  if (zoom < 100000) return `×${Math.round(zoom)}`;
  const exponent = Math.floor(Math.log10(zoom));
  return `×${Number((zoom / 10 ** exponent).toFixed(1))}e${exponent}`;
}

// ---------- the simulation: one orbit, revealed a point at a time

const cleanLimit = (value, fallback) => clamp(Math.round(finite(value, fallback)), 1, MAX_ITERATIONS);
const cleanSpeed = (value) => clamp(Math.round(finite(value, 4)), 1, 60);

/**
 * The orbit of one selected point, shown one step per beat.
 *
 * kind 'mandelbrot': the selected point is the constant c and the orbit starts at 0.
 * kind 'julia': the constant comes from params (cRe, cIm) and the selected point is the start.
 *
 * params: { iterations, speed, cRe?, cIm? }. `speed` is orbit points per second.
 * step(dt) returns the points revealed during that step (usually none or one) as
 * { n, re, im, size, radius, escaped }.
 */
export function createOrbitSim({ kind = 'mandelbrot', params = {}, selection = [0, 0] } = {}) {
  const julia = kind === 'julia';
  const home = cleanPoint(selection) ?? [0, 0];
  let sel = [...home];
  let limit = 200;
  let speed = 4;
  let cRe = 0;
  let cIm = 0;
  let orbit = null;
  let radius = ESCAPE_RADIUS;
  let n = 0; // index of the newest orbit point on show
  let rest = 0; // beats left before the orbit replays
  let acc = 0; // progress toward the next beat, in 1/120ths of a beat-second
  let t = 0;

  function recompute() {
    if (julia) {
      radius = juliaRadius(cRe, cIm);
      orbit = orbitOf(sel[0], sel[1], cRe, cIm, limit, juliaRadius2(cRe, cIm));
    } else {
      radius = ESCAPE_RADIUS;
      orbit = orbitOf(0, 0, sel[0], sel[1], limit, 4);
    }
    if (n > orbit.last) n = orbit.last;
  }

  function restart() {
    n = 0;
    rest = 0;
    acc = 0;
  }

  function setParams(p = {}) {
    const nextLimit = cleanLimit(p.iterations, limit);
    const nextRe = julia ? clamp(finite(p.cRe, cRe), -PLANE_LIMIT, PLANE_LIMIT) : 0;
    const nextIm = julia ? clamp(finite(p.cIm, cIm), -PLANE_LIMIT, PLANE_LIMIT) : 0;
    speed = cleanSpeed(p.speed ?? speed);
    const moved = nextRe !== cRe || nextIm !== cIm;
    if (!moved && nextLimit === limit && orbit) return;
    limit = nextLimit;
    cRe = nextRe;
    cIm = nextIm;
    if (moved) restart(); // a different constant is a different orbit: start it again
    recompute();
  }

  const event = (k) => {
    const re = orbit.re[k];
    const im = orbit.im[k];
    return { n: k, re, im, size: Math.hypot(re, im), radius, escaped: k === orbit.escapedAt };
  };

  function beat(events) {
    if (rest > 0) {
      rest--;
      if (rest === 0) {
        n = 0;
        events.push(event(0));
      }
      return;
    }
    if (n < orbit.last) {
      n++;
      events.push(event(n));
    }
    if (n >= orbit.last) rest = REST_BEATS;
  }

  setParams(params);

  return {
    kind,
    step(dt) {
      const events = [];
      t += dt;
      acc += speed * Math.round(dt * STEPS_PER_SECOND * 1e6) / 1e6;
      while (acc >= STEPS_PER_SECOND) {
        acc -= STEPS_PER_SECOND;
        beat(events);
      }
      return events;
    },
    setParams,
    /** Replay the orbit of the selected point from its first point, at time 0. */
    reset() {
      t = 0;
      restart();
    },
    /** Choose another point. Returns false when it is the point already selected, or not a point. */
    select(re, im) {
      const next = cleanPoint([re, im]);
      if (!next || (next[0] === sel[0] && next[1] === sel[1])) return false;
      sel = next;
      restart();
      recompute();
      return true;
    },
    get time() { return t; },
    /** The selected point: c for the Mandelbrot lab, the start z_0 for the Julia lab. */
    get selection() { return [sel[0], sel[1]]; },
    /** The constant of the orbit on show. */
    get c() { return julia ? [cRe, cIm] : [sel[0], sel[1]]; },
    get limit() { return limit; },
    get radius() { return radius; },
    /** Index of the newest orbit point on show. */
    get n() { return n; },
    /** Index of the last point of the orbit: the escape step, or the iteration limit. */
    get last() { return orbit.last; },
    /** Step at which the orbit passes the escape radius, or -1 if it has not by the limit. */
    get escapedAt() { return orbit.escapedAt; },
    get resting() { return rest > 0; },
    /** Orbit coordinates; read entries 0 … last, do not write. */
    get orbitRe() { return orbit.re; },
    get orbitIm() { return orbit.im; },
    point: (k) => [orbit.re[clamp(Math.round(k), 0, orbit.last)], orbit.im[clamp(Math.round(k), 0, orbit.last)]],

    snapshot() {
      return { t, sel: [sel[0], sel[1]], n, rest, acc };
    },
    restore(snap) {
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
      const point = cleanPoint(snap.sel);
      const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
      if (!point || !ok(snap.t) || !ok(snap.n) || !ok(snap.rest) || !ok(snap.acc)) return false;
      if (snap.acc >= STEPS_PER_SECOND || snap.rest > REST_BEATS) return false;
      sel = point;
      t = snap.t;
      rest = Math.round(snap.rest);
      acc = snap.acc;
      n = Math.round(snap.n);
      recompute();
      return true;
    },
  };
}

// ---------- music: the orbit as a melody

/**
 * One note per new orbit point. Distance from 0 gives the pitch (the square root spreads the
 * small sizes over more notes), left or right of 0 gives the position, the length of the hop
 * from the point before gives the brightness. Passing the escape radius is a high bright note.
 */
export function orbitNotes(events, sim) {
  if (!events || events.length === 0) return null;
  const notes = [];
  for (const e of events) {
    if (!Number.isFinite(e.size)) continue;
    const radius = e.radius > 0 ? e.radius : ESCAPE_RADIUS;
    if (e.escaped) {
      notes.push({ degree: 14, gain: 0.34, pan: clamp(e.re / radius, -0.8, 0.8), timbre: 0.9, length: 0.7 });
      continue;
    }
    const unit = Math.sqrt(Math.min(1, e.size / radius));
    let hop = 0;
    if (e.n > 0 && sim) {
      const [pr, pi] = sim.point(e.n - 1);
      hop = Math.hypot(e.re - pr, e.im - pi);
    }
    notes.push({
      degree: Math.min(13, Math.floor(unit * 14)),
      gain: e.n === 0 ? 0.3 : 0.22,
      pan: clamp(e.re / radius, -0.8, 0.8),
      timbre: 0.1 + 0.6 * Math.min(1, hop / radius),
      length: 0.3,
    });
  }
  return notes.length ? notes : null;
}

export const ORBIT_MAPPINGS = [
  { from: 'Each new point of the orbit', to: 'One note' },
  { from: 'The point’s distance from 0, near to far', to: 'Pitch, low to high' },
  { from: 'The point lies left or right of 0', to: 'Position, left to right' },
  { from: 'How far the orbit hopped to get there', to: 'Timbre: short hops are pure, long hops are bright' },
  { from: 'The orbit passes the escape radius', to: 'One high bright note, a short rest, then the orbit replays' },
];
