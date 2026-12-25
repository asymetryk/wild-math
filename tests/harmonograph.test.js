// The harmonograph lab's mathematics: the pen formula, when the curve closes and after how
// long, what damping and detuning do, the notes, and the degenerate cases.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pen, closure, span, curve, semitones, intervalName, frequencies, createHarmonograph,
  TAU, SPEED, MAX_SPAN, FADE,
} from '../site/js/labs/harmonograph/model.js';
import { harmonographLab, harmonographMusic } from '../site/js/labs/harmonograph/lab.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';

const DT = 1 / 120;
const STILL = { phase: 0, damping: 0, detune: 0 };
const params = (over = {}) => normalizeParams(harmonographLab.params, over);
const sim = (over) => createHarmonograph({ params: params(over) });
const run = (s, steps) => { const out = []; for (let i = 0; i < steps; i++) { const e = s.step(DT); if (e) out.push(...e); } return out; };
const close = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
/** The largest distance between the pen at t and at t + T, over a spread of times. */
function gap(p, T) {
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const t = i * 0.0917;
    const [x1, y1] = pen(t, p);
    const [x2, y2] = pen(t + T, p);
    worst = Math.max(worst, Math.abs(x1 - x2), Math.abs(y1 - y2));
  }
  return worst;
}

test('the pen follows x = sin(f1·t + p)·e^(−d·t), y = sin((f2 + δ)·t)·e^(−d·t)', () => {
  const p = { freqX: 2, freqY: 3, ...STILL };
  // by hand: at t = π/6, (sin 60°, sin 90°); at t = π/4, (sin 90°, sin 135°)
  let [x, y] = pen(Math.PI / 6, p);
  close(x, Math.sqrt(3) / 2, 1e-12);
  close(y, 1, 1e-12);
  [x, y] = pen(Math.PI / 4, p);
  close(x, 1, 1e-12);
  close(y, Math.SQRT1_2, 1e-12);
  // the phase is in degrees and belongs to x: 90° turns the sine into a cosine
  [x, y] = pen(0, { ...p, phase: 90 });
  close(x, 1, 1e-12);
  close(y, 0, 1e-12);
  [x, y] = pen(0.3, { ...p, phase: 90 });
  close(x, Math.cos(0.6), 1e-12);
  close(y, Math.sin(0.9), 1e-12);
  // the detuning is added to the second frequency only
  [x, y] = pen(1.7, { ...p, detune: 0.01 });
  close(x, Math.sin(3.4), 1e-12);
  close(y, Math.sin(3.01 * 1.7), 1e-12);
  assert.deepEqual(frequencies({ ...p, detune: 0.01 }), [2, 3.01]);
  // damping multiplies both by e^(−d·t)
  [x, y] = pen(5, { ...p, damping: 0.02 });
  close(x, Math.sin(10) * Math.exp(-0.1), 1e-12);
  close(y, Math.sin(15) * Math.exp(-0.1), 1e-12);
});

test('undamped whole-number frequencies close after exactly 2π/gcd, and not sooner', () => {
  for (const [f1, f2] of [[2, 3], [1, 2], [4, 5], [3, 3], [4, 6], [6, 9], [10, 4], [1, 1], [7, 10]]) {
    for (const phase of [0, 45, 90, 213]) {
      const p = { freqX: f1, freqY: f2, ...STILL, phase };
      const c = closure(p);
      const T = TAU / gcd(f1, f2);
      assert.equal(c.kind, 'closed');
      close(c.period, T, 1e-12);
      close(c.circuits, 1 / gcd(f1, f2), 1e-12);
      assert.ok(gap(p, T) < 1e-12, `${f1}:${f2} phase ${phase}: gap ${gap(p, T)} after ${T}`);
      // no shorter time works: try every simple fraction of the period
      for (const part of [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4, 1 / 5, 1 / 7, 1 / 10]) {
        assert.ok(gap(p, T * part) > 0.1, `${f1}:${f2} phase ${phase}: also repeats after ${part} of the period`);
      }
      // the lab draws exactly one period
      assert.deepEqual(span(p), { length: c.period, cut: false });
    }
  }
  // by hand: 2 and 3 close at 2π, 4 and 6 at π, and the readout says so
  close(closure({ freqX: 2, freqY: 3, ...STILL }).period, 6.283185307179586, 1e-12);
  close(closure({ freqX: 4, freqY: 6, ...STILL }).period, Math.PI, 1e-12);
  const s = sim({ freqX: 2, freqY: 3, ...STILL });
  assert.equal(harmonographLab.readout(s, s.params).closes, 'closed, period 6.283');
  assert.equal(harmonographLab.readout(sim({ freqX: 4, freqY: 6, ...STILL })).closes, 'closed, period 3.142');
  // the drawn curve ends where it began
  const shape = curve({ freqX: 2, freqY: 3, ...STILL, phase: 45 });
  close(shape.points[2 * shape.n], shape.points[0], 1e-6);
  close(shape.points[2 * shape.n + 1], shape.points[1], 1e-6);
  close(shape.points[0], Math.SQRT1_2, 1e-6);
});

test('passing through an old point is not closing: 2 and 3 cross the start at t = π', () => {
  const p = { freqX: 2, freqY: 3, ...STILL };
  const [x, y] = pen(Math.PI, p);
  close(x, 0, 1e-12);
  close(y, 0, 1e-12);
  assert.ok(gap(p, Math.PI) > 1);
});

test('detuning by 0.01 makes the figure take a hundred times as long to close', () => {
  const p = { freqX: 2, freqY: 3, ...STILL, detune: 0.01 };
  const c = closure(p);
  assert.equal(c.kind, 'closed');
  assert.equal(c.circuits, 100); // 2000 and 3010 thousandths share only the factor 10
  close(c.period, 200 * Math.PI, 1e-9);
  assert.ok(gap(p, c.period) < 1e-9);
  assert.ok(gap(p, TAU) > 0.05, 'no longer closed after one circuit');
  assert.ok(gap(p, 50 * TAU) > 0.5, 'nor after fifty');
  // that is exactly as much as the lab draws
  assert.equal(MAX_SPAN, 200 * Math.PI);
  assert.deepEqual(span(p), { length: c.period, cut: false });
  // a finer detuning closes too late to draw: the lab stops at the limit and says so
  const fine = { ...p, detune: 0.001 };
  assert.equal(closure(fine).circuits, 1000);
  assert.deepEqual(span(fine), { length: MAX_SPAN, cut: true });
  assert.equal(harmonographLab.readout(sim(fine)).closes, 'closed, period 6283.2');
});

test('damping: the curve never closes and each circuit is e^(−2π·d) of the last', () => {
  const p = { freqX: 2, freqY: 3, ...STILL, damping: 0.02 };
  assert.deepEqual(closure(p), { kind: 'damped', period: null, circuits: null });
  assert.equal(harmonographLab.readout(sim(p)).closes, 'never closes');
  close(Math.exp(-0.02 * TAU), 0.8819, 5e-5);
  for (const t of [0.4, 1, 2.2]) {
    const [x1, y1] = pen(t, p);
    const [x2, y2] = pen(t + TAU, p);
    close(x2 / x1, Math.exp(-0.02 * TAU), 1e-9);
    close(y2 / y1, Math.exp(-0.02 * TAU), 1e-9);
  }
  // drawn until the swings are 1% of their size: t = ln(100)/0.02
  const drawn = span(p);
  close(drawn.length, Math.log(100) / 0.02, 1e-9);
  assert.equal(drawn.cut, false);
  assert.equal(FADE, 0.01);
  const shape = curve(p);
  close(Math.hypot(shape.points[2 * shape.n], shape.points[2 * shape.n + 1]) <= 0.01 * Math.SQRT2 ? 1 : 0, 1);
  // very light damping would take longer than the lab draws
  assert.deepEqual(span({ ...p, damping: 0.001 }), { length: MAX_SPAN, cut: true });
});

test('zero frequencies and other extremes never divide by zero', () => {
  // both pendulums still: no period, no Infinity
  const still = { freqX: 0, freqY: 0, ...STILL };
  assert.deepEqual(closure(still), { kind: 'still', period: null, circuits: null });
  assert.deepEqual(span(still), { length: TAU, cut: false });
  assert.deepEqual(semitones(still), [null, null]);
  const s = sim(still);
  assert.deepEqual(run(s, 1200), []);
  assert.deepEqual(s.pen, [0, 0]);
  assert.equal(harmonographLab.readout(s).closes, 'does not move');
  assert.equal(collectNotes({ sim: sim(still), music: harmonographMusic, params: params(still), steps: 1200 }).length, 0);
  // one still: a straight line, repeating with the other pendulum alone
  const line = { freqX: 0, freqY: 5, ...STILL, phase: 30 };
  close(closure(line).period, TAU / 5, 1e-12);
  assert.ok(gap(line, TAU / 5) < 1e-12);
  for (const t of [0, 0.7, 3]) close(pen(t, line)[0], 0.5, 1e-12);
  assert.deepEqual(semitones(line), [null, 4]); // 5 is a major third above the octave at 4
  // detuning can carry the second frequency through zero and below
  const reversed = { freqX: 0, freqY: 0, ...STILL, detune: -0.2 };
  close(closure(reversed).period, TAU * 5, 1e-9);
  assert.ok(gap(reversed, TAU * 5) < 1e-9);
  // every corner of the slider ranges and every preset: finite everywhere
  const specs = harmonographLab.params;
  const cases = harmonographLab.presets.map((x) => params(x.params));
  for (let mask = 0; mask < 2 ** specs.length; mask++) {
    cases.push(Object.fromEntries(specs.map((spec, i) => [spec.id, (mask >> i) & 1 ? spec.max : spec.min])));
  }
  for (const p of cases) {
    const sm = createHarmonograph({ params: p });
    run(sm, 3000);
    const shape = sm.curve;
    assert.ok(shape.n >= 16 && shape.n <= 30000 && Number.isFinite(shape.length) && shape.length > 0, JSON.stringify(p));
    assert.ok(shape.points.every((v) => Number.isFinite(v) && Math.abs(v) <= 1 + 1e-6));
    assert.ok(sm.pen.every(Number.isFinite) && Number.isFinite(sm.size));
    for (const value of Object.values(harmonographLab.readout(sm, p))) assert.ok(!/NaN|Infinity|undefined|null/.test(value), `${value} for ${JSON.stringify(p)}`);
    for (const spec of specs) assert.ok(!/NaN|Infinity|undefined|null/.test(spec.hint(p)), spec.hint(p));
    assert.ok(!/NaN|Infinity|undefined/.test(harmonographLab.stepLabel(sm)));
    assert.ok(!/NaN|Infinity|undefined/.test(harmonographLab.describe(p)));
  }
  // values the sliders cannot produce are made safe
  const odd = createHarmonograph({ params: { freqX: NaN, freqY: Infinity, phase: 'x', damping: -3, detune: null } });
  run(odd, 100);
  assert.ok(odd.pen.every(Number.isFinite));
  assert.equal(odd.params.damping, 0);
});

test('the default phase is not the degenerate one', () => {
  // at 90° the 2 : 3 pen runs to the end of an open arc and straight back along it
  const back = { freqX: 2, freqY: 3, ...STILL, phase: 90 };
  for (const t of [0.2, 0.9, 2]) {
    const [x1, y1] = pen(t, back);
    const [x2, y2] = pen(Math.PI - t, back);
    close(x1, x2, 1e-12);
    close(y1, y2, 1e-12);
  }
  const p = params();
  assert.notEqual(p.phase % 180, 90);
  assert.ok([p.freqX, p.freqY].join(':') === '2:3');
  for (const preset of harmonographLab.presets) {
    const q = params(preset.params);
    if (q.freqX !== q.freqY) assert.notEqual(q.phase % 180, 90, preset.label);
  }
});

test('the two notes stand in the ratio of the frequencies: 2 to 3 is a fifth', () => {
  assert.deepEqual(semitones({ freqX: 2, freqY: 3, ...STILL }), [0, 7]);
  assert.deepEqual(semitones({ freqX: 1, freqY: 2, ...STILL }), [0, 12]);
  assert.deepEqual(semitones({ freqX: 4, freqY: 5, ...STILL }), [0, 4]);
  assert.deepEqual(semitones({ freqX: 3, freqY: 4, ...STILL }), [7, 12]); // a fourth apart
  assert.deepEqual(semitones({ freqX: 3, freqY: 2, ...STILL }), [7, 0]);
  assert.deepEqual(semitones({ freqX: 2, freqY: 3, ...STILL, detune: 0.01 }), [0, 7]);
  assert.deepEqual(semitones({ freqX: 1, freqY: 10, ...STILL }), [0, 28]); // 39.9 semitones, brought down an octave
  assert.equal(intervalName(2, 3), 'a perfect fifth');
  assert.equal(intervalName(6, 4), 'a perfect fifth');
  assert.equal(intervalName(1, 2), 'an octave');
  assert.equal(intervalName(4, 5), 'a major third');
  assert.equal(intervalName(7, 9), '');
  assert.equal(intervalName(0, 3), '');
  // the lab plays them on the chromatic scale, where a degree is a semitone
  assert.equal(harmonographLab.defaultSound.scale, 'chromatic');
  const p = params({ freqX: 2, freqY: 3, ...STILL });
  const notes = collectNotes({ sim: sim(p), music: harmonographMusic, params: p, steps: 1800, sound: { scale: 'chromatic', tempo: 120 } });
  assert.deepEqual([...new Set(notes.map((n) => n.degree))].sort((a, b) => a - b), [0, 7]);
  const low = notes.find((n) => n.degree === 0).frequency;
  const high = notes.find((n) => n.degree === 7).frequency;
  close(high / low, 2 ** (7 / 12), 1e-9);
  assert.ok(Math.abs(high / low - 1.5) < 0.002, 'an equal-tempered fifth is within 0.2% of 3/2');
  // and the rhythm is 2 against 3 as well: swings started in 60 units of time
  const events = run(sim(p), 1800);
  const count = (axis) => events.filter((e) => e.axis === axis).length;
  assert.equal(count('x'), Math.floor((2 * 60) / TAU));
  assert.equal(count('y'), Math.floor((3 * 60) / TAU));
  // damping fades the notes with the swings
  const damped = params({ freqX: 2, freqY: 3, ...STILL, damping: 0.05 });
  const fading = collectNotes({ sim: sim(damped), music: harmonographMusic, params: damped, steps: 1800 });
  assert.ok(fading.length >= 5 && fading.at(-1).gain < fading[0].gain / 2);
});

test('play moves the pen along the curve at a steady rate, repeatably', () => {
  const s = sim({ freqX: 2, freqY: 3, ...STILL });
  assert.equal(s.tau, 0);
  run(s, 120);
  close(s.tau, SPEED, 1e-9);
  const [x, y] = s.pen;
  close(x, Math.sin(2 * SPEED), 1e-9);
  close(y, Math.sin(3 * SPEED), 1e-9);
  assert.equal(s.size, 1);
  const a = sim();
  const b = sim();
  run(a, 700);
  run(b, 700);
  assert.deepEqual(a.snapshot(), b.snapshot());
  const c = sim();
  assert.equal(c.restore(JSON.parse(JSON.stringify(a.snapshot()))), true);
  assert.deepEqual(c.pen, a.pen);
  assert.deepEqual(run(c, 400), run(a, 400));
  for (const bad of [null, undefined, 3, 'x', [], {}, { t: -1 }, { t: NaN }, { t: Infinity }, { t: '4' }, { t: 1e9 }]) {
    assert.equal(c.restore(bad), false);
  }
  a.reset();
  assert.equal(a.time, 0);
  assert.deepEqual(a.pen, pen(0, a.params));
});

test('the challenge settings are reachable and do what the text says', () => {
  const p = params({ freqX: 2, freqY: 3, phase: 45, damping: 0.02, detune: 0.01 });
  assert.equal(p.damping, 0.02);
  assert.equal(p.detune, 0.01);
  assert.equal(p.phase, 45);
  // the phase changes the shape but not whether or when it closes
  for (const phase of [0, 45, 200]) close(closure({ freqX: 2, freqY: 3, ...STILL, phase }).period, TAU, 1e-12);
});
