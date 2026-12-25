// RSA with tiny primes: making a key, sending a message letter by letter, and an eavesdropper
// who gets in by factoring the public number. Mathematics only, no DOM.
//
// Everything is exact whole-number arithmetic in ordinary JavaScript numbers. That is safe
// because every modulus here is at most 2^26, so no product ever passes 2^52. The helpers
// refuse anything bigger instead of quietly rounding.
//
// This is textbook RSA with tiny primes and no padding. It protects nothing.

import { stream } from '../../core/rng.js';

export const TICKS_PER_SECOND = 120; // the frame always steps by 1/120 s
export const MAX_MODULUS = 2 ** 26; // the largest modulus the arithmetic accepts
export const MIN_BITS = 6;
export const MAX_BITS = 24;
export const MAX_BEAT = 6; // letters a second; every whole rate up to 6 divides 120, so one Step is one letter
/** Divisions a second for each position of the eavesdropper's speed slider. */
export const DIVISION_RATES = [1, 2, 4, 8, 16, 32, 64, 128, 256];
export const MAX_HAND = 64; // factors a person may guess in one puzzle
export const LOCK_BEATS = 4; // primes chosen, N published, e published, d worked out
export const REST_BEATS = 2; // silent beats before the message is sent again
const START_ACC = TICKS_PER_SECOND - 1; // so the first beat comes on the first step

// ---------- whole-number arithmetic

const isWhole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

function needModulus(n) {
  if (!isWhole(n, 1, MAX_MODULUS)) throw new RangeError(`The modulus must be a whole number from 1 to ${MAX_MODULUS}, so that every product is exact. Got ${n}.`);
}
function needResidue(a, n, name) {
  if (!isWhole(a, 0, n - 1)) throw new RangeError(`${name} must be a whole number from 0 to ${n - 1}. Got ${a}.`);
}

/** a · b mod n, exactly. Both numbers must already be below n, and n at most 2^26. */
export function mulMod(a, b, n) {
  needModulus(n);
  needResidue(a, n, 'The first number');
  needResidue(b, n, 'The second number');
  return (a * b) % n;
}

/** base^exponent mod n by repeated squaring: one squaring for each bit of the exponent. */
export function modPow(base, exponent, n) {
  needModulus(n);
  needResidue(base, n, 'The base');
  if (!isWhole(exponent, 0, Number.MAX_SAFE_INTEGER)) throw new RangeError(`The exponent must be a whole number, zero or more. Got ${exponent}.`);
  let result = 1 % n;
  let square = base;
  let e = exponent;
  while (e > 0) {
    if (e % 2 === 1) result = (result * square) % n;
    square = (square * square) % n;
    e = Math.floor(e / 2);
  }
  return result;
}

export function gcd(a, b) {
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y) [x, y] = [y, x % y];
  return x;
}
export const lcm = (a, b) => (a / gcd(a, b)) * b;

/** Extended Euclid: [g, x, y] with a·x + b·y = g, the greatest common divisor of a and b. */
export function extendedGcd(a, b) {
  let [r0, r1] = [a, b];
  let [x0, x1] = [1, 0];
  let [y0, y1] = [0, 1];
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1);
    [r0, r1] = [r1, r0 - q * r1];
    [x0, x1] = [x1, x0 - q * x1];
    [y0, y1] = [y1, y0 - q * y1];
  }
  return [r0, x0, y0];
}

/** The number x in 1 … n − 1 with a · x = 1 mod n, or 0 when a shares a factor with n and has no inverse. */
export function modInverse(a, n) {
  if (!isWhole(a, 1, Number.MAX_SAFE_INTEGER) || !isWhole(n, 2, Number.MAX_SAFE_INTEGER)) return 0;
  const [g, x] = extendedGcd(a % n, n);
  return g === 1 ? ((x % n) + n) % n : 0;
}

export function isPrime(n) {
  if (!isWhole(n, 2, Number.MAX_SAFE_INTEGER)) return false;
  if (n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
}

/** Every prime up to and including `limit`, in order (the sieve of Eratosthenes). */
export function primesUpTo(limit) {
  const top = Math.floor(limit);
  if (!(top >= 2)) return [];
  const composite = new Uint8Array(top + 1);
  const primes = [];
  for (let i = 2; i <= top; i++) {
    if (composite[i]) continue;
    primes.push(i);
    for (let j = i * i; j <= top; j += i) composite[j] = 1;
  }
  return primes;
}

/** How many binary digits a positive whole number has. */
export const bitLength = (n) => n.toString(2).length;

// ---------- the key

/**
 * The public exponent the lab picks: the smallest odd e, 3 or more, that
 *   shares no factor with λ (otherwise no d exists),
 *   is big enough that even 2^e passes N, so that every letter wraps round at least once,
 *   and is not its own inverse (otherwise the private key would equal the public one).
 * Returns { e, d }, or null when no such e exists below λ.
 */
export function chooseExponent(n, lambda) {
  for (let e = 3; e < lambda; e += 2) {
    if (2 ** e <= n || gcd(e, lambda) !== 1) continue;
    const d = modInverse(e, lambda);
    if (d !== e) return { e, d };
  }
  return null;
}

/**
 * Make an RSA key from two primes. Returns { ok: true, p, q, n, phi, lambda, e, d, dPhi } with
 * p the smaller prime, or { ok: false, reason } with a plain sentence saying what is wrong.
 *
 * d is the inverse of e modulo λ = lcm(p − 1, q − 1), as today's standard has it. dPhi is the
 * inverse modulo φ = (p − 1)(q − 1), as the 1978 paper had it. Both undo the encryption.
 * Leave e out and the lab's own rule picks it (see chooseExponent).
 */
export function makeKey(pIn, qIn, eIn) {
  const refuse = (reason) => ({ ok: false, reason });
  if (!Number.isInteger(pIn) || !Number.isInteger(qIn)) return refuse('Both p and q must be whole numbers.');
  if (!isPrime(pIn)) return refuse(`${pIn} is not a prime number.`);
  if (!isPrime(qIn)) return refuse(`${qIn} is not a prime number.`);
  if (pIn === qIn) return refuse(`p and q must be two different primes. Both are ${pIn}.`);
  const [p, q] = pIn < qIn ? [pIn, qIn] : [qIn, pIn];
  const n = p * q;
  if (n > MAX_MODULUS) return refuse(`N = ${n} is too big for this toy, which keeps N at or below ${MAX_MODULUS} so that every product is exact.`);
  const phi = (p - 1) * (q - 1);
  const lambda = lcm(p - 1, q - 1);
  let e = eIn;
  if (e === undefined) {
    const chosen = chooseExponent(n, lambda);
    if (!chosen) return refuse(`No public exponent suits N = ${n}: every candidate below λ = ${lambda} is too small to wrap round N, shares a factor with λ, or is its own inverse, which would make the private key equal the public one.`);
    e = chosen.e;
  } else {
    if (!isWhole(e, 2, lambda - 1)) return refuse(`e must be a whole number above 1 and below λ = ${lambda}. Got ${e}.`);
    const shared = gcd(e, lambda);
    if (shared !== 1) return refuse(`e = ${e} shares the factor ${shared} with λ = ${lambda}, so no d can undo it.`);
  }
  return { ok: true, p, q, n, phi, lambda, e, d: modInverse(e, lambda), dPhi: modInverse(e, phi) };
}

/** c = m^e mod N. The message must be a whole number from 0 to N − 1. */
export const encrypt = (m, key) => modPow(m, key.e, key.n);
/** m = c^d mod N. */
export const decrypt = (c, key) => modPow(c, key.d, key.n);

/** How many numbers encryption leaves where they are: (1 + gcd(e − 1, p − 1)) · (1 + gcd(e − 1, q − 1)). */
export const fixedPointCount = (key) => (1 + gcd(key.e - 1, key.p - 1)) * (1 + gcd(key.e - 1, key.q - 1));

// ---------- the eavesdropper: trial division

/** The primes the eavesdropper may have to try: every prime up to the square root of n. */
export const trialPrimes = (n) => primesUpTo(Math.floor(Math.sqrt(n)));

/**
 * Divide n by 2, 3, 5, 7 … in turn until a division is exact.
 * Returns { factor, cofactor, steps, most }: the divisor that worked, n ÷ factor, how many
 * divisions it took, and the most it could have taken. factor is 0 when n is prime.
 */
export function trialDivision(n) {
  const primes = trialPrimes(n);
  for (let i = 0; i < primes.length; i++) {
    if (n % primes[i] === 0) return { factor: primes[i], cofactor: n / primes[i], steps: i + 1, most: primes.length };
  }
  return { factor: 0, cofactor: 0, steps: primes.length, most: primes.length };
}

// ---------- letters, numbers and notes

/** a is 2, b is 3 … z is 27. The numbers 0 and 1 are skipped because encryption never moves them. */
export const letterNumber = (ch) => String(ch).charCodeAt(0) - 95;
export const numberLetter = (m) => (isWhole(m, 2, 27) ? String.fromCharCode(m + 95) : '·');

/** The scale step a letter sings: a to z climb from step 1 to step 14. The same rule before encryption and after decryption. */
export function letterDegree(ch) {
  const code = String(ch).charCodeAt(0);
  return code >= 97 && code <= 122 ? 1 + Math.floor(((code - 97) * 13) / 25) : 0;
}

/** Every word repeats a letter, so the picture shows that the same letter always becomes the same number. */
export const WORDS = ['hello', 'level', 'radar', 'riddle', 'puzzle', 'letter', 'secret', 'mirror', 'banana', 'pepper', 'coffee', 'kettle', 'rabbit', 'summer', 'yellow', 'cherry', 'bubble', 'pillow', 'window', 'tattoo', 'giggle', 'puppet', 'hidden', 'sudden'];

// ---------- the puzzle a seed sets

const pairTables = new Map(); // bits → { primes, rows, total }

/** Index of the first prime in a sorted list that is at least `value`. */
function firstAtLeast(primes, value) {
  let [low, high] = [0, primes.length];
  while (low < high) {
    const mid = (low + high) >> 1;
    if (primes[mid] < value) low = mid + 1; else high = mid;
  }
  return low;
}

/**
 * Every pair of primes, p below q, whose product has exactly `bits` binary digits, with p no
 * smaller than about an eighth of q, so that the factor is not found at once.
 */
function pairTable(bits) {
  let table = pairTables.get(bits);
  if (table) return table;
  const low = 2 ** (bits - 1);
  const high = 2 ** bits - 1;
  const pMin = Math.max(3, Math.ceil(2 ** (bits / 2 - 1.5)));
  const pMax = Math.floor(Math.sqrt(high));
  const primes = primesUpTo(Math.floor(high / pMin));
  const rows = [];
  let total = 0;
  for (let i = firstAtLeast(primes, pMin); i < primes.length && primes[i] <= pMax; i++) {
    const p = primes[i];
    const from = firstAtLeast(primes, Math.max(p + 1, Math.ceil(low / p)));
    const to = firstAtLeast(primes, Math.floor(high / p) + 1);
    if (to > from) {
      rows.push({ p, from, count: to - from, before: total });
      total += to - from;
    }
  }
  table = { primes, rows, total };
  pairTables.set(bits, table);
  return table;
}

function pairAt(table, index) {
  let row = table.rows[0];
  for (const candidate of table.rows) {
    if (candidate.before > index) break;
    row = candidate;
  }
  return [row.p, table.primes[row.from + index - row.before]];
}

/** How many pairs of primes the lab chooses from at this size, before the unsuitable ones are skipped. */
export const pairCount = (bits) => pairTable(bits).total;

/** Every key the lab can make at this size, one for each usable pair of primes. For the tests and the curious. */
export function allKeys(bits) {
  const table = pairTable(bits);
  const keys = [];
  for (let i = 0; i < table.total; i++) {
    const key = makeKey(...pairAt(table, i));
    if (key.ok) keys.push({ ...key, bits });
  }
  return keys;
}

const cleanBits = (bits) => {
  const v = Math.round(Number(bits));
  return Number.isFinite(v) ? Math.min(MAX_BITS, Math.max(MIN_BITS, v)) : 8;
};

/**
 * The key a seed sets at a size: N has exactly `bits` binary digits. The seed picks a pair
 * of primes; if that pair gives no usable exponent (see chooseExponent) the next pair is taken.
 */
export function keyForSeed(seed, bits = 8) {
  const size = cleanBits(bits);
  const table = pairTable(size);
  const start = Math.floor(stream(seed, `tiny-rsa:key:${size}`)() * table.total);
  for (let j = 0; j < table.total; j++) {
    const [p, q] = pairAt(table, (start + j) % table.total);
    const key = makeKey(p, q);
    if (key.ok) return { ...key, bits: size };
  }
  throw new Error(`No usable key of ${size} bits.`); // cannot happen for 6 to 24 bits: the tests try every size
}

/** The word a seed picks. It does not depend on the size, so the same tune is heard at every size. */
export const wordForSeed = (seed) => WORDS[Math.floor(stream(seed, 'tiny-rsa:word')() * WORDS.length)];

/**
 * The whole puzzle: the key, the message as letters and numbers, what is sent, and what the
 * eavesdropper would have to do to get in.
 */
export function makePuzzle(seed, bits = 8) {
  const key = keyForSeed(seed, bits);
  const word = wordForSeed(seed);
  const plain = [...word].map(letterNumber);
  const cipher = plain.map((m) => encrypt(m, key));
  const primes = trialPrimes(key.n);
  return {
    key, word, plain, cipher, primes,
    length: word.length,
    cycle: 2 * word.length + REST_BEATS,
    /** The division on which trial division finds the smaller prime: its place in the list of primes. */
    foundAt: primes.indexOf(key.p) + 1,
    tune: [...word].map(letterDegree),
  };
}

/**
 * What the beat with this index (counted from 0) does:
 * { phase: 'lock', stage } for the four beats that make the key, then round after round of
 * { phase: 'send', i }, { phase: 'receive', i } and { phase: 'rest' }.
 */
export function beatAt(index, length) {
  if (index < LOCK_BEATS) return { phase: 'lock', stage: index, round: 0 };
  const cycle = 2 * length + REST_BEATS;
  const round = Math.floor((index - LOCK_BEATS) / cycle);
  const at = (index - LOCK_BEATS) % cycle;
  if (at < length) return { phase: 'send', i: at, round };
  if (at < 2 * length) return { phase: 'receive', i: at - length, round };
  return { phase: 'rest', round };
}

// ---------- the simulation

function clean(params = {}) {
  const whole = (value, low, high, fallback) => {
    const v = Math.round(Number(value));
    return Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback;
  };
  return {
    size: whole(params.size, MIN_BITS, MAX_BITS, 8),
    beat: whole(params.beat, 1, MAX_BEAT, 3),
    guesses: whole(params.guesses, 0, DIVISION_RATES.length - 1, 0),
    cracker: params.cracker !== false,
  };
}

const SOLVERS = ['none', 'machine', 'you'];

/**
 * The lab's simulation. On each beat one thing happens: a step of making the key, a letter
 * sent, or a letter received. Meanwhile an eavesdropper divides N by one prime after another,
 * at its own speed, and a person may guess factors by hand. Deterministic from the seed and
 * the settings.
 */
export function createRsa({ seed, params }) {
  let p = clean(params);
  let puzzle = makePuzzle(seed, p.size);
  let ticks = 0;
  let accBeat; // beats owed, in units of 1/120 of a beat
  let accDiv; // divisions owed, in units of 1/120 of a division
  let beats; // beats done so far
  let tried; // the eavesdropper has divided by the first `tried` primes
  let hand; // factors guessed by hand, in the order they were tried
  let by; // who found the factors: none, machine or you
  let at; // the tick at which they were found
  let queued; // hand guesses not yet reported by step()

  function fresh() {
    accBeat = START_ACC;
    accDiv = 0;
    beats = 0;
    tried = 0;
    hand = [];
    by = 'none';
    at = 0;
    queued = [];
  }
  fresh();

  const cracked = () => by !== 'none';
  const lastBeat = () => (beats > 0 ? beatAt(beats - 1, puzzle.length) : null);

  /** How far the current round has got: letters sent and letters received. */
  function progress() {
    const last = lastBeat();
    if (!last || last.phase === 'lock') return { round: 0, sent: 0, received: 0 };
    if (last.phase === 'send') return { round: last.round, sent: last.i + 1, received: 0 };
    if (last.phase === 'receive') return { round: last.round, sent: puzzle.length, received: last.i + 1 };
    return { round: last.round, sent: puzzle.length, received: puzzle.length };
  }

  return {
    get time() { return ticks / TICKS_PER_SECOND; },
    get puzzle() { return puzzle; },
    get key() { return puzzle.key; },
    get beats() { return beats; },
    /** How many of the four key-making beats are done: 0 to 4. */
    get lockStage() { return Math.min(LOCK_BEATS, beats); },
    get lastBeat() { return lastBeat(); },
    get progress() { return progress(); },
    get tried() { return tried; },
    get most() { return puzzle.primes.length; },
    /** The eavesdropper's latest division: { divisor, quotient, remainder }, or null before the first. */
    get lastDivision() {
      if (tried === 0) return null;
      const divisor = puzzle.primes[tried - 1];
      return { divisor, quotient: Math.floor(puzzle.key.n / divisor), remainder: puzzle.key.n % divisor };
    },
    get hand() { return [...hand]; },
    get cracked() { return cracked(); },
    get solvedBy() { return by; },
    get cracker() { return p.cracker; },
    get rate() { return DIVISION_RATES[p.guesses]; },
    get beatRate() { return p.beat; },

    /**
     * One frame step. Returns what happened, for the music and the view:
     * { beat, divisions, miss, win, hand }. `beat` is null or the beat that fell on this step,
     * with the numbers involved; `miss` is the last failed division; `win` is null, 'machine' or 'you'.
     */
    step() {
      ticks++;
      const event = { beat: null, divisions: 0, miss: null, win: null, hand: null };
      for (const guess of queued) {
        event.hand = guess;
        if (guess.hit) event.win = 'you';
      }
      queued = [];

      accBeat += p.beat;
      if (accBeat >= TICKS_PER_SECOND) {
        accBeat -= TICKS_PER_SECOND;
        const beat = beatAt(beats, puzzle.length);
        beats++;
        if (beat.phase === 'send' || beat.phase === 'receive') {
          beat.m = puzzle.plain[beat.i];
          beat.c = puzzle.cipher[beat.i];
          beat.letter = puzzle.word[beat.i];
          beat.read = cracked(); // the eavesdropper can read this letter too
        }
        event.beat = beat;
      }

      if (p.cracker && !cracked()) {
        accDiv += DIVISION_RATES[p.guesses];
        while (accDiv >= TICKS_PER_SECOND && !cracked()) {
          accDiv -= TICKS_PER_SECOND;
          const divisor = puzzle.primes[tried];
          tried++;
          event.divisions++;
          const remainder = puzzle.key.n % divisor;
          if (remainder === 0) {
            by = 'machine';
            at = ticks;
            event.win = 'machine';
            event.miss = null;
          } else {
            event.miss = { divisor, remainder };
          }
        }
        if (cracked()) accDiv = 0;
      }
      return event;
    },

    /**
     * Guess a factor by hand. Returns { ok: true, hit, remainder, quotient, repeat } or
     * { ok: false, reason } where reason is 'range', 'cracked' or 'full'.
     */
    guess(value) {
      const n = puzzle.key.n;
      if (!isWhole(value, 2, n - 1)) return { ok: false, reason: 'range' };
      if (cracked()) return { ok: false, reason: 'cracked' };
      const repeat = hand.includes(value);
      if (!repeat) {
        if (hand.length >= MAX_HAND) return { ok: false, reason: 'full' };
        hand.push(value);
      }
      const remainder = n % value;
      const hit = remainder === 0;
      if (hit) {
        by = 'you';
        at = ticks;
        accDiv = 0;
      }
      queued.push({ value, remainder, hit, repeat });
      return { ok: true, hit, remainder, quotient: Math.floor(n / value), repeat };
    },

    /** New settings. A different size is a new key with nothing tried; the clock keeps counting. */
    setParams(params) {
      const next = clean(params);
      const changed = next.size !== p.size;
      p = next;
      if (changed) {
        puzzle = makePuzzle(seed, p.size);
        fresh();
      }
    },

    reset() {
      ticks = 0;
      fresh();
    },

    snapshot() {
      return { v: 1, t: ticks, n: puzzle.key.n, ab: accBeat, ad: accDiv, b: beats, k: tried, hand: [...hand], by, at };
    },

    /**
     * Load a snapshot. Everything in it is checked against the puzzle the seed sets: a stored
     * "factors found" is accepted only if a division that was really made is exact, and a
     * stored "still secret" only if none is.
     */
    restore(s) {
      if (!s || typeof s !== 'object' || Array.isArray(s) || s.v !== 1) return false;
      const n = puzzle.key.n;
      if (s.n !== n) return false;
      if (!isWhole(s.t, 0, Number.MAX_SAFE_INTEGER) || !isWhole(s.ab, 0, START_ACC) || !isWhole(s.ad, 0, START_ACC)) return false;
      if (!isWhole(s.b, 0, Math.ceil((s.t * MAX_BEAT) / TICKS_PER_SECOND) + 1)) return false;
      if (!isWhole(s.k, 0, puzzle.foundAt) || !isWhole(s.at, 0, s.t) || !SOLVERS.includes(s.by)) return false;
      if (!Array.isArray(s.hand) || s.hand.length > MAX_HAND) return false;
      const seen = new Set();
      for (const value of s.hand) {
        if (!isWhole(value, 2, n - 1) || seen.has(value)) return false;
        seen.add(value);
      }
      // what the divisions really show
      const machineHit = s.k === puzzle.foundAt;
      const handHits = s.hand.filter((value) => n % value === 0);
      if (s.by === 'machine' && !(machineHit && handHits.length === 0 && s.ad === 0)) return false;
      if (s.by === 'you' && !(handHits.length === 1 && handHits[0] === s.hand.at(-1) && !machineHit && s.ad === 0)) return false;
      if (s.by === 'none' && (machineHit || handHits.length > 0 || s.at !== 0)) return false;
      ticks = s.t;
      accBeat = s.ab;
      accDiv = s.ad;
      beats = s.b;
      tried = s.k;
      hand = [...s.hand];
      by = s.by;
      at = s.at;
      queued = [];
      return true;
    },
  };
}
