// Gray–Scott patterns: the definition the lab frame mounts, the canvas view and the lesson.
//
// The picture is the amount of the second chemical, V, in each cell of a 128 by 128 grid.
// Dragging on it adds V. The short bar on the bottom edge is the strip the music is reading.

import { h } from '../../core/dom.js';
import { rgbAt, PALETTES } from '../../core/palettes.js';
import {
  createGrayScott, SIZE, CELLS, TIME_STEP, MAX_DIFFUSION, MAX_SPEED, COLUMN_BANDS, ROW_BANDS, BEAT_TICKS,
} from './model.js';
import { grayScottExplore } from '../../explore/gray-scott.js';

/** V rarely rises above this, so it is the top of the colour ramp. */
const BRIGHTEST = 0.42;
/** A block has to hold at least this much V, on average, to sound. */
const QUIET = 0.02;
const LOUD = 0.2;
const TICKS_PER_SECOND = 120;

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** 256 packed colours: the palette's background where there is no V, its ramp where there is. */
function colourTable(palette) {
  const bg = hexToRgb(palette.bg);
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const ramp = rgbAt(palette, t);
    const a = smooth(t / 0.3);
    const r = Math.round(bg[0] + (ramp[0] - bg[0]) * a);
    const g = Math.round(bg[1] + (ramp[1] - bg[1]) * a);
    const b = Math.round(bg[2] + (ramp[2] - bg[2]) * a);
    table[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return table;
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gs-canvas';
  stage.append(canvas);
  aux.append(h('p', { class: 'hint gs-scheme' },
    `${SIZE} by ${SIZE} cells, time step ${TIME_STEP}. The edges wrap: left meets right and top meets bottom. Drag on the picture to add V.`));

  const g = canvas.getContext('2d');
  const grid = document.createElement('canvas');
  grid.width = grid.height = SIZE;
  const gg = grid.getContext('2d');
  const image = gg.createImageData(SIZE, SIZE);
  const pixels = new Uint32Array(image.data.buffer);
  let palette = api.getPalette?.() ?? PALETTES[0];
  let table = colourTable(palette);
  let edge = 0; // canvas edge in device pixels
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    edge = Math.round(Math.max(120, Math.floor(stage.clientWidth)) * dpr);
    canvas.width = canvas.height = edge;
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  function draw(sim) {
    if (!edge) return;
    const v = sim.v;
    const scale = 255 / BRIGHTEST;
    for (let i = 0; i < CELLS; i++) {
      const level = v[i] * scale;
      pixels[i] = table[level > 255 ? 255 : level | 0];
    }
    gg.putImageData(image, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(grid, 0, 0, edge, edge);

    // the strip the music is reading
    const stride = edge / COLUMN_BANDS;
    const at = Math.floor(sim.playhead) % COLUMN_BANDS;
    const thick = Math.max(3, Math.round(edge * 0.012));
    g.fillStyle = palette.accent;
    g.globalAlpha = 0.9;
    g.fillRect(at * stride, edge - thick, stride, thick);
    g.globalAlpha = 1;
  }

  // Painting: every finger or the mouse adds V along the path it takes.
  const lastPoint = new Map();
  const cellAt = (e) => {
    const box = canvas.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * SIZE, ((e.clientY - box.top) / box.height) * SIZE];
  };
  function stroke(from, to) {
    const sim = api.getSim();
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const dabs = Math.max(1, Math.ceil(distance / 1.5));
    for (let n = 1; n <= dabs; n++) {
      sim.paint(from[0] + ((to[0] - from[0]) * n) / dabs, from[1] + ((to[1] - from[1]) * n) / dabs);
    }
    api.markChanged();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const point = cellAt(e);
    lastPoint.set(e.pointerId, point);
    canvas.setPointerCapture?.(e.pointerId);
    stroke(point, point);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    const from = lastPoint.get(e.pointerId);
    if (!from) return;
    const to = cellAt(e);
    stroke(from, to);
    lastPoint.set(e.pointerId, to);
  });
  const lift = (e) => lastPoint.delete(e.pointerId);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      table = colourTable(palette);
      api.requestDraw();
    },
    simChanged() {
      lastPoint.clear();
      api.requestDraw();
    },
  };
}

/**
 * Music: a playhead crosses the grid from left to right, four strides a second. In each stride
 * it reads eight blocks from top to bottom. The three blocks holding the most V sound: higher
 * on the grid is higher in pitch, more V is louder and brighter.
 */
export const grayScottMusic = {
  hint: 'The bar on the bottom edge shows the strip being played. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A playhead crossing the grid from left to right, shown by the bar on the bottom edge', to: `One beat for each of its ${COLUMN_BANDS} strides, four a second, and position from left to right` },
    { from: `The ${ROW_BANDS} blocks under the playhead, from the bottom of the grid to the top`, to: 'Pitch, low to high: the three blocks holding the most V sound' },
    { from: 'How much V a block holds', to: 'Loudness and timbre: a faint block is a soft pure tone, a full one is loud and bright' },
    { from: 'A stride with no V in it', to: 'A rest' },
  ],
  notes(event) {
    if (!event || !Array.isArray(event.levels)) return null;
    const ranked = event.levels
      .map((level, row) => ({ level, row }))
      .filter((block) => block.level > QUIET)
      .sort((a, b) => b.level - a.level || a.row - b.row)
      .slice(0, 3);
    if (ranked.length === 0) return null;
    const pan = (event.band / (COLUMN_BANDS - 1)) * 1.6 - 0.8;
    return ranked.map(({ level, row }) => {
      const amount = Math.min(1, level / LOUD);
      return { degree: ROW_BANDS - 1 - row, gain: 0.1 + 0.26 * amount, pan, timbre: 0.06 + 0.8 * amount, length: 0.4 };
    });
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set up a grid.');
  const drain = () => { const p = api.getParams(); return p.feed + p.kill; };
  const largest = (sim) => { let top = 0; const v = sim.v; for (let i = 0; i < v.length; i++) if (v[i] > top) top = v[i]; return top; };
  function setup(label, prepare, say) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        const sim = api.getSim();
        api.pause();
        sim.clear();
        const detail = prepare(sim);
        api.markChanged();
        result.textContent = `${label}. ${say(sim, detail)} Paused: press Play or Step to see what happens.`;
      },
    }, label);
  }
  el.append(
    h('p', {}, 'Each button clears the grid and sets up one of the cases described below. Without spreading, V grows in a cell only while u·v is more than F + k. Spreading can only lower a peak, so a trace below that line has no way back.'),
    h('div', { class: 'row wrap' },
      setup('Blank grid', () => null,
        () => 'Food is 1 and V is 0 everywhere. Every rate is 0, so no number of steps changes anything.'),
      setup('A faint trace', (sim) => { const amount = Math.min(0.5, 0.6 * drain()); sim.paint(SIZE / 2, SIZE / 2, 6, amount); return amount; },
        (sim, amount) => `The most V in any cell is ${largest(sim).toFixed(3)} where food is 1, so u·v is ${amount.toFixed(3)}, below F + k = ${drain().toFixed(4)}. It can only fade.`),
      setup('A strong dab', (sim) => { sim.paint(SIZE / 2, SIZE / 2, 3.5, 0.5); return 0.5; },
        () => `The most V in any cell is 0.500 where food is 1, so u·v is 0.500, well above F + k = ${drain().toFixed(4)}. V grows there at first. Whether it then lasts depends on the feed, the kill rate and the spreading.`)),
    result,
    h('h4', {}, 'More to try'),
    h('ul', {},
      h('li', {}, 'Preset 6, Solitons: tap the picture in a few empty places. Each tap settles into a spot the same size as the others.'),
      h('li', {}, 'Preset 1, Mitosis: press Clear, draw a line and see it break into spots that then divide.'),
      h('li', {}, `Set either spreading rate to ${MAX_DIFFUSION}. The time step is then at the limit worked out below, and the reaction pushes it over: the picture breaks up. That is the method failing, not chemistry.`)),
  );
}

const rate = (v) => v.toFixed(4);
const spread = (v) => v.toFixed(2);
const atLimit = (v) => v >= MAX_DIFFUSION - 1e-9;
const LIMIT_NOTE = ` At ${MAX_DIFFUSION} the time step of ${TIME_STEP} is at its limit and the picture may break up. That is the method failing, not chemistry.`;

export const grayScottLab = {
  id: 'gray-scott',
  title: 'Gray–Scott patterns',
  stageLabel: 'A square grid coloured by how much of the second chemical, V, each cell holds: dark where there is none, bright where there is most. A short bar on the bottom edge marks the strip the music is reading.',
  defaultSeed: '1729',
  stepSeconds: BEAT_TICKS / TICKS_PER_SECOND, // one stride of the playhead
  stepLabel: (sim) => `Step ${sim.steps.toLocaleString('en-GB')}.`,
  seedHint: 'The seed decides where the starting dabs land and where Scatter seeds puts new ones. The same seed and settings always replay the same run, as long as you do not paint.',
  viewHint: 'Drag on the picture with a finger or the mouse to add the second chemical, V.',

  params: [
    {
      id: 'feed', label: 'Feed F', min: 0, max: 0.1, step: 0.0001, value: 0.0367,
      format: rate,
      hint: () => 'How fast fresh food flows in. The same flow washes both chemicals out.',
    },
    {
      id: 'kill', label: 'Kill k', min: 0.03, max: 0.075, step: 0.0001, value: 0.0649,
      format: rate,
      hint: (p) => `How fast V is removed, on top of the wash-out. V drains at F + k = ${(p.feed + p.kill).toFixed(4)} per step.`,
    },
    {
      id: 'diffusionU', label: 'Spreading of food, Du', min: 0.01, max: MAX_DIFFUSION, step: 0.01, value: 0.16,
      format: spread,
      hint: (p) => `How fast food spreads between neighbouring cells.${atLimit(p.diffusionU) ? LIMIT_NOTE : ` The time step of ${TIME_STEP} allows at most ${MAX_DIFFUSION}.`}`,
    },
    {
      id: 'diffusionV', label: 'Spreading of V, Dv', min: 0.01, max: MAX_DIFFUSION, step: 0.01, value: 0.08,
      format: spread,
      hint: (p) => `How fast V spreads. Patterns need it to spread more slowly than food.${atLimit(p.diffusionV) ? LIMIT_NOTE : ''}`,
    },
    {
      id: 'speed', label: 'Speed', min: 1, max: MAX_SPEED, step: 1, value: 8,
      format: (v) => `${v * TICKS_PER_SECOND} steps a second`,
      hint: (p) => `Each step is one forward Euler step with time step ${TIME_STEP} on cells of width 1, with the five-point Laplacian and wrapped edges. Amounts are kept between 0 and 1. The Step button runs ${p.speed * BEAT_TICKS} steps. Speed changes how fast you watch, never the result.`,
    },
    {
      id: 'start', label: 'Starting dabs', type: 'select', value: 'scatter',
      options: [
        { value: 'scatter', label: 'A scatter of 14' },
        { value: 'centre', label: 'One in the middle' },
        { value: 'few', label: 'Four' },
        { value: 'crowd', label: 'A crowd of 60' },
      ],
      hint: () => 'Where V begins. Everywhere else the grid starts blank: food 1, V 0. Choosing another start begins the picture again.',
    },
  ],
  basic: ['feed', 'kill', 'start'],

  actions: [
    { id: 'centre', label: 'Drop a seed in the middle', run: (api) => { api.getSim().dropCentre(); api.announce('A dab of V added in the middle.', { quiet: true }); } },
    { id: 'scatter', label: 'Scatter seeds', run: (api) => { api.getSim().scatter(); api.announce('Eight dabs of V scattered.', { quiet: true }); } },
    { id: 'clear', label: 'Clear', run: (api) => { api.getSim().clear(); api.announce('Grid cleared. It stays blank until you add V.', { quiet: true }); } },
  ],

  presets: [
    { label: 'Mitosis', params: { feed: 0.0367, kill: 0.0649, diffusionU: 0.16, diffusionV: 0.08, start: 'scatter' }, note: 'Each spot stretches, pinches and splits in two until the grid is full of spots.' },
    { label: 'Coral', params: { feed: 0.0545, kill: 0.062, diffusionU: 0.16, diffusionV: 0.08, start: 'centre' }, note: 'One dab grows outward in branching fingers that never quite touch.' },
    { label: 'Maze', params: { feed: 0.029, kill: 0.057, diffusionU: 0.16, diffusionV: 0.08, start: 'few' }, note: 'Lines race outward, then join into one connected maze.' },
    { label: 'Worms', params: { feed: 0.05, kill: 0.065, diffusionU: 0.16, diffusionV: 0.08, start: 'crowd' }, note: 'Spots lengthen into worms that grow at both ends and stop short of each other.' },
    { label: 'Holes', params: { feed: 0.039, kill: 0.058, diffusionU: 0.16, diffusionV: 0.08, start: 'scatter' }, note: 'V floods the grid and leaves a net of round holes.' },
    { label: 'Solitons', params: { feed: 0.05, kill: 0.068, diffusionU: 0.16, diffusionV: 0.08, start: 'scatter' }, note: 'Spots that neither grow nor split. Tap an empty place and the dab settles into one more.' },
    { label: 'Restless spots', params: { feed: 0.025, kill: 0.06, diffusionU: 0.16, diffusionV: 0.08, start: 'few' }, note: 'Spots divide, crowd each other out and vanish, so the picture never settles.' },
    { label: 'Chaos', params: { feed: 0.026, kill: 0.051, diffusionU: 0.16, diffusionV: 0.08, start: 'few' }, note: 'V fills the grid and keeps churning as waves break and reform.' },
  ],

  readouts: [
    { id: 'steps', label: 'Steps', primary: true },
    { id: 'cover', label: 'Covered by V' },
    { id: 'patches', label: 'Patches' },
  ],
  readout(sim) {
    const { count, cover } = sim.patches();
    return {
      steps: sim.steps.toLocaleString('en-GB'),
      cover: `${(cover * 100).toFixed(1)}%`,
      patches: String(count),
    };
  },

  describe: (p, seed) => `F ${rate(p.feed)} · k ${rate(p.kill)} · Du ${spread(p.diffusionU)} · Dv ${spread(p.diffusionV)} · seed ${seed}`,

  createSim: ({ seed, params }) => createGrayScott({ seed, params }),
  createView,
  music: grayScottMusic,
  explore: grayScottExplore,
  lesson: { title: 'A blank grid, a faint trace and a strong dab', render: renderLesson },
};
