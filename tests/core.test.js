import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, stream, gaussian, hashText, normalizeSeed } from '../site/js/core/rng.js';
import { createStore, memoryStorage } from '../site/js/core/store.js';
import { clampParam, normalizeParams, createClock, makeSession, readSession } from '../site/js/core/session.js';
import { LABS, labById } from '../site/js/core/registry.js';
import { createKuramoto } from '../site/js/labs/kuramoto/model.js';

// The Kuramoto parameter ranges, repeated here because lab.js needs a browser to import.
const SPECS = [
  { id: 'coupling', min: 0, max: 8, step: 0.05, value: 2.2 },
  { id: 'count', min: 2, max: 300, step: 1, value: 40 },
  { id: 'spread', min: 0, max: 2, step: 0.05, value: 1 },
];

test('rng: a seed always gives the same sequence in [0, 1)', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 1000; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
});

test('rng: streams with different labels are independent of each other', () => {
  assert.notEqual(stream('1729', 'omega')(), stream('1729', 'theta')());
  assert.equal(stream('1729', 'omega')(), stream('1729', 'omega')());
  assert.equal(hashText('abc'), hashText('abc'));
});

test('rng: gaussian values have mean near 0 and variance near 1', () => {
  const rand = mulberry32(7);
  let sum = 0;
  let squares = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const x = gaussian(rand);
    sum += x;
    squares += x * x;
  }
  assert.ok(Math.abs(sum / n) < 0.03);
  assert.ok(Math.abs(squares / n - 1) < 0.05);
});

test('rng: seeds are trimmed, capped and never empty', () => {
  assert.equal(normalizeSeed('  hello  '), 'hello');
  assert.equal(normalizeSeed('', '1729'), '1729');
  assert.equal(normalizeSeed(null, '1729'), '1729');
  assert.equal(normalizeSeed('x'.repeat(100)).length, 32);
});

test('session: parameters are clamped, snapped to their step and defaulted', () => {
  assert.equal(clampParam(SPECS[0], 99), 8);
  assert.equal(clampParam(SPECS[0], -1), 0);
  assert.equal(clampParam(SPECS[0], 0.3000001), 0.3);
  assert.equal(clampParam(SPECS[1], 12.6), 13);
  assert.equal(clampParam(SPECS[0], 'not a number'), 2.2);
  assert.deepEqual(normalizeParams(SPECS, { coupling: 4, extra: 1 }), { coupling: 4, count: 40, spread: 1 });
});

test('session: the clock runs fixed steps and caps a long gap', () => {
  const clock = createClock({ dt: 1 / 120, maxSteps: 12 });
  assert.equal(clock.advance(1 / 60), 2);
  assert.equal(clock.advance(1 / 240), 0); // half a step is carried over
  assert.equal(clock.advance(1 / 240), 1);
  assert.equal(clock.advance(5), 12); // a background tab coming back
  assert.equal(clock.advance(0), 0);
  assert.equal(clock.advance(-1), 0);
});

test('session: stored records are validated before use', () => {
  const good = makeSession({ labId: 'kuramoto', seed: 1729, params: { coupling: 4, count: 60, spread: 1 }, paused: true, state: { t: 1, theta: [] } });
  const read = readSession(JSON.parse(JSON.stringify(good)), { labId: 'kuramoto', specs: SPECS });
  assert.equal(read.seed, '1729');
  assert.equal(read.paused, true);
  assert.deepEqual(read.params, { coupling: 4, count: 60, spread: 1 });

  const options = { labId: 'kuramoto', specs: SPECS };
  assert.equal(readSession(null, options), null);
  assert.equal(readSession('junk', options), null);
  assert.equal(readSession({ ...good, v: 99 }, options), null);
  assert.equal(read.v, 2);
  assert.equal(readSession({ ...good, lab: 'other' }, options), null);
  assert.equal(readSession({ ...good, seed: '' }, options), null);
  // Out-of-range values written by an older version are pulled back into range.
  assert.equal(readSession({ ...good, params: { coupling: 500 } }, options).params.coupling, 8);
});

test('store: the session survives a reload', () => {
  const backing = memoryStorage(); // stands in for localStorage, which outlives the page
  const session = makeSession({ labId: 'kuramoto', seed: '1729', params: { coupling: 4, count: 60, spread: 1 }, paused: false, state: { t: 3, theta: [1, 2] } });
  assert.equal(createStore(backing).saveSession('kuramoto', session), true);
  // A new store over the same backing is what the page gets after reloading.
  assert.deepEqual(createStore(backing).loadSession('kuramoto'), session);
  assert.equal(createStore(backing).loadSession('other-lab'), null);
});

test('store: end to end, a reloaded page continues the same run', () => {
  const backing = memoryStorage();
  const params = { coupling: 1.8, count: 30, spread: 1 };
  const before = createKuramoto({ seed: '1729', ...params });
  for (let i = 0; i < 400; i++) before.step(1 / 120);
  createStore(backing).saveSession('kuramoto', makeSession({ labId: 'kuramoto', seed: '1729', params, paused: false, state: before.snapshot() }));

  const session = readSession(createStore(backing).loadSession('kuramoto'), { labId: 'kuramoto', specs: SPECS });
  const after = createKuramoto({ seed: session.seed, ...session.params });
  after.restore(session.state);
  assert.deepEqual(Array.from(after.theta.subarray(0, 30)), Array.from(before.theta.subarray(0, 30)));
  assert.equal(after.time, before.time);
});

test('store: named saves can be listed, opened and deleted', () => {
  let clock = 1000;
  const store = createStore(memoryStorage(), { now: () => clock });
  const first = store.save('kuramoto', '  Locked  ', { v: 1 });
  const second = store.save('kuramoto', '', { v: 1 }); // same millisecond, empty name
  clock = 2000;
  const third = store.save('lorenz', 'Butterfly', { v: 1 });
  assert.equal(first.name, 'Locked');
  assert.equal(second.name, 'Untitled');
  assert.notEqual(first.id, second.id);
  assert.deepEqual(store.listSaves().map((s) => s.id), [third.id, second.id, first.id]); // newest first
  assert.equal(store.listSaves('kuramoto').length, 2);
  assert.equal(store.getSave(first.id).name, 'Locked');
  assert.equal(store.deleteSave(first.id), true);
  assert.equal(store.deleteSave(first.id), false);
  assert.equal(store.getSave(first.id), null);
});

test('store: corrupt or blocked storage never throws', () => {
  const corrupt = memoryStorage();
  corrupt.setItem('wildmath:v1:saves', '{not json');
  corrupt.setItem('wildmath:v1:session:kuramoto', 'nope');
  const a = createStore(corrupt);
  assert.deepEqual(a.listSaves(), []);
  assert.equal(a.loadSession('kuramoto'), null);
  assert.ok(a.save('kuramoto', 'After corruption', {}));

  const blocked = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); },
  };
  const b = createStore(blocked);
  assert.equal(b.saveSession('kuramoto', {}), false);
  assert.equal(b.loadSession('kuramoto'), null);
  assert.equal(b.save('kuramoto', 'x', {}), null);
  assert.deepEqual(b.listSaves(), []);
  b.clearSession('kuramoto');
});

test('registry: ids are unique, Kuramoto is live and live labs have a page', () => {
  assert.equal(new Set(LABS.map((l) => l.id)).size, LABS.length);
  assert.equal(labById('kuramoto').status, 'live');
  for (const lab of LABS) {
    assert.ok(lab.title && lab.summary && Array.isArray(lab.tags));
    if (lab.status === 'live') assert.match(lab.href, /^labs\/.+\.html$/);
  }
  assert.equal(labById('missing'), null);
});
