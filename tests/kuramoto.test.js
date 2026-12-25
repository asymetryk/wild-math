import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createKuramoto, orderParameter, criticalCoupling, wrap, TAU, MEAN_FREQUENCY, MAX_COUNT,
} from '../site/js/labs/kuramoto/model.js';

const DT = 1 / 120;
const DEMO_SEED = '1729';

/** Run for `seconds` and return the mean of R over the final `tail` seconds. */
function meanR(sim, seconds, tail = seconds / 2) {
  const steps = Math.round(seconds / DT);
  const from = steps - Math.round(tail / DT);
  let sum = 0;
  let samples = 0;
  for (let i = 0; i < steps; i++) {
    sim.step(DT);
    if (i >= from) { sum += sim.order().r; samples++; }
  }
  return sum / samples;
}

const circularDistance = (a, b) => Math.abs(wrap(a - b + Math.PI) - Math.PI);

test('aligned phases give R = 1', () => {
  for (const n of [1, 2, 7, 300]) {
    for (const angle of [0, 1.234, -2.5, 5 * TAU + 0.3]) {
      const { r, psi } = orderParameter(new Array(n).fill(angle));
      assert.ok(Math.abs(r - 1) < 1e-12, `n=${n} angle=${angle} gave R=${r}`);
      assert.ok(circularDistance(psi, angle) < 1e-9, 'mean phase equals the shared phase');
    }
  }
});

test('equally spaced phases give R = 0', () => {
  for (const n of [2, 3, 4, 5, 12, 97, 300]) {
    for (const offset of [0, 0.7]) {
      const phases = Array.from({ length: n }, (_, i) => offset + (i / n) * TAU);
      const { r } = orderParameter(phases);
      assert.ok(r < 1e-12, `n=${n} gave R=${r}`);
    }
  }
});

test('R is between 0 and 1 and matches a hand-worked case', () => {
  // Two arrows 90° apart: the average has length cos(45°).
  const { r, psi } = orderParameter([0, Math.PI / 2]);
  assert.ok(Math.abs(r - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(psi - Math.PI / 4) < 1e-12);
  assert.deepEqual(orderParameter([]), { r: 0, psi: 0 });
});

test('the model can place aligned and equally spaced phases (used by the lesson)', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 40, coupling: 2, spread: 1 });
  sim.setPhases(() => 0);
  assert.ok(Math.abs(sim.order().r - 1) < 1e-12);
  sim.setPhases((i, n) => (i / n) * TAU);
  assert.ok(sim.order().r < 1e-12);
});

test('zero coupling: distinct frequencies drift at their own speeds', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 6, coupling: 0, spread: 1 });
  const omegas = Array.from({ length: 6 }, (_, i) => sim.omega(i));
  assert.equal(new Set(omegas).size, 6, 'natural frequencies are all different');
  const start = Array.from(sim.theta.subarray(0, 6));
  const seconds = 10;
  for (let i = 0; i < seconds / DT; i++) sim.step(DT);
  for (let i = 0; i < 6; i++) {
    // With no coupling each phase is exactly start + ω·t.
    assert.ok(circularDistance(sim.theta[i], start[i] + omegas[i] * seconds) < 1e-6, `oscillator ${i} kept its own speed`);
  }
  // The gap between two oscillators changes by (ω_a − ω_b)·t: they drift apart.
  const gapChange = (omegas[0] - omegas[1]) * seconds;
  assert.ok(Math.abs(gapChange) > 0.05);
  assert.ok(circularDistance(sim.theta[0] - sim.theta[1], start[0] - start[1] + gapChange) < 1e-6);
});

test('zero coupling: a crowd never becomes coherent', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 100, coupling: 0, spread: 1 });
  const r = meanR(sim, 60, 50);
  assert.ok(r < 0.25, `mean R stayed low, got ${r.toFixed(3)}`);
});

test('fixed demo seed: strong coupling raises coherence', () => {
  const loose = createKuramoto({ seed: DEMO_SEED, count: 60, coupling: 0, spread: 1 });
  const tight = createKuramoto({ seed: DEMO_SEED, count: 60, coupling: 4, spread: 1 });
  const startR = tight.order().r;
  const rLoose = meanR(loose, 30, 10);
  const rTight = meanR(tight, 30, 10);
  assert.ok(rTight > 0.9, `strong coupling locked, R=${rTight.toFixed(3)}`);
  assert.ok(rLoose < 0.3, `no coupling stayed incoherent, R=${rLoose.toFixed(3)}`);
  assert.ok(rTight > startR + 0.5, `R rose from ${startR.toFixed(3)} to ${rTight.toFixed(3)}`);
});

test('coherence grows with coupling across the threshold', () => {
  const at = (coupling) => meanR(createKuramoto({ seed: DEMO_SEED, count: 200, coupling, spread: 1 }), 40, 15);
  const below = at(0.5);
  const above = at(2.5);
  const far = at(5);
  assert.ok(criticalCoupling(1) > 0.5 && criticalCoupling(1) < 2.5);
  assert.ok(below < 0.3, `below threshold R=${below.toFixed(3)}`);
  assert.ok(above > below + 0.3, `above threshold R=${above.toFixed(3)}`);
  assert.ok(far > above, `far above threshold R=${far.toFixed(3)}`);
});

test('identical oscillators lock completely under any positive coupling', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 12, coupling: 0.6, spread: 0 });
  assert.ok(meanR(sim, 120, 5) > 0.999);
});

test('the same seed replays the same run; a different seed does not', () => {
  const make = (seed) => createKuramoto({ seed, count: 50, coupling: 1.5, spread: 1 });
  const a = make('1729');
  const b = make('1729');
  const c = make('1730');
  for (let i = 0; i < 2000; i++) { a.step(DT); b.step(DT); c.step(DT); }
  assert.deepEqual(Array.from(a.theta.subarray(0, 50)), Array.from(b.theta.subarray(0, 50)));
  assert.notDeepEqual(Array.from(a.theta.subarray(0, 50)), Array.from(c.theta.subarray(0, 50)));
});

test('changing the count keeps the oscillators that remain', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 10, coupling: 0, spread: 1 });
  const before = Array.from(sim.theta.subarray(0, 10));
  const omegaBefore = sim.omega(3);
  sim.setParams({ count: 50 });
  assert.equal(sim.count, 50);
  assert.deepEqual(Array.from(sim.theta.subarray(0, 10)), before);
  assert.equal(sim.omega(3), omegaBefore);
  sim.setParams({ count: 99999 });
  assert.equal(sim.count, MAX_COUNT);
  sim.setParams({ count: 0 });
  assert.equal(sim.count, 1);
});

test('each pass through phase 0 is reported once as a beat', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 1, coupling: 0, spread: 0 });
  sim.setPhases(() => 0.001);
  let beats = 0;
  const seconds = 8;
  for (let i = 0; i < seconds / DT; i++) beats += sim.step(DT).length;
  assert.equal(beats, Math.floor((0.001 + MEAN_FREQUENCY * seconds) / TAU));
});

test('phases stay inside [0, 2π) and finite over a long run', () => {
  const sim = createKuramoto({ seed: 'long run', count: 300, coupling: 8, spread: 2 });
  for (let i = 0; i < 20000; i++) sim.step(DT);
  for (let i = 0; i < 300; i++) {
    assert.ok(Number.isFinite(sim.theta[i]) && sim.theta[i] >= 0 && sim.theta[i] < TAU);
  }
});

test('snapshot and restore continue the run exactly (restore after reload)', () => {
  const options = { seed: DEMO_SEED, count: 80, coupling: 1.8, spread: 1 };
  const straight = createKuramoto(options);
  const interrupted = createKuramoto(options);
  for (let i = 0; i < 700; i++) { straight.step(DT); interrupted.step(DT); }

  // What a reload does: the snapshot goes through JSON, and a brand-new model reads it back.
  const stored = JSON.parse(JSON.stringify(interrupted.snapshot()));
  const reopened = createKuramoto(options);
  assert.equal(reopened.restore(stored), true);
  assert.ok(Math.abs(reopened.time - straight.time) < 1e-12);

  for (let i = 0; i < 700; i++) { straight.step(DT); reopened.step(DT); }
  assert.deepEqual(Array.from(reopened.theta.subarray(0, 80)), Array.from(straight.theta.subarray(0, 80)));
});

test('restore rejects damaged snapshots', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 5, coupling: 1, spread: 1 });
  assert.equal(sim.restore(null), false);
  assert.equal(sim.restore({ t: 1 }), false);
  assert.equal(sim.restore({ t: 1, theta: [0, 'x', 2, 3, 4] }), false);
});

test('reset returns to the seed\'s starting phases', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 20, coupling: 2, spread: 1 });
  const start = Array.from(sim.theta.subarray(0, 20));
  for (let i = 0; i < 500; i++) sim.step(DT);
  sim.reset();
  assert.equal(sim.time, 0);
  assert.deepEqual(Array.from(sim.theta.subarray(0, 20)), start);
});

test('a pinned oscillator holds its angle and is released cleanly', () => {
  const sim = createKuramoto({ seed: DEMO_SEED, count: 10, coupling: 2, spread: 1 });
  sim.pin(4, 1);
  for (let i = 0; i < 200; i++) sim.step(DT);
  assert.equal(sim.theta[4], 1);
  assert.equal(sim.nearest(1).index, 4);
  sim.unpin();
  sim.step(DT);
  assert.notEqual(sim.theta[4], 1);
});
