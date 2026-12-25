// Clifford attractor lab: the definition the lab frame mounts, the density view and the music.

import { lookupTable, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import { createClifford, box, brightness, GRID, CAP } from './model.js';
import { cliffordExplore } from '../../explore/clifford.js';

const TABLE = 2048; // counts below this are coloured from a table rebuilt each frame
const REBUILD_PER_FRAME = 300000; // hops made per frame while a reopened picture is rebuilt
const SPARSE = 400; // with this few cells lit, each is also drawn as a dot large enough to see
const TEXT = '#9aa6c4';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

/** A count in words short enough for a readout: 950, 12,400, 1.25 million. */
export function formatCount(n) {
  if (!Number.isFinite(n) || n < 0) return '–';
  if (n < 1000000) return Math.round(n).toLocaleString('en-GB');
  return `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)} million`;
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const caption = document.createElement('p');
  caption.className = 'plot-title';
  caption.textContent = `Each landing adds one to its cell, and brighter cells have been visited more often, on a logarithmic scale. Counting stops after ${CAP / 1e6} million hops. When only a few cells are lit they are drawn as larger dots. A hop that gave anything other than a finite number would be put back at the centre.`;
  aux.append(caption);
  const g = canvas.getContext('2d');
  const grid = document.createElement('canvas');
  grid.width = grid.height = GRID;
  const gg = grid.getContext('2d');
  const image = gg.createImageData(GRID, GRID);
  const pixels = new Uint32Array(image.data.buffer);
  const table = new Uint32Array(TABLE);
  let dpr = 1;
  let size = 0;
  let palette = api.getPalette?.() ?? PALETTES[0];
  let ramp = lookupTable(palette);
  let bg = [11, 16, 32];

  function usePalette(next) {
    palette = next;
    ramp = lookupTable(palette);
    bg = [1, 3, 5].map((i) => parseInt(palette.bg.slice(i, i + 2), 16));
  }
  usePalette(palette);

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  /** The packed colour of a cell with this many landings: the background mixed with the ramp. */
  function colourOf(count, max) {
    if (count === 0) return (255 << 24) | (bg[2] << 16) | (bg[1] << 8) | bg[0];
    const t = brightness(count, max);
    const packed = ramp[Math.min(255, Math.round(255 * t ** 0.85))];
    const alpha = Math.min(1, 0.22 + 1.25 * t);
    const r = Math.round(bg[0] + ((packed & 255) - bg[0]) * alpha);
    const gr = Math.round(bg[1] + (((packed >> 8) & 255) - bg[1]) * alpha);
    const b = Math.round(bg[2] + (((packed >> 16) & 255) - bg[2]) * alpha);
    return (255 << 24) | (b << 16) | (gr << 8) | r;
  }
  const css = (packed) => `rgb(${packed & 255}, ${(packed >> 8) & 255}, ${(packed >> 16) & 255})`;

  function draw(sim) {
    if (sim.pending > 0) {
      sim.catchUp(REBUILD_PER_FRAME);
      api.requestDraw();
    }
    if (!size) return;
    const { hist, max } = sim;
    const known = Math.min(TABLE, max + 1);
    for (let c = 0; c < known; c++) table[c] = colourOf(c, max);
    for (let i = 0; i < hist.length; i++) {
      const c = hist[i];
      pixels[i] = c < TABLE ? table[c] : colourOf(c, max);
    }
    gg.putImageData(image, 0, 0);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(grid, 0, 0, size, size);
    const cellSize = size / GRID;
    const toScreen = (x, y) => [((x + sim.extent) / (2 * sim.extent)) * size, ((sim.extent - y) / (2 * sim.extent)) * size];

    if (sim.occupied > 0 && sim.occupied <= SPARSE) {
      // dimmest first, so a stray landing never hides the bright resting place
      const lit = [];
      for (let i = 0; i < hist.length; i++) if (hist[i] > 0) lit.push(i);
      lit.sort((p, q) => hist[p] - hist[q]);
      for (const i of lit) {
        const t = brightness(hist[i], max);
        g.fillStyle = css(ramp[Math.round(255 * (0.35 + 0.65 * t))]);
        g.beginPath();
        g.arc(((i % GRID) + 0.5) * cellSize, (Math.floor(i / GRID) + 0.5) * cellSize, 2.2 + 3.5 * t, 0, Math.PI * 2);
        g.fill();
      }
    }

    const params = api.getParams();
    if (params.box) {
      const [bx, by] = box(params);
      const [left, top] = toScreen(-bx, by);
      const [right, bottom] = toScreen(bx, -by);
      g.strokeStyle = TEXT;
      g.lineWidth = 1;
      g.setLineDash([5, 5]);
      g.strokeRect(left, top, right - left, bottom - top);
      g.setLineDash([]);
    }

    if (!api.reducedMotion && !api.paused) {
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let k = 0; k < sim.recentCount; k++) {
        const [px, py] = toScreen(sim.recent[k * 2], sim.recent[k * 2 + 1]);
        g.beginPath();
        g.arc(px, py, 1.4, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.font = `600 ${Math.max(11, size * 0.034)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    g.textBaseline = 'top';
    g.fillStyle = palette.accent;
    const state = sim.pending > 0 ? 'rebuilding' : sim.complete ? 'complete' : 'landings';
    g.fillText(`${formatCount(sim.landings - sim.pending)} ${state}`, size * 0.035, size * 0.035);
  }

  return {
    draw,
    paletteChanged(next) {
      usePalette(next);
      api.requestDraw();
    },
  };
}

/**
 * Music: eight times a second the latest hop is examined. If it crossed from one side of the
 * picture to the other it sounds; its height picks the pitch, its side the position, and how
 * often that cell has been visited the timbre.
 */
export const cliffordMusic = {
  hint: 'A note sounds when the point hops across the middle of the picture. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A hop crosses the middle line, left to right or right to left (checked eight times a second)', to: 'One beat' },
    { from: 'How high up the picture that hop lands', to: 'Pitch, low to high' },
    { from: 'How far left or right it lands', to: 'Position, left to right' },
    { from: 'How often the point has landed in that cell (the density)', to: 'Timbre: rarely visited places are pure, bright places are bright' },
  ],
  notes(event, sim, params) {
    if (!event || !event.crossed) return null;
    const [bx, by] = box(params);
    return [{
      degree: unitToDegree((event.y + by) / (2 * by), 12),
      gain: 0.3,
      pan: clamp(event.x / bx, -1, 1) * 0.8,
      timbre: 0.08 + 0.8 * clamp(event.density, 0, 1),
      length: 0.3,
    }];
  },
};

const wave = (name) => `How fast the waves in the ${name} rule repeat. Changing any of the four numbers clears the picture and starts it again.`;
const one = (v) => v.toFixed(1);

export const cliffordLab = {
  id: 'clifford',
  title: 'Clifford attractor',
  stageLabel: 'A picture built from the landing places of one hopping point. Each cell is brighter the more often the point has landed in it.',
  defaultSeed: '1',
  stepSeconds: 0.05,
  seedHint: 'The seed picks where the point starts, within one unit of the centre. Try a new seed: once the first hops are thrown away the picture usually looks the same.',

  params: [
    { id: 'a', label: 'a', min: -3, max: 3, step: 0.1, value: -1.4, format: one, hint: () => wave('x') },
    { id: 'b', label: 'b', min: -3, max: 3, step: 0.1, value: 1.6, format: one, hint: () => wave('y') },
    { id: 'c', label: 'c', min: -2, max: 2, step: 0.1, value: 1, format: one, hint: (p) => `The weight of the cosine in the x rule. No landing can be further than ${(1 + Math.abs(p.c)).toFixed(1)} from the centre line.` },
    { id: 'd', label: 'd', min: -2, max: 2, step: 0.1, value: 0.7, format: one, hint: (p) => `The weight of the cosine in the y rule. No landing can be higher or lower than ${(1 + Math.abs(p.d)).toFixed(1)}.` },
    {
      id: 'transient', label: 'Hops thrown away first', min: 0, max: 1000, step: 10, value: 100,
      format: (v) => String(v),
      hint: (p) => (p.transient === 0
        ? 'Every hop is drawn, including the first ones on the way in from the starting point.'
        : `The first ${p.transient} hops are made but not drawn, so only the places the point keeps returning to appear.`),
    },
    { id: 'box', label: 'Show the proved limits', type: 'toggle', value: false, hint: () => 'A dashed box no landing can leave: 1 + |c| to each side and 1 + |d| up and down.' },
  ],
  basic: ['a', 'b', 'c', 'd', 'transient'],
  actions: [
    {
      id: 'clear', label: 'Clear and redraw from here',
      run: (api) => {
        api.getSim().clearFromHere();
        api.announce('Picture cleared. Counting again from where the point is now.', { quiet: true });
      },
    },
  ],

  presets: [
    { label: 'Pleats', params: { a: -1.4, b: 1.6, c: 1, d: 0.7, transient: 100 }, palette: 'aurora', note: 'A much-used set of four numbers. Look for the bright seams where the folded bands pile up.' },
    { label: 'Ribbons', params: { a: 1.7, b: 1.7, c: 0.6, d: 1.2, transient: 100 }, palette: 'ember', note: 'Another much-used set. Broad ribbons cross each other, brightest along their edges.' },
    { label: 'Second set', params: { a: 1.5, b: -1.8, c: 1.6, d: 0.9, transient: 100 }, palette: 'ocean', note: 'The second set from the challenge. The same rule as Pleats, with every number changed.' },
    { label: 'Swirl', params: { a: -1.7, b: 1.3, c: -0.1, d: -1.2, transient: 100 }, palette: 'candy', note: 'With c close to zero the x rule is almost a single sine wave. Compare the shape with Pleats.' },
    { label: 'Wide waves', params: { a: 1.6, b: -0.6, c: -1.2, d: 1.6, transient: 100 }, palette: 'forest', note: 'A small b makes the y rule change slowly, so the picture stretches into long arcs.' },
    { label: 'Stray landings', params: { a: 0.4, b: 0.4, c: 0.5, d: 0.5, transient: 0 }, palette: 'mono', note: 'Small numbers and every hop kept. A few faint dots lead in to one bright dot: the first hops on the way to the resting point.' },
    { label: 'One dot', params: { a: 0.4, b: 0.4, c: 0.5, d: 0.5, transient: 100 }, palette: 'mono', note: 'The same numbers with the first 100 hops thrown away. Only the resting point is left, as the proof says it must be.' },
  ],

  readouts: [
    { id: 'landings', label: 'Landings drawn', primary: true },
    { id: 'cells', label: 'Cells lit' },
  ],
  readout(sim) {
    return {
      landings: sim.pending > 0 ? 'rebuilding' : `${formatCount(sim.landings)}${sim.complete ? ' ✓' : ''}`,
      cells: `${formatCount(sim.occupied)}`,
    };
  },

  describe: (p, seed) => `a ${one(p.a)} · b ${one(p.b)} · c ${one(p.c)} · d ${one(p.d)} · skip ${p.transient} · seed ${seed}`,

  createSim: ({ seed, params }) => createClifford({ seed, ...params }),
  createView,
  music: cliffordMusic,
  explore: cliffordExplore,
};

export { CAP };
