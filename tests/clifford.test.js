import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createClifford, hop, guardedHop, box, hopsForTick, brightness, GRID, CAP, BURST, MAX_RATE, IDLE_RATE,
} from '../site/js/labs/clifford/model.js';
import { cliffordLab, cliffordMusic, formatCount } from '../site/js/labs/clifford/lab.js';

const DT = 1 / 120;
const FIRST = { a: -1.4, b: 1.6, c: 1, d: 0.7 };
const CALM = { a: 0.4, b: 0.4, c: 0.5, d: 0.5 };
const run = (sim, steps) => { for (let i = 0; i < steps; i++) sim.step(DT); return sim; };
const total = (hist) => { let sum = 0; for (let i = 0; i < hist.length; i++) sum += hist[i]; return sum; };
const print = (hist) => { let h = 0; for (let i = 0; i < hist.length; i++) h = (Math.imul(h, 31) + hist[i]) | 0; return h; };

test('a known first hop: from (0, 0) the point lands on (c, d)', () => {
  for (const params of [FIRST, CALM, { a: 1.7, b: 1.7, c: 0.6, d: 1.2 }, { a: 3, b: -3, c: -2, d: 2 }]) {
    assert.deepEqual(hop([0, 0], params), [params.c, params.d]);
  }
  // second hop by hand: sin(−1.4·0.7) + cos(−1.4·1) and sin(1.6·1) + 0.7·cos(1.6·0.7)
  const two = hop([1, 0.7], FIRST);
  assert.ok(Math.abs(two[0] - (Math.sin(-0.98) + Math.cos(-1.4))) < 1e-15 && Math.abs(two[0] + 0.6605) < 5e-5);
  assert.ok(Math.abs(two[1] - (Math.sin(1.6) + 0.7 * Math.cos(1.12))) < 1e-15 && Math.abs(two[1] - 1.3046) < 5e-5);
  // with a = b = 0 every start lands on (c, d) at once
  assert.deepEqual(hop([12, -7], { a: 0, b: 0, c: 0.5, d: -0.3 }), [0.5, -0.3]);
});

test('no landing leaves the proved box, and the grid covers the box', () => {
  for (const params of [FIRST, { a: 1.5, b: -1.8, c: 1.6, d: 0.9 }, { a: 3, b: 3, c: 2, d: 2 }, { a: -3, b: -3, c: -2, d: -2 }]) {
    const [bx, by] = box(params);
    assert.deepEqual([bx, by], [1 + Math.abs(params.c), 1 + Math.abs(params.d)]);
    let p = [50, -80];
    for (let i = 0; i < 20000; i++) {
      p = hop(p, params);
      assert.ok(Math.abs(p[0]) <= bx && Math.abs(p[1]) <= by);
    }
    const sim = createClifford({ seed: '1', ...params, transient: 0 });
    assert.ok(sim.extent > Math.max(bx, by));
  }
});

test('every drawn landing adds one count, and more counts mean more brightness', () => {
  const sim = createClifford({ seed: '1', ...FIRST, transient: 100 });
  assert.equal(sim.hops, BURST);
  assert.equal(sim.landings, BURST - 100);
  assert.equal(total(sim.hist), BURST - 100);
  run(sim, 50);
  assert.equal(total(sim.hist), sim.hops - 100);
  assert.equal(sim.hist.length, GRID * GRID);
  let max = 0;
  let lit = 0;
  for (const c of sim.hist) { if (c > max) max = c; if (c > 0) lit++; }
  assert.equal(sim.max, max);
  assert.equal(sim.occupied, lit);
  assert.ok(lit > 2000, `${lit} cells lit: the picture is spread out, not a dot`);
  assert.equal(sim.countAt(...sim.point) >= 1, true, 'the latest landing is in the picture');
  assert.equal(brightness(0, max), 0);
  assert.equal(brightness(max, max), 1);
  for (let c = 1; c < 50; c++) assert.ok(brightness(c + 1, 1000) > brightness(c, 1000));
  assert.equal(brightness(5, 0), 0);
  assert.equal(brightness(NaN, 10), 0);
});

test('the transient cutoff: stray first landings with 0, a single dot with 100', () => {
  let rest = [0, 0];
  for (let i = 0; i < 300; i++) rest = hop(rest, CALM);
  assert.ok(Math.abs(hop(rest, CALM)[0] - rest[0]) < 1e-15, 'the resting point of the small settings');
  const all = createClifford({ seed: '1', ...CALM, transient: 0 });
  assert.ok(all.occupied > 1 && all.occupied < 40, `${all.occupied} cells with every hop kept`);
  assert.equal(all.countAt(...rest), all.max);
  const cut = createClifford({ seed: '1', ...CALM, transient: 100 });
  assert.equal(cut.occupied, 1);
  assert.equal(cut.countAt(...rest), BURST - 100);
  // changing the cutoff re-applies it from the seed's start
  all.setParams({ transient: 100 });
  assert.equal(all.occupied, 1);
  assert.equal(print(all.hist), print(cut.hist));
  all.setParams({ transient: 0 });
  assert.ok(all.occupied > 1);
  // a = b = 0: one hop reaches (c, d) from anywhere, so even with no cutoff there is one dot
  const flat = createClifford({ seed: '9', a: 0, b: 0, c: 0.5, d: 0.5, transient: 0 });
  assert.equal(flat.occupied, 1);
  assert.equal(flat.max, BURST);
});

test('the picture can be cleared and the cutoff applied again from the current point', () => {
  const sim = run(createClifford({ seed: '1', ...CALM, transient: 0 }), 20);
  assert.ok(sim.occupied > 1);
  const here = sim.point;
  sim.clearFromHere();
  assert.deepEqual(sim.origin, here);
  assert.equal(sim.hops, BURST);
  assert.equal(sim.occupied, 1, 'the point was already at rest, so no strays this time');
  assert.equal(total(sim.hist), BURST);
  const wild = run(createClifford({ seed: '1', ...FIRST, transient: 100 }), 40);
  const from = wild.point;
  wild.clearFromHere();
  assert.deepEqual(wild.origin, from);
  assert.equal(total(wild.hist), BURST - 100);
  wild.reset();
  assert.equal(wild.time, 0);
  assert.equal(print(wild.hist), print(createClifford({ seed: '1', ...FIRST, transient: 100 }).hist), 'Reset goes back to the seed’s start');
});

test('a saved run is tiny and rebuilds exactly the same picture', () => {
  for (const cleared of [false, true]) {
    const original = run(createClifford({ seed: '1', ...FIRST, transient: 100 }), 150);
    if (cleared) { original.clearFromHere(); run(original, 60); }
    const text = JSON.stringify(original.snapshot());
    assert.ok(text.length < 200, `snapshot is ${text.length} characters`);
    const copy = createClifford({ seed: '1', ...FIRST, transient: 100 });
    assert.equal(copy.restore(JSON.parse(text)), true);
    assert.equal(copy.pending, original.hops);
    assert.equal(total(copy.hist), 0, 'nothing is rebuilt until asked');
    let guard = 0;
    while (copy.catchUp(50000) > 0) assert.ok(++guard < 1000);
    assert.equal(copy.pending, 0);
    assert.equal(print(copy.hist), print(original.hist));
    assert.deepEqual([copy.max, copy.occupied, copy.landings, copy.point], [original.max, original.occupied, original.landings, original.point]);
    // stepping before the rebuild has finished ends in the same picture too
    const lazy = createClifford({ seed: '1', ...FIRST, transient: 100 });
    lazy.restore(JSON.parse(text));
    lazy.catchUp(1000);
    run(lazy, 40);
    lazy.catchUp();
    run(original, 40);
    assert.equal(print(lazy.hist), print(original.hist));
    assert.equal(JSON.stringify(lazy.snapshot()), JSON.stringify(original.snapshot()));
  }
});

test('the hop rate ramps up, holds steady and idles once the picture is complete', () => {
  assert.equal(hopsForTick(0), 200);
  assert.equal(hopsForTick(BURST), Math.floor(BURST / 20));
  assert.equal(hopsForTick(1000000), MAX_RATE);
  assert.equal(hopsForTick(CAP), IDLE_RATE);
  const done = createClifford({ seed: '1', ...FIRST, transient: 100 });
  assert.equal(done.restore({ t: 9, k: 9, n: CAP + 640, x: 0.1, y: 0.2, ox: 0, oy: 0 }), true);
  assert.equal(done.complete, true);
  assert.equal(done.landings, CAP - 100);
  assert.equal(done.pending, CAP, 'only the counted hops are rebuilt');
  done.step(DT);
  assert.equal(done.hops, CAP + 640 + IDLE_RATE);
  assert.equal(total(done.hist), 0, 'hops beyond the cap are not counted');
});

test('non-finite values cannot enter the orbit or the saved state', () => {
  assert.deepEqual(guardedHop([NaN, 1], FIRST), { point: [0, 0], reset: true });
  assert.deepEqual(guardedHop([1, 1], { ...FIRST, a: Infinity }), { point: [0, 0], reset: true });
  assert.deepEqual(guardedHop([0, 0], FIRST), { point: [1, 0.7], reset: false });
  const sim = createClifford({ seed: '1', a: NaN, b: 'x', c: Infinity, d: undefined, transient: -5 });
  assert.deepEqual(sim.params, { ...FIRST, transient: 0 });
  sim.setParams({ a: 1e300, transient: 1e9 });
  run(sim, 30);
  assert.ok(sim.point.every(Number.isFinite) && Number.isFinite(sim.max));
  assert.ok(!/NaN|Infinity|null/.test(JSON.stringify(sim.snapshot())));
  for (const bad of [{ t: 1, k: 1, n: 5, x: NaN, y: 0, ox: 0, oy: 0 }, { t: 1, k: 1, n: 5, x: 0, y: 0, ox: 0 }, { t: 1, k: 1, n: -5, x: 0, y: 0, ox: 0, oy: 0 }, { t: 1, k: 1, n: 5, x: '0', y: 0, ox: 0, oy: 0 }, { t: 1, k: 1, n: 5, x: 1e9, y: 0, ox: 0, oy: 0 }]) {
    assert.equal(sim.restore(bad), false);
  }
  assert.equal(formatCount(NaN), '–');
  assert.equal(formatCount(12400), '12,400');
  assert.equal(formatCount(1250000), '1.25 million');
});

test('settings restart the picture from the seed, and the seed picks the start', () => {
  const sim = run(createClifford({ seed: '7', ...FIRST, transient: 100 }), 30);
  const hops = sim.hops;
  sim.setParams({ ...FIRST, transient: 100, box: true });
  assert.equal(sim.hops, hops, 'unchanged numbers leave the picture alone');
  sim.setParams({ a: -1.5 });
  assert.equal(sim.hops, BURST);
  assert.deepEqual(sim.origin, createClifford({ seed: '7' }).origin);
  assert.notDeepEqual(createClifford({ seed: '7' }).origin, createClifford({ seed: '8' }).origin);
  assert.ok(createClifford({ seed: 'anything' }).origin.every((v) => Math.abs(v) <= 1));
});

test('music: only hops that cross the middle sound, and height picks the pitch', () => {
  const params = { ...FIRST, transient: 100 };
  const sim = createClifford({ seed: '1', ...params });
  assert.equal(cliffordMusic.notes(null, sim, params), null);
  assert.equal(cliffordMusic.notes({ x: 1, y: 0, crossed: false, density: 0.5 }, sim, params), null);
  const high = cliffordMusic.notes({ x: 1.5, y: 1.6, crossed: true, density: 1 }, sim, params)[0];
  const low = cliffordMusic.notes({ x: -1.5, y: -1.6, crossed: true, density: 0 }, sim, params)[0];
  assert.ok(high.degree > low.degree && high.pan > 0 && low.pan < 0 && high.timbre > low.timbre);
  let beats = 0;
  let crossings = 0;
  for (let i = 0; i < 1800; i++) {
    const event = sim.step(DT);
    if (event) { beats++; if (event.crossed) crossings++; assert.ok(event.density > 0 && event.density <= 1); }
  }
  assert.equal(beats, 120);
  assert.ok(crossings >= 10 && crossings < 120, `${crossings} crossings in 120 beats`);
  assert.equal(cliffordLab.music, cliffordMusic);
});
