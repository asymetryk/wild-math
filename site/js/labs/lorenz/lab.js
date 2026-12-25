// Lorenz lab: the definition the lab frame mounts, the rotating canvas view and the music.

import { h } from '../../core/dom.js';
import { colourAt, rgbAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree, residueToDegree } from '../../core/music.js';
import { createLorenz, H, TRAIL } from './model.js';
import { lorenzExplore } from '../../explore/lorenz.js';

const COLORS = { track: '#2a3557', text: '#9aa6c4', rest: '#cbd5f5' };
const DEFAULT_CAMERA = { yaw: -0.5, pitch: 0.15, zoom: 1 };
const PLOT_SPAN = 30; // model time units shown in the gap plot
const PLOT_LOW = -12; // powers of ten at the bottom and top of the gap plot
const PLOT_HIGH = 2;
const SAMPLE_EVERY = 4; // steps between gap samples

const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const power = (n) => `10${String(n).split('').map((c) => SUPERSCRIPT[c] ?? c).join('')}`;

/** A distance as a mantissa and a power of ten, or a dash if it is not a usable number. */
export function formatGap(value) {
  if (!Number.isFinite(value) || value < 0) return '–';
  if (value === 0) return '0';
  if (value >= 0.1 && value < 1000) return value.toFixed(value < 10 ? 2 : 1);
  let exponent = Math.floor(Math.log10(value));
  let mantissa = value / 10 ** exponent;
  if (mantissa >= 9.95) { mantissa = 1; exponent++; }
  return `${mantissa.toFixed(1)}×${power(exponent)}`;
}

/**
 * The colour of the second trail: whichever of the palette's accent, white and a pale blue
 * is furthest from the colour of the first trail, so the two can be told apart in every palette.
 */
export function secondColour(palette) {
  const first = rgbAt(palette, 0.85);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const far = (hex) => Math.hypot(...rgb(hex).map((v, i) => v - first[i]));
  return [palette.accent, '#ffffff', '#7dd3fc'].reduce((best, hex) => (far(hex) > far(best) + 1e-9 ? hex : best));
}

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const round3 = (v) => Math.round(v * 1000) / 1000;

/** A valid camera from whatever was stored: missing or odd fields fall back to the default. */
export function cleanCamera(camera) {
  const pick = (key, low, high) => {
    const v = camera && typeof camera === 'object' ? camera[key] : undefined;
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, low, high) : DEFAULT_CAMERA[key];
  };
  return { yaw: pick('yaw', -Math.PI, Math.PI), pitch: pick('pitch', -Math.PI / 2, Math.PI / 2), zoom: pick('zoom', 0.4, 8) };
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const plot = document.createElement('canvas');
  plot.className = 'plot';
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', 'Distance between the two points over the last 30 time units, on a scale of powers of ten');

  let camera = { ...DEFAULT_CAMERA };
  function moveCamera(change) {
    let yaw = camera.yaw + (change.yaw ?? 0);
    if (yaw > Math.PI) yaw -= 2 * Math.PI;
    if (yaw < -Math.PI) yaw += 2 * Math.PI;
    camera = cleanCamera({
      yaw: round3(yaw),
      pitch: round3(camera.pitch + (change.pitch ?? 0)),
      zoom: round3(camera.zoom * (change.zoom ?? 1)),
    });
    api.markChanged();
  }
  const key = (label, name, change) => h('button', {
    type: 'button', class: 'btn', 'aria-label': name, title: name, onclick: () => moveCamera(change),
  }, label);
  aux.append(
    h('p', { class: 'plot-title' }, 'Distance between the two points, in powers of ten, over the last 30 time units'),
    plot,
    h('div', { class: 'view-keys', role: 'group', 'aria-label': 'Turn, tilt and zoom the view' },
      key('←', 'Turn the view left', { yaw: -0.15 }),
      key('→', 'Turn the view right', { yaw: 0.15 }),
      key('↑', 'Tilt the view up', { pitch: 0.15 }),
      key('↓', 'Tilt the view down', { pitch: -0.15 }),
      key('+', 'Zoom in', { zoom: 1.25 }),
      key('−', 'Zoom out', { zoom: 0.8 })),
    h('p', { class: 'plot-title view-note' }, 'Computed in fixed steps of 0.01 time units, 120 steps a second, by the fourth-order Runge–Kutta rule. The growing gap is numerical evidence, not a proof. A gap too small to plot sits on the bottom line. If a value ever ran away, the run would be put back at its start.'),
  );

  const g = canvas.getContext('2d');
  const pg = plot.getContext('2d');
  let dpr = 1;
  let size = 0;
  let palette = api.getPalette?.() ?? PALETTES[0];
  let second = secondColour(palette);
  let history = []; // [model time, log10 of the gap]
  let sinceSample = 0;
  const world = [new Float32Array(TRAIL * 3), new Float32Array(TRAIL * 3)];
  const screen = new Float32Array(TRAIL * 2);

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    plot.width = Math.round(plot.clientWidth * dpr);
    plot.height = Math.round(plot.clientHeight * dpr);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  /** A function taking a point of the model to the screen, for the current camera and settings. */
  function projector(rho) {
    const radius = Math.max(3, 0.95 * rho);
    const centreZ = 0.85 * rho;
    const scale = ((size * 0.47) / radius) * camera.zoom;
    const cosYaw = Math.cos(camera.yaw);
    const sinYaw = Math.sin(camera.yaw);
    const cosPitch = Math.cos(camera.pitch);
    const sinPitch = Math.sin(camera.pitch);
    const half = size / 2;
    return (x, y, z) => {
      const across = x * cosYaw - y * sinYaw;
      const away = x * sinYaw + y * cosYaw;
      const up = z - centreZ;
      return [half + scale * across, half - scale * (up * cosPitch - away * sinPitch)];
    };
  }

  function strokeTrail(count, style, width, strength) {
    const buckets = 18;
    g.strokeStyle = typeof style === 'string' ? style : null;
    g.lineWidth = width;
    for (let k = 0; k < buckets; k++) {
      const from = Math.floor((k * (count - 1)) / buckets);
      const to = Math.floor(((k + 1) * (count - 1)) / buckets);
      if (to <= from) continue;
      const age = (k + 1) / buckets; // 1 is newest
      if (typeof style !== 'string') g.strokeStyle = style(age);
      g.globalAlpha = strength * (0.1 + 0.9 * age ** 1.6);
      g.beginPath();
      g.moveTo(screen[from * 2], screen[from * 2 + 1]);
      for (let i = from + 1; i <= to; i++) g.lineTo(screen[i * 2], screen[i * 2 + 1]);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function draw(sim) {
    if (!size) return;
    const { rho } = sim.params;
    const project = projector(rho);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, size, size);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // the resting points: computed from the settings, drawn as small rings
    g.strokeStyle = COLORS.rest;
    g.lineWidth = 1.25;
    g.globalAlpha = 0.75;
    for (const [x, y, z] of sim.restingPoints()) {
      const [px, py] = project(x, y, z);
      g.beginPath();
      g.arc(px, py, 4.5, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;

    const heads = [];
    for (const which of [0, 1]) {
      const count = sim.trail(which, world[which]);
      const points = world[which];
      for (let i = 0; i < count; i++) {
        const [px, py] = project(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
        screen[i * 2] = px;
        screen[i * 2 + 1] = py;
      }
      if (which === 0) strokeTrail(count, (age) => colourAt(palette, 0.1 + 0.75 * age), 2.2, 1);
      else strokeTrail(count, second, 1.4, 0.95);
      heads.push(project(...(which === 0 ? sim.first : sim.second)));
    }
    g.fillStyle = colourAt(palette, 0.85);
    g.beginPath();
    g.arc(heads[0][0], heads[0][1], 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = second;
    g.beginPath();
    g.arc(heads[1][0], heads[1][1], 3.2, 0, Math.PI * 2);
    g.fill();

    // which way the three axes point in this view
    const origin = [size * 0.1, size * 0.9];
    const unit = projector(1);
    const zero = unit(0, 0, 0.85);
    g.font = `600 ${Math.max(11, size * 0.032)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.lineWidth = 1.25;
    for (const [name, x, y, z] of [['x', 1, 0, 0], ['y', 0, 1, 0], ['z', 0, 0, 1]]) {
      const tip = unit(x, y, z + 0.85);
      const dx = ((tip[0] - zero[0]) / camera.zoom / (size * 0.47 / 3)) * size * 0.06;
      const dy = ((tip[1] - zero[1]) / camera.zoom / (size * 0.47 / 3)) * size * 0.06;
      g.strokeStyle = COLORS.text;
      g.beginPath();
      g.moveTo(origin[0], origin[1]);
      g.lineTo(origin[0] + dx, origin[1] + dy);
      g.stroke();
      g.fillStyle = COLORS.text;
      g.fillText(name, origin[0] + dx * 1.45, origin[1] + dy * 1.45);
    }

    // the gap and the key, readable while the stage is pinned above the controls
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillStyle = palette.accent;
    g.fillText(`gap ${formatGap(sim.separation())}`, size * 0.04, size * 0.04);
    g.textAlign = 'right';
    g.fillStyle = colourAt(palette, 0.85);
    g.fillText('● first', size * 0.96, size * 0.04);
    g.fillStyle = second;
    g.fillText('● second', size * 0.96, size * 0.04 + Math.max(15, size * 0.045));
    g.textAlign = 'left';

    drawPlot(sim);
  }

  function drawPlot(sim) {
    const w = plot.width / dpr;
    const ht = plot.height / dpr;
    if (!w || !ht) return;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.clearRect(0, 0, w, ht);
    const left = 34;
    const top = 8;
    const bottom = ht - 8;
    const y = (logValue) => bottom - ((clamp(logValue, PLOT_LOW, PLOT_HIGH) - PLOT_LOW) / (PLOT_HIGH - PLOT_LOW)) * (bottom - top);
    pg.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    pg.textBaseline = 'middle';
    pg.fillStyle = COLORS.text;
    pg.strokeStyle = COLORS.track;
    pg.lineWidth = 1;
    for (const tick of [-12, -8, -4, 0]) {
      pg.fillText(tick === 0 ? '1' : power(tick), 2, y(tick));
      pg.beginPath();
      pg.moveTo(left, y(tick));
      pg.lineTo(w, y(tick));
      pg.stroke();
    }
    if (history.length < 2) return;
    const now = sim.modelTime;
    const x = (time) => left + (1 - (now - time) / PLOT_SPAN) * (w - left - 2);
    pg.beginPath();
    let started = false;
    for (const [time, value] of history) {
      if (now - time > PLOT_SPAN) continue;
      if (started) pg.lineTo(x(time), y(value));
      else { pg.moveTo(x(time), y(value)); started = true; }
    }
    pg.strokeStyle = palette.accent;
    pg.lineWidth = 2;
    pg.lineJoin = 'round';
    pg.stroke();
  }

  function sample(sim) {
    const gap = sim.separation();
    history.push([sim.modelTime, gap > 0 && Number.isFinite(gap) ? Math.log10(gap) : PLOT_LOW]);
    const most = Math.ceil(PLOT_SPAN / (H * SAMPLE_EVERY)) + 40;
    if (history.length > most) history.splice(0, history.length - most + 20);
  }

  // one finger or the mouse turns and tilts; two fingers or the wheel zoom
  const pointers = new Map();
  let pinch = 0;
  const spread = () => {
    const [p, q] = [...pointers.values()];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 2) pinch = spread();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      if (dx || dy) moveCamera({ yaw: dx * 0.01, pitch: dy * 0.01 });
    } else if (pointers.size === 2) {
      const next = spread();
      if (pinch > 0 && next > 0) moveCamera({ zoom: next / pinch });
      pinch = next;
    }
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    moveCamera({ zoom: Math.exp(-e.deltaY * 0.0015) });
  }, { passive: false });

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      second = secondColour(palette);
      api.requestDraw();
    },
    getCamera: () => ({ ...camera }),
    setCamera(next) {
      camera = cleanCamera(next);
      api.requestDraw();
    },
    resetCamera() {
      camera = { ...DEFAULT_CAMERA };
      api.requestDraw();
    },
    afterStep(sim, events) {
      if (events?.some((e) => e.type === 'restart')) {
        api.announce('A value ran away, so the run was put back at its start.');
        history = [];
      }
      if (++sinceSample >= SAMPLE_EVERY) {
        sinceSample = 0;
        sample(sim);
      }
    },
    simChanged(sim) {
      history = [];
      sinceSample = 0;
      sample(sim);
    },
  };
}

/**
 * Music: the top of each loop is a note whose pitch is the height reached, each change of
 * wing is a lower note chosen by how many loops were made on the wing just left, and the
 * distance between the two points sets the timbre.
 */
export const lorenzMusic = {
  hint: 'Each loop sounds a note at its highest point, and each change of wing a lower one. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'The first point reaches the top of a loop', to: 'One note. The higher the loop, the higher the pitch' },
    { from: 'The first point crosses to the other wing', to: 'A low beat. Its note is the number of loops just made on the old wing, counted in fives' },
    { from: 'Which wing the point is on', to: 'Position, left or right' },
    { from: 'How far apart the two points are', to: 'Timbre: pure while they travel together, brighter as they part' },
  ],
  notes(events, sim, params) {
    if (!events || events.length === 0) return null;
    const gap = sim.separation();
    const parted = gap > 0 && Number.isFinite(gap) ? clamp((Math.log10(gap) + 8) / 9, 0, 1) : 0;
    const timbre = 0.08 + 0.8 * parted;
    const rho = Math.max(1, params?.rho ?? 28);
    const notes = [];
    for (const event of events) {
      if (event.type === 'peak') {
        const height = clamp((event.z - (rho - 1)) / (0.8 * rho), 0, 1);
        notes.push({ degree: 5 + unitToDegree(height, 10), gain: 0.26, pan: event.x >= 0 ? 0.55 : -0.55, timbre, length: 0.3 });
      } else if (event.type === 'switch') {
        notes.push({ degree: residueToDegree(event.loops, 5), gain: 0.4, pan: event.side * 0.55, timbre, length: 0.5 });
      }
    }
    return notes.length ? notes : null;
  },
};

const classic = { sigma: 10, rho: 28, beta: 2.667, gap: -5 };

export const lorenzLab = {
  id: 'lorenz',
  title: 'Lorenz butterfly',
  stageLabel: 'Two trails in three dimensions, drawn from the Lorenz equations. The trails start almost together and are drawn in two contrasting colours. Small rings mark the resting points.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: 0.05,
  viewHint: 'Drag the picture to turn and tilt it. Pinch or scroll to zoom. The arrow, plus and minus buttons under the plot do the same.',

  params: [
    {
      id: 'rho', label: 'Heating ρ', min: 0, max: 60, step: 0.5, value: 28,
      format: (v) => v.toFixed(1),
      hint: (p) => (p.rho <= 1
        ? 'Below 1 the only resting point is the origin, and the trail runs into it.'
        : `Two more resting points sit at height z = ${(p.rho - 1).toFixed(1)}. Lorenz used 28.`),
    },
    {
      id: 'sigma', label: 'Prandtl number σ', min: 1, max: 20, step: 0.5, value: 10,
      format: (v) => v.toFixed(1),
      hint: () => 'How strongly x is pulled towards y. Lorenz used 10.',
    },
    {
      id: 'beta', label: 'Shape number β', min: 0.167, max: 5.667, step: 0.25, value: 2.667,
      format: (v) => v.toFixed(3),
      hint: () => 'How fast z decays on its own. Lorenz used 8/3, shown here as 2.667.',
    },
    {
      id: 'gap', label: 'Starting gap', min: -8, max: -1, step: 1, value: -5,
      format: (v) => power(v),
      hint: () => 'How far the second point starts from the first. Moving this puts the second point back beside the first.',
    },
  ],
  basic: ['rho', 'sigma', 'beta'],
  actions: [
    {
      id: 'regap', label: 'Put the second point beside the first',
      run: (api) => {
        api.getSim().reseed();
        api.announce('The second point is back beside the first.', { quiet: true });
      },
    },
  ],

  presets: [
    { label: 'Butterfly', params: classic, palette: 'aurora', note: 'Lorenz’s own values. The two points travel together for a while, then choose different wings: follow the gap in the plot.' },
    { label: 'Rest at the origin', params: { ...classic, rho: 0.5 }, palette: 'ocean', note: 'Heating too weak to keep anything moving. Both points run into the origin and the gap shrinks to nothing.' },
    { label: 'Rest at one side', params: { ...classic, rho: 10 }, palette: 'forest', note: 'The trail spirals into the ring at height 9. The gap falls steadily: no sensitivity here.' },
    { label: 'Nearly unstable', params: { ...classic, rho: 22 }, palette: 'candy', note: 'Just below the value where the side points lose their hold. See whether the trail keeps changing wings or settles into a slow spiral.' },
    { label: 'Hair’s breadth', params: { ...classic, gap: -8 }, palette: 'mono', note: 'The points start a thousand times closer than in Butterfly, yet they part only a little later.' },
    { label: 'Wide apart', params: { ...classic, gap: -1 }, palette: 'ember', note: 'A starting gap of one tenth. The two trails go their own ways almost at once.' },
    { label: 'From above', params: { ...classic, gap: -3 }, camera: { yaw: -0.5, pitch: 1.57, zoom: 1 }, palette: 'ocean', note: 'The classic values seen from above, with a starting gap of a thousandth. Drag to tilt the picture back and see the wings as two thin sheets.' },
  ],

  readouts: [
    { id: 'gap', label: 'Gap between points', primary: true },
    { id: 't', label: 'Model time' },
  ],
  readout(sim) {
    return { gap: formatGap(sim.separation()), t: sim.modelTime.toFixed(2) };
  },

  describe: (p) => `σ ${p.sigma} · ρ ${p.rho} · β ${p.beta.toFixed(3)} · gap ${power(p.gap)}`,

  createSim: ({ params }) => createLorenz(params),
  createView,
  music: lorenzMusic,
  explore: lorenzExplore,
};
