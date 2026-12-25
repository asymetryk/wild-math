import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLorenz, velocity, eulerStep, rk4Step, integrate, restingPoints, distance, H, START, TRAIL, TRAIL_SCALE,
} from '../site/js/labs/lorenz/model.js';
import { lorenzLab, lorenzMusic, formatGap, cleanCamera } from '../site/js/labs/lorenz/lab.js';
import { collectNotes } from '../site/js/core/music.js';

const DT = 1 / 120;
const CLASSIC = { sigma: 10, rho: 28, beta: 8 / 3 };
const near = (p, q, tolerance) => p.every((v, i) => Math.abs(v - q[i]) <= tolerance);
const run = (sim, steps) => { const all = []; for (let i = 0; i < steps; i++) all.push(...sim.step(DT)); return all; };

test('the velocity at (1, 1, 1) is the one worked out by hand', () => {
  // 10·(1 − 1) = 0, 1·(28 − 1) − 1 = 26, 1·1 − 8/3 = −5/3
  assert.ok(near(velocity([1, 1, 1], CLASSIC), [0, 26, -5 / 3], 1e-12));
});

test('a known first step: Euler and Runge–Kutta from (1, 1, 1) with step 0.01', () => {
  assert.equal(H, 0.01);
  assert.deepEqual(START, [1, 1, 1]);
  assert.ok(near(eulerStep([1, 1, 1], CLASSIC, 0.01), [1, 1.26, 1 - 0.05 / 3], 1e-12));
  const rk4 = rk4Step([1, 1, 1], CLASSIC, 0.01);
  assert.ok(near(rk4, [1.01257, 1.25992, 0.98489], 5e-6), rk4.join(', '));
  // Independent check by Taylor series: x″ = σ(y′ − x′) = 260 and x‴ = σ(y″ − x″) with
  // y″ = x′(ρ − z) − x·z′ − y′ = 5/3 − 26, so x(h) = 1 + 130h² − (10·(26 − 5/3 + 260)/6)h³ + O(h⁴).
  const taylorX = 1 + 130 * 1e-4 - ((10 * (26 - 5 / 3 + 260)) / 6) * 1e-6;
  assert.ok(Math.abs(rk4[0] - taylorX) < 1e-4 && Math.abs(rk4[0] - taylorX) > 1e-6, 'agrees with the series to third order, and the fourth-order term is there');
  // the lab's own first step is this step
  const sim = createLorenz({ ...CLASSIC, gap: -5 });
  assert.deepEqual(sim.first, [1, 1, 1]);
  sim.step(DT);
  assert.deepEqual(sim.first, rk4);
  assert.equal(sim.modelTime, 0.01);
  assert.equal(sim.time, DT);
});

test('on the z axis the step matches the exact fourth-order series for decay', () => {
  // With x = y = 0 the equations reduce to dz/dt = −βz, and one RK4 step multiplies z by
  // 1 − u + u²/2 − u³/6 + u⁴/24 with u = βh.
  const u = (8 / 3) * 0.01;
  const factor = 1 - u + u ** 2 / 2 - u ** 3 / 6 + u ** 4 / 24;
  const next = rk4Step([0, 0, 30], CLASSIC, 0.01);
  assert.ok(next[0] === 0 && next[1] === 0 && Math.abs(next[2] - 30 * factor) < 1e-12);
  assert.ok(Math.abs(factor - Math.exp(-u)) < 1e-9);
});

test('halving the time step cuts the error about sixteenfold (fourth order)', () => {
  const T = 0.4;
  const at = (h) => integrate(START, CLASSIC, h, Math.round(T / h));
  const reference = at(0.01 / 64);
  const errors = [0.01, 0.005, 0.0025].map((h) => distance(at(h), reference));
  assert.ok(errors[0] < 5e-3 && errors[2] < 1e-5 && errors[0] > errors[1] && errors[1] > errors[2], errors.join(', '));
  for (const ratio of [errors[0] / errors[1], errors[1] / errors[2]]) {
    const order = Math.log2(ratio);
    assert.ok(order > 3.5 && order < 4.5, `observed order ${order.toFixed(2)} from errors ${errors.join(', ')}`);
  }
  // Euler, for contrast, is only first order: its error at the same step is far larger
  let p = [...START];
  for (let i = 0; i < 40; i++) p = eulerStep(p, CLASSIC, 0.01);
  assert.ok(distance(p, reference) > 1000 * errors[0]);
});

test('resting points: three for ρ > 1, one otherwise, and the velocity vanishes there', () => {
  assert.deepEqual(restingPoints({ rho: 0.5, beta: 8 / 3 }), [[0, 0, 0]]);
  const points = restingPoints(CLASSIC);
  assert.equal(points.length, 3);
  assert.ok(Math.abs(points[1][0] - Math.sqrt(72)) < 1e-12 && points[1][2] === 27 && points[2][0] === -points[1][0]);
  for (const point of points) assert.ok(near(velocity(point, CLASSIC), [0, 0, 0], 1e-9));
});

test('the three behaviours of the challenge: rest at the origin, rest at one side, wandering', () => {
  const still = createLorenz({ sigma: 10, rho: 0.5, beta: 2.667, gap: -5 });
  run(still, 3000);
  assert.ok(Math.hypot(...still.first) < 1e-4, 'ρ = 0.5 runs into the origin');
  const side = createLorenz({ sigma: 10, rho: 10, beta: 2.667, gap: -5 });
  run(side, 6000);
  const r = Math.sqrt(2.667 * 9);
  assert.ok(near(side.first.map(Math.abs), [r, r, 9], 1e-3) && Math.sign(side.first[0]) === Math.sign(side.first[1]), `ρ = 10 settles at height 9: ${side.first}`);
  const wild = createLorenz({ ...CLASSIC, gap: -5 });
  const events = run(wild, 6000);
  const switches = events.filter((e) => e.type === 'switch');
  const peaks = events.filter((e) => e.type === 'peak');
  assert.ok(switches.length >= 8 && peaks.length >= 40, `${switches.length} switches, ${peaks.length} peaks`);
  assert.ok(peaks.every((e) => e.z > 10 && e.z < 60));
  assert.equal(switches.reduce((sum, e) => sum + e.loops, 0) <= peaks.length, true);
  assert.ok(switches.every((e, i) => i === 0 || e.side === -switches[i - 1].side), 'wing changes alternate');
});

test('nearby starts: the gap grows at the classic settings and shrinks when the motion settles', () => {
  const wild = createLorenz({ ...CLASSIC, gap: -5 });
  assert.ok(Math.abs(wild.separation() - 1e-5) < 1e-12);
  assert.deepEqual(wild.second, [1 + 1e-5, 1, 1]);
  run(wild, 600);
  const early = wild.separation();
  run(wild, 2400);
  assert.ok(early < 0.5 && wild.separation() > 1, `gap ${early} then ${wild.separation()}`);
  const calm = createLorenz({ sigma: 10, rho: 10, beta: 2.667, gap: -5 });
  run(calm, 3000);
  assert.ok(calm.separation() < 1e-6, `gap ${calm.separation()}`);
  // re-seeding puts the second point back beside the first, at the chosen gap
  wild.reseed();
  assert.ok(Math.abs(wild.separation() - 1e-5) < 1e-9);
  wild.setParams({ gap: -3 });
  assert.ok(Math.abs(wild.separation() - 1e-3) < 1e-9);
  const before = wild.second;
  wild.setParams({ gap: -3, rho: 28 });
  assert.deepEqual(wild.second, before, 'an unchanged gap leaves the second point alone');
});

test('non-finite and runaway values are caught and the run is put back', () => {
  const sim = createLorenz({ sigma: NaN, rho: 'x', beta: undefined, gap: Infinity });
  assert.deepEqual(sim.params, CLASSIC);
  run(sim, 50);
  assert.ok(sim.first.every(Number.isFinite));
  sim.setParams({ sigma: 1e12 });
  const events = run(sim, 20);
  assert.ok(events.some((e) => e.type === 'restart') && sim.resets > 0);
  assert.ok([...sim.first, ...sim.second].every(Number.isFinite));
  assert.ok(!/NaN|Infinity|null/.test(JSON.stringify(sim.snapshot())));
  sim.setParams({ sigma: 10 });
  run(sim, 200);
  assert.ok(sim.first.every((v) => Math.abs(v) < 100));
  for (const bad of [{ t: 1, a: [1, 2, NaN], b: [1, 2, 3] }, { t: 1, a: [1, 2], b: [1, 2, 3] }, { t: -1, a: [1, 2, 3], b: [1, 2, 3] }, { t: 1, a: [1e9, 0, 0], b: [1, 2, 3] }]) {
    assert.equal(sim.restore(bad), false);
  }
  assert.equal(sim.restore({ t: 2, a: [1, 2, 3], b: [1, 2, 4], trail: '%%%' }), true, 'a damaged trail is dropped, not fatal');
  assert.equal(sim.trailLength, 1);
  assert.equal(formatGap(NaN), '–');
  assert.equal(formatGap(Infinity), '–');
  assert.equal(formatGap(0), '0');
  assert.equal(formatGap(3.24e-4), '3.2×10⁻⁴');
  assert.equal(formatGap(9.99e-6), '1.0×10⁻⁵');
  assert.equal(formatGap(12.345), '12.3');
});

test('the trail follows the point and the snapshot stays small and exact', () => {
  const sim = createLorenz({ ...CLASSIC, gap: -5 });
  run(sim, TRAIL + 500);
  const out = new Float32Array(TRAIL * 3);
  assert.equal(sim.trail(0, out), TRAIL);
  const last = [...out.slice((TRAIL - 1) * 3, TRAIL * 3)];
  assert.ok(near(last, sim.first, 0.6 / TRAIL_SCALE));
  const text = JSON.stringify(sim.snapshot());
  assert.ok(text.length < 40000, `snapshot is ${text.length} characters`);
  const copy = createLorenz({ ...CLASSIC, gap: -5 });
  assert.equal(copy.restore(JSON.parse(text)), true);
  assert.equal(JSON.stringify(copy.snapshot()), text);
  run(sim, 700);
  run(copy, 700);
  assert.equal(JSON.stringify(copy.snapshot()), JSON.stringify(sim.snapshot()));
});

test('the camera round-trips exactly and tolerates odd input', () => {
  const camera = { yaw: -1.234, pitch: 0.777, zoom: 2.5 };
  assert.deepEqual(cleanCamera(JSON.parse(JSON.stringify(camera))), camera);
  assert.deepEqual(cleanCamera(null), { yaw: -0.5, pitch: 0.15, zoom: 1 });
  assert.deepEqual(cleanCamera({ yaw: 'east', pitch: NaN, zoom: 1e9 }), { yaw: -0.5, pitch: 0.15, zoom: 8 });
  for (const preset of lorenzLab.presets) if (preset.camera) assert.deepEqual(cleanCamera(preset.camera), preset.camera);
});

test('music: loop tops and wing changes become notes, and a resting system is silent', () => {
  const params = { sigma: 10, rho: 28, beta: 2.667, gap: -5 };
  const notes = collectNotes({ sim: lorenzLab.createSim({ seed: '1', params }), music: lorenzMusic, params, steps: 1800 });
  assert.ok(notes.length >= 15, `${notes.length} notes`);
  assert.ok(new Set(notes.map((e) => e.degree)).size >= 4, 'several different pitches');
  assert.deepEqual(lorenzMusic.notes([{ type: 'switch', side: 1, loops: 7 }], lorenzLab.createSim({ seed: '1', params }), params).map((n) => n.degree), [2]);
  const high = lorenzMusic.notes([{ type: 'peak', z: 48, x: 3 }], lorenzLab.createSim({ seed: '1', params }), params)[0];
  const low = lorenzMusic.notes([{ type: 'peak', z: 28, x: -3 }], lorenzLab.createSim({ seed: '1', params }), params)[0];
  assert.ok(high.degree > low.degree && high.pan > 0 && low.pan < 0);
  const still = { ...params, rho: 0.5 };
  assert.equal(collectNotes({ sim: lorenzLab.createSim({ seed: '1', params: still }), music: lorenzMusic, params: still, steps: 1800 }).length, 0);
});
