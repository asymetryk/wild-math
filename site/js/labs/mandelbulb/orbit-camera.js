// A camera that circles the origin, shared by the Mandelbulb and Hopf labs: turn (yaw), tilt
// (pitch) and zoom, kept to three decimals so that a saved view or a link gives back exactly
// the same numbers. The maths at the top has no DOM and is tested in Node; the gesture
// handling and the row of buttons below it are only called from a view.
//
// World coordinates have z pointing up. The camera sits in the direction
//   eye = (cos pitch · cos yaw, cos pitch · sin yaw, sin pitch)
// and looks at the origin, with
//   right = (−sin yaw, cos yaw, 0)     up = (−sin pitch · cos yaw, −sin pitch · sin yaw, cos pitch).
// At pitch = 90° the camera looks straight down the z axis and `right` is still well defined.

import { h } from '../../core/dom.js';

/** A little past a right angle, so that the stored value 1.571 is inside the range. */
export const PITCH_LIMIT = 1.571;
export const YAW_LIMIT = 3.142;

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const round3 = (v) => Math.round(v * 1000) / 1000;

/** A valid camera from whatever was stored: missing or odd fields fall back to the default. */
export function cleanOrbit(camera, defaults, { minZoom = 0.4, maxZoom = 8 } = {}) {
  const pick = (key, low, high) => {
    const v = camera && typeof camera === 'object' ? camera[key] : undefined;
    return typeof v === 'number' && Number.isFinite(v) ? round3(clamp(v, low, high)) : defaults[key];
  };
  return { yaw: pick('yaw', -YAW_LIMIT, YAW_LIMIT), pitch: pick('pitch', -PITCH_LIMIT, PITCH_LIMIT), zoom: pick('zoom', minZoom, maxZoom) };
}

/** The camera after a change: yaw wraps round, pitch and zoom stop at their limits. */
export function movedOrbit(camera, change, defaults, limits) {
  let yaw = camera.yaw + (change.yaw ?? 0);
  if (yaw > Math.PI) yaw -= 2 * Math.PI;
  if (yaw < -Math.PI) yaw += 2 * Math.PI;
  return cleanOrbit({
    yaw: round3(yaw),
    pitch: round3(camera.pitch + (change.pitch ?? 0)),
    zoom: round3(camera.zoom * (change.zoom ?? 1)),
  }, defaults, limits);
}

/** The three unit vectors of the camera: towards the eye, to the right and up. */
export function orbitBasis({ yaw, pitch }) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return {
    eye: [cp * cy, cp * sy, sp],
    right: [-sy, cy, 0],
    up: [-sp * cy, -sp * sy, cp],
  };
}

/**
 * Pointer handling for a canvas: one finger or the mouse turns and tilts, two fingers or the
 * wheel zoom, and a short press that does not move is reported as a tap.
 *
 * @param {{canvas: HTMLCanvasElement, defaults: object, limits?: object, onChange: Function, onTap?: Function}} options
 */
export function createOrbitControl({ canvas, defaults, limits, onChange, onTap }) {
  let camera = { ...defaults };
  const set = (next) => {
    const before = camera;
    camera = next;
    if (before.yaw !== next.yaw || before.pitch !== next.pitch || before.zoom !== next.zoom) onChange();
  };
  const move = (change) => set(movedOrbit(camera, change, defaults, limits));

  const pointers = new Map();
  let pinch = 0;
  let press = null; // where and when a possible tap began
  const spread = () => {
    const [p, q] = [...pointers.values()];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    press = pointers.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now(), far: 0 } : null;
    if (pointers.size === 2) pinch = spread();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (press) press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y));
    if (pointers.size === 1) {
      // The picture follows the finger: dragging right brings the left side round to the front.
      if ((dx || dy) && (!press || press.far > 4)) move({ yaw: -dx * 0.01, pitch: dy * 0.01 });
    } else if (pointers.size === 2) {
      const next = spread();
      if (pinch > 0 && next > 0) move({ zoom: next / pinch });
      pinch = next;
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (press && pointers.size === 1 && press.far <= 4 && performance.now() - press.at < 500 && onTap) {
      const box = canvas.getBoundingClientRect();
      onTap(e.clientX - box.left, e.clientY - box.top);
    }
    pointers.delete(e.pointerId);
    pinch = 0;
    press = null;
  });
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
    press = null;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    move({ zoom: Math.exp(-e.deltaY * 0.0015) });
  }, { passive: false });

  return {
    get: () => ({ ...camera }),
    set: (next) => set(cleanOrbit(next, defaults, limits)),
    reset: () => set({ ...defaults }),
    move,
    /** True while a finger or the mouse button is down on the canvas. */
    get held() { return pointers.size > 0; },
  };
}

/** The row of buttons that do with the keyboard what dragging and pinching do by touch. */
export function orbitKeys(control, extra = []) {
  const key = (label, name, run) => h('button', { type: 'button', class: 'btn', 'aria-label': name, title: name, onclick: run }, label);
  return h('div', { class: 'orbit-keys', role: 'group', 'aria-label': 'Turn, tilt and zoom the view' },
    key('←', 'Turn the picture to the left', () => control.move({ yaw: 0.15 })),
    key('→', 'Turn the picture to the right', () => control.move({ yaw: -0.15 })),
    key('↑', 'Tilt the top of the picture away', () => control.move({ pitch: -0.15 })),
    key('↓', 'Tilt the top of the picture towards you', () => control.move({ pitch: 0.15 })),
    key('+', 'Zoom in', () => control.move({ zoom: 1.25 })),
    key('−', 'Zoom out', () => control.move({ zoom: 0.8 })),
    extra);
}
