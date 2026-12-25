// Cellular automata: the definition the lab frame mounts, the canvas view, the grid editor
// and the lesson.
//
// Rules 30 and 110 are drawn as a history: each new row appears below the last. The Game of
// Life is drawn as one moment on a flat grid. Cells can be switched by tapping or dragging on
// the picture, with the arrow keys and Space once the picture has focus, or with the buttons
// under it.

import { h } from '../../core/dom.js';
import { colourAt, rgbAt, PALETTES } from '../../core/palettes.js';
import {
  createAutomata, ticksPerGeneration, ruleBits, PATTERNS, patternSize,
  RULE_NUMBERS, ROW_WIDTH, LIFE_SIZE, TICKS_PER_SECOND, MUSIC_BANDS,
} from './model.js';
import { automataExplore } from '../../explore/automata.js';

const RULE_NAMES = { rule30: 'Rule 30', rule110: 'Rule 110', life: 'Game of Life' };
const WALL = 'rgba(232, 236, 248, 0.45)';
const GRID_LINE = 'rgba(232, 236, 248, 0.055)';

/** What the edges do, in words, for the rule in use. */
function edgeText(p) {
  if (p.rule === 'life') {
    return p.wrap
      ? 'Edges wrapped: the left edge touches the right one and the top touches the bottom.'
      : 'Edges not wrapped: every cell beyond the edge is dead for ever.';
  }
  return p.wrap
    ? 'Edges wrapped: the left end of the row touches the right end.'
    : 'Edges not wrapped: the cells beyond both ends of the row are dead for ever.';
}

function ruleText(p) {
  if (p.rule === 'life') return `Game of Life on ${LIFE_SIZE} by ${LIFE_SIZE} cells. A dead cell with exactly 3 live neighbours is born; a live cell with 2 or 3 survives; every other cell is dead next time.`;
  const number = RULE_NUMBERS[p.rule];
  return `Rule ${number} on a row of ${ROW_WIDTH} cells. ${number} is ${ruleBits(number)} in binary: the answers for the neighbourhoods 111, 110, 101, 100, 011, 010, 001 and 000. Each generation is drawn below the last. When the picture is full, the oldest row leaves at the top.`;
}

/** The short version shown under the picture. */
function captionText(p) {
  if (p.rule === 'life') return 'Game of Life: a cell is born on exactly 3 live neighbours and survives on 2 or 3.';
  const number = RULE_NUMBERS[p.rule];
  return `Rule ${number} is ${ruleBits(number)} in binary. Each row is one generation, and the newest is highlighted.`;
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'ca-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Grid editor. Arrow keys move the cursor. Space or Enter switches the cell under it.');
  stage.append(canvas);
  const g = canvas.getContext('2d');

  // One-row rules are painted one pixel per cell on a small canvas and scaled up.
  const history = document.createElement('canvas');
  let historyImage = null;
  let historyPixels = null;

  let palette = api.getPalette?.() ?? PALETTES[0];
  let edge = 0;
  let dpr = 1;
  const cursor = { x: 0, y: 0, shown: false, key: '' };

  // ----- the editor under the picture
  const caption = h('p', { class: 'hint ca-caption' });
  const cursorText = h('output', { class: 'ca-cursor' });
  const padButton = (label, name, run) => h('button', { type: 'button', class: 'btn ca-key', 'aria-label': name, title: name, onclick: run }, label);
  const pad = h('div', { class: 'row wrap ca-pad', role: 'group', 'aria-label': 'Grid cursor' },
    padButton('←', 'Cursor left', () => moveCursor(-1, 0)),
    padButton('↑', 'Cursor up', () => moveCursor(0, -1)),
    padButton('↓', 'Cursor down', () => moveCursor(0, 1)),
    padButton('→', 'Cursor right', () => moveCursor(1, 0)),
    h('button', { type: 'button', class: 'btn ca-switch', onclick: () => switchAtCursor() }, 'Switch cell'));
  const patternSelect = h('select', { id: 'ca-pattern', onchange: () => renderEditor() },
    Object.entries(PATTERNS).map(([id, pattern]) => h('option', { value: id }, pattern.name)));
  const patternNote = h('p', { class: 'hint' });
  const patternRow = h('div', { class: 'ca-patterns' },
    h('div', { class: 'row wrap' },
      h('label', { for: 'ca-pattern', class: 'sr-only' }, 'Pattern to place'),
      patternSelect,
      h('button', { type: 'button', class: 'btn', id: 'ca-place', onclick: () => placeAtCursor() }, 'Place at cursor')),
    patternNote);
  const editor = h('details', { class: 'ca-edit' },
    h('summary', {}, 'Edit cells with buttons or keys'),
    h('p', { class: 'hint' }, 'Tap or drag on the picture to switch cells. Or select the picture and use the arrow keys, with Space or Enter to switch the cell under the cursor. The buttons here do the same.'),
    pad, cursorText, patternRow);
  aux.append(caption, editor);

  function describeCursor(sim) {
    const state = sim.get(cursor.x, cursor.y) ? 'live' : 'dead';
    return sim.oneRow
      ? `Column ${cursor.x + 1} of the newest row: ${state}.`
      : `Column ${cursor.x + 1}, row ${cursor.y + 1}: ${state}.`;
  }

  function renderEditor() {
    const sim = api.getSim();
    const p = api.getParams();
    caption.textContent = `${captionText(p)} ${edgeText(p)}`;
    patternRow.hidden = sim.oneRow;
    patternNote.textContent = PATTERNS[patternSelect.value]?.note ?? '';
    cursorText.textContent = `Cursor: ${describeCursor(sim)}`;
  }

  /** Keep the cursor on the grid; a different grid puts it back in the middle. */
  function fitCursor(sim) {
    const key = `${sim.width}x${sim.height}`;
    if (cursor.key !== key) {
      cursor.key = key;
      cursor.x = Math.floor(sim.width / 2);
      cursor.y = Math.floor(sim.height / 2);
    }
    cursor.x = Math.min(sim.width - 1, Math.max(0, cursor.x));
    cursor.y = sim.oneRow ? sim.filled - 1 : Math.min(sim.height - 1, Math.max(0, cursor.y));
  }

  function moveCursor(dx, dy) {
    const sim = api.getSim();
    fitCursor(sim);
    cursor.x = Math.min(sim.width - 1, Math.max(0, cursor.x + dx));
    if (!sim.oneRow) cursor.y = Math.min(sim.height - 1, Math.max(0, cursor.y + dy));
    cursor.shown = true;
    renderEditor();
    api.announce(describeCursor(sim), { quiet: true });
    api.requestDraw();
  }

  function switchAtCursor() {
    const sim = api.getSim();
    fitCursor(sim);
    sim.toggle(cursor.x, cursor.y);
    cursor.shown = true;
    renderEditor();
    api.announce(describeCursor(sim), { quiet: true });
    api.markChanged();
  }

  function placeAtCursor() {
    const sim = api.getSim();
    fitCursor(sim);
    const id = patternSelect.value;
    if (!sim.place(id, cursor.x, cursor.y)) return;
    cursor.shown = true;
    const [w, ht] = patternSize(id);
    renderEditor();
    api.announce(`${PATTERNS[id].name} placed, ${w} cells wide and ${ht} high, with its top left corner at column ${cursor.x + 1}, row ${cursor.y + 1}.`, { quiet: true });
    api.markChanged();
  }

  canvas.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[e.key]) moveCursor(...moves[e.key]);
    else if (e.key === ' ' || e.key === 'Enter') switchAtCursor();
    else return;
    e.preventDefault(); // the frame then leaves Space and the arrows alone
  });

  // ----- pointer editing: a tap switches one cell, a drag paints with the state the first cell took
  let drawing = null; // { id, value, x, y }
  function cellAt(e, sim) {
    const box = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * sim.width);
    const y = Math.floor(((e.clientY - box.top) / box.height) * sim.height);
    return [Math.min(sim.width - 1, Math.max(0, x)), Math.min(sim.height - 1, Math.max(0, y))];
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || drawing) return;
    const sim = api.getSim();
    const [x, y] = cellAt(e, sim);
    drawing = { id: e.pointerId, value: sim.toggle(x, y), x, y };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.focus({ preventScroll: true });
    fitCursor(sim);
    cursor.x = x;
    if (!sim.oneRow) cursor.y = y;
    cursor.shown = true;
    renderEditor();
    api.markChanged();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || drawing.id !== e.pointerId) return;
    const sim = api.getSim();
    const [x, y] = cellAt(e, sim);
    if (x === drawing.x && (sim.oneRow || y === drawing.y)) return;
    const steps = Math.max(Math.abs(x - drawing.x), Math.abs(y - drawing.y), 1);
    for (let n = 1; n <= steps; n++) {
      sim.set(Math.round(drawing.x + ((x - drawing.x) * n) / steps), Math.round(drawing.y + ((y - drawing.y) * n) / steps), drawing.value);
    }
    drawing.x = x;
    drawing.y = y;
    cursor.x = x;
    if (!sim.oneRow) cursor.y = y;
    renderEditor();
    api.markChanged();
  });
  const lift = (e) => { if (drawing && drawing.id === e.pointerId) drawing = null; };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // ----- painting
  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    edge = Math.round(Math.max(120, Math.floor(stage.clientWidth)) * dpr);
    canvas.width = canvas.height = edge;
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  function paintRows(sim) {
    const { width, height, filled, cells } = sim;
    if (history.width !== width || history.height !== height || !historyImage) {
      history.width = width;
      history.height = height;
      historyImage = history.getContext('2d').createImageData(width, height);
      historyPixels = new Uint32Array(historyImage.data.buffer);
    }
    historyPixels.fill(0);
    const span = width + height - 2;
    const colours = Array.from({ length: span + 1 }, (_, d) => { const [r, gr, b] = rgbAt(palette, d / span); return (255 << 24) | (b << 16) | (gr << 8) | r; });
    for (let y = 0; y < filled; y++) {
      for (let x = 0; x < width; x++) if (cells[y * width + x]) historyPixels[y * width + x] = colours[x + y];
    }
    history.getContext('2d').putImageData(historyImage, 0, 0);
    const cell = edge / width;
    // the newest row, which the next generation is made from and which edits act on
    g.fillStyle = colourAt({ stops: [palette.accent, palette.accent] }, 0, 0.24);
    g.fillRect(0, (filled - 1) * cell, edge, cell);
    g.imageSmoothingEnabled = false;
    g.drawImage(history, 0, 0, edge, edge);
    if (!sim.wrap) {
      g.fillStyle = WALL;
      const thick = Math.max(2, Math.round(dpr * 1.5));
      g.fillRect(0, 0, thick, edge);
      g.fillRect(edge - thick, 0, thick, edge);
    }
    return cell;
  }

  function paintLife(sim) {
    const { width, height, cells } = sim;
    const cell = edge / width;
    const at = (n) => Math.round(n * cell);
    g.fillStyle = GRID_LINE;
    for (let n = 1; n < width; n++) {
      g.fillRect(at(n), 0, 1, edge);
      g.fillRect(0, at(n), edge, 1);
    }
    const span = width + height - 2;
    const colours = Array.from({ length: span + 1 }, (_, d) => colourAt(palette, d / span));
    const gap = cell >= 8 ? 1 : 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!cells[y * width + x]) continue;
        g.fillStyle = colours[x + y];
        g.fillRect(at(x) + gap, at(y) + gap, at(x + 1) - at(x) - gap, at(y + 1) - at(y) - gap);
      }
    }
    if (!sim.wrap) {
      g.strokeStyle = WALL;
      g.lineWidth = Math.max(2, Math.round(dpr * 1.5));
      g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, edge - g.lineWidth, edge - g.lineWidth);
    }
    return cell;
  }

  function paint(sim, withCursor) {
    if (!edge) return;
    fitCursor(sim);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, edge, edge);
    const cell = sim.oneRow ? paintRows(sim) : paintLife(sim);
    if (withCursor && cursor.shown) {
      const pad = sim.oneRow ? Math.max(2, dpr * 2) : 0;
      g.strokeStyle = palette.accent;
      g.lineWidth = Math.max(2, dpr * 2);
      g.strokeRect(cursor.x * cell - pad, cursor.y * cell - pad, cell + 2 * pad, cell + 2 * pad);
    }
  }

  let shownKey = '';
  return {
    draw(sim) {
      paint(sim, true);
      // keep the words under the picture in step with it, without touching the DOM every frame
      const key = `${sim.rule}|${sim.wrap}|${cursor.x},${cursor.y}|${sim.get(cursor.x, cursor.y)}`;
      if (key !== shownKey) { shownKey = key; renderEditor(); }
    },
    /** The picture for thumbnails and PNG export: the same, without the editing cursor. */
    capture() {
      paint(api.getSim(), false);
      api.requestDraw();
      return canvas;
    },
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    simChanged(sim) {
      drawing = null;
      fitCursor(sim);
      shownKey = '';
      api.requestDraw();
    },
  };
}

/**
 * Music: every generation is one beat. The newest row (or, in Life, the whole grid read by
 * columns) is cut into eight strips from left to right; the three strips with the most live
 * cells sound, low notes on the left and high on the right. More live cells overall is louder.
 */
export const automataMusic = {
  hint: 'Each generation is one beat. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'Each new generation', to: 'One beat' },
    { from: `Live cells in each of ${MUSIC_BANDS} strips from left to right: the newest row for Rules 30 and 110, whole columns for Life`, to: 'Which notes: the three fullest strips sound, low on the left and high on the right' },
    { from: 'How full a strip is', to: 'Timbre: a sparse strip is a pure tone, a crowded one is bright' },
    { from: 'How many cells are live in all', to: 'Loudness. A generation with no live cells is a rest' },
  ],
  notes(event) {
    if (!event || !Array.isArray(event.bands) || !(event.population > 0)) return null;
    const ranked = event.bands
      .map((count, band) => ({ count, band }))
      .filter((strip) => strip.count > 0)
      .sort((a, b) => b.count - a.count || a.band - b.band)
      .slice(0, 3);
    const share = Math.min(1, event.population / (event.cells * 0.5));
    return ranked.map(({ count, band }) => ({
      degree: band,
      gain: 0.1 + 0.26 * Math.sqrt(share),
      pan: (band / (MUSIC_BANDS - 1)) * 1.6 - 0.8,
      timbre: 0.08 + 0.8 * Math.min(1, count / event.capacity),
      length: 0.22,
    }));
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set up a grid.');
  function setup(label, settings, pattern, x, y, say) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        api.pause();
        api.setParams({ rule: 'life', ...settings });
        const sim = api.getSim();
        sim.clear();
        sim.place(pattern, x, y);
        api.markChanged();
        result.textContent = `${label}. ${say} Paused: press Step to advance one generation at a time.`;
      },
    }, label);
  }
  el.append(
    h('p', {}, 'Each button clears the Life grid and places one small pattern, so you can check the claims below one generation at a time.'),
    h('div', { class: 'row wrap' },
      setup('A lone blinker', {}, 'blinker', 23, 24,
        'Three cells in a row. After one Step they stand in a column; after two they are back. That is the proof below, cell by cell.'),
      setup('A glider with wrapped edges', { wrap: true }, 'glider', 22, 22,
        `Every 4 Steps the same shape is back, one cell to the right and one down. With wrapped edges it returns to where it began after ${LIFE_SIZE} × 4 = ${LIFE_SIZE * 4} generations.`),
      setup('A glider by the wall', { wrap: false }, 'glider', 40, 30,
        'The cells beyond the edge are dead, so the glider cannot carry on. Step about 20 times: it reaches the right-hand wall, breaks up, and leaves a block of four still cells.')),
    result,
    h('h4', {}, 'More to try'),
    h('ul', {},
      h('li', {}, 'Preset 4, Still lifes: press Step. Nothing moves. Then switch one cell with a tap and step again.'),
      h('li', {}, 'Preset 6, Glider gun: count the generations between one glider and the next. It should be 30.'),
      h('li', {}, 'Rule 30 or Rule 110: pause, switch a few cells in the highlighted newest row and see how far the change spreads. It can move at most one cell sideways per generation.')),
  );
}

const rate = (speed) => {
  const actual = TICKS_PER_SECOND / ticksPerGeneration(speed);
  return Number.isInteger(actual) ? String(actual) : actual.toFixed(1);
};

export const automataLab = {
  id: 'automata',
  title: 'Cellular automata',
  stageLabel: 'A grid of live and dead cells. For Rule 30 and Rule 110 each row is one generation, with the newest highlighted at the bottom. For the Game of Life the grid is one moment. A line round the edge means the cells beyond it are dead.',
  defaultSeed: '1729',
  stepSeconds: (p) => ticksPerGeneration(p.speed) / TICKS_PER_SECOND, // exactly one generation
  stepLabel: (sim) => `Generation ${sim.generation}. ${sim.population()} live ${sim.oneRow ? 'in the newest row' : 'cells'}.`,
  seedHint: 'The seed is used only by the random start and the Random button. Everything else in this lab has no chance in it.',
  viewHint: 'Tap or drag on the picture to switch cells. For Rules 30 and 110 the change goes into the newest row, wherever you tap in its column.',

  params: [
    {
      id: 'rule', label: 'Rule', type: 'select', value: 'rule30',
      options: [
        { value: 'rule30', label: 'Rule 30' },
        { value: 'rule110', label: 'Rule 110' },
        { value: 'life', label: 'Game of Life' },
      ],
      hint: (p) => `${ruleText(p)} Choosing a rule starts again at generation 0.`,
    },
    {
      id: 'wrap', label: 'Wrap the edges', type: 'toggle', value: false,
      hint: (p) => edgeText(p),
    },
    {
      id: 'speed', label: 'Speed', min: 1, max: 30, step: 1, value: 8,
      format: (v) => `${rate(v)} generations a second`,
      hint: (p) => `One generation every ${ticksPerGeneration(p.speed)} ticks of the lab’s clock, which ticks ${TICKS_PER_SECOND} times a second. Step always advances exactly one generation. Speed changes how fast you watch, never the result.`,
    },
    {
      id: 'start', label: 'Starting pattern', type: 'select', value: 'classic',
      options: [
        { value: 'classic', label: 'One live cell, or a blinker and a glider' },
        { value: 'still', label: 'Life: still lifes' },
        { value: 'oscillators', label: 'Life: oscillators' },
        { value: 'gun', label: 'Life: glider gun' },
        { value: 'random', label: 'Random, from the seed' },
      ],
      hint: (p) => {
        if (p.start === 'random') return p.rule === 'life' ? 'About three cells in ten start live, chosen by the seed.' : 'Each cell of the first row is live or dead with equal chance, chosen by the seed.';
        if (p.rule === 'rule30') return 'One live cell in the middle of the first row. The Life patterns in this list apply only to the Game of Life.';
        if (p.rule === 'rule110') return 'One live cell at the right-hand end of the first row, because Rule 110 grows only to the left. The Life patterns in this list apply only to the Game of Life.';
        if (p.start === 'still') return 'Eleven still lifes: blocks, beehives, loaves, boats, a tub, a pond and a ship. None of them should ever change.';
        if (p.start === 'oscillators') return 'Blinkers, toads and beacons (period 2), a pulsar (period 3) and a pentadecathlon (period 15). The whole grid repeats every 30 generations.';
        if (p.start === 'gun') return 'Gosper’s glider gun, which fires a glider every 30 generations. Best with the edges not wrapped, so the gliders do not come back round and hit it.';
        return 'A glider near the left and a blinker on the right, placed so that the glider’s diagonal path never meets the blinker.';
      },
    },
  ],
  basic: ['rule', 'wrap', 'speed'],

  actions: [
    { id: 'clear', label: 'Clear', run: (api) => { api.getSim().clear(); api.announce('Every cell is dead. Generation 0.', { quiet: true }); } },
    { id: 'random', label: 'Random', run: (api) => { api.getSim().randomise(); api.announce('Random cells from the seed. Generation 0.', { quiet: true }); } },
  ],

  presets: [
    { label: 'Rule 30', params: { rule: 'rule30', wrap: false, speed: 8, start: 'classic' }, note: 'From one live cell: regular stripes down the left side, and a middle that looks random.' },
    { label: 'Rule 110', params: { rule: 'rule110', wrap: false, speed: 8, start: 'classic' }, note: 'From one live cell at the right: triangles of many sizes that settle into bands and then disturb each other.' },
    { label: 'Blinker and glider', params: { rule: 'life', wrap: true, speed: 4, start: 'classic' }, note: 'The row of three flips every generation. The glider crawls diagonally, leaves at one edge and comes back at the opposite one.' },
    { label: 'Still lifes', params: { rule: 'life', wrap: false, speed: 4, start: 'still' }, note: 'Stable patterns: every live cell has 2 or 3 live neighbours and no dead cell has exactly 3, so nothing ever changes.' },
    { label: 'Oscillators', params: { rule: 'life', wrap: false, speed: 4, start: 'oscillators' }, note: 'Patterns that repeat in place with periods 2, 3 and 15. The whole grid is back where it began every 30 generations.' },
    { label: 'Glider gun', params: { rule: 'life', wrap: false, speed: 12, start: 'gun' }, note: 'Gosper’s gun fires a glider every 30 generations. The gliders break up on the wall at the lower right.' },
    { label: 'Soup', params: { rule: 'life', wrap: true, speed: 12, start: 'random' }, note: 'A random start from the seed. It thins out over a few hundred generations into still lifes, blinkers and, sometimes, gliders.' },
    { label: 'Rule 110 from noise', params: { rule: 'rule110', wrap: true, speed: 12, start: 'random' }, note: 'A random first row on a ring. A regular background of small triangles forms, with larger structures moving across it.' },
  ],

  readouts: [
    { id: 'generation', label: 'Generation', primary: true },
    { id: 'live', label: 'Live cells' }, // in the newest row for the one-row rules
    { id: 'edges', label: 'Edges' },
  ],
  readout(sim) {
    return {
      generation: String(sim.generation),
      live: String(sim.population()),
      edges: sim.wrap ? 'wrapped' : 'dead',
    };
  },

  describe: (p, seed) => `${RULE_NAMES[p.rule]} · ${p.wrap ? 'wrapped edges' : 'dead edges'}${p.start === 'random' ? ` · random start, seed ${seed}` : ''}`,

  createSim: ({ seed, params }) => createAutomata({ seed, params }),
  createView,
  music: automataMusic,
  explore: automataExplore,
  lesson: { title: 'A blinker, a glider and the edge of the grid', render: renderLesson },
};
