// The superformula lab's mathematics: the radius formula, the circle, the worked values from
// the explorer, how many turns close the outline, and what happens at the singularities.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  radius, outline, turnsToClose, symmetryOrder, equalHalves, createSuperformula,
  TAU, PER_TURN, TURN_SECONDS, TICKS_PER_TURN,
} from '../site/js/labs/superformula/model.js';
import { superformulaLab, superformulaMusic, formatRadius } from '../site/js/labs/superformula/lab.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';

const DT = 1 / 120;
const params = (over = {}) => normalizeParams(superformulaLab.params, over);
const sim = (over) => createSuperformula({ params: params(over) });
const run = (s, steps) => { for (let i = 0; i < steps; i++) s.step(DT); return s; };
const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);
const preset = (label) => params(superformulaLab.presets.find((p) => p.label === label).params);
const FIVE = { m: 5, n1: 2, n2: 7, n3: 7, a: 1, b: 1 };

test('the circle preset has radius 1 at every angle, to 1e-12', () => {
  const circle = preset('Circle');
  assert.deepEqual([circle.n2, circle.n3, circle.a, circle.b], [2, 2, 1, 1]);
  const shape = outline(circle);
  assert.equal(shape.skipped, 0);
  assert.equal(shape.r.length, PER_TURN + 1);
  let worst = 0;
  for (const r of shape.r) worst = Math.max(worst, Math.abs(r - 1));
  assert.ok(worst < 1e-12, `largest distance from 1 is ${worst}`);
  close(shape.max, 1, 1e-12);
  close(shape.min, 1, 1e-12);
  // whatever m and n1 are, at angles that are not sample points too
  for (const m of [0, 1, 3, 4, 5, 7.5, 20]) {
    for (const n1 of [0.2, 1, 2, 9, 20]) {
      for (let i = 0; i < 500; i++) {
        const r = radius(i * 0.0377, { m, n1, n2: 2, n3: 2, a: 1, b: 1 });
        assert.ok(Math.abs(r - 1) < 1e-12, `m ${m}, n1 ${n1}, i ${i}: ${r}`);
      }
    }
  }
  // the lab says so
  const values = superformulaLab.readout(createSuperformula({ params: circle }), circle);
  assert.equal(values.range, '1.000');
  assert.equal(values.symmetry, 'any turn');
  assert.equal(values.turns, '1 turn');
  assert.equal(values.skipped, 'none');
  // and it is the exponents that do it: n2 = n3 = 2.1 is no circle
  const off = outline({ ...circle, n2: 2.1, n3: 2.1 });
  assert.ok(off.max - off.min > 0.01);
});

test('worked values: the square, the arm tip and the superellipse', () => {
  // m = 4, every other dial 1: at 45° the bracket is 2·√½, so r = 1/√2 and the point is (½, ½)
  const square = { m: 4, n1: 1, n2: 1, n3: 1, a: 1, b: 1 };
  close(radius(Math.PI / 4, square), Math.SQRT1_2, 1e-14);
  close(radius(0, square), 1, 1e-14);
  // on the edge from (1, 0) to (0, 1): x + y = 1 for every direction in the first quadrant
  for (let i = 0; i <= 20; i++) {
    const phi = (i / 20) * (Math.PI / 2);
    const r = radius(phi, square);
    close(r * Math.cos(phi) + r * Math.sin(phi), 1, 1e-12);
  }
  // m = 5, n1 = 2, n2 = n3 = 7: r = 1 between arms, (2·(√½)^7)^(−1/2) = 2^(5/4) at a tip
  close(radius(0, FIVE), 1, 1e-14);
  close(radius(Math.PI / 5, FIVE), 2 ** 1.25, 1e-12);
  close(radius(Math.PI / 5, FIVE), 2.3784, 5e-5);
  const five = outline(FIVE);
  close(five.max, 2 ** 1.25, 1e-12); // 36° is a sample point
  close(five.min, 1, 1e-12);
  // m = 4 with exponents n: |x|^n + |y|^n = 1
  for (const n of [0.5, 2, 4, 7.3]) {
    for (let i = 0; i < 50; i++) {
      const phi = i * 0.131;
      const r = radius(phi, { m: 4, n1: n, n2: n, n3: n, a: 1, b: 1 });
      close(Math.abs(r * Math.cos(phi)) ** n + Math.abs(r * Math.sin(phi)) ** n, 1, 1e-9);
    }
  }
  // a and b stretch it into |x/a|^n + |y/b|^n = 1
  const r = radius(0.7, { m: 4, n1: 2, n2: 2, n3: 2, a: 2, b: 0.5 });
  close((r * Math.cos(0.7) / 2) ** 2 + (r * Math.sin(0.7) / 0.5) ** 2, 1, 1e-12);
});

test('odd m with unequal halves needs two turns, even m one', () => {
  const uneven = { ...FIVE, b: 1.2 };
  // by hand: at 2π the cosine is 0 and the sine 1, so r = ((1/1.2)^7)^(−1/2) = 1.2^3.5
  close(radius(0, uneven), 1, 1e-12);
  close(radius(TAU, uneven), 1.2 ** 3.5, 1e-9);
  close(radius(TAU, uneven), 1.89, 0.005);
  close(radius(2 * TAU, uneven), 1, 1e-9);
  assert.equal(turnsToClose(uneven), 2);
  assert.equal(turnsToClose(FIVE), 1);
  assert.equal(turnsToClose({ ...uneven, m: 6 }), 1);
  assert.equal(turnsToClose({ ...FIVE, n3: 7.1 }), 2);
  assert.equal(turnsToClose({ ...FIVE, m: 7.5 }), 2);
  assert.equal(turnsToClose({ ...uneven, m: 7.5 }), 4);
  assert.equal(turnsToClose({ ...uneven, m: 0 }), 1);
  assert.equal(turnsToClose({ ...uneven, m: 2 }), 1);
  assert.equal(turnsToClose({ ...uneven, m: 1 }), 2);
  assert.equal(equalHalves(FIVE), true);
  assert.equal(equalHalves(uneven), false);

  // the claimed number of turns really closes the outline, and for these no fewer does
  const repeatsAfter = (p, turns) => {
    let gap = 0;
    for (let i = 0; i < 300; i++) gap = Math.max(gap, Math.abs(radius(i * 0.0531 + turns * TAU, p) - radius(i * 0.0531, p)));
    return gap;
  };
  for (const p of [FIVE, uneven, { ...uneven, m: 6 }, { ...FIVE, m: 7.5 }, { ...uneven, m: 7.5 }, { ...uneven, m: 3 }, { ...uneven, m: 12 }, { ...uneven, m: 0.5 }]) {
    const turns = turnsToClose(p);
    assert.ok(repeatsAfter(p, turns) < 1e-8, `m ${p.m}, b ${p.b}: ${turns} turns`);
    for (let fewer = 1; fewer < turns; fewer++) assert.ok(repeatsAfter(p, fewer) > 0.05, `m ${p.m}, b ${p.b}: not closed after ${fewer}`);
  }
  // the outline the lab draws covers both turns and ends where it began
  const shape = outline(uneven);
  assert.equal(shape.turns, 2);
  assert.equal(shape.n, 2 * PER_TURN);
  close(shape.r[shape.n], shape.r[0], 1e-9);
  assert.ok(Math.abs(shape.r[PER_TURN] - shape.r[0]) > 0.8);
});

test('the guaranteed symmetry: m-fold with equal halves, half as many repeats when they differ and m is even', () => {
  const uneven = { ...FIVE, b: 1.2 };
  assert.equal(symmetryOrder(FIVE), 5);
  assert.equal(symmetryOrder({ ...uneven, m: 6 }), 3);
  assert.equal(symmetryOrder(uneven), 5); // over its two turns
  assert.equal(symmetryOrder({ ...FIVE, m: 7.5 }), 15);
  assert.equal(symmetryOrder({ ...FIVE, m: 0 }), 0);
  assert.equal(symmetryOrder({ ...FIVE, m: 1 }), 1);
  // check it on the radius itself: turning by 360°/order changes nothing
  for (const p of [FIVE, { ...uneven, m: 6 }, { ...FIVE, m: 8 }]) {
    const order = symmetryOrder(p);
    for (let i = 0; i < 100; i++) close(radius(i * 0.07 + TAU / order, p), radius(i * 0.07, p), 1e-9);
  }
  // and m = 6 with unequal halves is not 6-fold
  assert.ok(Math.abs(radius(TAU / 6, { ...uneven, m: 6 }) - radius(0, { ...uneven, m: 6 })) > 0.5);
});

test('singularities: no radius is ever NaN-poisoned or infinite, and the outline skips what it cannot draw', () => {
  // division by zero: n1 = 0, a = 0, b = 0 have no value at any angle
  for (const bad of [{ n1: 0 }, { a: 0 }, { b: 0 }, { n1: NaN }, { a: NaN }]) {
    for (const phi of [0, 0.3, 1, Math.PI / 5]) assert.ok(Number.isNaN(radius(phi, { ...FIVE, ...bad })), JSON.stringify(bad));
    const shape = outline({ ...FIVE, ...bad });
    assert.equal(shape.empty, true);
    assert.equal(shape.skipped, shape.n + 1);
    assert.equal(shape.max, 0);
  }
  // a negative exponent where the sine is 0: the bracket is infinite.
  // With n1 > 0 the radius there is its limit, 0, and the outline touches the centre.
  const petals = { m: 6, n1: 2, n2: -2, n3: -2, a: 1, b: 1 };
  assert.equal(radius(0, petals), 0);
  // elsewhere r = |cos x · sin x| with x = 6φ/4, so r(30°) = |cos 45° · sin 45°| = ½
  close(radius(Math.PI / 6, petals), 0.5, 1e-12);
  const flower = outline(petals);
  assert.equal(flower.skipped, 0);
  close(flower.max, 0.5, 1e-12);
  assert.equal(flower.min, 0);
  assert.equal(flower.empty, false);
  // With n1 < 0 the same point is a true blow-up: it is skipped, and the scale is the finite maximum
  const blown = { m: 4, n1: -2, n2: -3, n3: -3, a: 1, b: 1 };
  assert.ok(Number.isNaN(radius(0, blown)));
  assert.ok(Number.isFinite(radius(0.4, blown)));
  const shape = outline(blown);
  assert.ok(shape.skipped >= 1 && shape.skipped < 20, `skipped ${shape.skipped}`);
  assert.ok(Number.isFinite(shape.max) && shape.max > 0 && Number.isFinite(shape.min));
  for (const r of shape.r) assert.ok(Number.isNaN(r) || (Number.isFinite(r) && r >= 0));
  assert.equal(Math.max(...Array.from(shape.r).filter((r) => !Number.isNaN(r))), shape.max);

  // every corner of the slider ranges, and every preset: finite or flagged, never Infinity
  const specs = superformulaLab.params;
  const corners = [];
  for (let mask = 0; mask < 2 ** specs.length; mask++) {
    corners.push(Object.fromEntries(specs.map((spec, i) => [spec.id, (mask >> i) & 1 ? spec.max : spec.min])));
  }
  for (const p of [...corners, ...superformulaLab.presets.map((x) => params(x.params))]) {
    const s = createSuperformula({ params: p });
    run(s, 600);
    const sh = s.shape;
    assert.ok(Number.isFinite(sh.max) && Number.isFinite(sh.min), JSON.stringify(p));
    for (const r of sh.r) assert.ok(Number.isNaN(r) || (Number.isFinite(r) && r >= 0));
    if (!sh.empty) assert.ok(sh.max > 0);
    for (const value of Object.values(superformulaLab.readout(s, p))) assert.ok(!/NaN|Infinity|undefined/.test(value), `${value} for ${JSON.stringify(p)}`);
    for (const spec of specs) assert.ok(!/NaN|Infinity|undefined/.test(spec.hint(p)));
    assert.ok(!/NaN|Infinity|undefined/.test(superformulaLab.stepLabel(s)));
  }
  // all sliders at their lowest: every radius is 0, and the lab says there is nothing to draw
  const lowest = Object.fromEntries(specs.map((spec) => [spec.id, spec.min]));
  const nothing = createSuperformula({ params: lowest });
  assert.equal(nothing.shape.empty, true);
  assert.equal(superformulaLab.readout(nothing, lowest).range, '–');
  assert.equal(collectNotes({ sim: nothing, music: superformulaMusic, params: lowest, steps: 600 }).length, 0);
  // the sliders cannot reach the divisions by zero
  for (const id of ['n1', 'a', 'b']) assert.ok(specs.find((spec) => spec.id === id).min > 0);
});

test('radii are written for people, including very large ones', () => {
  assert.equal(formatRadius(1), '1.000');
  assert.equal(formatRadius(2 ** 1.25), '2.378');
  assert.equal(formatRadius(0), '0');
  assert.equal(formatRadius(NaN), '–');
  assert.equal(formatRadius(Infinity), '–');
  assert.equal(formatRadius(3.5e13), '3.5 × 10¹³');
  assert.equal(formatRadius(2.5e-7), '2.5 × 10⁻⁷');
});

test('play sweeps the pen once round in four seconds and reports sixteen radii a turn', () => {
  const s = sim();
  assert.equal(s.phi, 0);
  assert.equal(s.drawn, 0);
  const events = [];
  for (let i = 0; i < TURN_SECONDS * 120; i++) { const e = s.step(DT); if (e) events.push(...e); }
  assert.equal(events.length, TICKS_PER_TURN);
  close(s.phi, TAU, 1e-9);
  assert.equal(s.drawn, PER_TURN);
  assert.equal(s.complete, true);
  // each event is the radius in its own direction, placed between the smallest and largest
  events.forEach((e, i) => {
    close(e.phi, ((i + 1) * TAU) / 16, 1e-12);
    close(e.r, radius(e.phi, FIVE), 1e-12);
    close(e.level, (e.r - 1) / (2 ** 1.25 - 1), 1e-9);
  });
  // the pen keeps going round after the outline is complete
  run(s, 240);
  close(s.phi, 1.5 * TAU, 1e-9);
  assert.equal(s.drawn, PER_TURN);
  // a two-turn outline is complete only after eight seconds
  const two = sim({ b: 1.2 });
  run(two, TURN_SECONDS * 120 + 1);
  assert.equal(two.complete, false);
  run(two, TURN_SECONDS * 120);
  assert.equal(two.complete, true);
  assert.equal(two.drawn, 2 * PER_TURN);
});

test('the run is repeatable, restorable and refuses junk', () => {
  const a = run(sim(), 700);
  const b = run(sim(), 700);
  assert.deepEqual(a.snapshot(), b.snapshot());
  const c = sim();
  assert.equal(c.restore(JSON.parse(JSON.stringify(a.snapshot()))), true);
  assert.equal(c.drawn, a.drawn);
  const next = (s) => { let e = null; while (!e) e = s.step(DT); return e; };
  assert.deepEqual(next(c), next(a));
  for (const bad of [null, undefined, 3, 'x', [], {}, { t: -1 }, { t: NaN }, { t: Infinity }, { t: '4' }, { t: 1e9 }]) {
    assert.equal(c.restore(bad), false);
  }
  a.reset();
  assert.equal(a.time, 0);
  assert.equal(a.drawn, 0);
});

test('the music follows the radius: a circle is one repeated note, five arms a tune', () => {
  const notesFor = (over, steps) => collectNotes({ sim: sim(over), music: superformulaMusic, params: params(over), steps });
  const circle = notesFor({ n2: 2, n3: 2 }, 960);
  assert.ok(circle.length === 31 || circle.length === 32, `notes: ${circle.length}`);
  assert.deepEqual([...new Set(circle.map((n) => n.degree))], [0]);
  const five = notesFor({}, 960);
  assert.equal(five.length, circle.length);
  assert.ok(new Set(five.map((n) => n.degree)).size >= 4);
  // the note at 180° (the eighth of a turn) is the radius there: cos(225°) and sin(225°) are equal, an arm tip
  assert.equal(five[7].degree, 10);
  assert.deepEqual(notesFor({}, 960), five);
});
