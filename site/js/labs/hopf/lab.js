// Hopf fibration lab: the definition the lab frame mounts, the depth-sorted canvas view, the
// small base sphere beside it and the music.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import {
  createHopf, circlePoint, visibleArc, fade, torus, sampleLoop, crossingsOfFlat,
  FADE_END, MIN_FIBRES, MAX_FIBRES, MAX_LATITUDE,
} from './model.js';
import { createOrbitControl, orbitBasis, orbitKeys } from '../mandelbulb/orbit-camera.js';
import { hopfExplore } from '../../explore/hopf.js';

const COLORS = { text: '#9aa6c4', line: '#2a3557', pale: '#cbd5f5', second: '#ffffff' };
export const DEFAULT_CAMERA = { yaw: 0.5, pitch: 0.45, zoom: 1 };
export const CAMERA_LIMITS = { minZoom: 0.4, maxZoom: 8 };
const VIEW_RADIUS = 3.1; // what fits in the picture at zoom 1
const EYE_DISTANCE = 16; // far enough that nothing drawn can pass behind the eye
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const MAX_ITEMS = 6000;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Position on the palette's ramp for a base longitude: out along the ramp and back, so it joins up. */
export const longitudeTone = (longitude) => 1 - Math.abs((longitude / Math.PI) % 2 - 1);

/** The linking number of the picked pair as text: a whole number, or an honest approximation. */
export function linkingText(result) {
  if (!result || !Number.isFinite(result.rounded)) return '–';
  if (result.method === 'crossings') return Number.isInteger(result.rounded) ? signed(result.rounded) : '–';
  return Math.abs(result.value - result.rounded) < 0.02 ? signed(result.rounded) : `≈ ${result.value.toFixed(2)}`;
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hopf-canvas';
  stage.append(canvas);
  const g = canvas.getContext('2d');
  const base = h('canvas', { class: 'hopf-base', role: 'img', 'aria-label': 'The base sphere, with one dot for each fibre drawn. Tap a dot to pick its fibre.' });
  const bg = base.getContext('2d');
  const pairText = h('p', { class: 'hopf-note', id: 'hopf-pair' });
  const crossText = h('p', { class: 'hopf-note', id: 'hopf-crossings' });

  const control = createOrbitControl({
    canvas, defaults: DEFAULT_CAMERA, limits: CAMERA_LIMITS,
    onChange: () => api.markChanged(),
    onTap: (x, y) => pickAt(x, y),
  });

  const pairKey = (label, name, which, step) => h('button', {
    type: 'button', class: 'btn', 'aria-label': name, title: name, onclick: () => stepPair(which, step),
  }, label);
  aux.classList.add('hopf-aux');
  aux.append(
    h('div', { class: 'hopf-top' }, base, h('div', { class: 'hopf-side' },
      h('p', { class: 'plot-title' }, 'The base sphere: each dot owns one circle in the big picture'), pairText)),
    h('div', { class: 'hopf-pair-keys', role: 'group', 'aria-label': 'Pick the two fibres to compare' },
      pairKey('1st ◀', 'First fibre of the pair: previous', 0, -1),
      pairKey('1st ▶', 'First fibre of the pair: next', 0, 1),
      pairKey('2nd ◀', 'Second fibre of the pair: previous', 1, -1),
      pairKey('2nd ▶', 'Second fibre of the pair: next', 1, 1)),
    crossText,
    orbitKeys(control),
    h('p', { class: 'hopf-note' }, `Projection limits: the picture is a map of a sphere in four dimensions, made from the point (0, 0, 0, 1). The one fibre through that point becomes a straight line that runs on for ever, and fibres close to it become huge circles. Nothing further than ${FADE_END} from the centre is drawn, so a loop that fades out at the edge does close, out of sight.`),
  );

  let dpr = 1;
  let size = 0;
  let palette = api.getPalette?.() ?? PALETTES[0];
  let curves = []; // { kind, j, points: Float32Array, strength: Float32Array }
  let curvesKey = '';
  let nextPick = 0; // which of the pair the next tap replaces
  // per-frame scratch: where every point of every curve lands on the screen
  let sx = new Float32Array(0);
  let sy = new Float32Array(0);
  let sz = new Float32Array(0);
  const itemDepth = new Float32Array(MAX_ITEMS);
  const itemCurve = new Int16Array(MAX_ITEMS);
  const itemPoint = new Int32Array(MAX_ITEMS); // index of the segment's first point, or −1 for a bead
  const order = new Uint16Array(MAX_ITEMS);
  const beadAt = new Float32Array(MAX_FIBRES * 3);
  let baseDots = []; // { j, x, y } on the small sphere, for taps

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    base.width = Math.round(base.clientWidth * dpr);
    base.height = Math.round(base.clientHeight * dpr);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  /** The curves to draw, in space: each fibre as the part of its circle inside the scene. */
  function build(sim, params) {
    const key = `${sim.count}|${sim.latitude}|${params.poles}`;
    if (key === curvesKey) return;
    curvesKey = key;
    curves = [];
    const perCircle = Math.min(96, Math.max(30, Math.round(2880 / sim.count)));
    const add = (kind, j, count, point) => {
      const points = new Float32Array(count * 3);
      const strength = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const p = point(i);
        points.set(p, i * 3);
        strength[i] = fade(Math.hypot(p[0], p[1], p[2]));
      }
      curves.push({ kind, j, points, strength });
    };
    for (const fibre of sim.fibres()) {
      const { circle } = fibre;
      if (circle.line) continue; // cannot happen within the slider's range; the line is drawn below
      const arc = visibleArc(circle, FADE_END);
      if (!arc) continue;
      const share = (arc.to - arc.from) / (2 * Math.PI);
      const segments = Math.max(12, Math.round(perCircle * Math.max(0.35, share)));
      add('fibre', fibre.j, segments + 1, (i) => circlePoint(circle, arc.from + ((arc.to - arc.from) * i) / segments));
    }
    if (params.poles) {
      // Over the north pole: the unit circle. Over the south pole: the z axis, as far as the scene goes.
      add('north', -1, 65, (i) => [Math.cos((Math.PI * i) / 32), Math.sin((Math.PI * i) / 32), 0]);
      add('south', -1, 49, (i) => [0, 0, FADE_END * (i / 24 - 1)]);
    }
    const total = curves.reduce((n, c) => n + c.strength.length, 0) + MAX_FIBRES; // room for the beads too
    if (sx.length < total) {
      sx = new Float32Array(total);
      sy = new Float32Array(total);
      sz = new Float32Array(total);
    }
  }

  function label(text, x, y, { align = 'left', colour = '#f4f6ff', sizePx = 12 } = {}) {
    g.font = `600 ${sizePx}px ${MONO}`;
    g.textAlign = align;
    g.textBaseline = 'top';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(6, 8, 16, 0.8)';
    g.strokeText(text, x, y);
    g.fillStyle = colour;
    g.fillText(text, x, y);
  }

  function draw(sim) {
    if (!size) return;
    const params = api.getParams();
    build(sim, params);
    const cam = control.get();
    const basis = orbitBasis(cam);
    const { right, up, eye } = basis;
    const scale = ((size * 0.47) / VIEW_RADIUS) * cam.zoom;
    const half = size / 2;
    const place = (x, y, z, at) => {
      const depth = x * eye[0] + y * eye[1] + z * eye[2];
      const f = EYE_DISTANCE / (EYE_DISTANCE - depth);
      sx[at] = half + scale * f * (x * right[0] + y * right[1] + z * right[2]);
      sy[at] = half - scale * f * (x * up[0] + y * up[1] + z * up[2]);
      sz[at] = depth;
    };

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, size, size);
    g.lineJoin = 'round';

    // project every point, then list the segments and beads with their depths
    let items = 0;
    let at = 0;
    curves.forEach((curve, c) => {
      curve.first = at;
      const count = curve.strength.length;
      for (let i = 0; i < count; i++, at++) place(curve.points[i * 3], curve.points[i * 3 + 1], curve.points[i * 3 + 2], at);
      for (let i = 0; i < count - 1 && items < MAX_ITEMS; i++) {
        if (curve.kind === 'south' && i % 2 === 1) continue; // dashes for the line that is cut off
        if (curve.strength[i] + curve.strength[i + 1] <= 0) continue;
        itemDepth[items] = (sz[curve.first + i] + sz[curve.first + i + 1]) / 2;
        itemCurve[items] = c;
        itemPoint[items] = i;
        order[items] = items;
        items++;
      }
    });
    const beadFirst = at;
    const segments = items;
    for (let j = 0; j < sim.count && items < MAX_ITEMS; j++) {
      const p = sim.bead(j);
      const strength = p ? fade(Math.hypot(p[0], p[1], p[2])) : 0;
      beadAt[j] = strength;
      if (!(strength > 0)) continue; // at the projection point or out of the scene: nothing to draw
      place(p[0], p[1], p[2], beadFirst + j);
      itemDepth[items] = sz[beadFirst + j] + 0.02;
      itemCurve[items] = j;
      itemPoint[items] = -1;
      order[items] = items;
      items++;
    }
    order.subarray(0, items).sort((a, b) => itemDepth[a] - itemDepth[b]);

    const [first, second] = sim.pair;
    const showPair = params.pair;
    const tones = Array.from({ length: sim.count }, (_, j) => colourAt(palette, longitudeTone((2 * Math.PI * j) / sim.count)));
    const toneOf = (j) => (showPair && j === first ? palette.accent : showPair && j === second ? COLORS.second : tones[j]);
    const haloAll = segments <= 2400;
    const thick = Math.min(1.6, Math.max(0.85, size / 380));
    for (let n = 0; n < items; n++) {
      const item = order[n];
      const near = Math.min(1, Math.max(0, (itemDepth[item] + 3.5) / 7)); // 0 far, 1 near
      if (itemPoint[item] < 0) {
        const j = itemCurve[item];
        const picked = showPair && (j === first || j === second);
        const o = beadFirst + j;
        g.globalAlpha = beadAt[j] * (0.45 + 0.55 * near) * (showPair && !picked ? 0.6 : 1);
        g.fillStyle = '#ffffff';
        g.strokeStyle = toneOf(j);
        g.lineWidth = 1.5 * thick;
        g.beginPath();
        g.arc(sx[o], sy[o], (picked ? 4 : 2.6) * thick * (0.7 + 0.6 * near), 0, Math.PI * 2);
        g.fill();
        g.stroke();
        continue;
      }
      const curve = curves[itemCurve[item]];
      const i = curve.first + itemPoint[item];
      const strength = (curve.strength[itemPoint[item]] + curve.strength[itemPoint[item] + 1]) / 2;
      const isFibre = curve.kind === 'fibre';
      const picked = isFibre && showPair && (curve.j === first || curve.j === second);
      const width = (isFibre ? 1.7 : 1.2) * thick * (0.55 + 0.9 * near) * (picked ? 2.1 : 1);
      g.beginPath();
      g.moveTo(sx[i], sy[i]);
      g.lineTo(sx[i + 1], sy[i + 1]);
      if (picked || (haloAll && isFibre)) {
        // a dark sleeve, so a nearer circle visibly passes in front of a further one
        g.globalAlpha = strength;
        g.lineCap = 'butt';
        g.strokeStyle = palette.bg;
        g.lineWidth = width + (picked ? 4.5 : 3);
        g.stroke();
      }
      g.lineCap = 'round';
      g.globalAlpha = strength * (0.3 + 0.7 * near) * (isFibre && showPair && !picked ? 0.5 : isFibre ? 1 : 0.7);
      g.strokeStyle = isFibre ? toneOf(curve.j) : COLORS.pale;
      g.lineWidth = width;
      g.stroke();
    }
    g.globalAlpha = 1;

    // which way the three axes point in this view
    const origin = [size * 0.1, size * 0.9];
    const reach = Math.max(14, size * 0.055);
    g.lineWidth = 1.25;
    g.lineCap = 'butt';
    for (const [name, axis] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]) {
      const dx = dot(axis, right) * reach;
      const dy = -dot(axis, up) * reach;
      g.strokeStyle = COLORS.text;
      g.beginPath();
      g.moveTo(origin[0], origin[1]);
      g.lineTo(origin[0] + dx, origin[1] + dy);
      g.stroke();
      if (Math.hypot(dx, dy) > 5) label(name, origin[0] + dx * 1.45, origin[1] + dy * 1.45 - 6, { align: 'center', colour: COLORS.text, sizePx: 11 });
    }
    label(`${sim.count} fibres · latitude ${sim.latitude}°`, 8, 8, { colour: palette.accent });
    if (showPair) {
      label(`● fibre ${first + 1}`, size - 8, 8, { align: 'right', colour: palette.accent, sizePx: 11 });
      label(`● fibre ${second + 1}`, size - 8, 24, { align: 'right', colour: COLORS.second, sizePx: 11 });
    }
    if (params.poles) label('dashed: the fibre that is a straight line', size - 8, size - 20, { align: 'right', colour: COLORS.text, sizePx: 10.5 });

    describePair(sim, place);
    drawBase(sim, cam, showPair, toneOf);
  }

  /** The text under the base sphere: the pair, its linking number and the crossings in this view. */
  function describePair(sim, place) {
    const [first, second] = sim.pair;
    const result = sim.linking();
    const fibres = sim.fibres();
    let text = `Fibres ${first + 1} and ${second + 1} of ${sim.count}. `;
    if (!result) text += 'One of them is the straight line, so there is no closed curve to integrate over.';
    else if (result.method === 'integral') text += `Linking number ${linkingText(result)}: the Gauss linking integral over the two circles, with ${result.points} points on each, comes to ${result.value.toFixed(4)}.`;
    else text += `Linking number ${linkingText(result)}, counted from crossings: these two circles run too close together for the lab’s integral to settle.`;
    if (pairText.textContent !== text) pairText.textContent = text;

    // count the crossings as they appear in the picture itself
    const flat = (circle) => sampleLoop((psi) => circlePoint(circle, psi), 96).map((p) => {
      place(p[0], p[1], p[2], 0);
      return [sx[0], -sy[0], sz[0]];
    });
    const keep = [sx[0], sy[0], sz[0]];
    const { crossings, total } = crossingsOfFlat(flat(fibres[first].circle), flat(fibres[second].circle));
    [sx[0], sy[0], sz[0]] = keep;
    const counted = total % 2 === 0
      ? `In this view the two circles cross ${crossings} time${crossings === 1 ? '' : 's'}. Scoring each crossing +1 or −1 by its handedness gives ${signed(total)}, and half of that is ${signed(total / 2)}, whichever way you turn the picture.`
      : `In this view the two circles cross ${crossings} time${crossings === 1 ? '' : 's'}, but one circle is seen edge on, so the count cannot be trusted. Turn the picture a little.`;
    if (crossText.textContent !== counted) crossText.textContent = counted;
    canvas.dataset.crossings = String(crossings);
    canvas.dataset.crossingTotal = String(total);
  }

  /** The small sphere: the circle of latitude, a dot for each fibre and the two poles. */
  function drawBase(sim, cam, showPair, toneOf) {
    const w = base.width / dpr;
    const ht = base.height / dpr;
    if (!w || !ht) return;
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    bg.clearRect(0, 0, w, ht);
    const { right, up, eye } = orbitBasis({ yaw: cam.yaw, pitch: 0.4 });
    const r = Math.min(w, ht) / 2 - 9;
    const put = (p) => [w / 2 + r * dot(p, right), ht / 2 - r * dot(p, up), dot(p, eye)];
    bg.lineWidth = 1;
    bg.strokeStyle = COLORS.line;
    bg.beginPath();
    bg.arc(w / 2, ht / 2, r, 0, Math.PI * 2);
    bg.stroke();
    const lat = (sim.latitude * Math.PI) / 180;
    const ring = (t) => [Math.cos(lat) * Math.cos(t), Math.cos(lat) * Math.sin(t), Math.sin(lat)];
    for (const front of [false, true]) {
      bg.strokeStyle = front ? COLORS.text : COLORS.line;
      bg.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = put(ring((Math.PI * i) / 36));
        const b = put(ring((Math.PI * (i + 1)) / 36));
        if ((a[2] + b[2] > 0) !== front) continue;
        bg.moveTo(a[0], a[1]);
        bg.lineTo(b[0], b[1]);
      }
      bg.stroke();
    }
    bg.font = `600 10px ${MONO}`;
    bg.textAlign = 'center';
    bg.textBaseline = 'middle';
    for (const [name, pole] of [['N', [0, 0, 1]], ['S', [0, 0, -1]]]) {
      const at = put(pole);
      bg.fillStyle = COLORS.text;
      bg.globalAlpha = at[2] > 0 ? 1 : 0.45;
      bg.fillText(name, at[0], at[1] + (name === 'N' ? -6 : 6));
      bg.beginPath();
      bg.arc(at[0], at[1], 1.5, 0, Math.PI * 2);
      bg.fill();
    }
    const [first, second] = sim.pair;
    baseDots = [];
    const small = sim.count > 48 ? 1.6 : sim.count > 24 ? 2.2 : 3;
    const dots = sim.fibres().map((fibre) => ({ j: fibre.j, at: put(fibre.base) })).sort((a, b) => a.at[2] - b.at[2]);
    for (const { j, at } of dots) {
      const picked = showPair && (j === first || j === second);
      bg.globalAlpha = at[2] > 0 ? 1 : 0.4;
      bg.fillStyle = toneOf(j);
      bg.beginPath();
      bg.arc(at[0], at[1], picked ? 4.5 : small, 0, Math.PI * 2);
      bg.fill();
      if (picked) {
        bg.strokeStyle = '#05060a';
        bg.lineWidth = 1.5;
        bg.stroke();
      }
      baseDots.push({ j, x: at[0], y: at[1], depth: at[2] });
    }
    bg.globalAlpha = 1;
  }

  // ---------- picking the pair
  function setPicked(sim, which, j) {
    const pair = sim.pair;
    if (pair[1 - which] === j) return false; // already the other one of the pair
    pair[which] = j;
    sim.setPair(pair[0], pair[1]);
    if (!api.getParams().pair) api.setParams({ pair: true });
    api.markChanged();
    api.announce(`Fibre ${j + 1} is now the ${which === 0 ? 'first' : 'second'} of the pair. Linking number ${linkingText(sim.linking())}.`, { quiet: true });
    return true;
  }
  function pick(j) {
    if (setPicked(api.getSim(), nextPick, j)) nextPick = 1 - nextPick;
  }
  function stepPair(which, step) {
    const sim = api.getSim();
    const pair = sim.pair;
    let j = pair[which];
    if (sim.count <= 2) {
      sim.setPair(pair[1], pair[0]);
      if (!api.getParams().pair) api.setParams({ pair: true });
      api.markChanged();
      api.announce('With two fibres the pair can only be swapped.', { quiet: true });
      return;
    }
    do { j = (j + step + sim.count) % sim.count; } while (j === pair[1 - which]);
    setPicked(sim, which, j);
  }
  /** A tap on the big picture picks the fibre drawn nearest to the finger. */
  function pickAt(x, y) {
    let best = -1;
    let bestDistance = 20; // CSS pixels
    for (const curve of curves) {
      if (curve.kind !== 'fibre' || curve.first === undefined) continue;
      const count = curve.strength.length;
      for (let i = 0; i < count - 1; i++) {
        if (curve.strength[i] <= 0) continue;
        const ax = sx[curve.first + i];
        const ay = sy[curve.first + i];
        const dx = sx[curve.first + i + 1] - ax;
        const dy = sy[curve.first + i + 1] - ay;
        const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - ax - along * dx, y - ay - along * dy);
        if (d < bestDistance) { bestDistance = d; best = curve.j; }
      }
    }
    if (best >= 0) pick(best);
    else api.announce('No fibre there. Tap closer to one of the circles.', { quiet: true });
  }
  base.addEventListener('click', (e) => {
    const box = base.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    let best = null;
    for (const d of baseDots) {
      const far = Math.hypot(d.x - x, d.y - y) - (d.depth > 0 ? 2 : 0); // prefer the near side
      if (far < 16 && (!best || far < best.far)) best = { j: d.j, far };
    }
    if (best) pick(best.j);
  });

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    getCamera: () => control.get(),
    setCamera: (next) => control.set(next),
    resetCamera: () => control.reset(),
    simChanged() {
      nextPick = 0;
      api.requestDraw();
    },
  };
}

/**
 * Music: a bead runs round every fibre. Each time one passes through the level plane z = 0
 * it sounds a note whose pitch is the longitude of its base point.
 */
export const hopfMusic = {
  hint: 'Each bead sounds as it passes through the level plane, low for base points near longitude 0 and higher further round. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A bead passes through the level plane z = 0', to: 'One note' },
    { from: 'The longitude of that bead’s base point', to: 'Pitch: up the scale for one trip round the base circle, and an octave higher when the bead is rising' },
    { from: 'How many fibres are drawn', to: 'Timbre: more fibres, brighter' },
    { from: 'The bead belongs to the highlighted pair', to: 'Louder' },
  ],
  notes(events, sim, params) {
    if (!events) return null;
    const pair = params?.pair === false ? [] : sim.pair;
    const timbre = 0.1 + 0.75 * Math.min(1, sim.count / MAX_FIBRES);
    const notes = [];
    for (const event of events) {
      if (event.type !== 'cross') continue;
      notes.push({
        degree: unitToDegree(event.longitude / (2 * Math.PI), 10) + (event.up ? 5 : 0),
        gain: pair.includes(event.j) ? 0.5 : event.up ? 0.3 : 0.22,
        pan: 0.7 * Math.cos(event.longitude),
        timbre,
        length: event.up ? 0.35 : 0.25,
      });
    }
    return notes.length ? notes : null;
  },
};

const sizes = (latitude) => {
  const t = torus(latitude);
  return t ? { centreLine: t.centreLine.toFixed(3), tube: t.tube.toFixed(3) } : { centreLine: '–', tube: '–' };
};

export const hopfLab = {
  id: 'hopf',
  title: 'Hopf fibration',
  stageLabel: 'Circles in space, one for each dot on a small sphere, drawn with nearer parts thicker and brighter. Circles from the same latitude lie on a ring-shaped surface, and every circle passes once through every other.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: 0.25,
  viewHint: 'Drag the picture to turn and tilt it. Pinch or scroll to zoom. The arrow, plus and minus buttons under the picture do the same. '
    + 'Tap a circle, or a dot on the small sphere, to pick it for the pair; the buttons marked 1st and 2nd do the same from the keyboard. '
    + `Circles are cut off ${FADE_END} units from the centre, and the one fibre that would be a line of endless length is drawn dashed.`,

  params: [
    {
      id: 'fibres', label: 'Fibres N', min: MIN_FIBRES, max: MAX_FIBRES, step: 1, value: 24,
      format: (v) => String(v),
      hint: (p) => `${p.fibres} base points, evenly spaced round latitude ${p.latitude}° of the small sphere. Each one owns one circle, coloured by its longitude.`,
    },
    {
      id: 'latitude', label: 'Latitude λ', min: -MAX_LATITUDE, max: MAX_LATITUDE, step: 1, value: 0,
      format: (v) => `${v}°`,
      hint: (p) => {
        const s = sizes(p.latitude);
        const text = `Every circle has radius ${s.centreLine}. Together they lie on a torus whose tube has radius ${s.tube}.`;
        return p.latitude <= -45 ? `${text} Near the south pole the circles outgrow the picture and are cut off.` : text;
      },
    },
    {
      id: 'pair', label: 'Highlight a linked pair', type: 'toggle', value: true,
      hint: () => 'Two fibres are picked out and their linking number is computed. Any two different fibres are linked exactly once.',
    },
    {
      id: 'poles', label: 'Show the two pole fibres', type: 'toggle', value: true,
      hint: () => 'Over the north pole: the unit circle. Over the south pole: a straight line, because that fibre passes through the point the picture is projected from. It is drawn dashed and cut off.',
    },
  ],
  basic: ['fibres', 'latitude', 'poles'],

  presets: [
    { label: 'Equator', params: { fibres: 24, latitude: 0 }, palette: 'aurora', note: 'Base points on the equator. The 24 circles lie on a torus, each passing once through the hole and once round the tube.' },
    { label: 'Thin ring', params: { fibres: 24, latitude: 80 }, palette: 'ocean', note: 'Close to the north pole the torus shrinks to a thin tube around the unit circle.' },
    { label: 'Swollen', params: { fibres: 32, latitude: -60 }, palette: 'ember', note: 'Towards the south pole the torus swells past the edge of the scene and its hole closes around the dashed line.' },
    { label: 'Two circles', params: { fibres: 2, latitude: 0, poles: false }, camera: { yaw: 0.9, pitch: 0.6, zoom: 1.1 }, palette: 'candy', note: 'Just two fibres. Turn the picture until you can see each one pass through the other.' },
    { label: 'Nearly a line', params: { fibres: 16, latitude: -80 }, camera: { yaw: 0.5, pitch: 0.3, zoom: 0.7 }, palette: 'forest', note: 'At latitude −80° each circle has radius 11.5. Only the part near the centre fits, and it looks almost straight.' },
    { label: 'Dense weave', params: { fibres: 96, latitude: 30, pair: false }, palette: 'mono', note: 'Ninety-six circles on one torus, with no pair picked out. None of them touch.' },
    { label: 'From above', params: { fibres: 36, latitude: -30 }, camera: { yaw: 0.5, pitch: 1.571, zoom: 0.8 }, palette: 'aurora', note: 'Looking down the z axis. The circles overlap like the blades of a camera shutter around the line through the middle.' },
  ],

  readouts: [
    { id: 'link', label: 'Linking number', primary: true },
    { id: 'radius', label: 'Circle radius' },
    { id: 'tube', label: 'Tube radius' },
  ],
  readout(sim) {
    const s = sizes(sim.latitude);
    return { link: linkingText(sim.linking()), radius: s.centreLine, tube: s.tube };
  },

  describe: (p) => `Hopf fibration · ${p.fibres} fibres at latitude ${p.latitude}°`,

  createSim: ({ params }) => createHopf(params),
  createView,
  music: hopfMusic,
  explore: hopfExplore,
};
