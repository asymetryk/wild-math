// Wild Math 02: named snapshots, thumbnails, remix, portable files, full storage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryStorage, cleanThumb, MAX_SAVES } from '../site/js/core/store.js';
import { makeSession, readSession, clampParam, normalizeParams, cleanCamera, cleanSound, SESSION_VERSION } from '../site/js/core/session.js';
import { exportPieces, parsePieces, importPieces, importMessage, pieceFileName, PIECE_FORMAT, MAX_FILE_CHARS } from '../site/js/core/pieces.js';
import { PALETTES, paletteById, rgbAt, colourAt, lookupTable } from '../site/js/core/palettes.js';
import { bytesToBase64, base64ToBytes, unitFloatsToBase64, base64ToUnitFloats, floatsToBase64, base64ToFloats } from '../site/js/core/codec.js';
import { createKuramoto } from '../site/js/labs/kuramoto/model.js';
import { labById } from '../site/js/core/registry.js';

const SPECS = [
  { id: 'coupling', min: 0, max: 8, step: 0.05, value: 2.2 },
  { id: 'count', min: 2, max: 300, step: 1, value: 40 },
  { id: 'spread', min: 0, max: 2, step: 0.05, value: 1 },
];
const THUMB = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';
const isKnownLab = (id) => Boolean(labById(id));

/** localStorage with a small allowance, to exercise "storage is full". */
function quotaStorage(maxChars) {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem(k, v) {
      let total = k.length + String(v).length;
      for (const [key, value] of map) if (key !== k) total += key.length + value.length;
      if (total > maxChars) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem: (k) => { map.delete(k); },
  };
}

/** A Kuramoto run part-way through, as the lab would save it. */
function movingPiece(steps = 500) {
  const params = { coupling: 1.8, count: 30, spread: 1 };
  const sim = createKuramoto({ seed: '1729', ...params });
  for (let i = 0; i < steps; i++) sim.step(1 / 120);
  const session = makeSession({
    labId: 'kuramoto', seed: '1729', params, paused: false, state: sim.snapshot(),
    palette: 'ember', camera: { zoom: 2.5, x: -0.75, y: 0.1 }, sound: { scale: 'minor', tempo: 96, volume: 0.4, muted: true },
  });
  return { sim, params, session };
}

test('session: a snapshot carries version, seed, parameters, state, palette, camera and sound', () => {
  const { session } = movingPiece();
  assert.equal(session.v, SESSION_VERSION);
  assert.equal(session.seed, '1729');
  assert.deepEqual(session.params, { coupling: 1.8, count: 30, spread: 1 });
  assert.equal(session.state.theta.length, 30);
  assert.equal(session.palette, 'ember');
  assert.deepEqual(session.camera, { zoom: 2.5, x: -0.75, y: 0.1 });
  assert.deepEqual(session.sound, { scale: 'minor', tempo: 96, volume: 0.4, muted: true });
  const read = readSession(JSON.parse(JSON.stringify(session)), { labId: 'kuramoto', specs: SPECS });
  assert.deepEqual(read, { ...session });
});

test('session: version 1 records from the first release still open', () => {
  const old = { v: 1, lab: 'kuramoto', seed: '7', params: { coupling: 4, count: 60, spread: 1 }, paused: true, state: { t: 1, theta: [] } };
  const read = readSession(old, { labId: 'kuramoto', specs: SPECS });
  assert.equal(read.v, SESSION_VERSION);
  assert.equal(read.palette, null);
  assert.equal(read.camera, null);
  assert.deepEqual(read.sound, cleanSound(null));
  assert.equal(readSession({ ...old, v: 3 }, { labId: 'kuramoto', specs: SPECS }), null);
});

test('session: cameras and sound settings are cleaned before use', () => {
  assert.deepEqual(cleanCamera({ zoom: 2, nested: { a: [1, 2] } }), { zoom: 2, nested: { a: [1, 2] } });
  assert.equal(cleanCamera({ zoom: Infinity }), null);
  assert.equal(cleanCamera({ zoom: NaN }), null);
  assert.equal(cleanCamera([1, 2]), null);
  assert.equal(cleanCamera('zoom'), null);
  assert.equal(cleanCamera({ blob: 'x'.repeat(5000) }), null);
  assert.equal(cleanCamera({ fn() {} }), null);
  assert.deepEqual(cleanSound({ scale: 'nope', tempo: 9999, volume: -3, muted: 'yes' }), { scale: 'pentatonic', tempo: 240, volume: 0, muted: false });
});

test('session: choice and switch parameters are validated like sliders', () => {
  const rule = { id: 'rule', type: 'select', value: 'life', options: [{ value: 'life', label: 'Life' }, { value: 30, label: 'Rule 30' }] };
  const wrap = { id: 'wrap', type: 'toggle', value: true };
  assert.equal(clampParam(rule, '30'), 30);
  assert.equal(clampParam(rule, 'bogus'), 'life');
  assert.equal(clampParam(wrap, 'false'), false);
  assert.equal(clampParam(wrap, 1), true);
  assert.equal(clampParam(wrap, {}), true);
  assert.deepEqual(normalizeParams([rule, wrap], { rule: 30, wrap: false }), { rule: 30, wrap: false });
});

test('store: a named save keeps its thumbnail and can be listed', () => {
  const store = createStore(memoryStorage(), { now: () => 5000 });
  const { session } = movingPiece();
  const { entry, reason } = store.saveDetailed('kuramoto', 'Half locked', session, { thumb: THUMB });
  assert.equal(reason, null);
  assert.equal(entry.thumb, THUMB);
  assert.equal(entry.name, 'Half locked');
  assert.equal(entry.remixOf, null);
  assert.deepEqual(store.getSave(entry.id).session, session);
  assert.deepEqual(store.usage().pieces, 1);
  assert.ok(store.usage().bytes > 0);
});

test('store: only small inline pictures are accepted as thumbnails', () => {
  assert.equal(cleanThumb(THUMB), THUMB);
  assert.equal(cleanThumb('javascript:alert(1)'), null);
  assert.equal(cleanThumb('https://example.com/a.png'), null);
  assert.equal(cleanThumb('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), null);
  assert.equal(cleanThumb('data:text/html;base64,PGI+'), null);
  assert.equal(cleanThumb(`data:image/png;base64,${'A'.repeat(70000)}`), null);
  assert.equal(cleanThumb(null), null);
});

test('acceptance: after a reload a moving experiment continues from the saved frame', () => {
  const backing = memoryStorage();
  const { sim: before, session } = movingPiece(777);
  createStore(backing).saveSession('kuramoto', session);

  // The reloaded page: a new store over the same storage, a new simulation.
  const read = readSession(createStore(backing).loadSession('kuramoto'), { labId: 'kuramoto', specs: SPECS });
  const after = createKuramoto({ seed: read.seed, ...read.params });
  assert.equal(after.restore(read.state), true);
  assert.equal(read.paused, false, 'it was moving, so it comes back moving');
  assert.equal(after.time, before.time);
  assert.deepEqual(Array.from(after.theta.subarray(0, 30)), Array.from(before.theta.subarray(0, 30)));
  // And it keeps moving exactly as the original would have.
  for (let i = 0; i < 300; i++) { before.step(1 / 120); after.step(1 / 120); }
  assert.deepEqual(Array.from(after.theta.subarray(0, 30)), Array.from(before.theta.subarray(0, 30)));
});

test('acceptance: a piece exported in one browser is reimported in a second browser', () => {
  let clock = 1000;
  const first = createStore(memoryStorage(), { now: () => clock });
  const { sim: original, session } = movingPiece(640);
  const saved = first.save('kuramoto', 'Travelling piece', session, { thumb: THUMB });
  const fileText = JSON.stringify(exportPieces([saved], { now: 2000 }));
  assert.equal(JSON.parse(fileText).format, PIECE_FORMAT);
  assert.equal(pieceFileName([saved]), 'wild-math-travelling-piece.wildmath.json');

  // A second browser: empty storage, nothing shared but the file.
  clock = 9000;
  const second = createStore(memoryStorage(), { now: () => clock });
  const parsed = parsePieces(fileText, { isKnownLab });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.skipped, 0);
  const result = importPieces(second, parsed.pieces);
  assert.equal(result.added, 1);
  assert.equal(importMessage(result), 'Imported 1 piece.');

  const [entry] = second.listSaves();
  assert.equal(entry.name, 'Travelling piece');
  assert.equal(entry.thumb, THUMB);
  assert.equal(entry.session.palette, 'ember');
  assert.deepEqual(entry.session.camera, { zoom: 2.5, x: -0.75, y: 0.1 });
  assert.deepEqual(entry.session.sound, { scale: 'minor', tempo: 96, volume: 0.4, muted: true });
  const read = readSession(entry.session, { labId: 'kuramoto', specs: SPECS });
  const sim = createKuramoto({ seed: read.seed, ...read.params });
  assert.equal(sim.restore(read.state), true);
  assert.deepEqual(Array.from(sim.theta.subarray(0, 30)), Array.from(original.theta.subarray(0, 30)));
  assert.equal(sim.time, original.time);
});

test('acceptance: remixing copies a piece and never overwrites the original', () => {
  let clock = 1000;
  const store = createStore(memoryStorage(), { now: () => clock++ });
  const { session } = movingPiece();
  const original = store.save('kuramoto', 'Original', session, { thumb: THUMB });
  const frozen = JSON.stringify(store.getSave(original.id));

  const { entry: remix } = store.remix(original.id);
  assert.notEqual(remix.id, original.id);
  assert.equal(remix.name, 'Original (remix)');
  assert.equal(remix.remixOf, original.id);
  assert.deepEqual(remix.session, session);

  // Change the remix as the lab would: a new save made from the remixed session.
  remix.session.params.coupling = 7.5;
  const changed = store.save('kuramoto', 'Original (remix) louder', { ...session, params: { ...session.params, coupling: 7.5 } }, { remixOf: original.id });
  assert.equal(JSON.stringify(store.getSave(original.id)), frozen, 'the original is byte for byte the same');
  assert.equal(store.listSaves().length, 3);
  assert.equal(store.getSave(changed.id).session.params.coupling, 7.5);
  assert.equal(store.remix(remix.id).entry.name, 'Original (remix)', 'a remix of a remix does not pile up suffixes');
  assert.deepEqual(store.remix('missing'), { entry: null, reason: 'missing' });
});

test('acceptance: invalid files are refused with a reason and never throw', () => {
  const good = exportPieces([{ name: 'Fine', lab: 'kuramoto', savedAt: 1, thumb: THUMB, session: movingPiece(10).session }]);
  const bad = (text) => {
    const result = parsePieces(text, { isKnownLab });
    assert.equal(result.ok, false, `should refuse: ${String(text).slice(0, 40)}`);
    assert.equal(typeof result.error, 'string');
    assert.ok(result.error.length > 10);
    return result.error;
  };
  bad('');
  bad('   ');
  bad(undefined);
  bad(null);
  bad('{not json');
  bad('<html><body>not a piece</body></html>');
  bad('[]');
  bad('null');
  bad('42');
  bad(JSON.stringify({ hello: 'world' }));
  bad(JSON.stringify({ ...good, format: 'something-else' }));
  bad(JSON.stringify({ ...good, formatVersion: 'one' }));
  assert.match(bad(JSON.stringify({ ...good, formatVersion: 99 })), /newer version/);
  bad(JSON.stringify({ ...good, pieces: [] }));
  bad(JSON.stringify({ ...good, pieces: 'none' }));
  bad(JSON.stringify({ ...good, pieces: Array.from({ length: 201 }, () => good.pieces[0]) }));
  assert.match(bad('x'.repeat(MAX_FILE_CHARS + 1)), /too large/);
  // every piece damaged in a different way
  const p = good.pieces[0];
  bad(JSON.stringify({ ...good, pieces: [
    { ...p, lab: 'no-such-lab', session: { ...p.session, lab: 'no-such-lab' } },
    { ...p, session: { ...p.session, lab: 'other' } },
    { ...p, session: { ...p.session, v: 7 } },
    { ...p, session: { ...p.session, seed: '' } },
    { ...p, session: { ...p.session, params: 'none' } },
    { ...p, session: null },
    'not an object',
    null,
  ] }));
});

test('pieces: damaged pieces are skipped, good ones kept, and hostile fields are dropped', () => {
  const p = exportPieces([{ name: 'Fine', lab: 'kuramoto', savedAt: 1, thumb: THUMB, session: movingPiece(10).session }]).pieces[0];
  const text = JSON.stringify({
    format: PIECE_FORMAT, formatVersion: 1,
    pieces: [
      p,
      { ...p, session: { ...p.session, v: 7 } },
      {
        ...p,
        name: `  ${'n'.repeat(200)}  `,
        thumb: 'javascript:alert(1)',
        extra: 'ignored',
        session: {
          ...p.session,
          params: { coupling: 3, 'bad key!': 1, nested: { a: 1 }, text: 'x'.repeat(500) },
          camera: 'sideways',
          palette: 12,
          sound: { scale: '<script>', tempo: 'fast' },
          paused: false,
        },
      },
    ],
  }).replace('"extra"', '"__proto__":{"polluted":true},"extra"');
  const parsed = parsePieces(text, { isKnownLab });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.pieces.length, 2);
  assert.equal(parsed.skipped, 1);
  const odd = parsed.pieces[1];
  assert.equal(odd.name.length, 60);
  assert.equal(odd.thumb, null);
  assert.equal(odd.extra, undefined);
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(odd), Object.prototype);
  assert.deepEqual(Object.keys(odd.session.params).sort(), ['coupling', 'text']);
  assert.equal(odd.session.params.text.length, 64);
  assert.equal(odd.session.camera, null);
  assert.equal(odd.session.palette, null);
  assert.equal(odd.session.sound.scale, 'pentatonic');
  assert.equal(odd.session.paused, true, 'imported pieces always open paused');
  // The lab clamps whatever parameters arrive to its own ranges when the piece is opened.
  assert.equal(readSession({ ...odd.session, params: { coupling: 500 } }, { labId: 'kuramoto', specs: SPECS }).params.coupling, 8);
});

test('acceptance: full storage refuses the save, says so, and loses nothing', () => {
  const { session } = movingPiece();
  const size = JSON.stringify(session).length;
  const store = createStore(quotaStorage(size * 3 + 400));
  const first = store.saveDetailed('kuramoto', 'One', session);
  const second = store.saveDetailed('kuramoto', 'Two', session);
  assert.ok(first.entry && second.entry);
  const before = JSON.stringify(store.listSaves());

  const third = store.saveDetailed('kuramoto', 'Three', session);
  const fourth = store.saveDetailed('kuramoto', 'Four', session);
  assert.equal(fourth.entry, null);
  assert.equal(fourth.reason, 'full');
  const kept = store.listSaves();
  assert.equal(JSON.stringify(kept.filter((s) => s.name === 'One' || s.name === 'Two')), before, 'earlier pieces are untouched');
  assert.equal(kept.length, third.entry ? 3 : 2);
  assert.equal(store.save('kuramoto', 'Five', session), null);
  // Autosave of the session in progress fails quietly too.
  assert.equal(store.saveSession('kuramoto', { ...session, state: { blob: 'x'.repeat(size * 4) } }), false);
  // Deleting makes room again.
  assert.equal(store.deleteSave(first.entry.id), true);
  assert.ok(store.saveDetailed('kuramoto', 'After delete', session).entry);
});

test('store: when space is tight the thumbnail is dropped before the save is refused', () => {
  const { session } = movingPiece();
  const size = JSON.stringify(session).length;
  const store = createStore(quotaStorage(size + 250));
  const result = store.saveDetailed('kuramoto', 'Tight', session, { thumb: THUMB });
  assert.equal(result.reason, 'no-thumb');
  assert.equal(result.entry.thumb, null);
  assert.equal(store.listSaves()[0].name, 'Tight');
});

test('store: the list stops at 60 pieces instead of silently dropping old ones', () => {
  let clock = 0;
  const store = createStore(memoryStorage(), { now: () => clock++ });
  for (let i = 0; i < MAX_SAVES; i++) assert.ok(store.save('kuramoto', `Piece ${i}`, { v: 2 }));
  const extra = store.saveDetailed('kuramoto', 'One too many', { v: 2 });
  assert.deepEqual(extra, { entry: null, reason: 'limit' });
  assert.equal(store.listSaves().length, MAX_SAVES);
  assert.equal(store.listSaves().at(-1).name, 'Piece 0', 'the oldest piece is still there');
});

test('pieces: importing into nearly full storage reports how far it got', () => {
  const { session } = movingPiece();
  const entries = Array.from({ length: 5 }, (_, i) => ({ name: `P${i}`, lab: 'kuramoto', savedAt: i, thumb: null, session }));
  const parsed = parsePieces(JSON.stringify(exportPieces(entries)), { isKnownLab });
  const store = createStore(quotaStorage(JSON.stringify(parsed.pieces[0].session).length * 2 + 600));
  const result = importPieces(store, parsed.pieces);
  assert.ok(result.added >= 1 && result.added < 5);
  assert.equal(result.stopped, 'full');
  assert.match(importMessage(result), /ran out of storage/);
  assert.equal(store.listSaves().length, result.added);
  assert.match(importMessage({ added: 0, withoutThumb: 0, stopped: 'full' }), /Nothing was imported/);
  assert.match(importMessage({ added: 2, withoutThumb: 1, stopped: null }, 1), /Imported 2 pieces\. 1 could not be read/);
});

test('palettes: ids are unique and ramps blend between their stops', () => {
  assert.equal(new Set(PALETTES.map((p) => p.id)).size, PALETTES.length);
  assert.equal(paletteById('nope').id, PALETTES[0].id);
  const p = paletteById('mono');
  assert.deepEqual(rgbAt(p, 0), [0x3f, 0x3f, 0x46]);
  assert.deepEqual(rgbAt(p, 1), [255, 255, 255]);
  assert.deepEqual(rgbAt(p, 5), [255, 255, 255]);
  assert.deepEqual(rgbAt(p, NaN), [0x3f, 0x3f, 0x46]);
  assert.equal(colourAt(p, 1), 'rgb(255, 255, 255)');
  assert.equal(colourAt(p, 1, 0.5), 'rgba(255, 255, 255, 0.5)');
  const table = lookupTable(p);
  assert.equal(table.length, 256);
  assert.equal(table[255] >>> 0, 0xffffffff);
});

test('codec: grids survive a round trip and damaged text is refused', () => {
  const bytes = Uint8Array.from({ length: 70000 }, (_, i) => (i * 31) & 255);
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
  assert.equal(base64ToBytes('not base64!!'), null);
  assert.equal(base64ToBytes(42), null);

  const grid = Float32Array.from({ length: 1024 }, (_, i) => i / 1023);
  const back = new Float32Array(1024);
  assert.equal(base64ToUnitFloats(unitFloatsToBase64(grid), back), true);
  for (let i = 0; i < grid.length; i++) assert.ok(Math.abs(back[i] - grid[i]) <= 1 / 510 + 1e-6);
  assert.equal(base64ToUnitFloats(unitFloatsToBase64(grid), new Float32Array(10)), false);

  const exact = [Math.PI, -1e-300, 1e300, 0, 0.1 + 0.2];
  assert.deepEqual(Array.from(base64ToFloats(floatsToBase64(exact), 5)), exact);
  assert.equal(base64ToFloats(floatsToBase64(exact), 4), null);
  assert.equal(base64ToFloats(floatsToBase64([NaN]), 1), null);
  assert.equal(base64ToFloats('AAAA', 1), null);
});

test('pieces: values that cannot become text or a number are skipped, not thrown', () => {
  const bad = { toString: 1, valueOf: 1 };
  const session = { v: 2, lab: 'kuramoto', seed: '1', params: {}, state: null };
  const good = { name: 'Good', lab: 'kuramoto', session };
  for (const damaged of [
    { ...good, name: bad }, { ...good, savedAt: bad }, { ...good, session: { ...session, sound: { tempo: bad } } },
  ]) {
    const text = JSON.stringify({ format: PIECE_FORMAT, formatVersion: 1, pieces: [damaged, good] });
    const result = parsePieces(text, { isKnownLab: () => true });
    assert.equal(result.ok, true);
    assert.deepEqual([result.pieces.length, result.skipped], [1, 1]);
  }
  const sim = createKuramoto({ seed: '1', count: 5 });
  sim.restore({ ...sim.snapshot(), t: bad });
  assert.equal(sim.time, 0);
});

test('store: saves changed by hand get a text name and only inline pictures', () => {
  const storage = memoryStorage();
  storage.setItem('wildmath:v1:saves', JSON.stringify([
    { id: 'a', lab: 'kuramoto', name: 5, thumb: 'https://example.com/x.png', session: {} },
  ]));
  const store = createStore(storage);
  assert.equal(store.getSave('a').name, 'Untitled');
  assert.equal(store.getSave('a').thumb, null);
  assert.equal(store.remix('a').entry.name, 'Untitled (remix)');
});

test('session and store: hostile values left in storage never throw', () => {
  const bad = { toString: 1, valueOf: 1 };
  const specs = [{ id: 'coupling', type: 'range', min: 0, max: 8, step: 0.1, value: 2 }];
  const session = { v: 2, lab: 'kuramoto', seed: '1', params: { coupling: 2 }, state: null };
  for (const damaged of [{ ...session, params: { coupling: bad } }, { ...session, sound: { tempo: bad } }]) {
    assert.doesNotThrow(() => readSession(damaged, { labId: 'kuramoto', specs }));
  }
  // Written as text, because JSON.stringify itself runs out of stack on nesting this deep.
  const nested = (text) => text.replaceAll('"DEEP"', '['.repeat(20000) + ']'.repeat(20000));
  const deep = 'DEEP';
  const storage = memoryStorage();
  storage.setItem('wildmath:v1:saves', nested(JSON.stringify([
    { id: 'date', lab: 'kuramoto', name: 'A', savedAt: bad, session },
    { id: 'lab', lab: bad, name: 'B', savedAt: 1, session },
    { id: 'deep', lab: 'kuramoto', name: 'C', savedAt: 1, session: { ...session, state: deep } },
    { id: 'extra', lab: 'kuramoto', name: 'E', savedAt: 1, session, extra: deep },
    { id: '\ud800', lab: 'kuramoto', name: 'F', savedAt: 1, session },
  ])));
  const store = createStore(storage);
  assert.deepEqual(store.listSaves().map((s) => [s.id, s.savedAt]), [['date', 0]]);
  assert.equal(store.remix('deep').reason, 'missing');
  const file = nested(JSON.stringify({ format: PIECE_FORMAT, formatVersion: 1, pieces: [{ name: 'D', lab: 'kuramoto', session: { ...session, state: deep } }] }));
  assert.equal(parsePieces(file, { isKnownLab: () => true }).ok, false);
});
