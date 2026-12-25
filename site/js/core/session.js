// The parts of the lab frame that need no DOM, kept apart so they can be tested in Node.

/** Version 2 added palette, camera and sound settings. Version 1 records are still read. */
export const SESSION_VERSION = 2;

const MAX_CAMERA_CHARS = 2000;

/** Clamp one value to a parameter's range and snap it to the parameter's step. */
export function clampParam(spec, value) {
  if (spec.type === 'select') {
    const match = spec.options.find((o) => String(o.value) === String(value));
    return match ? match.value : spec.value;
  }
  if (spec.type === 'toggle') {
    if (value === true || value === 1 || value === '1' || value === 'true') return true;
    if (value === false || value === 0 || value === '0' || value === 'false') return false;
    return Boolean(spec.value);
  }
  let v = Number(value);
  if (!Number.isFinite(v)) v = spec.value;
  v = Math.min(spec.max, Math.max(spec.min, v));
  if (spec.step) {
    v = spec.min + Math.round((v - spec.min) / spec.step) * spec.step;
    v = Math.min(spec.max, Math.max(spec.min, v));
    v = Number(v.toFixed(6)); // drop floating point dust such as 0.30000000000000004
  }
  return v;
}

/** A full, valid set of parameter values: defaults filled in, unknown keys dropped. */
export function normalizeParams(specs, values = {}) {
  const out = {};
  for (const spec of specs) {
    out[spec.id] = clampParam(spec, values?.[spec.id] ?? spec.value);
  }
  return out;
}

/**
 * Fixed-step clock. Feed it wall-clock seconds and it says how many simulation
 * steps of `dt` to run, so the motion is the same on a 60 Hz phone and a 120 Hz display.
 * After a long pause (a background tab) it runs at most `maxSteps` and drops the rest.
 */
export function createClock({ dt, maxSteps = 12 }) {
  let owed = 0;
  return {
    dt,
    advance(elapsed) {
      if (!(elapsed > 0)) return 0;
      owed += elapsed;
      let steps = Math.floor(owed / dt + 1e-9);
      owed -= steps * dt;
      if (steps > maxSteps) {
        steps = maxSteps;
        owed = 0;
      }
      return steps;
    },
    reset() { owed = 0; },
  };
}

/** True for values that survive JSON unchanged and hold nothing but plain data. */
function isPlainData(value, depth = 0) {
  if (value === null) return true;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return true;
  if (type === 'number') return Number.isFinite(value);
  if (type !== 'object' || depth > 6) return false;
  if (Array.isArray(value)) return value.every((v) => isPlainData(v, depth + 1));
  return Object.values(value).every((v) => isPlainData(v, depth + 1));
}

/** A camera is whatever small plain record the lab's view hands over: pan, zoom, rotation. */
export function cleanCamera(camera) {
  if (!camera || typeof camera !== 'object' || Array.isArray(camera)) return null;
  if (!isPlainData(camera)) return null;
  const text = JSON.stringify(camera);
  return text.length <= MAX_CAMERA_CHARS ? JSON.parse(text) : null;
}

export const SCALE_IDS = ['pentatonic', 'major', 'minor', 'blues', 'whole', 'chromatic'];
export const DEFAULT_SOUND = Object.freeze({ scale: 'pentatonic', tempo: 120, volume: 0.6, muted: false });

/** Sound settings saved with a piece. Whether sound is switched on is never saved: it needs a tap. */
export function cleanSound(sound) {
  const s = sound && typeof sound === 'object' ? sound : {};
  const number = (value, min, max, fallback) => {
    const v = Number(value);
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  };
  return {
    scale: SCALE_IDS.includes(s.scale) ? s.scale : DEFAULT_SOUND.scale,
    tempo: Math.round(number(s.tempo, 40, 240, DEFAULT_SOUND.tempo)),
    volume: Number(number(s.volume, 0, 1, DEFAULT_SOUND.volume).toFixed(2)),
    muted: s.muted === true,
  };
}

/** The record a lab writes for autosave and for named saves. */
export function makeSession({ labId, seed, params, paused, state, palette = null, camera = null, sound = null }) {
  return {
    v: SESSION_VERSION,
    lab: labId,
    seed: String(seed),
    params,
    paused: Boolean(paused),
    state,
    palette: typeof palette === 'string' ? palette : null,
    camera: cleanCamera(camera),
    sound: cleanSound(sound),
  };
}

/** Check a stored record before trusting it. Returns a clean session or null. */
export function readSession(...args) {
  try {
    return parseSession(...args);
  } catch {
    return null; // holds something that cannot even be read as a number or text
  }
}

function parseSession(raw, { labId, specs }) {
  if (!raw || typeof raw !== 'object') return null;
  if ((raw.v !== 1 && raw.v !== SESSION_VERSION) || raw.lab !== labId) return null;
  if (typeof raw.seed !== 'string' || raw.seed === '') return null;
  return {
    v: SESSION_VERSION,
    lab: labId,
    seed: raw.seed.slice(0, 32),
    params: normalizeParams(specs, raw.params),
    paused: Boolean(raw.paused),
    state: raw.state ?? null,
    palette: typeof raw.palette === 'string' ? raw.palette.slice(0, 32) : null,
    camera: cleanCamera(raw.camera),
    sound: cleanSound(raw.sound),
  };
}

/** True when nested no deeper than any lab's own state, so copying it can never exhaust the stack. */
export function isShallow(value, levels = 16) {
  if (value === null || typeof value !== 'object') return true;
  return levels > 0 && Object.values(value).every((v) => isShallow(v, levels - 1));
}
