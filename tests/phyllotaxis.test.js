// The phyllotaxis lab's mathematics: Vogel's placement, exact spoke counts for fractions of
// a turn, the 90° against golden-angle comparison, growth seed by seed, and the extremes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOLDEN_ANGLE, GOLDEN_PRESET, turnFraction, spokeCount, seedDirection, seedPosition, layout, packing,
  placedAt, growTime, createPhyllotaxis, BEAT, MIN_COUNT, MAX_COUNT,
} from '../site/js/labs/phyllotaxis/model.js';
import { phyllotaxisLab, phyllotaxisMusic } from '../site/js/labs/phyllotaxis/lab.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';

const DT = 1 / 120;
const PHI = (1 + Math.sqrt(5)) / 2;
const params = (over = {}) => normalizeParams(phyllotaxisLab.params, over);
const sim = (over) => createPhyllotaxis({ params: params(over) });
const run = (s, steps) => { for (let i = 0; i < steps; i++) s.step(DT); return s; };
const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

/** Count the directions the seeds 1 … n − 1 really use, from their coordinates. */
function directionsUsed(points) {
  const seen = new Set();
  for (let i = 1; i < points.length / 2; i++) {
    const turn = Math.atan2(points[2 * i + 1], points[2 * i]) / (2 * Math.PI);
    seen.add(Math.round((((turn % 1) + 1) % 1) * 1e7) % 1e7);
  }
  return seen.size;
}

test('the golden angle is 360°/φ², about 137.5078°, and the preset is it to three places', () => {
  close(GOLDEN_ANGLE, 137.50776405003785, 1e-10);
  close(GOLDEN_ANGLE, 360 * (1 - 1 / PHI), 1e-10);
  close(GOLDEN_ANGLE, 360 * (2 - PHI), 1e-10);
  assert.equal(GOLDEN_PRESET, Number(GOLDEN_ANGLE.toFixed(3)));
  assert.equal(phyllotaxisLab.params.find((p) => p.id === 'angle').value, 137.508);
});

test('Vogel placement: seed n is at angle n·α and distance c·√n', () => {
  // a quarter turn, by hand: 0°, 90°, 180°, 270°, 360° at distances 0, 1, √2, √3, 2
  const expected = [[0, 0], [0, 1], [-Math.SQRT2, 0], [0, -Math.sqrt(3)], [2, 0]];
  expected.forEach(([x, y], n) => {
    const [px, py] = seedPosition(n, 90);
    close(px, x, 1e-12);
    close(py, y, 1e-12);
  });
  // spacing scales the picture and nothing else
  const [x1, y1] = seedPosition(7, 137.508, 1);
  const [x3, y3] = seedPosition(7, 137.508, 3);
  close(x3, 3 * x1, 1e-12);
  close(y3, 3 * y1, 1e-12);
  close(Math.hypot(x3, y3), 3 * Math.sqrt(7), 1e-12);
  // seed 7 at the golden preset: 7 × 137.508 = 962.556 = 2 turns + 242.556°
  close(seedDirection(7, 137.508), 242.556, 1e-9);
  close(Math.atan2(y1, x1), ((242.556 - 360) * Math.PI) / 180, 1e-9);
  // the layout the lab draws is the same thing
  const points = layout(137.508, 50);
  for (const n of [0, 1, 7, 49]) {
    const [x, y] = seedPosition(n, 137.508);
    close(points[2 * n], x, 1e-12);
    close(points[2 * n + 1], y, 1e-12);
    close(Math.hypot(x, y), Math.sqrt(n), 1e-12);
  }
});

test('a fraction p/q of a turn gives exactly q spokes', () => {
  assert.deepEqual(turnFraction(90), { p: 1, q: 4 });
  assert.deepEqual(turnFraction(120), { p: 1, q: 3 });
  assert.deepEqual(turnFraction(136), { p: 17, q: 45 });
  assert.deepEqual(turnFraction(137.5), { p: 55, q: 144 });
  assert.deepEqual(turnFraction(72), { p: 1, q: 5 });
  assert.deepEqual(turnFraction(222.5), { p: 89, q: 144 });
  // the golden preset is a decimal, so it is a fraction too: 137508/360000 = 11459/30000
  assert.deepEqual(turnFraction(137.508), { p: 11459, q: 30000 });
  assert.equal(11459 * 360000, 137508 * 30000);
  // spoke counts agree with counting the directions of the actual coordinates
  for (const [angle, q] of [[90, 4], [120, 3], [136, 45], [137.5, 144], [72, 5], [45, 8], [180, 2], [1, 360], [0.5, 720]]) {
    assert.equal(spokeCount(angle, 2000).spokes, q, `${angle}°`);
    assert.equal(spokeCount(angle, 2000).directions, q);
    assert.equal(directionsUsed(layout(angle, 2000)), q, `${angle}° by coordinates`);
  }
  // 600 seeds at the golden preset: 30,000 possible directions, every seed has its own
  assert.deepEqual(spokeCount(137.508, 600), { q: 30000, directions: 599, spokes: 0 });
  assert.equal(directionsUsed(layout(137.508, 600)), 599);
  // a direction with a single seed in it is not a spoke: 144 spokes need more than 288 seeds
  assert.equal(spokeCount(137.5, 289).spokes, 144);
  assert.equal(spokeCount(137.5, 288).spokes, 0);
});

test('90° against the golden angle: four crowded spokes against an even head', () => {
  const quarter = createPhyllotaxis({ params: params({ angle: 90, count: 600 }) });
  const golden = createPhyllotaxis({ params: params({ angle: 137.508, count: 600 }) });
  assert.equal(quarter.stats().spokes, 4);
  assert.equal(golden.stats().spokes, 0);
  // on the spokes every seed is on an axis
  const q = quarter.points();
  for (let i = 0; i < 600; i++) assert.ok(Math.abs(q[2 * i]) < 1e-9 || Math.abs(q[2 * i + 1]) < 1e-9, `seed ${i}`);
  // tightest pair at 90°: the last two seeds on one spoke, 595 and 599
  close(quarter.stats().closest, Math.sqrt(599) - Math.sqrt(595), 1e-9);
  close(quarter.stats().closest, 0.0819, 1e-4);
  // at the golden angle no pair is closer than the centre and seed 1, which are exactly c apart
  close(golden.stats().closest, 1, 1e-9);
  // a typical nearest neighbour: far away at the golden angle, crowded on a spoke
  assert.ok(golden.stats().typical > 1.5 && golden.stats().typical < 2.1, `golden typical ${golden.stats().typical}`);
  assert.ok(quarter.stats().typical < 0.2, `quarter typical ${quarter.stats().typical}`);
  assert.ok(golden.stats().typical > 8 * quarter.stats().typical);
  // the side-by-side comparison holds both heads at once
  const both = createPhyllotaxis({ params: params({ angle: 137.508, compare: true, angleB: 90, count: 600 }) });
  assert.equal(both.compare, true);
  assert.equal(both.stats('a').spokes, 0);
  assert.equal(both.stats('b').spokes, 4);
  assert.deepEqual(Array.from(both.points('b')), Array.from(q));
  const values = phyllotaxisLab.readout(both, params({ angle: 137.508, compare: true, angleB: 90 }));
  assert.equal(values.spokes, 'no spokes');
  assert.equal(values.second, '4 spokes');
  assert.equal(phyllotaxisLab.readout(quarter, params({ angle: 90 })).spokes, '4 spokes');
  assert.equal(phyllotaxisLab.readout(quarter, params({ angle: 90 })).second, '–');
});

test('other angles: 137.5° hides 144 spokes, root 2 has none, a nudge off golden crowds the seeds', () => {
  assert.equal(sim({ angle: 137.5, count: 2000 }).stats().spokes, 144);
  const root2 = sim({ angle: 149.117 });
  assert.equal(root2.stats().spokes, 0);
  assert.ok(root2.stats().typical > 1.2, `root 2 typical ${root2.stats().typical}`);
  const golden = sim({ angle: 137.508 }).stats().typical;
  const nudged = sim({ angle: 137.3 }).stats().typical;
  assert.ok(nudged < golden, `137.3° typical ${nudged} against golden ${golden}`);
});

test('play grows the head seed by seed, slowly at first, and finishes on time', () => {
  assert.equal(placedAt(0, 600), 1);
  assert.equal(placedAt(BEAT, 600), 2);
  assert.equal(placedAt(1e9, 600), 600);
  assert.equal(growTime(600), 12);
  assert.equal(placedAt(12, 600), 600);
  assert.ok(placedAt(11.9, 600) < 600);
  // a small head grows at the first rate throughout: four seeds a second
  assert.equal(growTime(10), 2.25);
  assert.equal(placedAt(1, 10), 5);
  assert.equal(placedAt(2.25, 10), 10);
  let last = 0;
  for (let t = 0; t <= 13; t += 0.05) {
    const k = placedAt(t, 2000);
    assert.ok(k >= last && k >= 1 && k <= 2000);
    last = k;
  }
  assert.equal(last, 2000);

  const s = sim({ angle: 90, count: 600 });
  assert.equal(s.shown, 1);
  assert.equal(s.marker, 0);
  const events = [];
  for (let i = 0; i < 120; i++) { const e = s.step(DT); if (e) events.push(...e); }
  // one event a beat, each for the newest seed, whose direction is n × 90°
  assert.equal(events.length, 4);
  for (const e of events) close(e.turn, (e.n % 4) / 4, 1e-12);
  assert.ok(events.every((e, i) => i === 0 || e.n > events[i - 1].n));
  assert.equal(s.marker, s.shown - 1);
  run(s, 12 * 120);
  assert.equal(s.shown, 600);
  assert.equal(s.complete, true);
  // once complete, the marker walks through the seeds again from the centre
  const m0 = s.marker;
  run(s, 30);
  assert.equal(s.marker, (m0 + 1) % 600);
});

test('the run is repeatable, restorable and refuses junk', () => {
  const a = run(sim(), 700);
  const b = run(sim(), 700);
  assert.deepEqual(a.snapshot(), b.snapshot());
  const c = sim();
  assert.equal(c.restore(JSON.parse(JSON.stringify(a.snapshot()))), true);
  assert.equal(c.shown, a.shown);
  assert.equal(c.marker, a.marker);
  assert.deepEqual(run(c, 200).snapshot(), run(a, 200).snapshot());
  for (const bad of [null, undefined, 3, 'x', [], {}, { t: -1 }, { t: NaN }, { t: Infinity }, { t: '4' }, { t: 1e9 }]) {
    assert.equal(c.restore(bad), false);
  }
  a.reset();
  assert.equal(a.time, 0);
  assert.equal(a.shown, 1);
});

test('extremes stay finite: no turn at all, a full turn, the fewest and the most seeds', () => {
  // angle 0 and angle 360: every seed on one spoke along the x axis
  for (const angle of [0, 360]) {
    const s = sim({ angle, count: MAX_COUNT });
    assert.deepEqual(turnFraction(angle), { p: 0, q: 1 });
    assert.equal(s.stats().spokes, 1);
    const points = s.points();
    for (let i = 0; i < MAX_COUNT; i++) {
      assert.equal(points[2 * i + 1], 0);
      close(points[2 * i], Math.sqrt(i), 1e-12);
    }
    close(s.stats().closest, Math.sqrt(1999) - Math.sqrt(1998), 1e-9);
  }
  for (const over of [{ count: MIN_COUNT }, { count: MAX_COUNT }, { count: MIN_COUNT, angle: 0, spacing: 1 }, { count: MAX_COUNT, angle: 360, spacing: 12, compare: true, angleB: 0 }]) {
    const s = run(sim(over), 2000);
    for (const which of ['a', 'b']) {
      assert.ok(Array.from(s.points(which)).every(Number.isFinite));
      const stats = s.stats(which);
      assert.ok(Number.isFinite(stats.closest) && Number.isFinite(stats.typical) && stats.closest > 0);
    }
    for (const value of Object.values(phyllotaxisLab.readout(s, params(over)))) assert.ok(!/NaN|Infinity|undefined/.test(value), value);
    for (const spec of phyllotaxisLab.params) if (spec.hint) assert.ok(!/NaN|Infinity|undefined/.test(spec.hint(params(over))));
  }
  // values the sliders cannot produce are still made safe
  const odd = createPhyllotaxis({ params: { angle: NaN, count: -5, spacing: Infinity, angleB: 'x' } });
  run(odd, 50);
  assert.equal(odd.count, 1);
  assert.equal(odd.shown, 1);
  assert.ok(Number.isFinite(odd.angle) && Number.isFinite(odd.spacing));
  assert.deepEqual(odd.stats().closest, null);
  assert.equal(packing(layout(90, 1)).typical, null);
});

test('the music follows the directions: a quarter turn can only play four notes', () => {
  const notesFor = (over, steps) => collectNotes({ sim: sim(over), music: phyllotaxisMusic, params: params(over), steps });
  const quarter = notesFor({ angle: 90 }, 1800);
  assert.deepEqual([...new Set(quarter.map((n) => n.degree))].sort((a, b) => a - b), [0, 2, 5, 7]);
  // the first seconds are one seed a beat: directions 90°, 180°, 270°, 0°, …
  assert.deepEqual(quarter.slice(0, 4).map((n) => n.degree), [2, 5, 7, 0]);
  const golden = notesFor({ angle: 137.508 }, 1800);
  assert.ok(new Set(golden.map((n) => n.degree)).size >= 8, 'the golden angle visits most of the ten notes');
  assert.ok(golden.length >= 40);
  assert.deepEqual(notesFor({ angle: 137.508 }, 1800), golden);
});

test('presets and the nudge buttons give the angles they claim', () => {
  const byLabel = (label) => phyllotaxisLab.presets.find((p) => p.label === label);
  assert.equal(byLabel('Golden angle').params.angle, 137.508);
  assert.deepEqual(byLabel('90° beside golden').params, { angle: 137.508, compare: true, angleB: 90 });
  // the head of the 137.5° preset fits the picture: spacing × √1999 is under 100 units
  const wide = byLabel('137.5°').params;
  assert.ok(wide.spacing * Math.sqrt(wide.count - 1) < 100);
  assert.ok(params().spacing * Math.sqrt(params().count - 1) < 100);
  let current = params({ angle: 137.508 });
  const api = { getParams: () => current, setParams: (partial) => { current = params({ ...current, ...partial }); } };
  const action = (id) => phyllotaxisLab.actions.find((a) => a.id === id).run(api);
  action('down-fine');
  assert.equal(current.angle, 137.507);
  action('up');
  assert.equal(current.angle, 137.607);
  action('golden');
  assert.equal(current.angle, 137.508);
  current = params({ angle: 360 });
  action('up');
  assert.equal(current.angle, 360);
});
