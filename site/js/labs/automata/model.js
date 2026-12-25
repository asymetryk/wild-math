// Cellular automata: the elementary one-row rules 30 and 110, and Conway's Game of Life.
//
// Every cell is 0 (dead) or 1 (live) and every step is exact: there is nothing to round.
//
// Edges. The grids are finite, so the rule needs to know what lies beyond them:
//   wrapped      the left edge touches the right one and, in Life, the top touches the bottom;
//   not wrapped  every cell outside the grid is dead for ever.
//
// Time. One generation is one application of the rule to every cell at once. The frame's
// clock ticks 120 times a second; a generation happens every round(120 / speed) ticks.
//
// No DOM in this file: it runs unchanged in the browser and in Node tests.

import { stream } from '../../core/rng.js';
import { bytesToBase64, base64ToBytes } from '../../core/codec.js';

/** Cells in a row for the one-row rules, and how many rows of history the picture keeps. */
export const ROW_WIDTH = 97;
export const ROW_HISTORY = 97;
/** The Life grid is LIFE_SIZE cells each way. */
export const LIFE_SIZE = 48;
export const TICKS_PER_SECOND = 120;
export const MUSIC_BANDS = 8;

export const RULE_NUMBERS = { rule30: 30, rule110: 110 };
export const RULES = ['rule30', 'rule110', 'life'];
export const STARTS = ['classic', 'still', 'oscillators', 'gun', 'random'];

/** The eight neighbourhoods in the order the binary digits of a rule number answer them. */
export const NEIGHBOURHOODS = ['111', '110', '101', '100', '011', '010', '001', '000'];

/** An elementary rule's answer: bit number (4·left + 2·centre + right) of the rule number. */
export const ruleOutput = (number, left, centre, right) => (number >> ((left << 2) | (centre << 1) | right)) & 1;

/** The rule number written as its truth table, for neighbourhoods 111, 110, … 000. */
export const ruleBits = (number) => number.toString(2).padStart(8, '0');

/** The next row of an elementary rule. Beyond the ends the row wraps round, or is dead. */
export function nextRow(row, number, wrap, out = new Uint8Array(row.length)) {
  const n = row.length;
  for (let x = 0; x < n; x++) {
    const left = x > 0 ? row[x - 1] : (wrap ? row[n - 1] : 0);
    const right = x < n - 1 ? row[x + 1] : (wrap ? row[0] : 0);
    out[x] = ruleOutput(number, left, row[x], right);
  }
  return out;
}

/** Life, B3/S23: born on exactly 3 live neighbours, survives on 2 or 3. */
export const lifeRule = (alive, neighbours) => (neighbours === 3 || (alive && neighbours === 2) ? 1 : 0);

/** How many of a cell's eight neighbours are live. */
export function liveNeighbours(cells, width, height, wrap, x, y) {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      let nx = x + dx;
      let ny = y + dy;
      if (wrap) {
        nx = (nx + width) % width;
        ny = (ny + height) % height;
      } else if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
        continue;
      }
      count += cells[ny * width + nx];
    }
  }
  return count;
}

/** The next generation of Life. */
export function nextLife(cells, width, height, wrap, out = new Uint8Array(cells.length)) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      out[y * width + x] = lifeRule(cells[y * width + x], liveNeighbours(cells, width, height, wrap, x, y));
    }
  }
  return out;
}

/**
 * Patterns for the Life grid, drawn with O for a live cell. `period` is how many generations
 * a pattern takes to look the same again; `move` is how far it has travelled by then.
 */
export const PATTERNS = {
  glider: { name: 'Glider', kind: 'spaceship', period: 4, move: [1, 1], rows: ['.O.', '..O', 'OOO'], note: 'Five cells that crawl one cell right and one cell down every 4 generations.' },
  blinker: { name: 'Blinker', kind: 'oscillator', period: 2, rows: ['OOO'], note: 'Three in a row. It flips between lying flat and standing up: period 2.' },
  block: { name: 'Block', kind: 'still', period: 1, rows: ['OO', 'OO'], note: 'Four cells, each with three live neighbours. Nothing is born and nothing dies.' },
  beehive: { name: 'Beehive', kind: 'still', period: 1, rows: ['.OO.', 'O..O', '.OO.'], note: 'Six cells in a ring, each with two live neighbours. A still life.' },
  loaf: { name: 'Loaf', kind: 'still', period: 1, rows: ['.OO.', 'O..O', '.O.O', '..O.'], note: 'A seven-cell still life.' },
  boat: { name: 'Boat', kind: 'still', period: 1, rows: ['OO.', 'O.O', '.O.'], note: 'A five-cell still life.' },
  tub: { name: 'Tub', kind: 'still', period: 1, rows: ['.O.', 'O.O', '.O.'], note: 'Four cells round an empty centre that has four neighbours, one too many for a birth.' },
  pond: { name: 'Pond', kind: 'still', period: 1, rows: ['.OO.', 'O..O', 'O..O', '.OO.'], note: 'An eight-cell still life.' },
  ship: { name: 'Ship', kind: 'still', period: 1, rows: ['OO.', 'O.O', '.OO'], note: 'A six-cell still life.' },
  toad: { name: 'Toad', kind: 'oscillator', period: 2, rows: ['.OOO', 'OOO.'], note: 'Two offset rows of three that breathe in and out: period 2.' },
  beacon: { name: 'Beacon', kind: 'oscillator', period: 2, rows: ['OO..', 'OO..', '..OO', '..OO'], note: 'Two blocks whose touching corners blink: period 2.' },
  pulsar: {
    name: 'Pulsar', kind: 'oscillator', period: 3,
    rows: [
      '..OOO...OOO..', '.............', 'O....O.O....O', 'O....O.O....O', 'O....O.O....O', '..OOO...OOO..', '.............',
      '..OOO...OOO..', 'O....O.O....O', 'O....O.O....O', 'O....O.O....O', '.............', '..OOO...OOO..',
    ],
    note: 'Forty-eight cells with four-fold symmetry that repeat every 3 generations.',
  },
  pentadecathlon: { name: 'Pentadecathlon', kind: 'oscillator', period: 15, rows: ['..O....O..', 'OO.OOOO.OO', '..O....O..'], note: 'It repeats every 15 generations and needs three clear cells all round.' },
  lwss: { name: 'Lightweight spaceship', kind: 'spaceship', period: 4, move: [-2, 0], rows: ['.O..O', 'O....', 'O...O', 'OOOO.'], note: 'Nine cells that fly two cells to the left every 4 generations.' },
  gun: {
    name: 'Glider gun', kind: 'gun', period: 30,
    rows: [
      '........................O...........',
      '......................O.O...........',
      '............OO......OO............OO',
      '...........O...O....OO............OO',
      'OO........O.....O...OO..............',
      'OO........O...O.OO....O.O...........',
      '..........O.....O.......O...........',
      '...........O...O....................',
      '............OO......................',
    ],
    note: 'Gosper’s gun: 36 cells that fire a new glider every 30 generations.',
  },
};

/** The live cells of a pattern as [x, y] pairs from its top left corner. */
export function patternCells(id) {
  const pattern = PATTERNS[id];
  if (!pattern) return [];
  const cells = [];
  pattern.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === 'O') cells.push([x, y]); });
  return cells;
}

export const patternSize = (id) => (PATTERNS[id] ? [PATTERNS[id].rows[0].length, PATTERNS[id].rows.length] : [0, 0]);

/** Where each starting layout puts its patterns on the Life grid: [pattern, column, row]. */
export const LAYOUTS = {
  // The glider's diagonal track stays well clear of the blinker, even after it wraps round.
  classic: [['glider', 4, 14], ['blinker', 30, 17]],
  still: [['block', 5, 5], ['beehive', 14, 5], ['loaf', 25, 5], ['boat', 37, 5], ['tub', 5, 17], ['pond', 14, 17], ['ship', 25, 17], ['block', 37, 18], ['beehive', 9, 31], ['loaf', 21, 30], ['boat', 33, 31]],
  oscillators: [['blinker', 4, 6], ['toad', 12, 5], ['beacon', 22, 4], ['blinker', 33, 6], ['toad', 40, 5], ['pulsar', 5, 14], ['pentadecathlon', 28, 20], ['beacon', 6, 36], ['blinker', 20, 38], ['toad', 30, 37], ['beacon', 40, 36]],
  gun: [['gun', 2, 2]],
};

/** Ticks of the frame's clock between generations at a given speed, in generations per second. */
export const ticksPerGeneration = (speed) => Math.max(1, Math.round(TICKS_PER_SECOND / Math.max(1, Number(speed) || 1)));

const isBits = (bytes) => { for (let i = 0; i < bytes.length; i++) if (bytes[i] > 1) return false; return true; };
const whole = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

/**
 * @param {{seed: string|number, params: {rule: string, wrap: boolean, speed: number, start?: string}}} options
 */
export function createAutomata({ seed, params }) {
  let rule = null;
  let start = null;
  let wrap = false;
  let speed = 8;
  let width = ROW_WIDTH;
  let height = ROW_HISTORY;
  /** Life: the grid. One-row rules: up to `height` rows of history, oldest first. */
  let cells = new Uint8Array(width * height);
  let spare = new Uint8Array(width * height);
  let filled = 1; // one-row rules: how many rows of history exist; the last is the current row
  let generation = 0;
  let t = 0;
  let phase = 0; // ticks since the last generation
  let randoms = 0; // presses of Random, so each press gives a new pattern

  const oneRow = () => rule !== 'life';
  const rowStart = () => (filled - 1) * width;

  function stamp(id, x0, y0) {
    for (const [dx, dy] of patternCells(id)) {
      let x = x0 + dx;
      let y = y0 + dy;
      if (wrap) {
        x = ((x % width) + width) % width;
        y = ((y % height) + height) % height;
      } else if (x < 0 || y < 0 || x >= width || y >= height) {
        continue;
      }
      cells[y * width + x] = 1;
    }
  }

  function fillRandom(rand) {
    if (oneRow()) {
      cells.fill(0);
      filled = 1;
      for (let x = 0; x < width; x++) cells[x] = rand() < 0.5 ? 1 : 0;
    } else {
      for (let i = 0; i < cells.length; i++) cells[i] = rand() < 0.3 ? 1 : 0;
    }
  }

  /** The starting pattern for the current rule and start, at generation 0. */
  function init() {
    if (oneRow()) {
      width = ROW_WIDTH;
      height = ROW_HISTORY;
    } else {
      width = height = LIFE_SIZE;
    }
    if (cells.length !== width * height) {
      cells = new Uint8Array(width * height);
      spare = new Uint8Array(width * height);
    }
    cells.fill(0);
    filled = 1;
    generation = 0;
    phase = 0;
    if (start === 'random') {
      fillRandom(stream(seed, `start:${rule}`));
    } else if (oneRow()) {
      // Rule 110 grows only to the left, so its single cell starts at the right-hand end.
      cells[rule === 'rule110' ? width - 1 : (width - 1) / 2] = 1;
    } else {
      // Starting layouts are placed whole, whatever the edges do.
      const keep = wrap;
      wrap = false;
      for (const [id, x, y] of LAYOUTS[start] ?? LAYOUTS.classic) stamp(id, x, y);
      wrap = keep;
    }
  }

  function setParams(p = {}) {
    if (p.wrap !== undefined) wrap = p.wrap === true;
    if (p.speed !== undefined && Number.isFinite(Number(p.speed))) speed = Math.min(60, Math.max(1, Number(p.speed)));
    const nextRule = RULES.includes(p.rule) ? p.rule : (rule ?? 'rule30');
    const nextStart = STARTS.includes(p.start) ? p.start : (start ?? 'classic');
    if (nextRule !== rule || nextStart !== start) {
      rule = nextRule;
      start = nextStart;
      init(); // a different rule or start begins again at generation 0
    }
  }
  setParams(params);

  /** Apply the rule once to every cell. */
  function advance() {
    if (oneRow()) {
      const from = rowStart();
      const next = nextRow(cells.subarray(from, from + width), RULE_NUMBERS[rule], wrap, spare.subarray(0, width));
      if (filled < height) {
        filled++;
      } else {
        cells.copyWithin(0, width); // the picture is full: the oldest row leaves at the top
      }
      cells.set(next, rowStart());
    } else {
      nextLife(cells, width, height, wrap, spare);
      const swap = cells;
      cells = spare;
      spare = swap;
    }
    generation++;
  }

  /** Live cells: in the whole grid for Life, in the newest row for the one-row rules. */
  function population() {
    let count = 0;
    if (oneRow()) {
      const from = rowStart();
      for (let x = 0; x < width; x++) count += cells[from + x];
    } else {
      for (let i = 0; i < cells.length; i++) count += cells[i];
    }
    return count;
  }

  /** Live cells in each of MUSIC_BANDS equal strips from left to right (newest row, or whole columns). */
  function bands() {
    const counts = new Array(MUSIC_BANDS).fill(0);
    const from = oneRow() ? rowStart() : 0;
    const rows = oneRow() ? 1 : height;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        if (cells[from + y * width + x]) counts[Math.floor((x * MUSIC_BANDS) / width)]++;
      }
    }
    return counts;
  }

  /**
   * One tick of the frame's clock. Returns null, or on the tick a generation happens what the
   * music needs to know about it.
   */
  function step(dt) {
    t += dt;
    phase++;
    if (phase < ticksPerGeneration(speed)) return null;
    phase = 0;
    advance();
    return { generation, population: population(), bands: bands(), capacity: (oneRow() ? 1 : height) * (width / MUSIC_BANDS), cells: oneRow() ? width : width * height };
  }

  const inside = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < width && y >= 0 && y < height;
  /** Where an edit at (x, y) lands: in Life that cell, for a one-row rule column x of the newest row. */
  const indexOf = (x, y) => (oneRow() ? rowStart() + x : y * width + x);

  return {
    step,
    advance,
    setParams,
    get time() { return t; },
    get rule() { return rule; },
    get oneRow() { return oneRow(); },
    get wrap() { return wrap; },
    get width() { return width; },
    get height() { return height; },
    get generation() { return generation; },
    /** One-row rules: how many rows of history are drawn; the last one is the current row. */
    get filled() { return filled; },
    /** Live cells, row by row. Read only: fetch it each time, it is swapped at every Life step. */
    get cells() { return cells; },
    population,
    bands,
    /** The current row of a one-row rule (or one row of the Life grid) as text, O for live. */
    rowText(y = filled - 1) {
      let text = '';
      for (let x = 0; x < width; x++) text += cells[y * width + x] ? 'O' : '.';
      return text;
    },
    /** The state of a cell. For a one-row rule `y` is ignored: edits act on the newest row. */
    get(x, y = 0) { return inside(x, oneRow() ? 0 : y) ? cells[indexOf(x, y)] : 0; },
    set(x, y, value) {
      if (!inside(x, oneRow() ? 0 : y)) return false;
      cells[indexOf(x, y)] = value ? 1 : 0;
      return true;
    },
    /** Switch one cell and return its new state. */
    toggle(x, y = 0) {
      if (!inside(x, oneRow() ? 0 : y)) return 0;
      const i = indexOf(x, y);
      cells[i] = cells[i] ? 0 : 1;
      return cells[i];
    },

    /** Put a named pattern on the Life grid with its top left corner at (x, y). */
    place(id, x, y) {
      if (oneRow() || !PATTERNS[id] || !Number.isInteger(x) || !Number.isInteger(y)) return false;
      stamp(id, x, y);
      return true;
    },

    /** Every cell dead, at generation 0. */
    clear() {
      cells.fill(0);
      filled = 1;
      generation = 0;
      phase = 0;
    },

    /** A random pattern from the seed; each press gives a different one. Generation 0. */
    randomise() {
      generation = 0;
      phase = 0;
      fillRandom(stream(seed, `random:${rule}:${randoms++}`));
    },

    reset() {
      init();
      t = 0;
      randoms = 0;
    },

    snapshot() {
      const used = oneRow() ? cells.subarray(0, filled * width) : cells;
      return { kind: 'automata-1', rule, width, height, t, phase, generation, filled, randoms, cells: bytesToBase64(used) };
    },

    restore(snap) {
      if (!snap || typeof snap !== 'object' || snap.kind !== 'automata-1') return false;
      if (snap.rule !== rule || snap.width !== width || snap.height !== height) return false;
      const rows = oneRow() ? whole(snap.filled) : height;
      if (rows === null || rows < 1 || rows > height) return false;
      const bytes = base64ToBytes(snap.cells);
      if (!bytes || bytes.length !== rows * width || !isBits(bytes)) return false;
      const nextGeneration = whole(snap.generation);
      const nextPhase = whole(snap.phase);
      if (nextGeneration === null || nextPhase === null || !Number.isFinite(snap.t) || snap.t < 0) return false;
      cells.fill(0);
      cells.set(bytes);
      filled = oneRow() ? rows : 1;
      generation = nextGeneration;
      phase = nextPhase;
      t = snap.t;
      randoms = whole(snap.randoms) ?? 0;
      return true;
    },
  };
}
