// The Gray–Scott lab's mathematics: single steps worked out by hand, the wrapped five-point
// Laplacian, the time step and its stability limit, clamping, painting, exact restore, the
// named patterns behind every preset, the explorer's challenge and the music mapping.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGrayScott, stepGrid, laplacianAt, patches, mean,
  SIZE, CELLS, TIME_STEP, MAX_DIFFUSION, COLUMN_BANDS, ROW_BANDS, BEAT_TICKS,
} from '../site/js/labs/gray-scott/model.js';
import { grayScottLab, grayScottMusic } from '../site/js/labs/gray-scott/lab.js';
import { grayScottExplore } from '../site/js/explore/gray-scott.js';
import { normalizeParams } from '../site/js/core/session.js';
import { stream } from '../site/js/core/rng.js';

const DT = 1 / 120;
const params = (over = {}) => normalizeParams(grayScottLab.params, over);
const sim = (over = {}, seed = '1729') => createGrayScott({ seed, params: params(over) });
const largest = (field) => field.reduce((top, x) => (x > top ? x : top), 0);
const near = (a, b, tolerance = 1e-12) => Math.abs(a - b) <= tolerance;
/** Gaps in the V field: patches of cells holding less than 0.1. */
const gaps = (s) => patches(Float32Array.from(s.v, (x) => 1 - x), SIZE, 0.9).count;

function uniform(size, u0, v0) {
  const n = size * size;
  return { u: new Float64Array(n).fill(u0), v: new Float64Array(n).fill(v0), u2: new Float64Array(n), v2: new Float64Array(n) };
}

test('one step for one cell matches the worked example: (0.5, 0.25) becomes (0.48875, 0.25625)', () => {
  assert.equal(TIME_STEP, 1);
  const g = uniform(4, 0.5, 0.25);
  stepGrid(g.u, g.v, g.u2, g.v2, 4, 0.04, 0.06, 0.16, 0.08);
  for (let i = 0; i < 16; i++) {
    // reaction 0.5 · 0.25² = 0.03125; feed 0.04 · 0.5 = 0.02; drain 0.10 · 0.25 = 0.025; time step 1
    assert.ok(near(g.u2[i], 0.5 - 0.03125 + 0.02), `u ${g.u2[i]}`);
    assert.ok(near(g.v2[i], 0.25 + 0.03125 - 0.025), `v ${g.v2[i]}`);
  }
  // the lab's own 32-bit grid agrees to the precision it stores
  const s = sim({ feed: 0.04, kill: 0.06 });
  s.clear();
  s.u.fill(0.5);
  s.v.fill(0.25);
  s.advance(1);
  assert.ok(s.u.every((x) => near(x, 0.48875, 1e-6)) && s.v.every((x) => near(x, 0.25625, 1e-6)));
  assert.equal(s.steps, 1);
});

test('the blank state u = 1, v = 0 never changes, whatever the settings', () => {
  for (const over of [{}, { feed: 0.1, kill: 0.075 }, { feed: 0, kill: 0.03 }, { diffusionU: 0.25, diffusionV: 0.25 }, { diffusionU: 0.01, diffusionV: 0.01 }]) {
    const s = sim(over);
    s.clear();
    s.advance(300);
    assert.ok(s.u.every((x) => x === 1) && s.v.every((x) => x === 0), JSON.stringify(over));
  }
});

test('spreading uses the five-point Laplacian with a time step of 1, and the edges wrap', () => {
  // One cell of food in the corner of an empty 8 by 8 grid, no reaction and no feed.
  const size = 8;
  const g = uniform(size, 0, 0);
  g.u[0] = 1;
  assert.equal(laplacianAt(g.u, size, 0, 0), -4);
  assert.equal(laplacianAt(g.u, size, 7, 0), 1, 'the cell on the far right is a neighbour of the corner');
  assert.equal(laplacianAt(g.u, size, 0, 7), 1, 'and so is the cell at the bottom');
  assert.equal(laplacianAt(g.u, size, 1, 1), 0, 'diagonal cells are not neighbours');
  stepGrid(g.u, g.v, g.u2, g.v2, size, 0, 0, 0.16, 0.08);
  const at = (x, y) => g.u2[y * size + x];
  assert.ok(near(at(0, 0), 1 - 4 * 0.16));
  for (const [x, y] of [[1, 0], [7, 0], [0, 1], [0, 7]]) assert.ok(near(at(x, y), 0.16), `neighbour ${x},${y}`);
  assert.equal(g.u2.filter((x) => x !== 0).length, 5, 'nothing else changed');
  // with wrapped edges nothing leaves the grid: the total is conserved
  const rand = stream('diffusion', 'test');
  const h = uniform(size, 0, 0);
  for (let i = 0; i < h.u.length; i++) h.u[i] = rand();
  const total = h.u.reduce((a, b) => a + b, 0);
  for (let n = 0; n < 60; n++) {
    stepGrid(h.u, h.v, h.u2, h.v2, size, 0, 0, 0.2, 0.1);
    h.u.set(h.u2);
  }
  assert.ok(near(h.u.reduce((a, b) => a + b, 0), total, 1e-9));
  assert.ok(largest(h.u) - Math.min(...h.u) < 0.05, 'and the field has flattened');
});

test('the stability limit: a checkerboard is multiplied by 1 − 8D each step, so D may not pass 0.25', () => {
  assert.equal(MAX_DIFFUSION, 0.25);
  const size = 8;
  const amplitude = (D, steps) => {
    const g = uniform(size, 0.5, 0);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) g.u[y * size + x] += (x + y) % 2 === 0 ? 0.01 : -0.01;
    for (let n = 0; n < steps; n++) {
      stepGrid(g.u, g.v, g.u2, g.v2, size, 0, 0, D, D);
      g.u.set(g.u2);
    }
    return g.u[0] - 0.5;
  };
  assert.ok(near(amplitude(0.16, 1), 0.01 * -0.28), 'the explorer quotes −0.28 at D = 0.16');
  assert.ok(near(amplitude(0.25, 1), -0.01) && near(amplitude(0.25, 7), -0.01), 'at the limit it flips for ever without growing');
  assert.ok(Math.abs(amplitude(0.2, 20)) < 1e-6, 'below the limit it dies out');
  assert.ok(near(amplitude(0.26, 1), 0.01 * -1.08) && Math.abs(amplitude(0.26, 20)) > 0.04, 'above the limit it grows');
  // the lab's sliders stop at the limit
  for (const id of ['diffusionU', 'diffusionV']) assert.equal(grayScottLab.params.find((p) => p.id === id).max, MAX_DIFFUSION);
  assert.equal(sim({ diffusionU: 9 }).snapshot().size, SIZE);
});

test('amounts are clamped to 0…1 and anything that is not a number becomes 0', () => {
  const g = uniform(4, 0.5, 0.25);
  g.u[0] = NaN; g.u[1] = Infinity; g.u[2] = 5; g.u[3] = -3; g.v[5] = NaN; g.v[6] = -Infinity; g.v[7] = 40;
  for (let n = 0; n < 5; n++) {
    stepGrid(g.u, g.v, g.u2, g.v2, 4, 0.04, 0.06, 0.25, 0.25);
    g.u.set(g.u2);
    g.v.set(g.v2);
    for (const field of [g.u, g.v]) assert.ok(field.every((x) => x >= 0 && x <= 1), `step ${n}`);
  }
  // at the limit of both sliders the reaction tips the scheme over; the clamp contains it
  for (const over of [{ diffusionU: 0.25, diffusionV: 0.25, feed: 0.1, kill: 0.075 }, { diffusionU: 0.25, diffusionV: 0.01 }, { diffusionU: 0.01, diffusionV: 0.25, feed: 0, kill: 0.03 }]) {
    const s = sim({ ...over, speed: 16 });
    for (let n = 0; n < 150; n++) s.step(DT);
    assert.ok(s.u.every((x) => x >= 0 && x <= 1) && s.v.every((x) => x >= 0 && x <= 1), JSON.stringify(over));
    const r = grayScottLab.readout(s, params(over));
    assert.ok(!/NaN|Infinity/.test(JSON.stringify(r)), JSON.stringify(r));
  }
});

test('the starting dabs come from the seed, and choosing another start begins again', () => {
  const a = sim();
  const b = sim();
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.notDeepEqual(a.snapshot().v, sim({}, '31').snapshot().v);
  assert.equal(a.patches().count, 14, 'a scatter of 14 separate dabs with this seed');
  assert.equal(sim({ start: 'centre' }).patches().count, 1);
  assert.equal(sim({ start: 'few' }).patches().count, 4);
  assert.ok(sim({ start: 'crowd' }).patches().cover > 0.15);
  // a dab holds u near 0.5 and v near 0.25; everywhere else is blank
  const centre = sim({ start: 'centre' });
  const middle = (SIZE / 2) * SIZE + SIZE / 2;
  assert.ok(Math.abs(centre.u[middle] - 0.5) <= 0.021 && Math.abs(centre.v[middle] - 0.25) <= 0.021);
  assert.equal(centre.u[0], 1);
  assert.equal(centre.v[0], 0);
  a.advance(500);
  assert.equal(a.steps, 500);
  a.setParams(params({ start: 'few' }));
  assert.equal(a.steps, 0);
  assert.equal(a.patches().count, 4);
  a.setParams(params({ start: 'few', feed: 0.05 }));
  a.advance(10);
  assert.equal(a.steps, 10, 'changing a rate does not restart');
  a.reset();
  assert.deepEqual(a.snapshot(), sim({ start: 'few', feed: 0.05 }).snapshot());
});

test('painting adds V with a soft brush, never removes any, and wraps round the edges', () => {
  const s = sim();
  s.clear();
  s.paint(64.4, 20.7);
  assert.ok(near(s.v[20 * SIZE + 64], 0.5, 1e-7), 'the centre of the brush is 0.5');
  assert.ok(s.v[20 * SIZE + 66] > 0 && s.v[20 * SIZE + 66] < 0.5, 'and it falls away');
  assert.equal(s.v[20 * SIZE + 68], 0, 'to nothing 3.5 cells out');
  assert.ok(s.u.every((x) => x === 1), 'food is untouched');
  const before = Float32Array.from(s.v);
  s.paint(65, 21, 3.5, 0.2);
  assert.ok(s.v.every((x, i) => x >= before[i]), 'a fainter stroke over a stronger one lowers nothing');
  s.paint(0.2, 0.2);
  assert.ok(s.v[(SIZE - 1) * SIZE + SIZE - 1] > 0 && s.v[SIZE - 2] > 0 && s.v[0] === 0.5);
  for (const bad of [[NaN, 3], [3, Infinity]]) assert.doesNotThrow(() => s.paint(...bad));
  // the buttons
  s.clear();
  assert.equal(s.patches().count, 0);
  s.dropCentre();
  assert.equal(s.patches().count, 1);
  s.scatter();
  const once = s.patches().cover;
  s.scatter();
  assert.ok(once > 0.02 && s.patches().cover > once, 'each press of Scatter lands somewhere new');
});

test('a faint trace of V fades and a strong dab takes hold (the lesson’s buttons)', () => {
  const p = params();
  const faint = sim();
  faint.clear();
  faint.paint(SIZE / 2, SIZE / 2, 6, 0.6 * (p.feed + p.kill));
  let last = largest(faint.v);
  assert.ok(last < p.feed + p.kill, 'u·v starts below F + k');
  for (let n = 0; n < 40; n++) {
    faint.advance(10);
    const now = largest(faint.v);
    assert.ok(now < last, 'the peak only falls');
    last = now;
  }
  faint.advance(600);
  assert.ok(largest(faint.v) < 1e-4);
  const strong = sim();
  strong.clear();
  strong.paint(SIZE / 2, SIZE / 2, 3.5, 0.5);
  strong.advance(3000);
  assert.ok(strong.patches().count >= 1 && largest(strong.v) > 0.3, 'the dab has become a lasting spot');
});

test('painting on the presets: a stroke breaks into dividing spots, a tap makes one more soliton', () => {
  const line = sim();
  line.clear();
  for (let x = 30; x <= 70; x += 1.5) line.paint(x, 40 + (x - 30) * 0.3);
  assert.equal(line.patches().count, 1, 'one stroke');
  line.advance(1500);
  const early = line.patches().count;
  line.advance(3000);
  assert.ok(early >= 2 && line.patches().count > early, `the stroke broke into ${early} spots, then ${line.patches().count}`);

  const solitons = sim(grayScottLab.presets.find((p) => p.label === 'Solitons').params);
  solitons.advance(3000);
  const before = solitons.patches();
  // find a blank place well away from every spot
  let spot = null;
  for (let y = 8; y < SIZE && !spot; y += 8) {
    for (let x = 8; x < SIZE && !spot; x += 8) {
      let clear = true;
      for (let dy = -12; dy <= 12 && clear; dy++) for (let dx = -12; dx <= 12 && clear; dx++) if (solitons.v[((y + dy + SIZE) % SIZE) * SIZE + ((x + dx + SIZE) % SIZE)] > 0.01) clear = false;
      if (clear) spot = [x, y];
    }
  }
  assert.ok(spot, 'there is room to paint');
  solitons.paint(spot[0], spot[1]);
  solitons.advance(3000);
  const after = solitons.patches();
  assert.equal(after.count, before.count + 1, 'one more spot');
  assert.ok(after.largest < 0.004 && Math.abs(after.cover / after.count - before.cover / before.count) < 0.0004, 'the same size as the others');
});

test('a snapshot is small, restores bit for bit, and damaged ones are refused', () => {
  const a = sim();
  for (let n = 0; n < 100; n++) a.step(DT);
  a.paint(30.5, 90.25);
  a.scatter();
  const saved = JSON.parse(JSON.stringify(a.snapshot()));
  assert.ok(JSON.stringify(saved).length < 200000, `snapshot is ${JSON.stringify(saved).length} characters`);
  const b = sim();
  assert.equal(b.restore(saved), true);
  assert.equal(b.time, a.time);
  assert.equal(b.steps, a.steps);
  for (const s of [a, b]) { s.scatter(); for (let n = 0; n < 200; n++) s.step(DT); }
  assert.deepEqual(b.snapshot(), a.snapshot());
  assert.ok(a.v.every((x, i) => Object.is(x, b.v[i])));

  const good = a.snapshot();
  const encode = (values) => Buffer.from(new Uint8Array(Float32Array.from(values).buffer)).toString('base64');
  const fresh = sim();
  const untouched = JSON.stringify(fresh.snapshot());
  for (const bad of [
    null, 7, 'x', [], {}, { ...good, kind: 'other' }, { ...good, size: 64 }, { ...good, u: 'AAAA' }, { ...good, v: '***' },
    { ...good, u: encode(new Array(CELLS).fill(NaN)) }, { ...good, v: encode(new Array(CELLS).fill(2)) }, { ...good, v: encode(new Array(CELLS).fill(-0.5)) },
    { ...good, t: 'soon' }, { ...good, t: -1 }, { ...good, ticks: 1.5 }, { ...good, steps: null },
  ]) {
    assert.equal(fresh.restore(bad), false, JSON.stringify(bad)?.slice(0, 60));
    assert.equal(JSON.stringify(fresh.snapshot()), untouched, 'a refused snapshot changes nothing');
  }
});

// ---------- the named patterns

const PATTERNS = {
  Mitosis(s) {
    const p = s.patches();
    assert.ok(p.count >= 80 && p.count <= 115, `spots: ${p.count}`);
    assert.ok(p.largest < 0.008, `every patch is one small spot: ${p.largest}`);
    assert.ok(p.cover > 0.28 && p.cover < 0.37, `cover ${p.cover}`);
  },
  Coral(s) {
    const p = s.patches();
    assert.ok(p.count <= 2 && p.largest > 0.55, `one connected growth: ${p.count}, ${p.largest}`);
    assert.ok(p.cover > 0.6 && p.cover < 0.75, `cover ${p.cover}`);
    assert.ok(gaps(s) >= 10, `channels between the fingers: ${gaps(s)}`);
  },
  Maze(s) {
    const p = s.patches();
    assert.ok(p.count <= 6 && p.largest > 0.35, `joined lines: ${p.count}, ${p.largest}`);
    assert.ok(p.cover > 0.58 && p.cover < 0.7, `cover ${p.cover}`);
  },
  Worms(s) {
    const p = s.patches();
    assert.ok(p.count >= 30 && p.count <= 60, `worms: ${p.count}`);
    assert.ok(p.cover > 0.42 && p.cover < 0.55, `cover ${p.cover}`);
    assert.ok(p.cover / p.count > 0.008 && p.largest < 0.04, 'each worm is several spots long, and none has joined into a maze');
  },
  Holes(s) {
    const p = s.patches();
    assert.ok(p.count === 1 && p.cover > 0.85 && p.cover < 0.95, `V almost everywhere: ${p.cover}`);
    assert.ok(gaps(s) >= 60, `holes: ${gaps(s)}`);
  },
  Solitons(s) {
    const p = s.patches();
    assert.ok(p.count >= 8 && p.count <= 14, `spots: ${p.count}`);
    assert.ok(p.largest < 0.004 && p.cover > 0.02 && p.cover < 0.05, `small separate spots: ${p.largest}, ${p.cover}`);
  },
  'Restless spots'(s) {
    const p = s.patches();
    assert.ok(p.count >= 60 && p.count <= 125 && p.largest < 0.03, `spots: ${p.count}, ${p.largest}`);
  },
  Chaos(s) {
    const p = s.patches();
    assert.ok(p.cover > 0.85 && p.count <= 2, `V nearly everywhere: ${p.cover}`);
  },
};

/** How much the mean of V wanders over the next `steps` Euler steps. */
function wander(s, steps) {
  let low = Infinity;
  let high = -Infinity;
  for (let done = 0; done < steps; done += 250) {
    s.advance(250);
    const m = s.meanV();
    low = Math.min(low, m);
    high = Math.max(high, m);
  }
  return high - low;
}

test('every preset names a pattern in this list', () => {
  assert.deepEqual(grayScottLab.presets.map((p) => p.label), Object.keys(PATTERNS));
  for (const preset of grayScottLab.presets) {
    assert.equal(preset.params.diffusionU, 0.16);
    assert.equal(preset.params.diffusionV, 0.08);
  }
});

for (const preset of grayScottLab.presets) {
  test(`preset ${preset.label}: the named pattern forms and persists`, () => {
    const s = sim(preset.params, preset.seed ?? grayScottLab.defaultSeed);
    s.advance(8000);
    PATTERNS[preset.label](s);
    const then = s.patches();
    const moved = wander(s, 4000);
    PATTERNS[preset.label](s);
    const now = s.patches();
    if (['Mitosis', 'Worms', 'Solitons', 'Coral', 'Maze', 'Holes'].includes(preset.label)) {
      assert.ok(moved < 0.008, `the amount of V has settled: it moved by ${moved}`);
      assert.ok(Math.abs(now.count - then.count) <= (preset.label === 'Mitosis' ? 4 : 2), `patches ${then.count} then ${now.count}`);
    } else {
      assert.ok(moved > 0.01, `the picture keeps changing: mean V moved by ${moved}`);
    }
    if (preset.label === 'Solitons') assert.equal(now.count, then.count, 'solitons neither split nor die');
    // a different seed moves the dabs but gives the same kind of picture
    const other = sim(preset.params, '31');
    other.advance(8000);
    PATTERNS[preset.label](other);
  });
}

test('mitosis: spots multiply by dividing', () => {
  const s = sim();
  const counts = [s.patches().count];
  for (let n = 0; n < 4; n++) { s.advance(1000); counts.push(s.patches().count); }
  assert.equal(counts[0], 14);
  for (let n = 2; n < counts.length; n++) assert.ok(counts[n] > counts[n - 1], counts.join(' → '));
  assert.ok(counts[4] >= 4 * counts[0], counts.join(' → '));
  assert.ok(s.patches().largest < 0.008, 'and they stay separate spots');
});

test('the explorer’s challenge does what it says, step by step', () => {
  const steps = grayScottExplore.challenge.steps;
  assert.equal(steps.length, 4);
  let settings = {};
  const s = sim(steps[0].set);
  const apply = (index) => { settings = { ...settings, ...steps[index].set }; s.setParams(params(settings)); };
  apply(0);
  const before = s.patches().count;
  s.advance(3000);
  assert.ok(s.patches().count > 2 * before, 'spots split');
  apply(1);
  assert.equal(s.patches().count, 4, 'the maze starts again from four dabs');
  s.advance(4000);
  PATTERNS.Maze(s);
  apply(2);
  assert.equal(s.patches().count, 1, 'the coral starts again from one dab');
  s.advance(5000);
  assert.ok(s.patches().count === 1 && s.patches().cover > 0.3, 'one growth spreading outward');
  apply(3);
  assert.ok(s.patches().cover > 0.3, 'the last step keeps the picture');
  s.advance(1500);
  assert.ok(largest(s.v) < 1e-6, `faded to blank: ${largest(s.v)}`);
  // the last step fades from other pictures too, and from its own fresh start
  for (const preset of grayScottLab.presets.slice(0, 5)) {
    const grown = sim(preset.params);
    grown.advance(3000);
    grown.setParams(params({ ...preset.params, ...steps[3].set }));
    grown.advance(1500);
    assert.ok(largest(grown.v) < 1e-6, `${preset.label} fades`);
  }
  const direct = sim(settings);
  direct.advance(1500);
  assert.ok(largest(direct.v) < 1e-6, 'a fresh dab fades as well');
});

// ---------- the frame's view of the lab

test('Play runs `speed` steps per tick and Step runs one stride of the playhead', () => {
  const s = sim({ speed: 5 });
  s.step(DT);
  assert.equal(s.steps, 5);
  s.setParams(params({ speed: 16 }));
  s.step(DT);
  assert.equal(s.steps, 21);
  assert.ok(near(s.time, 2 * DT));
  assert.equal(Math.round(grayScottLab.stepSeconds / DT), BEAT_TICKS);
  const text = grayScottLab.readout(s, params());
  assert.equal(text.steps, '21');
  assert.match(text.cover, /^\d+\.\d%$/);
  assert.equal(text.patches, String(s.patches().count));
});

test('music: the playhead reads one stride every quarter second, blocks of V become notes', () => {
  const s = sim();
  const events = [];
  for (let n = 1; n <= BEAT_TICKS * (COLUMN_BANDS + 2); n++) {
    const event = s.step(DT);
    if (event) events.push([n, event]);
    else assert.equal(grayScottMusic.notes(event, s, params()), null);
  }
  assert.deepEqual(events.map(([n]) => n), Array.from({ length: COLUMN_BANDS + 2 }, (_, i) => (i + 1) * BEAT_TICKS));
  assert.deepEqual(events.map(([, e]) => e.band), [...Array(COLUMN_BANDS).keys(), 0, 1], 'left to right, then round again');
  // a block's level is the mean of V over its 8 by 16 cells
  const quiet = sim();
  quiet.clear();
  assert.deepEqual(quiet.bandLevels(3), new Array(ROW_BANDS).fill(0));
  assert.equal(grayScottMusic.notes({ band: 3, levels: quiet.bandLevels(3) }, quiet, params()), null, 'a blank stride is a rest');
  const width = SIZE / COLUMN_BANDS;
  const height = SIZE / ROW_BANDS;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) quiet.v[y * SIZE + 3 * width + x] = 0.25;
  for (let y = 5 * height; y < 5.5 * height; y++) for (let x = 0; x < width; x++) quiet.v[y * SIZE + 3 * width + x] = 0.125;
  const levels = quiet.bandLevels(3);
  assert.ok(near(levels[0], 0.25, 1e-7) && near(levels[5], 0.0625, 1e-7) && levels[1] === 0);
  assert.ok(quiet.bandLevels(2).every((x) => x === 0) && quiet.bandLevels(4).every((x) => x === 0));
  const notes = grayScottMusic.notes({ band: 3, levels }, quiet, params());
  assert.equal(notes.length, 2);
  assert.deepEqual(notes.map((n) => n.degree), [ROW_BANDS - 1, ROW_BANDS - 1 - 5], 'the top block is the highest note');
  assert.ok(notes[0].gain > notes[1].gain && notes[0].timbre > notes[1].timbre, 'more V is louder and brighter');
  assert.ok(notes.every((n) => near(n.pan, (3 / 15) * 1.6 - 0.8)));
  assert.equal(grayScottMusic.notes({ band: 0, levels: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3] }).length, 3, 'at most three notes a stride');
  assert.ok(mean(quiet.v) > 0);
});

test('the default lab makes sound within the first two seconds', () => {
  const s = sim();
  let notes = 0;
  for (let n = 0; n < 240; n++) notes += grayScottMusic.notes(s.step(DT), s, params())?.length ?? 0;
  assert.ok(notes >= 3, `notes in two seconds: ${notes}`);
});
