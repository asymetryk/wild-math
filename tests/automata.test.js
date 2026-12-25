// The cellular automata lab's mathematics: the full truth tables of Rules 30 and 110, their
// first rows from one live cell, the Life rule for every neighbour count, the blinker's period,
// the glider's motion, what the two kinds of edge do, the stable pattern presets, and the
// simulation the frame drives (one Step is one generation, exact restore, music).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAutomata, ruleOutput, ruleBits, nextRow, lifeRule, liveNeighbours, nextLife, patternCells, patternSize,
  ticksPerGeneration, PATTERNS, LAYOUTS, NEIGHBOURHOODS, RULE_NUMBERS, ROW_WIDTH, ROW_HISTORY, LIFE_SIZE, MUSIC_BANDS,
} from '../site/js/labs/automata/model.js';
import { automataLab, automataMusic } from '../site/js/labs/automata/lab.js';
import { automataExplore } from '../site/js/explore/automata.js';
import { normalizeParams } from '../site/js/core/session.js';

const DT = 1 / 120;
const params = (over = {}) => normalizeParams(automataLab.params, over);
const sim = (over = {}, seed = '1729') => createAutomata({ seed, params: params(over) });
const life = (over = {}) => { const s = sim({ rule: 'life', ...over }); s.clear(); return s; };
const generations = (s, count) => { for (let n = 0; n < count; n++) s.advance(); return s; };
/** The live cells of a Life grid as sorted "x,y" text. */
const live = (s) => { const out = []; for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (s.cells[y * s.width + x]) out.push(`${x},${y}`); return out.join(' '); };
const shifted = (id, x, y) => { const s = life(); s.place(id, x, y); return live(s); };
const bits = (text) => Uint8Array.from(text, (c) => Number(c));
const text = (row) => Array.from(row).join('');

// ---------- elementary rules

test('the truth tables: all eight neighbourhoods of Rule 30 and Rule 110', () => {
  // written out by hand, in the order 111, 110, 101, 100, 011, 010, 001, 000
  const tables = { 30: [0, 0, 0, 1, 1, 1, 1, 0], 110: [0, 1, 1, 0, 1, 1, 1, 0] };
  assert.deepEqual(NEIGHBOURHOODS, ['111', '110', '101', '100', '011', '010', '001', '000']);
  assert.deepEqual(RULE_NUMBERS, { rule30: 30, rule110: 110 });
  for (const [number, table] of Object.entries(tables)) {
    // the table is the rule number in binary: digits worth 128, 64, 32, 16, 8, 4, 2, 1
    assert.equal(table.reduce((sum, bit, i) => sum + bit * 2 ** (7 - i), 0), Number(number));
    assert.equal(ruleBits(Number(number)), table.join(''));
    NEIGHBOURHOODS.forEach((hood, i) => {
      const [l, c, r] = [...hood].map(Number);
      assert.equal(ruleOutput(Number(number), l, c, r), table[i], `rule ${number}, neighbourhood ${hood}`);
      // and the row function agrees, in the middle of a row and with either kind of edge
      for (const wrap of [false, true]) assert.equal(nextRow(bits(`0${hood}0`), Number(number), wrap)[2], table[i]);
    });
  }
  // every rule number from 0 to 255 is its own truth table
  for (let number = 0; number < 256; number++) {
    NEIGHBOURHOODS.forEach((hood, i) => assert.equal(ruleOutput(number, ...[...hood].map(Number)), Number(ruleBits(number)[i])));
  }
});

test('Rule 30 from one live cell: the first rows are 1, 111, 11001, 1101111, 110010001', () => {
  const known = ['1', '111', '11001', '1101111', '110010001', '11011110111'];
  const s = sim({ rule: 'rule30', wrap: false });
  const centre = (ROW_WIDTH - 1) / 2;
  assert.equal(s.population(), 1);
  assert.equal(s.get(centre), 1);
  known.forEach((row, g) => {
    const got = s.rowText().replaceAll('O', '1').replaceAll('.', '0');
    assert.equal(got.slice(centre - g, centre + g + 1), row, `generation ${g}`);
    assert.equal(got.replaceAll('0', '').length, row.replaceAll('0', '').length, 'and nothing else is live');
    s.advance();
  });
  // the same rows are kept as history, oldest first
  assert.equal(s.generation, known.length);
  assert.equal(s.filled, known.length + 1);
  assert.equal(s.rowText(0).replaceAll('.', '').length, 1);
  assert.equal(s.rowText(2).slice(centre - 2, centre + 3), 'OO..O');
  // against an independent calculation on an unlimited row, as far as the edges allow
  let reference = '1';
  const t = sim({ rule: 'rule30', wrap: false });
  for (let g = 0; g < centre; g++) {
    assert.equal(t.rowText().replaceAll('O', '1').replaceAll('.', '0').slice(centre - g, centre + g + 1), reference, `generation ${g}`);
    const padded = `00${reference}00`;
    reference = '';
    for (let i = 1; i < padded.length - 1; i++) reference += '00011110'[7 - parseInt(padded.slice(i - 1, i + 2), 2)];
    t.advance();
  }
});

test('Rule 110 from one live cell grows only to the left: 1, 11, 111, 1101, 11111, 110001', () => {
  const known = ['1', '11', '111', '1101', '11111', '110001', '1110011', '11010111'];
  for (const wrap of [false, true]) {
    const s = sim({ rule: 'rule110', wrap });
    assert.equal(s.get(ROW_WIDTH - 1), 1, 'the single cell starts at the right-hand end');
    known.forEach((row, g) => {
      const got = s.rowText().replaceAll('O', '1').replaceAll('.', '0');
      assert.equal(got.slice(ROW_WIDTH - row.length), row, `generation ${g}`);
      assert.equal(Number(got.slice(0, ROW_WIDTH - row.length)), 0, 'nothing further left yet');
      s.advance();
    });
  }
});

test('one-row edges: wrapped ends are neighbours, unwrapped ends see dead cells', () => {
  // Rule 30 turns 001 and 100 into 1. A lone cell at the left end:
  assert.equal(text(nextRow(bits('10000'), 30, false)), '11000');
  assert.equal(text(nextRow(bits('10000'), 30, true)), '11001', 'with wrapping the right end is its neighbour');
  assert.equal(text(nextRow(bits('00001'), 30, false)), '00011');
  assert.equal(text(nextRow(bits('00001'), 30, true)), '10011');
  // Rule 110 on a full row: 111 gives 0 everywhere on a ring, but the dead cells beyond an edge change the ends
  assert.equal(text(nextRow(bits('11111'), 110, true)), '00000');
  assert.equal(text(nextRow(bits('11111'), 110, false)), '10001');
  // in the lab: Rule 30 reaches the edge after 48 generations, and from then on the edges matter
  const open = sim({ rule: 'rule30', wrap: false });
  const ring = sim({ rule: 'rule30', wrap: true });
  generations(open, 48);
  generations(ring, 48);
  assert.equal(open.rowText(), ring.rowText());
  assert.ok(open.get(0) === 1 && open.get(ROW_WIDTH - 1) === 1, 'the triangle has just reached both ends');
  generations(open, 1);
  generations(ring, 1);
  assert.notEqual(open.rowText(), ring.rowText());
});

test('the history scrolls: once the picture is full the oldest row leaves at the top', () => {
  const s = sim({ rule: 'rule30', wrap: true });
  generations(s, ROW_HISTORY - 1);
  assert.equal(s.filled, ROW_HISTORY);
  const second = s.rowText(1);
  const last = s.rowText();
  generations(s, 1);
  assert.equal(s.filled, ROW_HISTORY);
  assert.equal(s.rowText(0), second);
  assert.equal(s.rowText(ROW_HISTORY - 2), last);
  assert.equal(s.generation, ROW_HISTORY);
});

// ---------- Life

test('the Life rule for every neighbour count: B3/S23', () => {
  for (let n = 0; n <= 8; n++) {
    assert.equal(lifeRule(0, n), n === 3 ? 1 : 0, `dead cell, ${n} neighbours`);
    assert.equal(lifeRule(1, n), n === 2 || n === 3 ? 1 : 0, `live cell, ${n} neighbours`);
  }
  // and through the grid: a centre cell with every possible set of live neighbours
  const around = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]];
  for (let mask = 0; mask < 256; mask++) {
    for (const alive of [0, 1]) {
      const cells = new Uint8Array(9);
      cells[4] = alive;
      let count = 0;
      around.forEach(([x, y], i) => { if (mask & (1 << i)) { cells[y * 3 + x] = 1; count++; } });
      assert.equal(liveNeighbours(cells, 3, 3, false, 1, 1), count);
      assert.equal(nextLife(cells, 3, 3, false)[4], count === 3 || (alive && count === 2) ? 1 : 0);
    }
  }
});

test('the blinker has period exactly 2', () => {
  for (const wrap of [false, true]) {
    const s = life({ wrap });
    s.place('blinker', 20, 20);
    assert.equal(live(s), '20,20 21,20 22,20');
    generations(s, 1);
    assert.equal(live(s), '21,19 21,20 21,21', 'after one generation it stands up');
    generations(s, 1);
    assert.equal(live(s), '20,20 21,20 22,20', 'after two it lies flat again');
    for (let n = 0; n < 50; n++) generations(s, 2);
    assert.equal(live(s), '20,20 21,20 22,20');
  }
  // the neighbour counts used in the proof: rows above and below 1 2 3 2 1, middle row 1 1 2 1 1
  const s = life();
  s.place('blinker', 20, 20);
  const counts = (y) => [19, 20, 21, 22, 23].map((x) => liveNeighbours(s.cells, s.width, s.height, false, x, y)).join('');
  assert.deepEqual([counts(19), counts(20), counts(21)], ['12321', '11211', '12321']);
});

test('the glider moves one cell diagonally every 4 generations', () => {
  assert.deepEqual(PATTERNS.glider.rows, ['.O.', '..O', 'OOO']);
  const s = life({ wrap: false });
  s.place('glider', 10, 10);
  const start = live(s);
  assert.equal(start, shifted('glider', 10, 10));
  for (let step = 1; step <= 6; step++) {
    for (let g = 1; g <= 3; g++) {
      generations(s, 1);
      assert.equal(s.population(), 5);
      assert.notEqual(live(s), shifted('glider', 10 + step - 1, 10 + step - 1), 'not the same shape in between');
    }
    generations(s, 1);
    assert.equal(live(s), shifted('glider', 10 + step, 10 + step), `after ${4 * step} generations`);
  }
});

test('wrapped edges: a glider leaves at one edge, comes back at the opposite one and returns after 48 × 4 generations', () => {
  const s = life({ wrap: true });
  s.place('glider', 44, 44);
  const start = live(s);
  generations(s, 8);
  // two cells further on, part of the glider is past the right and bottom edges and has reappeared at the left and top
  const wrappedTo = (x, y) => patternCells('glider').map(([dx, dy]) => `${(x + dx) % LIFE_SIZE},${(y + dy) % LIFE_SIZE}`);
  assert.deepEqual(live(s).split(' ').sort(), wrappedTo(46, 46).sort());
  assert.ok(live(s).split(' ').includes('0,0'));
  let first = 0;
  for (let g = 9; g <= LIFE_SIZE * 4 && !first; g++) {
    generations(s, 1);
    assert.equal(s.population(), 5, 'it is never damaged');
    if (live(s) === start) first = g;
  }
  assert.equal(first, LIFE_SIZE * 4);
});

test('dead edges: a glider breaks up at the wall and leaves a block', () => {
  const s = life({ wrap: false });
  s.place('glider', 40, 30); // what the lesson's third button sets up
  const start = live(s);
  let settled = 0;
  let previous = start;
  for (let g = 1; g <= 200 && !settled; g++) {
    generations(s, 1);
    assert.notEqual(live(s), start);
    if (live(s) === previous) settled = g - 1;
    previous = live(s);
  }
  assert.ok(settled > 16 && settled < 40, `it stops changing after ${settled} generations`);
  assert.equal(s.population(), 4, `what is left: ${live(s)}`);
  const [x, y] = live(s).split(' ')[0].split(',').map(Number);
  assert.equal(live(s), shifted('block', x, y), 'a block, against the right-hand wall');
  assert.equal(x, LIFE_SIZE - 2);
  // the same glider, the same place, wrapped edges: it sails through
  const w = life({ wrap: true });
  w.place('glider', 40, 30);
  generations(w, 40);
  assert.equal(live(w).split(' ').sort().join(' '), patternCells('glider').map(([dx, dy]) => `${(50 + dx) % LIFE_SIZE},${40 + dy}`).sort().join(' '));
});

test('still lifes stay still, oscillators and spaceships keep their period', () => {
  for (const [id, pattern] of Object.entries(PATTERNS)) {
    if (pattern.kind === 'gun') continue;
    const s = life({ wrap: false });
    s.place(id, 18, 18);
    const start = live(s);
    assert.equal(start.split(' ').length, patternCells(id).length);
    const [dx, dy] = pattern.move ?? [0, 0];
    for (let g = 1; g <= pattern.period; g++) {
      generations(s, 1);
      if (g < pattern.period) assert.notEqual(live(s), start, `${id} is not back after ${g}`);
    }
    assert.equal(live(s), shifted(id, 18 + dx, 18 + dy), `${id} after ${pattern.period} generations`);
    if (pattern.kind === 'still') {
      assert.equal(pattern.period, 1);
      generations(s, 25);
      assert.equal(live(s), start, `${id} never changes`);
    }
  }
  assert.equal(patternCells('pulsar').length, 48);
  assert.deepEqual(patternSize('pulsar'), [13, 13]);
  assert.deepEqual(patternSize('gun'), [36, 9]);
});

test('the glider gun fires a glider every 30 generations', () => {
  const s = sim({ rule: 'life', wrap: false, start: 'gun' });
  assert.equal(s.population(), 36);
  const gunOnly = (grid) => live(grid).split(' ').filter((cell) => { const [x, y] = cell.split(',').map(Number); return x <= 37 && y <= 10; }).join(' ');
  const start = gunOnly(s);
  generations(s, 30);
  assert.equal(s.population(), 36 + 5);
  generations(s, 30);
  assert.equal(s.population(), 36 + 10);
  generations(s, 30);
  assert.equal(s.population(), 36 + 15);
  assert.equal(gunOnly(s).split(' ').filter((cell) => start.split(' ').includes(cell)).length, 36, 'the gun itself is back as it began');
  // the long run on this grid: the gliders break up on the wall and the gun is never hit by the wreckage
  const long = sim({ rule: 'life', wrap: false, start: 'gun' });
  const populations = [];
  for (let g = 30; g <= 3000; g += 30) {
    generations(long, 30);
    populations.push(long.population());
    assert.equal(gunOnly(long), start, `the gun is intact at generation ${g}; populations so far ${populations.join(' ')}`);
  }
  assert.ok(Math.max(...populations) < 120, `the grid never fills: ${Math.max(...populations)}`);
  const far = live(s).split(' ').map((cell) => cell.split(',').map(Number)).filter(([x, y]) => x > 30 && y > 20);
  assert.ok(far.length >= 5, 'gliders head for the lower right');
});

// ---------- starting layouts and presets

test('the default Life start has a blinker and a glider that never meet on wrapped edges', () => {
  const s = sim({ rule: 'life', wrap: true, start: 'classic' });
  assert.deepEqual(LAYOUTS.classic, [['glider', 4, 14], ['blinker', 30, 17]]);
  assert.equal(s.population(), 8);
  const start = live(s);
  const blinker = (grid) => live(grid).split(' ').filter((cell) => { const [x, y] = cell.split(',').map(Number); return x >= 29 && x <= 33 && y >= 15 && y <= 19; }).join(' ');
  assert.equal(blinker(s), '30,17 31,17 32,17');
  generations(s, 1);
  assert.equal(blinker(s), '31,16 31,17 31,18');
  let first = 0;
  for (let g = 2; g <= 192 && !first; g++) {
    generations(s, 1);
    assert.equal(s.population(), 8, 'neither pattern is ever disturbed');
    if (live(s) === start) first = g;
  }
  assert.equal(first, 192, 'the glider is back where it began after 48 × 4 generations');
  // dead edges: the glider reaches the bottom wall and stops, the blinker carries on
  const d = sim({ rule: 'life', wrap: false, start: 'classic' });
  generations(d, 300);
  const after = live(d);
  generations(d, 2);
  assert.equal(live(d), after, 'only the blinker is still changing');
  assert.equal(blinker(d), '30,17 31,17 32,17');
  assert.ok(d.population() === 3 + 4, `the glider left a block: ${live(d)}`);
});

test('stable pattern presets: still lifes never change, the oscillators repeat every 30 generations', () => {
  const still = sim({ rule: 'life', wrap: false, start: 'still' });
  const before = live(still);
  assert.equal(LAYOUTS.still.length, 11);
  assert.equal(still.population(), LAYOUTS.still.reduce((sum, [id]) => sum + patternCells(id).length, 0), 'no two patterns overlap');
  for (let g = 0; g < 60; g++) { generations(still, 1); assert.equal(live(still), before); }
  for (const wrap of [true, false]) {
    const o = sim({ rule: 'life', wrap, start: 'oscillators' });
    const start = live(o);
    assert.equal(o.population(), LAYOUTS.oscillators.reduce((sum, [id]) => sum + patternCells(id).length, 0));
    for (let g = 1; g < 30; g++) { generations(o, 1); assert.notEqual(live(o), start, `not back after ${g}`); }
    generations(o, 1);
    assert.equal(live(o), start, 'back after 30 = lcm(2, 3, 15)');
  }
  // every preset names settings the lab has, and the presets cover both stable kinds
  const starts = automataLab.presets.map((p) => p.params.start);
  assert.ok(starts.includes('still') && starts.includes('oscillators') && starts.includes('gun'));
});

test('the random start comes from the seed; Random gives a new pattern each press', () => {
  const a = sim({ rule: 'life', start: 'random' });
  assert.deepEqual(a.snapshot(), sim({ rule: 'life', start: 'random' }).snapshot());
  assert.notEqual(live(a), live(sim({ rule: 'life', start: 'random' }, '31')));
  const share = a.population() / (LIFE_SIZE * LIFE_SIZE);
  assert.ok(share > 0.25 && share < 0.35, `about three in ten: ${share}`);
  generations(a, 1000);
  assert.ok(a.population() < 0.4 * share * LIFE_SIZE * LIFE_SIZE, `the soup thins out: ${a.population()}`);
  const row = sim({ rule: 'rule110', start: 'random', wrap: true });
  assert.ok(row.population() > 30 && row.population() < 67);
  assert.equal(row.filled, 1);
  const b = sim({ rule: 'life' });
  b.randomise();
  const first = live(b);
  b.randomise();
  assert.notEqual(live(b), first);
  assert.equal(b.generation, 0);
});

// ---------- editing

test('editing: cells can be switched, set, cleared and patterns placed', () => {
  const s = life();
  assert.equal(s.population(), 0);
  assert.equal(s.toggle(3, 4), 1);
  assert.equal(s.get(3, 4), 1);
  assert.equal(s.toggle(3, 4), 0);
  assert.equal(s.set(5, 6, 1), true);
  assert.equal(s.population(), 1);
  for (const [x, y] of [[-1, 0], [0, -1], [LIFE_SIZE, 0], [0, LIFE_SIZE], [1.5, 2], [NaN, 0]]) {
    assert.equal(s.set(x, y, 1), false);
    assert.equal(s.toggle(x, y), 0);
    assert.equal(s.get(x, y), 0);
  }
  assert.equal(s.population(), 1);
  assert.equal(s.place('nonsense', 1, 1), false);
  // a pattern placed across the edge is cut off by dead edges and carried round by wrapped ones
  const cut = life({ wrap: false });
  cut.place('block', LIFE_SIZE - 1, LIFE_SIZE - 1);
  assert.equal(live(cut), `${LIFE_SIZE - 1},${LIFE_SIZE - 1}`);
  const round = life({ wrap: true });
  round.place('block', LIFE_SIZE - 1, LIFE_SIZE - 1);
  assert.equal(round.population(), 4);
  assert.ok(round.get(0, 0) && round.get(LIFE_SIZE - 1, 0) && round.get(0, LIFE_SIZE - 1));
  generations(round, 5);
  assert.equal(round.population(), 4, 'and it is a still life there');
  // one-row rules: edits go into the newest row, whichever row was tapped, and patterns do not apply
  const r = sim({ rule: 'rule30' });
  generations(r, 5);
  const before = r.rowText();
  assert.equal(r.toggle(2, 0), 1);
  assert.equal(r.toggle(2, 40), 0);
  assert.equal(r.rowText(), before);
  r.set(0, 77, 1);
  assert.equal(r.rowText()[0], 'O');
  assert.equal(r.rowText(0).replaceAll('.', '').length, 1, 'history is not rewritten');
  assert.equal(r.place('glider', 3, 3), false);
  r.clear();
  assert.equal(r.population(), 0);
  assert.equal(r.filled, 1);
  assert.equal(r.generation, 0);
  generations(r, 3);
  assert.equal(r.population(), 0, 'an empty row stays empty under Rule 30');
});

// ---------- the simulation the frame drives

test('speed is generations per second, and one Step is exactly one generation', () => {
  assert.equal(ticksPerGeneration(4), 30);
  assert.equal(ticksPerGeneration(8), 15);
  assert.equal(ticksPerGeneration(12), 10);
  assert.equal(ticksPerGeneration(30), 4);
  assert.equal(ticksPerGeneration(1), 120);
  for (const speed of [1, 4, 7, 8, 12, 13, 30]) {
    const p = params({ rule: 'life', wrap: true, speed });
    const s = createAutomata({ seed: '1', params: p });
    const stepTicks = Math.max(1, Math.round(automataLab.stepSeconds(p) / DT)); // what the frame's Step button runs
    assert.equal(stepTicks, ticksPerGeneration(speed));
    for (let press = 1; press <= 5; press++) {
      for (let n = 0; n < stepTicks; n++) s.step(DT);
      assert.equal(s.generation, press, `speed ${speed}, press ${press}`);
    }
    // Step from part way through a generation still adds exactly one
    for (let n = 0; n < Math.floor(stepTicks / 2); n++) s.step(DT);
    const g = s.generation;
    for (let n = 0; n < stepTicks; n++) s.step(DT);
    assert.equal(s.generation, g + 1);
  }
  // playing for one second at the challenge's speeds gives that many generations
  for (const speed of [4, 8, 12]) {
    const s = sim({ rule: 'rule30', speed });
    let events = 0;
    for (let n = 0; n < 120; n++) if (s.step(DT)) events++;
    assert.equal(s.generation, speed);
    assert.equal(events, speed);
    assert.ok(Math.abs(s.time - 1) < 1e-9);
  }
  // changing speed or the edges does not restart; changing the rule or the start does
  const s = sim({ rule: 'life', wrap: true, speed: 8 });
  for (let n = 0; n < 60; n++) s.step(DT);
  assert.equal(s.generation, 4);
  s.setParams(params({ rule: 'life', wrap: false, speed: 30 }));
  assert.equal(s.generation, 4);
  assert.equal(s.wrap, false);
  s.setParams(params({ rule: 'rule110', wrap: false, speed: 30 }));
  assert.equal(s.generation, 0);
  assert.equal(s.width, ROW_WIDTH);
  s.setParams(params({ rule: 'life', start: 'still' }));
  assert.equal(s.width, LIFE_SIZE);
  assert.equal(s.population(), LAYOUTS.still.reduce((sum, [id]) => sum + patternCells(id).length, 0));
});

test('a snapshot restores every rule exactly, edits included, and damaged ones are refused', () => {
  for (const over of [{ rule: 'rule30' }, { rule: 'rule110', wrap: true, start: 'random' }, { rule: 'life', wrap: true }, { rule: 'life', start: 'gun' }]) {
    const a = sim({ speed: 30, ...over });
    for (let n = 0; n < 470; n++) a.step(DT); // 117 generations: the one-row history has scrolled
    a.toggle(7, 9);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    assert.ok(JSON.stringify(saved).length < 14000, `snapshot is ${JSON.stringify(saved).length} characters`);
    const b = sim({ speed: 30, ...over });
    assert.equal(b.restore(saved), true);
    assert.equal(b.generation, a.generation);
    assert.equal(b.time, a.time);
    assert.deepEqual(b.snapshot(), a.snapshot());
    for (const s of [a, b]) for (let n = 0; n < 333; n++) s.step(DT);
    assert.deepEqual(b.snapshot(), a.snapshot());
    assert.equal(b.restore({ ...saved, rule: over.rule === 'life' ? 'rule30' : 'life' }), false, 'a snapshot of another rule is refused');
  }
  const fresh = sim({ rule: 'life' });
  const good = fresh.snapshot();
  const untouched = JSON.stringify(good);
  const twos = Buffer.from(new Uint8Array(LIFE_SIZE * LIFE_SIZE).fill(2)).toString('base64');
  for (const bad of [
    null, 3, 'x', [], {}, { ...good, kind: 'other' }, { ...good, width: 10 }, { ...good, cells: 'AAAA' }, { ...good, cells: '%%' }, { ...good, cells: twos },
    { ...good, generation: -1 }, { ...good, generation: 1.5 }, { ...good, phase: 'x' }, { ...good, t: null }, { ...good, t: -2 },
  ]) {
    assert.equal(fresh.restore(bad), false, JSON.stringify(bad)?.slice(0, 50));
    assert.equal(JSON.stringify(fresh.snapshot()), untouched);
  }
  const row = sim({ rule: 'rule30' });
  assert.equal(row.restore({ ...row.snapshot(), filled: 0 }), false);
  assert.equal(row.restore({ ...row.snapshot(), filled: ROW_HISTORY + 1 }), false);
});

test('music: each generation is a beat, the fullest strips pick the notes, population sets loudness', () => {
  const s = sim({ rule: 'rule30', speed: 8 });
  const beats = [];
  for (let n = 1; n <= 60; n++) {
    const event = s.step(DT);
    if (event) beats.push([n, event]);
    else assert.equal(automataMusic.notes(event), null);
  }
  assert.deepEqual(beats.map(([n]) => n), [15, 30, 45, 60]);
  assert.deepEqual(beats.map(([, e]) => e.generation), [1, 2, 3, 4]);
  assert.deepEqual(beats.map(([, e]) => e.population), [3, 3, 6, 4], 'rows 111, 11001, 1101111, 110010001');
  for (const [, e] of beats) assert.equal(e.bands.reduce((a, b) => a + b, 0), e.population);
  assert.equal(beats[0][1].bands.length, MUSIC_BANDS);
  // strips are counted from the left; the three fullest sound, ties to the left
  const notes = automataMusic.notes({ population: 12, cells: 97, capacity: 12, bands: [0, 5, 0, 1, 0, 5, 1, 0] });
  assert.deepEqual(notes.map((n) => n.degree), [1, 5, 3]);
  assert.ok(notes[0].pan < 0 && notes[1].pan > 0, 'left strips sound on the left');
  assert.ok(notes[0].timbre > notes[2].timbre, 'a fuller strip is brighter');
  const loud = automataMusic.notes({ population: 40, cells: 97, capacity: 12, bands: [5, 5, 5, 5, 5, 5, 5, 5] });
  assert.ok(loud[0].gain > notes[0].gain, 'more live cells is louder');
  assert.equal(loud.length, 3);
  assert.equal(automataMusic.notes({ population: 0, cells: 97, capacity: 12, bands: [0, 0, 0, 0, 0, 0, 0, 0] }), null, 'an empty generation is a rest');
  // Life: strips are groups of columns
  const g = life();
  g.place('block', 0, 10);
  g.place('blinker', 43, 3);
  assert.deepEqual(g.bands(), [4, 0, 0, 0, 0, 0, 0, 3]);
});

test('the explorer’s challenge runs on the lab as described', () => {
  const steps = automataExplore.challenge.steps;
  let settings = {};
  const s = sim(steps[0].set);
  const apply = (i) => { settings = { ...settings, ...steps[i].set }; s.setParams(params(settings)); };
  apply(0);
  assert.equal(s.rule, 'rule30');
  assert.equal(s.population(), 1, 'Rule 30 from a single live cell');
  apply(1);
  assert.equal(s.rule, 'rule110');
  assert.equal(s.generation, 0);
  assert.equal(s.population(), 1);
  apply(2);
  assert.equal(s.rule, 'life');
  assert.equal(s.wrap, true);
  assert.equal(s.population(), 8, 'a blinker and a glider');
  apply(3);
  assert.equal(s.generation, 0, 'a change of speed keeps the grid');
  generations(s, 192);
  assert.equal(s.population(), 8, 'the glider is still travelling');
  apply(4);
  assert.equal(s.wrap, false);
  generations(s, 300);
  assert.equal(s.population(), 7, 'with dead edges it has broken up at the wall and left four still cells');
  // readouts say which edges are in force
  assert.equal(automataLab.readout(s, params(settings)).edges, 'dead');
  assert.equal(automataLab.readout(sim({ wrap: true }), params({ wrap: true })).edges, 'wrapped');
  for (const p of [params(), params({ rule: 'life' }), params({ wrap: true }), params({ rule: 'life', wrap: true })]) {
    assert.match(automataLab.params.find((spec) => spec.id === 'wrap').hint(p), p.wrap ? /wrapped: the left/ : /not wrapped: .* dead/);
  }
});
