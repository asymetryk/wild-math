// Crack the key: the toy ciphers against published worked examples, exact key counts, a search
// that finds the planted key and only that key, and a simulation that replays exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TICKS_PER_SECOND, RATES, MAX_HAND, TUNE_TICKS, TUNE_REST, ECHO_TICKS, SBOX, INV_SBOX, gfMultiply, saesRoundKeys, saesRounds,
  saesDecryptRounds, saesEncrypt, saesDecrypt, caesar, PAD_SYMBOLS, padNumber, padText, padEncrypt, padDecrypt, CRIB, WORDS,
  PAD_WORDS, symbolDegree, tuneOf, searchBits, makePuzzle, consistentKeys, passesMark, createCracker,
} from '../site/js/labs/crack-the-key/model.js';
import { crackTheKeyLab as lab, crackMusic, keyCount, realTime, keyName, attemptText, bannerText, WARNING } from '../site/js/labs/crack-the-key/lab.js';
import { collectNotes } from '../site/js/core/music.js';
import { normalizeParams } from '../site/js/core/session.js';

const DT = 1 / 120;
const SEED = lab.defaultSeed;
const SEEDS = [SEED, '1', '2', '3', 'seven', 'wild', 'math', '42', '2718', 'a much longer seed'];
const hex = (v) => v.toString(16).toUpperCase().padStart(4, '0');
const defaults = (over = {}) => normalizeParams(lab.params, over);
const make = (over = {}, seed = SEED) => createCracker({ seed, params: defaults(over) });
const preset = (label) => {
  const found = lab.presets.find((p) => p.label === label);
  assert.ok(found, `preset ${label}`);
  return defaults(found.params);
};
/** Step until the search ends. Returns every event, in order. */
function finish(sim, limit = 2e6) {
  const events = [];
  for (let i = 0; i < limit && sim.status === 'searching'; i++) events.push(sim.step(DT));
  return events;
}
/** Guesses the machine has made after `ticks` frame steps at `rate` a second, if nothing stops it. */
const owed = (ticks, rate) => Math.floor((TICKS_PER_SECOND - 1 + ticks * rate) / TICKS_PER_SECOND);

// ---------- Simplified AES against its published examples

test('the S-box is the published table and the field arithmetic is GF(16) modulo x⁴ + x + 1', () => {
  assert.equal(SBOX.map((v) => v.toString(16).toUpperCase()).join(''), '94ABD1856203CEF7');
  assert.deepEqual(SBOX, [9, 4, 10, 11, 13, 1, 8, 5, 6, 2, 0, 3, 12, 14, 15, 7]);
  assert.deepEqual([...SBOX].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i), 'a permutation of 0 to 15');
  for (let n = 0; n < 16; n++) assert.equal(INV_SBOX[SBOX[n]], n);
  // x · x³ = x⁴ = x + 1, and x² · x² the same
  assert.equal(gfMultiply(2, 8), 3);
  assert.equal(gfMultiply(4, 4), 3);
  assert.equal(gfMultiply(4, 9), 2, 'x² (x³ + 1) = x⁵ + x² = x');
  for (let a = 0; a < 16; a++) {
    assert.equal(gfMultiply(a, 1), a);
    assert.equal(gfMultiply(a, 0), 0);
    if (a) assert.equal(Array.from({ length: 16 }, (_, b) => gfMultiply(a, b)).filter((v) => v === 1).length, 1, `${a} has exactly one inverse`);
    for (let b = 0; b < 16; b++) {
      assert.equal(gfMultiply(a, b), gfMultiply(b, a));
      for (let c = 0; c < 16; c += 5) assert.equal(gfMultiply(a, b ^ c), gfMultiply(a, b) ^ gfMultiply(a, c));
    }
  }
  // the mixing matrix [1 4; 4 1] times its stated inverse [9 2; 2 9] is the identity
  assert.equal(gfMultiply(1, 9) ^ gfMultiply(4, 2), 1);
  assert.equal(gfMultiply(1, 2) ^ gfMultiply(4, 9), 0);
});

test('the designers’ example: key A73B turns 6F6B (“ok”) into 0738', () => {
  // Musa, Schaefer and Wedig (2003), as set out in Holden's "A Simplified AES Algorithm"
  assert.deepEqual(saesRoundKeys(0xA73B).map(hex), ['A73B', '1C27', '7651']);
  assert.equal(hex(saesEncrypt(0x6F6B, 0xA73B)), '0738');
  assert.equal(hex(saesDecrypt(0x0738, 0xA73B)), '6F6B');
  assert.equal(String.fromCharCode(0x6F, 0x6B), 'ok');
});

test('a second published example, checked at every stage: key 4AF5 turns D728 into 24EC', () => {
  // S. Gordon, "Simplified AES example" (course notes, SIIT), which lists each intermediate state
  assert.deepEqual(saesRoundKeys(0x4AF5).map(hex), ['4AF5', 'DD28', '87AF']);
  const stages = saesRounds(0xD728, 0x4AF5);
  assert.deepEqual(stages.map((s) => hex(s.state)), ['D728', '9DDD', '2EEE', '2EEE', 'F633', '2B1B', 'A343', 'A343', '24EC']);
  assert.deepEqual(stages.map((s) => s.name), ['Message block', 'Add round key 0', 'Substitute nibbles', 'Shift rows', 'Mix columns', 'Add round key 1', 'Substitute nibbles', 'Shift rows', 'Add round key 2']);
  assert.equal(hex(saesEncrypt(0xD728, 0x4AF5)), '24EC');
  assert.equal(hex(saesDecrypt(0x24EC, 0x4AF5)), 'D728');
  // undoing it passes back through the same states in reverse
  const back = saesDecryptRounds(0x24EC, 0x4AF5).map((s) => hex(s.state));
  assert.deepEqual(back, ['24EC', 'A343', 'A343', '2B1B', 'F633', '2EEE', '2EEE', '9DDD', 'D728']);
});

test('decrypting undoes encrypting for every one of the 65,536 blocks, and for every key', () => {
  for (const key of [0x0000, 0xFFFF, 0xA73B, 0x4AF5, 0x1234, 0x8001]) {
    const seen = new Uint8Array(65536);
    for (let block = 0; block < 65536; block++) {
      const scrambled = saesEncrypt(block, key);
      assert.ok(scrambled >= 0 && scrambled <= 0xFFFF && Number.isInteger(scrambled));
      if (saesDecrypt(scrambled, key) !== block) assert.fail(`key ${hex(key)}, block ${hex(block)}`);
      seen[scrambled]++;
    }
    assert.ok(seen.every((count) => count === 1), `under key ${hex(key)} every scrambled block comes from exactly one block`);
  }
  for (let key = 0; key < 65536; key++) {
    for (const block of [0x6D73, 0x0000, 0xBEEF]) {
      if (saesDecrypt(saesEncrypt(block, key), key) !== block) assert.fail(`key ${hex(key)}, block ${hex(block)}`);
    }
  }
  for (const [block, key] of [[0x6F6B, 0xA73B], [0x0738, 0x4AF5], [0xFFFF, 0x0001]]) {
    const out = saesEncrypt(block, key);
    assert.equal(saesRounds(block, key).at(-1).state, out);
    assert.equal(saesDecryptRounds(out, key).at(-1).state, block);
  }
});

// ---------- Caesar and the pad

test('the Caesar shift moves letters round the alphabet and leaves the rest alone', () => {
  assert.equal(caesar('abc xyz', 3), 'def abc');
  assert.equal(caesar('msg:wild', 1), 'nth:xjme');
  assert.equal(caesar('hello, world!', 13), 'uryyb, jbeyq!');
  assert.equal(caesar('msg:wild', 26), 'msg:wild');
  assert.equal(caesar('msg:wild', 0), 'msg:wild');
  for (let shift = 0; shift < 26; shift++) assert.equal(caesar(caesar('msg:tune', shift), 26 - shift), 'msg:tune');
  assert.equal(new Set(Array.from({ length: 26 }, (_, shift) => caesar('msg:tune', shift))).size, 26, '26 different shifts');
});

test('the one-time pad: adding the key twice takes it off, and every key gives a different answer', () => {
  assert.equal(PAD_SYMBOLS.length, 32);
  assert.equal(new Set(PAD_SYMBOLS).size, 32);
  for (let n = 0; n < 1024; n++) assert.equal(padNumber(padText(n)), n);
  assert.equal(padEncrypt('ok', 0), 'ok');
  // o = 14 = 01110, k = 10 = 01010; key 11111 00001 flips them to 10001 = r and 01011 = l
  assert.equal(padEncrypt('ok', 0b1111100001), 'rl');
  for (const pair of PAD_WORDS) {
    assert.equal(pair.length, 2);
    for (const key of [0, 1, 513, 1023]) assert.equal(padDecrypt(padEncrypt(pair, key), key), pair);
  }
  // for any scrambled pair, the 1,024 keys give each of the 1,024 possible messages exactly once
  for (const scrambled of ['ok', 'zz', '?:']) {
    const answers = new Set();
    for (let key = 0; key < 1024; key++) answers.add(padDecrypt(scrambled, key));
    assert.equal(answers.size, 1024);
  }
  // and exactly one key turns any chosen message into any chosen scrambled pair
  for (const [message, scrambled] of [['hi', 'no'], ['go', 'go'], ['up', '!?']]) {
    const keys = [];
    for (let key = 0; key < 1024; key++) if (padEncrypt(message, key) === scrambled) keys.push(key);
    assert.deepEqual(keys, [padNumber(message) ^ padNumber(scrambled)]);
  }
});

// ---------- the puzzles

test('the number of keys is exactly 2 to the power of the secret bits, 26 for Caesar and 1,024 for the pad', () => {
  for (let bits = 4; bits <= 16; bits++) {
    const z = makePuzzle(SEED, 'saes', bits);
    assert.equal(z.size, 2 ** bits);
    assert.equal(BigInt(z.size), 2n ** BigInt(bits));
    assert.equal(z.cols * z.rows, z.size, 'one square for every key and none left over');
    assert.equal(z.known.length, 16 - bits);
    assert.equal(keyCount({ cipher: 'saes', bits }), z.size);
    assert.equal(searchBits('saes', bits), bits);
    if (bits > 4) assert.equal(z.size, 2 * makePuzzle(SEED, 'saes', bits - 1).size, 'one more bit doubles the keys');
  }
  assert.equal(makePuzzle(SEED, 'caesar').size, 26);
  assert.equal(keyCount({ cipher: 'caesar', bits: 8 }), 26);
  assert.equal(makePuzzle(SEED, 'pad').size, 1024);
  assert.equal(keyCount({ cipher: 'pad', bits: 8 }), 1024);
  assert.equal(searchBits('pad', 8), 10);
  assert.equal(searchBits('caesar', 8), 0);
});

test('every key has its own square, and one more bit adds a second board without moving the first', () => {
  for (const [cipher, bits] of [['caesar', 8], ['pad', 8], ['saes', 4], ['saes', 5], ['saes', 9], ['saes', 16]]) {
    const z = makePuzzle(SEED, cipher, bits);
    const seen = new Set();
    for (let i = 0; i < z.size; i++) {
      const [col, row] = z.cell(i);
      assert.ok(col >= 0 && col < z.cols && row >= 0 && row < z.rows, `${cipher} ${bits}: key ${i} is on the board`);
      assert.equal(z.indexAt(col, row), i);
      seen.add(row * z.cols + col);
    }
    assert.equal(seen.size, z.size);
    assert.equal(z.indexAt(-1, 0), -1);
    assert.equal(z.indexAt(z.cols, 0), -1);
    assert.equal(z.indexAt(0, z.rows), -1);
  }
  assert.equal(makePuzzle(SEED, 'caesar').indexAt(5, 3), -1, 'the last row of the Caesar board is two squares short');
  for (let bits = 4; bits < 16; bits++) {
    const small = makePuzzle(SEED, 'saes', bits);
    const big = makePuzzle(SEED, 'saes', bits + 1);
    for (let i = 0; i < small.size; i += Math.max(1, small.size >> 6)) assert.deepEqual(big.cell(i), small.cell(i));
    assert.equal(big.fullKey, small.fullKey, 'the same key, with one more bit of it kept secret');
    assert.equal(big.secret & (small.size - 1), small.secret);
    assert.equal(big.cols * big.rows, 2 * small.cols * small.rows);
  }
});

test('a puzzle is fixed by its seed and is what it says it is', () => {
  for (const seed of SEEDS) {
    const z = makePuzzle(seed, 'saes', 8);
    assert.deepEqual(makePuzzle(seed, 'saes', 8).scrambled, z.scrambled);
    assert.ok(z.message.startsWith(CRIB) && WORDS.includes(z.message.slice(4)) && z.message.length === 8);
    assert.equal(z.read(z.secret), z.message, 'the planted key gives the message back');
    assert.equal(`${z.known}${z.secretText(z.secret)}`, z.fullKey.toString(2).padStart(16, '0'));
    assert.equal(z.keyText(z.secret).replace(/ /g, ''), z.fullKey.toString(2).padStart(16, '0'));
    assert.equal(z.keyOf(z.secret), z.fullKey);
    // the scrambled blocks really are the message under the full key
    z.scrambled.forEach((block, at) => assert.equal(saesDecrypt(block, z.fullKey), (z.message.charCodeAt(2 * at) << 8) | z.message.charCodeAt(2 * at + 1)));
    const c = makePuzzle(seed, 'caesar');
    assert.ok(c.secret >= 1 && c.secret <= 25, 'never the shift that changes nothing');
    assert.equal(caesar(c.message, c.secret), c.scrambled);
    assert.equal(c.read(c.secret), c.message);
    assert.equal(c.read(0), c.scrambled);
    const p = makePuzzle(seed, 'pad');
    assert.ok(PAD_WORDS.includes(p.message));
    assert.equal(p.read(p.secret), p.message);
    assert.equal(padText(p.scrambled), padEncrypt(p.message, p.secret));
  }
  assert.equal(new Set(WORDS).size, WORDS.length);
  assert.ok(WORDS.every((word) => /^[a-z]{4}$/.test(word)));
  assert.notDeepEqual(makePuzzle('1', 'saes', 16).scrambled, makePuzzle('2', 'saes', 16).scrambled);
});

test('trying every key finds the planted key and only that key', () => {
  let falseCribs = 0;
  for (const seed of [...SEEDS, ...Array.from({ length: 30 }, (_, i) => `sweep-${i}`)]) {
    for (const bits of [4, 5, 8, 11, 16]) {
      const z = makePuzzle(seed, 'saes', bits);
      assert.deepEqual(consistentKeys(z), [z.secret], `seed ${seed}, ${bits} bits`);
      // the weaker test, "msg:" alone, is counted too, so that an accidental pass could not go unnoticed
      for (let i = 0; i < z.size; i++) if (i !== z.secret && z.fitsCrib(i)) falseCribs++;
    }
    const c = makePuzzle(seed, 'caesar');
    assert.deepEqual(consistentKeys(c), [c.secret]);
  }
  assert.equal(falseCribs, 0, 'no wrong key gave “msg:” in any of these 200 puzzles');
});

test('against the pad no key passes, because every key gives a readable answer', () => {
  for (const seed of SEEDS) {
    const z = makePuzzle(seed, 'pad');
    assert.deepEqual(consistentKeys(z), []);
    const answers = new Set();
    for (let i = 0; i < z.size; i++) {
      const text = z.read(i);
      assert.ok(text.length === 2 && PAD_SYMBOLS.includes(text[0]) && PAD_SYMBOLS.includes(text[1]));
      answers.add(text);
    }
    assert.equal(answers.size, 1024, 'each possible pair exactly once');
    assert.ok(answers.has(z.message));
  }
});

// ---------- the search

test('time advances by one frame step, and the first guess comes on the first step', () => {
  const sim = make();
  assert.equal(sim.time, 0);
  assert.equal(sim.tried, 0);
  assert.equal(sim.lastIndex, -1);
  const event = sim.step(DT);
  assert.equal(event.count, 1);
  assert.equal(sim.tried, 1);
  assert.equal(sim.lastIndex, 0);
  assert.equal(sim.lastBy, 'machine');
  assert.ok(Math.abs(sim.time - DT) < 1e-15);
  for (let i = 0; i < 119; i++) sim.step(DT);
  assert.equal(sim.time, 1);
});

test('the machine keeps its stated speed exactly, at every setting of the slider', () => {
  assert.deepEqual(RATES, [1, 2, 4, 8, 15, 30, 60, 120, 240, 480, 960, 1920, 3840]);
  RATES.forEach((rate, index) => {
    const sim = make({ bits: 16, rate: index, cracker: true }, 'no early win');
    const secret = sim.puzzle.secret;
    let total = 0;
    const ticks = Math.min(1200, Math.floor(((secret - 2) * TICKS_PER_SECOND) / rate));
    for (let t = 1; t <= ticks; t++) {
      total += sim.step(DT).count;
      if (total !== owed(t, rate)) assert.fail(`rate ${rate}: ${total} guesses after ${t} steps, expected ${owed(t, rate)}`);
    }
    assert.equal(sim.tried, total);
    assert.equal(sim.next, total);
    assert.equal(sim.rate, rate);
    if (ticks === 1200) assert.equal(total, 10 * rate, `${rate} a second for ten seconds, give or take none`);
  });
});

test('one press of Step is exactly one guess up to 120 a second, and a fixed number above that', () => {
  RATES.forEach((rate, index) => {
    const p = defaults({ bits: 16, rate: index });
    const sim = createCracker({ seed: 'no early win', params: p });
    const steps = Math.max(1, Math.round(lab.stepSeconds(p) / DT)); // as the frame works it out
    const perPress = rate <= 120 ? 1 : rate / 120;
    for (let press = 0; press < 12; press++) {
      let count = 0;
      for (let i = 0; i < steps; i++) count += sim.step(DT).count;
      assert.equal(count, perPress, `rate ${rate}, press ${press + 1}`);
    }
  });
});

test('the machine finds the key on the guess it should, at the moment it should, and then stops', () => {
  for (const [bits, rateIndex] of [[4, 1], [5, 0], [8, 4], [12, 9], [16, 12]]) {
    for (const seed of [SEED, 'wild', '42']) {
      const sim = make({ bits, rate: rateIndex }, seed);
      const z = sim.puzzle;
      const events = finish(sim);
      assert.equal(sim.status, 'solved');
      assert.equal(sim.solvedBy, 'machine');
      assert.equal(sim.key, z.secret);
      assert.equal(sim.falseMatch, false);
      assert.equal(sim.tried, z.secret + 1, 'keys 0 to the secret, each once');
      assert.equal(events.reduce((sum, e) => sum + e.count, 0), z.secret + 1);
      assert.equal(events.filter((e) => e.win).length, 1);
      assert.equal(events.at(-1).win, 'machine');
      // the first step on which the machine has been owed secret + 1 guesses
      const rate = RATES[rateIndex];
      let expected = 1;
      while (owed(expected, rate) < z.secret + 1) expected++;
      assert.equal(events.length, expected, `seed ${seed}, ${bits} bits at ${rate} a second`);
      assert.ok(events.length / 120 <= z.size / rate + 1 / 120, 'never longer than a full sweep');
      for (let i = 0; i < 500; i++) assert.equal(sim.step(DT).count, 0);
      assert.equal(sim.tried, z.secret + 1);
      assert.deepEqual(sim.tryKey(0), { ok: false, reason: 'solved' });
    }
  }
});

test('the Caesar search ends at the right shift', () => {
  for (const seed of SEEDS) {
    const sim = make({ cipher: 'caesar', rate: 1 }, seed);
    finish(sim);
    assert.equal(sim.status, 'solved');
    assert.equal(sim.key, sim.puzzle.secret);
    assert.equal(sim.puzzle.read(sim.key), sim.puzzle.message);
    assert.equal(sim.tried, sim.puzzle.secret + 1);
  }
});

test('the pad search tries all 1,024 keys, never claims a win, and ends having learned nothing', () => {
  for (const seed of [SEED, 'wild']) {
    const sim = createCracker({ seed, params: preset('The lock that can’t be picked') });
    const events = finish(sim);
    assert.equal(sim.status, 'exhausted');
    assert.equal(sim.solvedBy, 'none');
    assert.equal(sim.key, -1);
    assert.equal(sim.falseMatch, false);
    assert.equal(sim.tried, 1024);
    assert.equal(events.filter((e) => e.win).length, 0, 'never a win');
    assert.equal(events.filter((e) => e.done).length, 1);
    assert.ok(events.at(-1).done);
    assert.equal(events.length, 1024, '1,024 keys at 120 a second is 1,024 steps');
    assert.ok(events.every((e) => e.wrong === null && Array.isArray(e.pair) && e.pair.length === 2), 'every answer is sung as a message, none as a wrong key');
    assert.deepEqual(sim.tryKey(3), { ok: false, reason: 'exhausted' });
    // afterwards its answers are replayed in turn, one every half second
    const echoes = [];
    for (let i = 0; i < ECHO_TICKS * 6; i++) {
      const e = sim.step(DT);
      assert.equal(e.count, 0);
      if (e.echo) echoes.push([sim.echoIndex, e.echo]);
    }
    assert.equal(echoes.length, 6);
    assert.equal(new Set(echoes.map(([index]) => index)).size, 6);
    for (const [index, pair] of echoes) assert.deepEqual(pair, tuneOf(sim.puzzle.read(index)));
    assert.match(bannerText(sim), /learned nothing/);
  }
});

test('a guess by hand counts once, a wrong one gives no hint, and the right one wins for the person', () => {
  const sim = make({ bits: 5, rate: 0, cracker: false });
  const z = sim.puzzle;
  const wrong = (z.secret + 7) % 32;
  const first = sim.tryKey(wrong);
  assert.deepEqual(first, { ok: true, fit: false, repeat: false, text: z.read(wrong) });
  assert.notEqual(first.text, z.message);
  assert.equal(sim.tried, 1);
  assert.ok(sim.isTried(wrong));
  assert.deepEqual(sim.tryKey(wrong), { ok: true, fit: false, repeat: true, text: z.read(wrong) });
  assert.equal(sim.tried, 1, 'trying the same key again does not count twice');
  for (const bad of [-1, 32, 1.5, NaN, '3', null, undefined]) assert.deepEqual(sim.tryKey(bad), { ok: false, reason: 'range' });
  const report = sim.step(DT);
  assert.deepEqual(report.hand, { index: wrong, fit: false, repeat: true });
  assert.deepEqual(report.wrong, { index: wrong, shade: z.shade(wrong) });
  assert.equal(report.count, 0, 'the machine is switched off');
  const win = sim.tryKey(z.secret);
  assert.deepEqual(win, { ok: true, fit: true, repeat: false, text: z.message });
  assert.equal(sim.status, 'solved');
  assert.equal(sim.solvedBy, 'you');
  assert.equal(sim.key, z.secret);
  assert.equal(sim.tried, 2);
  assert.equal(sim.step(DT).win, 'you');
  assert.equal(sim.step(DT).win, null, 'reported once');
  assert.deepEqual(sim.tryKey(wrong), { ok: false, reason: 'solved' });
});

test('the person and the machine share one board, and whoever gets there first is named', () => {
  // the person wins: the machine stops and is not credited
  const a = make({ bits: 8, rate: 0 });
  for (let i = 0; i < 200; i++) a.step(DT);
  assert.equal(a.next, 2);
  a.tryKey(a.puzzle.secret);
  for (let i = 0; i < 2000; i++) assert.equal(a.step(DT).count, 0);
  assert.equal(a.solvedBy, 'you');
  assert.equal(a.next, 2);
  assert.equal(a.tried, 3);
  assert.match(bannerText(a), /^You found the key/);
  // the machine wins: a hand guess ahead of it is counted once when the machine passes it
  const b = make({ bits: 5, rate: 3 });
  const ahead = (b.puzzle.secret + 1) % 32;
  const behind = b.puzzle.secret > 0 ? 0 : 1;
  b.tryKey(ahead);
  finish(b);
  assert.equal(b.solvedBy, 'machine');
  assert.equal(b.tried, b.puzzle.secret + 1 + (ahead > b.puzzle.secret ? 1 : 0));
  assert.match(bannerText(b), /^The machine found the key/);
  assert.notEqual(bannerText(a).slice(0, 20), bannerText(b).slice(0, 20), 'the two endings read differently');
  assert.ok(behind >= 0);
});

test('a person may try at most 256 keys by hand in one puzzle', () => {
  const sim = make({ bits: 16, cracker: false });
  const secret = sim.puzzle.secret;
  let index = 0;
  for (let n = 0; n < MAX_HAND; n++) {
    if (index === secret) index++;
    assert.equal(sim.tryKey(index++).ok, true);
  }
  if (index === secret) index++;
  assert.deepEqual(sim.tryKey(index), { ok: false, reason: 'full' });
  assert.equal(sim.tryKey(0 === secret ? 1 : 0).repeat, true, 'a key already tried may be looked at again');
  assert.equal(sim.tried, MAX_HAND);
  assert.ok(JSON.stringify(sim.snapshot()).length < 2500, 'and the saved state stays small');
});

test('with the machine switched off nothing is tried, though the clock runs', () => {
  const sim = make({ cracker: false });
  for (let i = 0; i < 600; i++) assert.equal(sim.step(DT).count, 0);
  assert.equal(sim.tried, 0);
  assert.equal(sim.time, 5);
  assert.equal(sim.cracker, false);
  sim.setParams(defaults({ cracker: true }));
  assert.equal(sim.step(DT).count, 1);
});

test('changing speed keeps the progress; changing the lock or the key size sets a new puzzle', () => {
  const sim = make({ bits: 12, rate: 6 }, 'changes');
  for (let i = 0; i < 240; i++) sim.step(DT);
  const tried = sim.tried;
  assert.equal(tried, Math.min(120, sim.puzzle.secret + 1));
  sim.setParams(defaults({ bits: 12, rate: 2 }));
  assert.equal(sim.tried, tried);
  sim.setParams(defaults({ bits: 13, rate: 2 }));
  assert.equal(sim.puzzle.size, 8192);
  assert.equal(sim.tried, 0);
  assert.equal(sim.status, 'searching');
  assert.equal(sim.time, 2, 'the clock keeps counting');
  sim.step(DT);
  sim.setParams(defaults({ cipher: 'caesar', bits: 13 }));
  assert.equal(sim.puzzle.size, 26);
  assert.equal(sim.tried, 0);
  sim.step(DT);
  sim.setParams(defaults({ cipher: 'caesar', bits: 6 }));
  assert.equal(sim.tried, 1, 'the bits slider means nothing to the Caesar lock');
  // settings from nowhere are tidied, never trusted
  sim.setParams({ cipher: 'des', bits: 99, rate: -4, cracker: 'yes' });
  assert.equal(sim.puzzle.cipher, 'saes');
  assert.equal(sim.puzzle.size, 65536);
  assert.equal(sim.rate, 1);
  const odd = createCracker({ seed: SEED, params: { bits: NaN, rate: Infinity } });
  assert.equal(odd.puzzle.size, 256);
  assert.equal(odd.rate, 15);
});

test('the same seed and settings replay the same search, event for event', () => {
  for (const over of [{}, { bits: 16, rate: 12 }, { cipher: 'pad', rate: 9 }, { cipher: 'caesar', rate: 2 }]) {
    const a = make(over);
    const b = make(over);
    for (let i = 0; i < 1500; i++) assert.deepEqual(a.step(DT), b.step(DT));
    assert.deepEqual(a.snapshot(), b.snapshot());
  }
  assert.notEqual(make({ bits: 16 }, 'one').puzzle.fullKey, make({ bits: 16 }, 'two').puzzle.fullKey);
});

test('reset goes back to the start of the same puzzle', () => {
  const sim = make({ bits: 6, rate: 5 });
  const start = JSON.stringify(sim.snapshot());
  sim.tryKey(40);
  finish(sim);
  for (let i = 0; i < 100; i++) sim.step(DT);
  sim.reset();
  assert.equal(JSON.stringify(sim.snapshot()), start);
  assert.equal(sim.time, 0);
  assert.equal(sim.tried, 0);
  assert.equal(sim.status, 'searching');
  assert.deepEqual(sim.hand, []);
});

test('a snapshot restores the search exactly, in the middle, after a win and after a finished pad', () => {
  const cases = [
    [{ bits: 10, rate: 5 }, 333, [900, 7, 512]],
    [{ bits: 4, rate: 1 }, 3000, []],
    [{ bits: 8, rate: 0 }, 50, ['secret']],
    [{ cipher: 'pad', rate: 10 }, 700, [1000]],
    [{ cipher: 'caesar', rate: 0 }, 400, [25]],
  ];
  for (const [over, steps, hands] of cases) {
    const a = make(over);
    for (const index of hands) a.tryKey(index === 'secret' ? a.puzzle.secret : index);
    for (let i = 0; i < steps; i++) a.step(DT);
    const saved = JSON.parse(JSON.stringify(a.snapshot()));
    const text = JSON.stringify(saved);
    assert.ok(text.length < 400, `small: ${text.length} characters`);
    assert.ok(!/null|NaN|Infinity/.test(text), text);
    const b = make(over);
    assert.equal(b.restore(saved), true);
    assert.deepEqual(b.snapshot(), saved);
    for (const name of ['time', 'status', 'solvedBy', 'key', 'next', 'tried', 'lastIndex', 'lastBy', 'echoIndex', 'falseMatch']) assert.deepEqual(b[name], a[name], name);
    assert.deepEqual(b.hand, a.hand);
    for (let i = 0; i < 900; i++) assert.deepEqual(b.step(DT), a.step(DT));
    assert.deepEqual(b.snapshot(), a.snapshot());
  }
});

test('restore refuses anything that is not a true record of this puzzle, and leaves the search as it was', () => {
  const sim = make({ bits: 8, rate: 4 });
  const z = sim.puzzle;
  for (let i = 0; i < 40; i++) sim.step(DT);
  const good = sim.snapshot();
  const before = JSON.stringify(good);
  const wrongKey = z.secret === 3 ? 4 : 3;
  const bad = [
    null, undefined, 42, 'text', [], {}, { t: 'x' }, { t: 1, state: 'junk' },
    { ...good, v: 2 },
    { ...good, c: 'pad' },
    { ...good, n: 9 },
    { ...good, t: -1 },
    { ...good, t: 1.5 },
    { ...good, acc: 120 },
    { ...good, acc: NaN },
    { ...good, next: 257 },
    { ...good, next: z.secret + 1 }, // "still searching" although the machine has passed the key
    { ...good, hand: [z.secret] }, // "still searching" although the key was tried by hand
    { ...good, hand: [300] },
    { ...good, hand: [5, 5] },
    { ...good, hand: 'all of them' },
    { ...good, hand: Array.from({ length: 257 }, (_, i) => i) },
    { ...good, status: 'solved', by: 'machine', key: wrongKey, next: wrongKey + 1, li: wrongKey, lb: 'machine' }, // a win with a key that does not fit
    { ...good, status: 'solved', by: 'you', key: wrongKey, hand: [wrongKey] },
    { ...good, status: 'solved', by: 'you', key: z.secret, hand: [], next: Math.min(good.next, z.secret) }, // a win with a key nobody tried
    { ...good, status: 'solved', by: 'none', key: z.secret },
    { ...good, status: 'exhausted' }, // not every key tried
    { ...good, status: 'won' },
    { ...good, by: 'machine' },
    { ...good, key: 3 },
    { ...good, at: good.t + 1 },
    { ...good, li: 255 }, // "latest key tried" is one that has not been tried
    { ...good, li: -1 },
    { ...good, lb: 'nobody' },
  ];
  for (const junk of bad) {
    assert.equal(sim.restore(junk), false, JSON.stringify(junk)?.slice(0, 120));
    assert.equal(JSON.stringify(sim.snapshot()), before);
  }
  assert.equal(sim.restore(good), true);
  // true records of a win are accepted
  const hand = make({ bits: 8, rate: 4 });
  hand.tryKey(z.secret);
  assert.equal(make({ bits: 8, rate: 4 }).restore(hand.snapshot()), true);
  const machine = make({ bits: 8, rate: 4 });
  finish(machine);
  assert.equal(make({ bits: 8, rate: 4 }).restore(machine.snapshot()), true);
  assert.equal(make({ bits: 9, rate: 4 }).restore(machine.snapshot()), false, 'a record of a different puzzle');
  assert.equal(make({ bits: 8, rate: 4 }, 'another seed').restore(machine.snapshot()), make({ bits: 8 }, 'another seed').puzzle.secret === z.secret);
});

test('no setting at either end of its slider gives a number that is not finite', () => {
  for (const cipher of ['caesar', 'saes', 'pad']) {
    for (const bits of [4, 16]) {
      for (const rate of [0, 12]) {
        for (const [real, power] of [[8, 3], [8, 21], [256, 3], [256, 21]]) {
          const p = defaults({ cipher, bits, rate, real, power });
          const sim = createCracker({ seed: SEED, params: p });
          for (let i = 0; i < 300; i++) sim.step(DT);
          const text = JSON.stringify(sim.snapshot());
          assert.ok(!/null|NaN|Infinity/.test(text), text);
          const readout = lab.readout(sim, p);
          for (const spec of lab.readouts) assert.ok(readout[spec.id] && !/NaN|Infinity|undefined|null/.test(readout[spec.id]), `${spec.id}: ${readout[spec.id]}`);
          for (const spec of lab.params) {
            assert.ok(!/NaN|Infinity|undefined/.test(spec.hint(p)), spec.hint(p));
            if (spec.format) assert.ok(!/NaN|Infinity|undefined/.test(spec.format(p[spec.id], p)));
          }
          assert.ok(Number.isFinite(lab.stepSeconds(p)) && lab.stepSeconds(p) > 0);
          assert.ok(!/NaN|Infinity|undefined/.test(lab.stepLabel(sim) + bannerText(sim) + lab.describe(p, SEED)));
        }
      }
    }
  }
});

// ---------- sound

test('a low beat marks half way and each doubling of the keys tried', () => {
  assert.equal(passesMark(0, 1, 256), true);
  assert.equal(passesMark(1, 2, 256), true);
  assert.equal(passesMark(2, 3, 256), false);
  assert.equal(passesMark(3, 4, 256), true);
  assert.equal(passesMark(5, 7, 256), false);
  assert.equal(passesMark(100, 200, 256), true, '128 is in between');
  assert.equal(passesMark(12, 13, 26), true, 'half of 26');
  assert.equal(passesMark(4, 4, 16), false);
  assert.equal(passesMark(9, 3, 16), false);
  const sim = make({ bits: 16, rate: 7 }, 'no early win');
  const beats = [];
  for (let i = 1; i <= 70 && sim.status === 'searching'; i++) if (sim.step(DT).beat) beats.push(sim.tried);
  assert.deepEqual(beats, [1, 2, 4, 8, 16, 32, 64].filter((n) => n <= sim.puzzle.secret + 1));
});

test('the message sings the same tune before it is scrambled and after it is recovered', () => {
  assert.equal(symbolDegree('a'), 1);
  assert.equal(symbolDegree('z'), 14);
  assert.equal(symbolDegree(':'), 0);
  assert.equal(symbolDegree('·'), 0);
  for (let code = 98; code <= 122; code++) assert.ok(symbolDegree(String.fromCharCode(code)) >= symbolDegree(String.fromCharCode(code - 1)), 'later letters are never lower');
  for (const [over, seed] of [[{ bits: 6, rate: 6 }, SEED], [{ bits: 6, rate: 6 }, 'wild'], [{ cipher: 'caesar', rate: 3 }, SEED]]) {
    const sim = make(over, seed);
    const message = sim.puzzle.message;
    const before = tuneOf(message); // from the message as it was written
    finish(sim);
    const after = [];
    const cycle = TUNE_TICKS * (message.length + TUNE_REST);
    for (let i = 0; i < 2 * cycle; i++) {
      const e = sim.step(DT);
      if (e.tune) {
        assert.equal(e.tune.length, message.length);
        after.push(e.tune.degree);
      }
    }
    assert.deepEqual(after, [...before, ...before], 'played twice through, with a rest between');
    assert.deepEqual(sim.puzzle.tune(sim.key), before);
    assert.notDeepEqual(sim.puzzle.tune((sim.key + 1) % sim.puzzle.size), before, 'a wrong key sings something else');
  }
});

test('the music: wrong keys are quiet, a win chimes, and the first preset is heard at once', () => {
  assert.ok(crackMusic.mappings.length >= 2 && crackMusic.hint.length > 20);
  assert.equal(crackMusic.notes(null), null);
  assert.equal(crackMusic.notes({ count: 0, wrong: null, pair: null, hand: null, beat: false, win: null, done: false, tune: null, echo: null }), null);
  const wrong = crackMusic.notes({ wrong: { index: 5, shade: 200 } });
  assert.equal(wrong.length, 1);
  assert.ok(wrong[0].gain < 0.15 && wrong[0].length < 0.15, 'short and quiet');
  const win = crackMusic.notes({ win: 'machine' });
  assert.ok(win.length === 2 && win.every((note) => note.gain > 2 * wrong[0].gain));
  assert.equal(crackMusic.notes({ pair: [3, 9] }).length, 2);
  for (const notes of [wrong, win, crackMusic.notes({ beat: true, tune: { position: 0, length: 1, degree: 4 }, echo: [1, 2] })]) {
    for (const note of notes) assert.ok(Object.values(note).every(Number.isFinite) && Math.abs(note.pan) <= 1 && note.degree >= 0);
  }
  for (const [name, params, least] of [['defaults', defaults(), 5], ...lab.presets.map((p) => [p.label, defaults(p.params), 3])]) {
    const run = () => collectNotes({ sim: createCracker({ seed: SEED, params }), music: crackMusic, params, steps: 15 * 120 });
    const notes = run();
    assert.ok(notes.length >= least, `${name}: ${notes.length} notes in 15 seconds`);
    assert.deepEqual(run(), notes, `${name}: the same notes every time`);
    assert.ok(notes[0].t <= 2.5, `${name}: first note at ${notes[0].t} s`);
  }
});

// ---------- the lab's own figures and words

test('the times quoted in the presets and hints are the times the search takes', () => {
  const sweep = (label) => { const p = preset(label); return keyCount(p) / RATES[p.rate]; };
  assert.equal(sweep('Sixteen keys'), 8);
  assert.equal(sweep('One more bit'), 16);
  assert.ok(Math.abs(sweep('Eight bits') - 17.07) < 0.01);
  assert.ok(Math.abs(sweep('All sixteen bits') - 17.07) < 0.01);
  assert.equal(sweep('Caesar’s shift'), 13);
  assert.equal(sweep('You against the machine'), 32);
  assert.ok(Math.abs(sweep('The lock that can’t be picked') - 8.53) < 0.01);
  assert.match(lab.params.find((s) => s.id === 'rate').hint(preset('Sixteen keys')), /all 16 keys takes 8 seconds .* exactly one key/);
  assert.match(lab.params.find((s) => s.id === 'rate').hint(preset('All sixteen bits')), /all 65,536 keys takes 17 seconds .* Step tries 32 keys/);
  assert.equal(realTime(defaults()), '5.4 × 10²¹ years');
  assert.equal(realTime(preset('Real size')), '5.4 trillion years');
  assert.equal(realTime(defaults({ real: 56 })), '1.1 years');
  assert.equal(realTime(defaults({ real: 80 })), '19 million years');
  assert.equal(realTime(defaults({ real: 256, power: 21 })), '1.8 × 10⁴⁸ years');
  assert.equal(lab.params.find((s) => s.id === 'bits').format(16), '16 bits: 65,536 keys');
  assert.equal(lab.params.find((s) => s.id === 'rate').format(0), '1 guess a second');
  assert.equal(lab.params.find((s) => s.id === 'rate').format(12), '3,840 guesses a second');
  assert.equal(lab.params.find((s) => s.id === 'power').format(18), '10¹⁸ guesses a second');
  // every preset really does what its note says: the machine wins the cipher presets, and never the pad
  for (const p of lab.presets) {
    const sim = createCracker({ seed: SEED, params: defaults(p.params) });
    finish(sim);
    assert.equal(sim.status, defaults(p.params).cipher === 'pad' ? 'exhausted' : 'solved', p.label);
  }
});

test('the words on the page name the key, the attempt and the two endings', () => {
  const sim = make({ bits: 6, rate: 0 });
  const z = sim.puzzle;
  assert.match(bannerText(sim), /^Nothing tried yet/);
  assert.equal(keyName(z, 5), 'key 00 0101');
  assert.equal(keyName(makePuzzle(SEED, 'caesar'), 7), 'shift 7');
  assert.equal(keyName(makePuzzle(SEED, 'pad'), 33), 'key 00001 00001');
  const wrong = z.secret === 0 ? 1 : 0;
  assert.match(attemptText(sim, wrong), /^Key [01 ]+ gives “.{8}”: wrong\.$/);
  assert.equal(attemptText(sim, z.secret), `Key ${z.secretText(z.secret).replace(/\B(?=(.{4})+$)/g, ' ')} gives “${z.message}”: it fits.`);
  sim.step(DT);
  assert.match(lab.stepLabel(sim), /^Tried: Key 00 0000 gives “.{8}”: (wrong|it fits)\. 1 of 64 tried\.$/);
  const pad = make({ cipher: 'pad' });
  pad.step(DT);
  assert.match(attemptText(pad, 0), /readable, like every other answer\.$/);
  const off = make({ cracker: false });
  assert.match(lab.stepLabel(off), /switched off/);
  assert.equal(lab.readout(make(), defaults()).tried, '0 of 256');
  assert.equal(lab.readout(make(), defaults()).latest, 'none yet');
  assert.equal(lab.describe(defaults(), '7'), 'Simplified AES · 8 secret bits · seed 7');
  assert.equal(lab.describe(defaults({ cipher: 'pad' }), '7'), 'One-time pad · seed 7');
});

test('the page says plainly that these are toys, and its copy has no long dashes', () => {
  assert.equal(WARNING, 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.');
  const files = ['site/js/labs/crack-the-key/lab.js', 'site/js/labs/crack-the-key/model.js', 'site/js/explore/crack-the-key.js', 'site/labs/crack-the-key.html',
    'site/css/labs/crack-the-key.css', 'site/js/labs/shared/key-scale.js', 'site/js/labs/shared/scale-meter.js'];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(!text.includes('\u2014'), `${file} has an em dash`);
  }
  const labText = readFileSync(new URL('../site/js/labs/crack-the-key/lab.js', import.meta.url), 'utf8');
  assert.ok(labText.includes('aux.append(h(\'p\', { class: \'ck-warning\' }, WARNING)'), 'the warning is always on the page, not inside a folded panel');
  // the real-size control says that nothing is searched at that size
  assert.match(lab.params.find((s) => s.id === 'real').hint(defaults()), /Nothing is searched here/);
  assert.match(lab.params.find((s) => s.id === 'bits').hint(defaults()), /given away, on purpose/);
  assert.match(lab.params.find((s) => s.id === 'power').hint(defaults()), /An assumption you choose, not a measurement/);
});
