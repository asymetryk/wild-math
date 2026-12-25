// Crack the key: three toy locks and a search that tries every key. Mathematics only, no DOM.
//
// The locks:
//   caesar  shift every letter along the alphabet: 26 keys.
//   saes    Simplified AES (Musa, Schaefer and Wedig, 2003): a published teaching cipher with
//           a 16-bit block, a 16-bit key and two rounds built from the same steps as real AES.
//           The lab gives some key bits away so that only 2^bits keys are left to search.
//   pad     a one-time pad on two 5-bit letters: 1,024 keys, and every one gives a readable answer.
//
// These are toys. They protect nothing.

import { stream } from '../../core/rng.js';

export const TICKS_PER_SECOND = 120; // the frame always steps by 1/120 s
/** Guesses a second for each position of the speed slider. Up to 120 a second, one Step is one guess. */
export const RATES = [1, 2, 4, 8, 15, 30, 60, 120, 240, 480, 960, 1920, 3840];
export const MAX_HAND = 256; // keys a person may try by hand in one puzzle
export const TUNE_TICKS = 30; // a letter of the recovered message sounds every quarter second
export const TUNE_REST = 4; // silent letters before the message repeats
export const ECHO_TICKS = 60; // after a finished pad search, one of its answers is replayed every half second
export const CIPHERS = ['caesar', 'saes', 'pad'];
const START_ACC = TICKS_PER_SECOND - 1; // so the first guess comes on the first step

// ---------- Simplified AES

/** The S-box as published, for nibbles 0 to F. */
export const SBOX = [0x9, 0x4, 0xA, 0xB, 0xD, 0x1, 0x8, 0x5, 0x6, 0x2, 0x0, 0x3, 0xC, 0xE, 0xF, 0x7];
export const INV_SBOX = (() => { const inverse = new Array(16); SBOX.forEach((out, nibble) => { inverse[out] = nibble; }); return inverse; })();

/** Multiply two nibbles as polynomials over GF(2), reduced modulo x⁴ + x + 1. */
export function gfMultiply(a, b) {
  let product = 0;
  let x = a & 15;
  for (let bit = 0; bit < 4; bit++) {
    if ((b >> bit) & 1) product ^= x;
    x <<= 1;
    if (x & 0x10) x ^= 0x13;
  }
  return product & 15;
}
const TIMES = [2, 4, 9].reduce((tables, k) => { tables[k] = Array.from({ length: 16 }, (_, n) => gfMultiply(k, n)); return tables; }, {});

const substitute = (w, box) => (box[(w >> 12) & 15] << 12) | (box[(w >> 8) & 15] << 8) | (box[(w >> 4) & 15] << 4) | box[w & 15];
/** Shift rows: the second and fourth nibbles change places. It is its own inverse. */
const shiftRows = (w) => (w & 0xF0F0) | ((w & 0x0F00) >> 8) | ((w & 0x000F) << 8);
/** Mix columns: each pair of nibbles is multiplied by the matrix [1 4; 4 1]. */
function mixColumns(w) {
  const [a, b, c, d] = [(w >> 12) & 15, (w >> 8) & 15, (w >> 4) & 15, w & 15];
  return ((a ^ TIMES[4][b]) << 12) | ((TIMES[4][a] ^ b) << 8) | ((c ^ TIMES[4][d]) << 4) | (TIMES[4][c] ^ d);
}
/** The inverse matrix is [9 2; 2 9]. */
function unmixColumns(w) {
  const [a, b, c, d] = [(w >> 12) & 15, (w >> 8) & 15, (w >> 4) & 15, w & 15];
  return ((TIMES[9][a] ^ TIMES[2][b]) << 12) | ((TIMES[2][a] ^ TIMES[9][b]) << 8) | ((TIMES[9][c] ^ TIMES[2][d]) << 4) | (TIMES[2][c] ^ TIMES[9][d]);
}

/** The three 16-bit round keys made from a 16-bit key. */
export function saesRoundKeys(key) {
  const w0 = (key >> 8) & 0xFF;
  const w1 = key & 0xFF;
  // swap the two nibbles of a word, then put each through the S-box
  const g = (w) => (SBOX[w & 15] << 4) | SBOX[(w >> 4) & 15];
  const w2 = w0 ^ 0x80 ^ g(w1);
  const w3 = w2 ^ w1;
  const w4 = w2 ^ 0x30 ^ g(w3);
  const w5 = w4 ^ w3;
  return [key & 0xFFFF, (w2 << 8) | w3, (w4 << 8) | w5];
}

/** Every stage of encrypting one 16-bit block, in order: [{ name, state }]. The last state is the ciphertext. */
export function saesRounds(block, key) {
  const [k0, k1, k2] = saesRoundKeys(key);
  const stages = [{ name: 'Message block', state: block & 0xFFFF }];
  const then = (name, state) => { stages.push({ name, state }); return state; };
  let s = then('Add round key 0', (block & 0xFFFF) ^ k0);
  s = then('Substitute nibbles', substitute(s, SBOX));
  s = then('Shift rows', shiftRows(s));
  s = then('Mix columns', mixColumns(s));
  s = then('Add round key 1', s ^ k1);
  s = then('Substitute nibbles', substitute(s, SBOX));
  s = then('Shift rows', shiftRows(s));
  then('Add round key 2', s ^ k2);
  return stages;
}

/** Every stage of decrypting one block: the same steps undone in reverse order. */
export function saesDecryptRounds(block, key) {
  const [k0, k1, k2] = saesRoundKeys(key);
  const stages = [{ name: 'Scrambled block', state: block & 0xFFFF }];
  const then = (name, state) => { stages.push({ name, state }); return state; };
  let s = then('Add round key 2', (block & 0xFFFF) ^ k2);
  s = then('Shift rows back', shiftRows(s));
  s = then('Substitute back', substitute(s, INV_SBOX));
  s = then('Add round key 1', s ^ k1);
  s = then('Mix columns back', unmixColumns(s));
  s = then('Shift rows back', shiftRows(s));
  s = then('Substitute back', substitute(s, INV_SBOX));
  then('Add round key 0', s ^ k0);
  return stages;
}

export function saesEncrypt(block, key) {
  const [k0, k1, k2] = saesRoundKeys(key);
  let s = (block & 0xFFFF) ^ k0;
  s = mixColumns(shiftRows(substitute(s, SBOX))) ^ k1;
  return shiftRows(substitute(s, SBOX)) ^ k2;
}

export function saesDecrypt(block, key) {
  const [k0, k1, k2] = saesRoundKeys(key);
  let s = substitute(shiftRows((block & 0xFFFF) ^ k2), INV_SBOX) ^ k1;
  s = substitute(shiftRows(unmixColumns(s)), INV_SBOX);
  return s ^ k0;
}

// ---------- Caesar and the one-time pad

/** Shift each small letter `shift` places along the alphabet, wrapping round. Other characters are left alone. */
export function caesar(text, shift) {
  const k = ((Math.round(shift) % 26) + 26) % 26;
  let out = '';
  for (const ch of String(text)) {
    const code = ch.charCodeAt(0);
    out += code >= 97 && code <= 122 ? String.fromCharCode(97 + ((code - 97 + k) % 26)) : ch;
  }
  return out;
}

/** The pad's 32 symbols, one for each 5-bit number: the alphabet and six punctuation marks. */
export const PAD_SYMBOLS = 'abcdefghijklmnopqrstuvwxyz.,?!-:';

/** Two symbols as one 10-bit number, and back. */
export const padNumber = (pair) => (PAD_SYMBOLS.indexOf(pair[0]) << 5) | PAD_SYMBOLS.indexOf(pair[1]);
export const padText = (number) => PAD_SYMBOLS[(number >> 5) & 31] + PAD_SYMBOLS[number & 31];
/** A one-time pad adds the key to the message bit by bit (XOR). Doing it again takes the key off. */
export const padEncrypt = (pair, key) => padText(padNumber(pair) ^ (key & 1023));
export const padDecrypt = padEncrypt;

// ---------- the puzzle a seed sets

export const CRIB = 'msg:'; // every message starts like this, and the eavesdropper knows it
export const WORDS = ['wild', 'math', 'tune', 'fern', 'tide', 'moth', 'lark', 'wren', 'salt', 'opal', 'dusk', 'reed', 'kite', 'plum', 'jazz', 'ruby', 'echo', 'snow', 'wave', 'lime', 'coal', 'iris', 'frog', 'oboe'];
export const PAD_WORDS = ['hi', 'no', 'ok', 'go', 'up', 'we', 'me', 'so', 'yo', 'ah', 'oh', 'be', 'do', 'it', 'on', 'us'];

const pick = (seed, label, count) => Math.floor(stream(seed, `crack-the-key:${label}`)() * count);
const bitsOf = (value, width) => value.toString(2).padStart(width, '0');
const inFours = (text) => text.replace(/(.{4})(?=.)/g, '$1 ');
const hex4 = (value) => value.toString(16).toUpperCase().padStart(4, '0');
/** A byte as a character people can read; anything unprintable becomes a middle dot. */
const shown = (code) => (code >= 0x20 && code <= 0x7E ? String.fromCharCode(code) : '·');

/**
 * The scale step a symbol sings: a to z climb from step 1 to step 14, and anything else is the
 * low root note. The same rule is used before encryption and after decryption.
 */
export function symbolDegree(ch) {
  const code = String(ch).charCodeAt(0);
  return code >= 97 && code <= 122 ? 1 + Math.floor(((code - 97) * 13) / 25) : 0;
}
export const tuneOf = (text) => [...String(text)].map(symbolDegree);

/** Z-order: even bits of the key number give the column, odd bits the row, so one more bit puts a second board beside or below the first. */
function zCell(index) {
  let col = 0;
  let row = 0;
  for (let j = 0; j < 8; j++) {
    col |= ((index >> (2 * j)) & 1) << j;
    row |= ((index >> (2 * j + 1)) & 1) << j;
  }
  return [col, row];
}
function zIndex(col, row) {
  let index = 0;
  for (let j = 0; j < 8; j++) {
    index |= ((col >> j) & 1) << (2 * j);
    index |= ((row >> j) & 1) << (2 * j + 1);
  }
  return index;
}

/** How many key bits the search covers for these settings (0 for Caesar, whose 26 keys are not a power of two). */
export const searchBits = (cipher, bits) => (cipher === 'saes' ? bits : cipher === 'pad' ? 10 : 0);

/**
 * The puzzle for a seed and a lock: the message, the scrambled message the eavesdropper holds,
 * the board of candidate keys and the test each candidate must pass. Keys are numbered from 0.
 */
export function makePuzzle(seed, cipher = 'saes', bits = 8) {
  const word = WORDS[pick(seed, 'word', WORDS.length)];
  const message = CRIB + word;

  if (cipher === 'caesar') {
    const secret = 1 + pick(seed, 'shift', 25); // shift 0 would leave the message as it is
    const scrambled = caesar(message, secret);
    const read = (i) => caesar(scrambled, 26 - i);
    return {
      cipher, bits: 0, size: 26, cols: 7, rows: 4, secret, message, crib: 'msg', known: '',
      scrambled, scrambledText: scrambled,
      keyText: (i) => `shift ${i}`,
      read,
      fits: (i) => read(i).startsWith('msg'),
      shade: (i) => Math.round(((read(i).charCodeAt(0) - 97) * 255) / 25),
      cell: (i) => [i % 7, Math.floor(i / 7)],
      indexAt: (col, row) => (col >= 0 && col < 7 && row >= 0 && row * 7 + col < 26 ? row * 7 + col : -1),
      tune: (i) => tuneOf(read(i)),
    };
  }

  if (cipher === 'pad') {
    const pair = PAD_WORDS[pick(seed, 'pair', PAD_WORDS.length)];
    const secret = pick(seed, 'pad', 1024);
    const scrambled = padNumber(pair) ^ secret;
    const read = (i) => padText(scrambled ^ i);
    return {
      cipher, bits: 10, size: 1024, cols: 32, rows: 32, secret, message: pair, crib: '', known: '',
      scrambled, scrambledText: `${padText(scrambled)}  (${bitsOf(scrambled >> 5, 5)} ${bitsOf(scrambled & 31, 5)})`,
      keyText: (i) => `${bitsOf(i >> 5, 5)} ${bitsOf(i & 31, 5)}`,
      read,
      fits: () => false, // every key gives two readable symbols, so no key can be told from the rest
      shade: (i) => { const m = scrambled ^ i; return (((m >> 5) * 8) ^ ((m & 31) * 29)) & 255; },
      cell: (i) => [i & 31, i >> 5],
      indexAt: (col, row) => (col >= 0 && col < 32 && row >= 0 && row < 32 ? (row << 5) | col : -1),
      tune: (i) => tuneOf(read(i)),
    };
  }

  // Simplified AES, with the top (16 − n) key bits given away
  const n = Math.min(16, Math.max(1, Math.round(bits)));
  const fullKey = pick(seed, 'key', 65536);
  const size = 2 ** n;
  const secret = fullKey & (size - 1);
  const knownBits = fullKey - secret;
  const keyOf = (i) => knownBits | i;
  const blocks = [0, 2, 4, 6].map((at) => (message.charCodeAt(at) << 8) | message.charCodeAt(at + 1));
  const scrambled = blocks.map((block) => saesEncrypt(block, fullKey));
  const bytes = (i) => scrambled.flatMap((block) => { const plain = saesDecrypt(block, keyOf(i)); return [plain >> 8, plain & 0xFF]; });
  const read = (i) => bytes(i).map(shown).join('');
  const cols = 2 ** Math.ceil(n / 2);
  const rows = 2 ** Math.floor(n / 2);
  return {
    cipher: 'saes', bits: n, size, cols, rows, secret, message, crib: CRIB, fullKey, keyOf,
    known: bitsOf(fullKey, 16).slice(0, 16 - n),
    scrambled, scrambledText: scrambled.map(hex4).join(' '),
    keyText: (i) => inFours(bitsOf(keyOf(i), 16)),
    secretText: (i) => bitsOf(i, n),
    read,
    /** A key passes if the message it gives starts "msg:" and the rest is small letters. That is all the eavesdropper knows. */
    fits(i) {
      const key = keyOf(i);
      if (saesDecrypt(scrambled[0], key) !== blocks[0] || saesDecrypt(scrambled[1], key) !== blocks[1]) return false;
      return bytes(i).slice(4).every((code) => code >= 97 && code <= 122);
    },
    /** True when the first two blocks alone come out as "msg:": the weaker test, for counting false matches. */
    fitsCrib: (i) => saesDecrypt(scrambled[0], keyOf(i)) === blocks[0] && saesDecrypt(scrambled[1], keyOf(i)) === blocks[1],
    shade: (i) => saesDecrypt(scrambled[0], keyOf(i)) >> 8,
    cell: zCell,
    indexAt: (col, row) => (col >= 0 && col < cols && row >= 0 && row < rows ? zIndex(col, row) : -1),
    tune: (i) => tuneOf(read(i)),
  };
}

/** Every key number that passes the puzzle's test. For a sound puzzle this is the planted key and nothing else. */
export function consistentKeys(puzzle) {
  const out = [];
  for (let i = 0; i < puzzle.size; i++) if (puzzle.fits(i)) out.push(i);
  return out;
}

/** True when counting from `before` to `after` keys tried passes the halfway mark or a power of two. */
export function passesMark(before, after, size) {
  if (after <= before) return false;
  const half = size / 2;
  if (before < half && half <= after) return true;
  for (let mark = 1; mark <= after; mark *= 2) if (mark > before) return true;
  return false;
}

// ---------- the search

function clean(params = {}) {
  const whole = (value, low, high, fallback) => {
    const v = Math.round(Number(value));
    return Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback;
  };
  return {
    cipher: CIPHERS.includes(params.cipher) ? params.cipher : 'saes',
    bits: whole(params.bits, 4, 16, 8),
    rate: whole(params.rate, 0, RATES.length - 1, 4),
    cracker: params.cracker !== false,
  };
}

const STATUSES = ['searching', 'solved', 'exhausted'];
const SOLVERS = ['none', 'machine', 'you'];
const isWhole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

/**
 * The lab's simulation: a machine that tries keys in order from 0 at a steady rate, and a
 * person who may try keys by hand. Deterministic from the seed and the settings.
 */
export function createCracker({ seed, params }) {
  let p = clean(params);
  let puzzle = makePuzzle(seed, p.cipher, p.bits);
  let ticks = 0;
  let acc; // guesses owed, in units of 1/120 of a guess
  let next; // the machine has tried keys 0 … next − 1
  let hand; // keys tried by hand, as a set
  let status;
  let by;
  let key; // the key that passed, or −1
  let at; // the tick at which the search ended
  let lastIndex; // the latest key tried, or −1
  let lastBy;
  let queued; // hand tries not yet reported by step()

  function fresh() {
    acc = START_ACC;
    next = 0;
    hand = new Set();
    status = 'searching';
    by = 'none';
    key = -1;
    at = 0;
    lastIndex = -1;
    lastBy = 'none';
    queued = [];
  }
  fresh();

  const tried = () => { let count = next; for (const i of hand) if (i >= next) count++; return count; };
  const isTried = (i) => i < next || hand.has(i);
  const echoIndex = () => (status === 'exhausted' ? (Math.floor((ticks - at) / ECHO_TICKS) * 389 + 17) % puzzle.size : -1);

  function machineTry(event) {
    const i = next;
    next = i + 1;
    lastIndex = i;
    lastBy = 'machine';
    event.count++;
    if (puzzle.fits(i)) {
      status = 'solved';
      by = 'machine';
      key = i;
      at = ticks;
      event.win = 'machine';
      event.wrong = null;
    } else {
      if (puzzle.cipher === 'pad') event.pair = puzzle.tune(i);
      else event.wrong = { index: i, shade: puzzle.shade(i) };
      if (next >= puzzle.size) {
        status = 'exhausted';
        at = ticks;
        event.done = true;
      }
    }
  }

  return {
    get time() { return ticks / TICKS_PER_SECOND; },
    get puzzle() { return puzzle; },
    get status() { return status; },
    get solvedBy() { return by; },
    get key() { return key; },
    get next() { return next; },
    get hand() { return [...hand].sort((a, b) => a - b); },
    get tried() { return tried(); },
    get lastIndex() { return lastIndex; },
    get lastBy() { return lastBy; },
    get cracker() { return p.cracker; },
    get rate() { return RATES[p.rate]; },
    /** True if the winning key is not the one that was planted: a false match, reported and never hidden. */
    get falseMatch() { return status === 'solved' && key !== puzzle.secret; },
    /** After a finished pad search: which of its answers is being replayed now. Every key comes round in turn. */
    get echoIndex() { return echoIndex(); },
    isTried,

    /**
     * One frame step. Returns what happened, for the music and the view:
     * { count, wrong: { index, shade } | null, pair, hand, beat, win, done, tune, echo }.
     */
    step() {
      ticks++;
      const event = { count: 0, wrong: null, pair: null, hand: null, beat: false, win: null, done: false, tune: null, echo: null };
      const before = tried() - queued.filter((q) => !q.repeat).length;
      for (const q of queued) {
        event.hand = q;
        if (q.fit) event.win = 'you';
        else if (puzzle.cipher === 'pad') event.pair = puzzle.tune(q.index);
        else event.wrong = { index: q.index, shade: puzzle.shade(q.index) };
      }
      queued = [];
      if (status === 'searching') {
        if (p.cracker) {
          acc += RATES[p.rate];
          while (acc >= TICKS_PER_SECOND && status === 'searching') {
            acc -= TICKS_PER_SECOND;
            machineTry(event);
          }
          if (status !== 'searching') acc = START_ACC;
        }
      } else if (ticks > at) {
        const since = ticks - at;
        if (status === 'solved' && since % TUNE_TICKS === 0) {
          const tune = puzzle.tune(key);
          const position = (since / TUNE_TICKS - 1) % (tune.length + TUNE_REST);
          if (position < tune.length) event.tune = { position, length: tune.length, degree: tune[position] };
        } else if (status === 'exhausted' && since % ECHO_TICKS === 0) {
          event.echo = puzzle.tune(echoIndex());
        }
      }
      if (passesMark(before, tried(), puzzle.size)) event.beat = true;
      return event;
    },

    /** Try one key by hand. Returns { ok, fit, repeat, text } or { ok: false, reason }. */
    tryKey(index) {
      if (!isWhole(index, 0, puzzle.size - 1)) return { ok: false, reason: 'range' };
      if (status !== 'searching') return { ok: false, reason: status };
      const repeat = isTried(index);
      if (!repeat) {
        if (hand.size >= MAX_HAND) return { ok: false, reason: 'full' };
        hand.add(index);
      }
      lastIndex = index;
      lastBy = 'you';
      const fit = puzzle.fits(index);
      if (fit) {
        status = 'solved';
        by = 'you';
        key = index;
        at = ticks;
      }
      queued.push({ index, fit, repeat });
      return { ok: true, fit, repeat, text: puzzle.read(index) };
    },

    /** New settings. A different lock or key size is a new puzzle with nothing tried; the clock keeps counting. */
    setParams(params) {
      const q = clean(params);
      const changed = q.cipher !== p.cipher || (q.cipher === 'saes' && q.bits !== p.bits);
      p = q;
      if (changed) {
        puzzle = makePuzzle(seed, p.cipher, p.bits);
        fresh();
      }
    },

    reset() {
      ticks = 0;
      fresh();
    },

    snapshot() {
      return {
        v: 1, t: ticks, acc, c: puzzle.cipher, n: puzzle.bits, next, hand: [...hand].sort((a, b) => a - b),
        status, by, key, at, li: lastIndex, lb: lastBy,
      };
    },

    /**
     * Load a snapshot. Everything in it is checked against the puzzle the seed sets: a stored
     * "solved" is accepted only if that key really passes and was really tried, and a stored
     * "searching" only if no key tried so far passes.
     */
    restore(s) {
      if (!s || typeof s !== 'object' || Array.isArray(s) || s.v !== 1) return false;
      const size = puzzle.size;
      if (s.c !== puzzle.cipher || s.n !== puzzle.bits) return false;
      if (!isWhole(s.t, 0, Number.MAX_SAFE_INTEGER) || !isWhole(s.acc, 0, START_ACC)) return false;
      if (!isWhole(s.next, 0, size) || !isWhole(s.key, -1, size - 1) || !isWhole(s.at, 0, s.t) || !isWhole(s.li, -1, size - 1)) return false;
      if (!STATUSES.includes(s.status) || !SOLVERS.includes(s.by) || !SOLVERS.includes(s.lb)) return false;
      if (!Array.isArray(s.hand) || s.hand.length > MAX_HAND) return false;
      const byHand = new Set();
      for (const i of s.hand) {
        if (!isWhole(i, 0, size - 1) || byHand.has(i)) return false;
        byHand.add(i);
      }
      // what the tried keys really show
      let machineWin = -1;
      for (let i = 0; i < s.next && machineWin < 0; i++) if (puzzle.fits(i)) machineWin = i;
      let handWin = -1;
      for (const i of byHand) if (puzzle.fits(i)) handWin = i;
      if (s.status === 'solved') {
        if (s.by === 'machine' && !(machineWin === s.key && s.key === s.next - 1 && handWin < 0)) return false;
        if (s.by === 'you' && !(handWin === s.key && machineWin < 0)) return false;
        if (s.by === 'none' || s.key < 0) return false;
      } else {
        if (machineWin >= 0 || handWin >= 0 || s.by !== 'none' || s.key !== -1) return false;
        if ((s.status === 'exhausted') !== (s.next === size)) return false;
      }
      if (s.li >= 0 ? !(s.li < s.next || byHand.has(s.li)) || s.lb === 'none' : s.lb !== 'none') return false;
      ticks = s.t;
      acc = s.acc;
      next = s.next;
      hand = byHand;
      status = s.status;
      by = s.by;
      key = s.key;
      at = s.at;
      lastIndex = s.li;
      lastBy = s.lb;
      queued = [];
      return true;
    },
  };
}
