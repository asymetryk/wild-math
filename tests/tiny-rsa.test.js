// RSA with tiny primes: exact arithmetic checked against BigInt, the textbook key, round trips
// for every message under every small key, an eavesdropper whose divisions are counted by
// hand, and a simulation that replays exactly.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TICKS_PER_SECOND, MAX_MODULUS, MIN_BITS, MAX_BITS, MAX_BEAT, DIVISION_RATES, MAX_HAND, LOCK_BEATS, REST_BEATS,
  mulMod, modPow, gcd, lcm, extendedGcd, modInverse, isPrime, primesUpTo, bitLength, chooseExponent, makeKey, encrypt, decrypt,
  fixedPointCount, trialPrimes, trialDivision, letterNumber, numberLetter, letterDegree, WORDS, pairCount, allKeys, keyForSeed,
  wordForSeed, makePuzzle, beatAt, createRsa,
} from '../site/js/labs/tiny-rsa/model.js';
import { tinyRsaLab as lab, rsaMusic, realTime, realTrialTime, beatText, spyText, bannerText, primeCountBelowRoot, WARNING } from '../site/js/labs/tiny-rsa/lab.js';
import { WARNING as CRACK_WARNING } from '../site/js/labs/crack-the-key/lab.js';
import { tinyRsaExplore } from '../site/js/explore/tiny-rsa.js';
import { describeDuration, rsaLog10Seconds } from '../site/js/labs/shared/key-scale.js';
import { collectNotes } from '../site/js/core/music.js';
import { normalizeParams } from '../site/js/core/session.js';
import { plainText } from '../site/js/core/explore.js';

const DT = 1 / 120;
const SEED = lab.defaultSeed;
const SEEDS = [SEED, '1', '2', '3', 'seven', 'wild', 'math', '42', '2718', 'a much longer seed'];
const defaults = (over = {}) => normalizeParams(lab.params, over);
const make = (over = {}, seed = SEED) => createRsa({ seed, params: defaults(over) });
const run = (sim, steps) => { const events = []; for (let i = 0; i < steps; i++) events.push(sim.step(DT)); return events; };
const snap = (sim) => JSON.stringify(sim.snapshot());
const big = (base, exponent, modulus) => Number((BigInt(base) ** BigInt(exponent)) % BigInt(modulus));
/** Square and multiply in BigInt, for exponents too large to raise directly. */
function bigPow(base, exponent, modulus) {
  let [result, square, e] = [1n, BigInt(base) % BigInt(modulus), BigInt(exponent)];
  while (e > 0n) {
    if (e & 1n) result = (result * square) % BigInt(modulus);
    square = (square * square) % BigInt(modulus);
    e >>= 1n;
  }
  return Number(result);
}
/** A small repeatable source of whole numbers, so the tests do not depend on the lab's own generator. */
function counter(start = 12345) {
  let state = start;
  return (limit) => { state = (state * 1103515245 + 12345) % 2147483648; return state % limit; };
}

// ---------- arithmetic

test('modular powers agree with BigInt, from the smallest modulus to the largest allowed', () => {
  assert.equal(modPow(65, 17, 3233), 2790);
  assert.equal(big(65, 17, 3233), 2790);
  assert.equal(modPow(4, 3, 33), 31);
  assert.equal(modPow(0, 0, 7), 1, 'anything to the power 0 is 1');
  assert.equal(modPow(0, 5, 7), 0);
  assert.equal(modPow(0, 0, 1), 0, 'modulo 1 everything is 0');
  const next = counter();
  for (let i = 0; i < 3000; i++) {
    const n = 2 + next(MAX_MODULUS - 1);
    const base = next(n);
    const exponent = next(5000);
    assert.equal(modPow(base, exponent, n), bigPow(base, exponent, n), `${base}^${exponent} mod ${n}`);
  }
  // the worst case for size: the largest base under the largest modulus
  for (const n of [MAX_MODULUS, MAX_MODULUS - 1, MAX_MODULUS - 3]) {
    assert.equal(modPow(n - 1, 123456789, n), bigPow(n - 1, 123456789, n));
    assert.equal(mulMod(n - 1, n - 1, n), Number((BigInt(n - 1) * BigInt(n - 1)) % BigInt(n)));
  }
});

test('no value can pass the exact range unnoticed: every product stays below 2^53 and anything bigger is refused', () => {
  assert.equal(MAX_MODULUS, 2 ** 26);
  assert.ok((MAX_MODULUS - 1) ** 2 < Number.MAX_SAFE_INTEGER, 'the largest product the helpers can form is exact');
  assert.ok(Number.isSafeInteger((MAX_MODULUS - 1) ** 2));
  assert.equal(BigInt((MAX_MODULUS - 1) ** 2), BigInt(MAX_MODULUS - 1) ** 2n);
  assert.ok(2 ** MAX_BITS <= MAX_MODULUS, 'every N the lab makes is inside the range');
  for (const bad of [MAX_MODULUS + 1, 2 ** 30, 2 ** 53, 0, -5, 2.5, NaN, Infinity, '7', null, undefined]) {
    assert.throws(() => modPow(2, 3, bad), RangeError, `modulus ${bad}`);
    assert.throws(() => mulMod(1, 1, bad), RangeError, `modulus ${bad}`);
  }
  for (const bad of [-1, 3233, 4000, 1.5, NaN, Infinity, '65', null]) {
    assert.throws(() => modPow(bad, 17, 3233), RangeError, `base ${bad}`);
    assert.throws(() => mulMod(bad, 2, 3233), RangeError);
    assert.throws(() => mulMod(2, bad, 3233), RangeError);
  }
  for (const bad of [-1, 1.5, NaN, Infinity, 2 ** 60]) assert.throws(() => modPow(2, bad, 3233), RangeError, `exponent ${bad}`);
  const key = makeKey(61, 53, 17);
  assert.throws(() => encrypt(3233, key), RangeError, 'a message must be below N');
  assert.throws(() => encrypt(-1, key), RangeError);
  assert.throws(() => decrypt(2.5, key), RangeError);
});

test('Euclid: the extended algorithm gives the identity a·x + b·y = g, and inverses are inverses', () => {
  assert.deepEqual(extendedGcd(240, 46).slice(0, 1), [2]);
  const next = counter(99);
  for (let i = 0; i < 2000; i++) {
    const a = 1 + next(100000);
    const b = 1 + next(100000);
    const [g, x, y] = extendedGcd(a, b);
    assert.equal(g, gcd(a, b));
    assert.equal(a * x + b * y, g, `${a}·${x} + ${b}·${y}`);
    assert.equal(a % g, 0);
    assert.equal(b % g, 0);
    assert.equal(lcm(a, b) * g, a * b);
    const inverse = modInverse(a, b);
    if (b >= 2 && g === 1) {
      assert.ok(inverse >= 1 && inverse < b);
      assert.equal(Number((BigInt(a) * BigInt(inverse)) % BigInt(b)), 1 % b);
    } else if (b >= 2) {
      assert.equal(inverse, 0, 'no inverse when a factor is shared');
    }
  }
  assert.equal(modInverse(17, 780), 413);
  assert.equal(modInverse(17, 3120), 2753);
  assert.equal(modInverse(3, 10), 7);
  assert.equal(modInverse(6, 780), 0);
  assert.equal(gcd(60, 52), 4);
  assert.equal(lcm(60, 52), 780);
});

test('primes: the sieve and the test agree, and the counts quoted on the page are right', () => {
  assert.deepEqual(primesUpTo(30), [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
  assert.deepEqual(primesUpTo(1), []);
  assert.equal(primesUpTo(100).length, 25);
  const primes = primesUpTo(20000);
  const set = new Set(primes);
  for (let n = -3; n <= 20000; n++) assert.equal(isPrime(n), set.has(n), String(n));
  assert.equal(isPrime(2.5), false);
  assert.equal(isPrime(3233), false);
  // at most this many primes to try for an N of 8, 12, 20 and 24 bits
  assert.equal(primeCountBelowRoot(8), 6);
  assert.equal(primeCountBelowRoot(12), 18);
  assert.equal(primeCountBelowRoot(20), 172);
  assert.equal(primeCountBelowRoot(24), 564);
  for (let bits = MIN_BITS; bits <= MAX_BITS; bits++) assert.equal(primeCountBelowRoot(bits), primesUpTo(Math.floor(Math.sqrt(2 ** bits - 1))).length);
  assert.equal(bitLength(1), 1);
  assert.equal(bitLength(255), 8);
  assert.equal(bitLength(256), 9);
  assert.equal(bitLength(3233), 12);
});

// ---------- the key

test('the textbook key exactly: p = 61, q = 53, N = 3233, e = 17, and d = 413 with λ or 2753 with φ', () => {
  const key = makeKey(61, 53, 17);
  assert.equal(key.ok, true);
  assert.equal(key.p, 53, 'p is the smaller prime');
  assert.equal(key.q, 61);
  assert.equal(key.n, 3233);
  assert.equal(key.phi, 3120);
  assert.equal(key.lambda, 780);
  assert.equal(key.e, 17);
  assert.equal(key.d, 413, 'the inverse of 17 modulo λ = 780');
  assert.equal(key.dPhi, 2753, 'the inverse of 17 modulo φ = 3120, as in the 1978 paper');
  assert.equal(17 * 413, 9 * 780 + 1);
  assert.equal(17 * 2753, 15 * 3120 + 1);
  assert.equal(key.dPhi % key.lambda, key.d, 'the two private exponents agree modulo λ');
  assert.deepEqual(makeKey(53, 61, 17), key, 'the order of the primes does not matter');
  // 65 → 2790 → 65, checked against BigInt raised the long way
  assert.equal(encrypt(65, key), 2790);
  assert.equal((65n ** 17n) % 3233n, 2790n);
  assert.equal(decrypt(2790, key), 65);
  assert.equal((2790n ** 413n) % 3233n, 65n);
  assert.equal((2790n ** 2753n) % 3233n, 65n);
  assert.equal(modPow(2790, 2753, 3233), 65);
});

test('the hand-sized key: p = 3, q = 11, N = 33, e = 3, d = 7, and 4 → 31 → 4', () => {
  const key = makeKey(3, 11, 3);
  assert.deepEqual(key, { ok: true, p: 3, q: 11, n: 33, phi: 20, lambda: 10, e: 3, d: 7, dPhi: 7 });
  assert.equal(encrypt(4, key), 31);
  assert.equal(4 ** 3, 64);
  assert.equal(64 - 33, 31);
  assert.equal(decrypt(31, key), 4);
  assert.equal(((-2) ** 7 + 4 * 33), 4, '31 is −2 modulo 33, and (−2)^7 = −128 = 4 − 4·33');
});

/** Check one key completely: every message from 0 to N − 1 comes back, under d and under dPhi. */
function roundTrips(key) {
  for (let m = 0; m < key.n; m++) {
    const c = encrypt(m, key);
    assert.ok(Number.isInteger(c) && c >= 0 && c < key.n);
    if (decrypt(c, key) !== m) assert.fail(`N = ${key.n}, e = ${key.e}, d = ${key.d}: ${m} → ${c} → ${decrypt(c, key)}`);
    if (modPow(c, key.dPhi, key.n) !== m) assert.fail(`N = ${key.n}: ${m} does not come back under the φ exponent`);
  }
}

test('decrypt(encrypt(m)) = m for EVERY m from 0 to N − 1, including multiples of p and of q', () => {
  const keys = [makeKey(61, 53, 17), makeKey(3, 11, 3), makeKey(3, 11, 7), makeKey(11, 17, 3), makeKey(11, 17), makeKey(5, 11, 3), makeKey(7, 13, 5), makeKey(47, 71, 79), makeKey(2, 7, 5), makeKey(2, 3)];
  for (const key of keys.slice(0, -1)) {
    assert.equal(key.ok, true, key.reason);
    roundTrips(key);
    // the cases Fermat's theorem alone does not cover
    for (const m of [0, key.p, key.q, 2 * key.p, key.n - key.p, key.n - key.q, key.n - 1]) {
      if (m >= key.n) continue;
      assert.equal(decrypt(encrypt(m, key), key), m, `m = ${m}, which shares a factor with N = ${key.n} or is at an end`);
      assert.equal(bigPow(bigPow(m, key.e, key.n), key.d, key.n), m);
    }
  }
  // N = 6 has λ = 2 and no usable exponent at all
  assert.equal(keys.at(-1).ok, false);
  // a third published example: p = 47, q = 71, e = 79 gives d = 1019 with φ = 3220
  assert.equal(makeKey(47, 71, 79).dPhi, 1019);
  assert.equal(79 * 1019, 25 * 3220 + 1);
});

test('for every key the lab can make up to 10 bits, all N messages survive the round trip', () => {
  let count = 0;
  for (let bits = MIN_BITS; bits <= 10; bits++) {
    const keys = allKeys(bits);
    assert.ok(keys.length >= 1, `${bits} bits`);
    for (const key of keys) {
      roundTrips(key);
      assert.notEqual(key.e, key.d, `N = ${key.n}: the private key differs from the public one`);
      assert.notEqual(key.p, key.q);
      assert.ok(isPrime(key.p) && isPrime(key.q) && key.p < key.q);
      assert.equal(key.p * key.q, key.n);
      assert.equal(bitLength(key.n), bits, `N = ${key.n} has exactly ${bits} bits`);
      count++;
    }
  }
  assert.equal(count, 61, 'every usable pair of primes at 6, 7, 8, 9 and 10 bits');
});

test('d · e is 1 modulo λ, and modulo φ for the other exponent, for every key at every size', () => {
  for (let bits = MIN_BITS; bits <= 14; bits++) {
    for (const key of allKeys(bits)) {
      assert.equal(key.lambda, lcm(key.p - 1, key.q - 1));
      assert.equal(key.phi, (key.p - 1) * (key.q - 1));
      assert.equal(Number((BigInt(key.e) * BigInt(key.d)) % BigInt(key.lambda)), 1, `N = ${key.n}`);
      assert.equal(Number((BigInt(key.e) * BigInt(key.dPhi)) % BigInt(key.phi)), 1, `N = ${key.n}`);
      assert.equal(key.dPhi % key.lambda, key.d);
      assert.ok(key.d >= 1 && key.d < key.lambda);
    }
  }
  for (const seed of SEEDS) {
    for (let bits = MIN_BITS; bits <= MAX_BITS; bits++) {
      const key = keyForSeed(seed, bits);
      assert.equal(Number((BigInt(key.e) * BigInt(key.d)) % BigInt(key.lambda)), 1);
      assert.ok(Number.isSafeInteger(key.e * key.d), 'the product shown on the page is exact');
    }
  }
});

test('an e that shares a factor with λ is refused, in plain words', () => {
  const refused = (p, q, e, pattern) => {
    const key = makeKey(p, q, e);
    assert.equal(key.ok, false, `${p}, ${q}, ${e}`);
    assert.match(key.reason, pattern);
    assert.ok(!/undefined|null|Error/.test(key.reason), key.reason);
    assert.ok(/^[A-Za-z0-9]/.test(key.reason) && key.reason.endsWith('.'), key.reason);
  };
  refused(61, 53, 6, /^e = 6 shares the factor 6 with λ = 780, so no d can undo it\.$/);
  refused(61, 53, 15, /shares the factor 15 with λ = 780/);
  refused(61, 53, 13, /shares the factor 13 with λ = 780/);
  refused(61, 53, 2, /shares the factor 2/);
  refused(3, 11, 5, /shares the factor 5 with λ = 10/);
  refused(61, 53, 1, /above 1 and below λ = 780/);
  refused(61, 53, 780, /above 1 and below λ = 780/);
  refused(61, 53, 17.5, /whole number/);
  refused(61, 53, -17, /whole number/);
  refused(61, 53, NaN, /whole number/);
  // every e that is coprime to λ is accepted and gets a true inverse
  for (let e = 2; e < 780; e++) {
    const key = makeKey(61, 53, e);
    assert.equal(key.ok, gcd(e, 780) === 1, `e = ${e}`);
    if (key.ok) assert.equal((e * key.d) % 780, 1);
  }
});

test('p and q must be two different primes: anything else is refused, in plain words', () => {
  const refused = (p, q, pattern) => {
    const key = makeKey(p, q);
    assert.equal(key.ok, false, `${p}, ${q}`);
    assert.match(key.reason, pattern);
    assert.ok(!/undefined|NaN|Error/.test(key.reason) || /NaN is not/.test(key.reason), key.reason);
  };
  refused(7, 7, /^p and q must be two different primes\. Both are 7\.$/);
  refused(4, 7, /^4 is not a prime number\.$/);
  refused(7, 9, /^9 is not a prime number\.$/);
  refused(1, 7, /^1 is not a prime number\.$/);
  refused(0, 7, /not a prime/);
  refused(-7, 11, /not a prime/);
  refused(61, 3233, /3233 is not a prime/);
  refused(2.5, 3, /whole numbers/);
  refused('61', 53, /whole numbers/);
  refused(undefined, 53, /whole numbers/);
  // two primes whose product is too big for exact arithmetic here
  const primes = primesUpTo(9000);
  const [a, b] = primes.slice(-2);
  assert.ok(a * b > MAX_MODULUS);
  refused(a, b, /too big for this toy/);
});

test('the rule for e: smallest odd number that is coprime to λ, wraps every letter, and is not its own inverse', () => {
  for (let bits = MIN_BITS; bits <= 16; bits++) {
    for (const key of allKeys(bits)) {
      const { e, d, n, lambda } = key;
      assert.equal(e % 2, 1);
      assert.ok(e >= 3 && e < lambda);
      assert.equal(gcd(e, lambda), 1);
      assert.ok(2n ** BigInt(e) > BigInt(n), `N = ${n}: 2^${e} passes N, so every letter from 2 to 27 wraps`);
      assert.notEqual(e, d);
      // nothing smaller would do
      for (let smaller = 3; smaller < e; smaller += 2) {
        const usable = gcd(smaller, lambda) === 1 && 2n ** BigInt(smaller) > BigInt(n) && modInverse(smaller, lambda) !== smaller;
        assert.equal(usable, false, `N = ${n}: e = ${smaller} would have done`);
      }
      assert.deepEqual(chooseExponent(n, lambda), { e, d });
    }
  }
});

test('the plan’s hand-checked claims about the smallest N: 35 and 39 cannot be used, 33, 51, 55 and 57 can', () => {
  // λ = 12 for both 35 = 5 · 7 and 39 = 3 · 13, and every unit modulo 12 is its own inverse
  assert.equal(lcm(4, 6), 12);
  assert.equal(lcm(2, 12), 12);
  for (const e of [1, 5, 7, 11]) assert.equal((e * e) % 12, 1);
  assert.equal(chooseExponent(35, 12), null);
  assert.equal(chooseExponent(39, 12), null);
  assert.match(makeKey(5, 7).reason, /its own inverse/);
  assert.match(makeKey(3, 13).reason, /its own inverse/);
  // with the plan's simpler rule (smallest odd e from 3 that is coprime to λ) the other four have d ≠ e
  const simple = (p, q) => { const l = lcm(p - 1, q - 1); let e = 3; while (gcd(e, l) !== 1) e += 2; return [e, modInverse(e, l)]; };
  assert.deepEqual(simple(3, 11), [3, 7]);
  assert.deepEqual(simple(3, 17), [3, 11]);
  assert.deepEqual(simple(5, 11), [3, 7]);
  assert.deepEqual(simple(3, 19), [5, 11]);
  // and with the lab's rule the same four are exactly the 6-bit keys
  assert.equal(pairCount(6), 6, '33, 35, 39, 51, 55 and 57 are the six products of two different odd primes from 32 to 63');
  assert.deepEqual(allKeys(6).map((key) => key.n).sort((a, b) => a - b), [33, 51, 55, 57]);
  assert.deepEqual(allKeys(6).map((key) => [key.n, key.e, key.d]).sort((a, b) => a[0] - b[0]), [[33, 7, 3], [51, 11, 3], [55, 7, 3], [57, 7, 13]]);
});

test('some numbers never move: the count matches the formula and is at least nine for every key', () => {
  for (let bits = MIN_BITS; bits <= 10; bits++) {
    for (const key of allKeys(bits)) {
      let still = 0;
      for (let m = 0; m < key.n; m++) if (encrypt(m, key) === m) still++;
      assert.equal(still, fixedPointCount(key), `N = ${key.n}, e = ${key.e}`);
      assert.ok(still >= 9, `N = ${key.n}: ${still}`);
      for (const m of [0, 1, key.n - 1]) assert.equal(encrypt(m, key), m, `${m} stays where it is`);
    }
  }
  const classic = makeKey(61, 53, 17);
  assert.equal(fixedPointCount(classic), 25);
  assert.equal(fixedPointCount(makeKey(3, 11, 3)), 9);
});

test('encryption is a rearrangement: no two numbers are sent to the same place', () => {
  for (const key of [...allKeys(6), ...allKeys(8), makeKey(61, 53, 17)]) {
    const seen = new Set();
    for (let m = 0; m < key.n; m++) seen.add(encrypt(m, key));
    assert.equal(seen.size, key.n);
  }
});

// ---------- the eavesdropper

test('trial division finds p and q, and the number of divisions matches a count done by hand', () => {
  // 187 = 11 · 17: 2, 3, 5, 7 fail and 11 divides, so 5 divisions. The primes up to √187 = 13.67 are 2, 3, 5, 7, 11, 13: at most 6.
  assert.deepEqual(trialDivision(187), { factor: 11, cofactor: 17, steps: 5, most: 6 });
  // 33 = 3 · 11: 2 fails, 3 divides. Primes up to √33 = 5.74: 2, 3, 5.
  assert.deepEqual(trialDivision(33), { factor: 3, cofactor: 11, steps: 2, most: 3 });
  // 3233 = 53 · 61: 53 is the 16th prime, and the largest one below √3233 = 56.86.
  assert.deepEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53].length, 16);
  assert.deepEqual(trialDivision(3233), { factor: 53, cofactor: 61, steps: 16, most: 16 });
  // 221 = 13 · 17: 2, 3, 5, 7, 11 fail, 13 divides: 6 of at most 6.
  assert.deepEqual(trialDivision(221), { factor: 13, cofactor: 17, steps: 6, most: 6 });
  // a prime has no factor to find
  assert.deepEqual(trialDivision(97), { factor: 0, cofactor: 0, steps: 4, most: 4 });
  assert.deepEqual(trialPrimes(187), [2, 3, 5, 7, 11, 13]);
  for (let bits = MIN_BITS; bits <= 14; bits++) {
    for (const key of allKeys(bits)) {
      const found = trialDivision(key.n);
      assert.equal(found.factor, key.p, `N = ${key.n}`);
      assert.equal(found.cofactor, key.q);
      assert.equal(found.steps, primesUpTo(key.p).length, 'one division for every prime up to p');
      assert.ok(found.steps <= found.most);
    }
  }
  for (const seed of SEEDS) {
    const key = keyForSeed(seed, MAX_BITS);
    assert.equal(trialDivision(key.n).factor, key.p);
  }
});

// ---------- the puzzle a seed sets

test('the size slider is the exact bit length of N, at every allowed size, for many seeds', () => {
  for (let bits = MIN_BITS; bits <= MAX_BITS; bits++) {
    assert.ok(pairCount(bits) >= 4, `${bits} bits: ${pairCount(bits)} pairs to choose from`);
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      const key = keyForSeed(`seed ${i}`, bits);
      assert.equal(key.ok, true);
      assert.equal(key.bits, bits);
      assert.equal(bitLength(key.n), bits, `seed ${i}: N = ${key.n}`);
      assert.ok(key.n >= 2 ** (bits - 1) && key.n < 2 ** bits);
      assert.ok(isPrime(key.p) && isPrime(key.q) && key.p < key.q && key.p * key.q === key.n);
      assert.ok(key.p >= 3 && key.q < 9 * key.p, `the primes are of similar size: ${key.p}, ${key.q}`);
      assert.notEqual(key.e, key.d);
      assert.ok(key.n > 27, 'every letter fits below N');
      seen.add(key.n);
    }
    assert.ok(seen.size >= (bits === 6 ? 3 : 4), `${bits} bits: different seeds give different keys (${seen.size})`);
  }
  assert.deepEqual(keyForSeed(SEED, 8), keyForSeed(SEED, 8), 'the same seed and size give the same key');
  assert.equal(keyForSeed(SEED, 3).bits, MIN_BITS, 'sizes are clamped');
  assert.equal(keyForSeed(SEED, 99).bits, MAX_BITS);
  assert.equal(keyForSeed(SEED, NaN).bits, 8);
});

test('letters are the numbers 2 to 27, every word repeats a letter, and the tune depends only on the letters', () => {
  assert.equal(letterNumber('a'), 2);
  assert.equal(letterNumber('z'), 27);
  for (let m = 2; m <= 27; m++) assert.equal(letterNumber(numberLetter(m)), m);
  assert.equal(numberLetter(1), '·');
  assert.equal(numberLetter(28), '·');
  assert.equal(letterDegree('a'), 1);
  assert.equal(letterDegree('z'), 14);
  assert.equal(new Set(WORDS).size, WORDS.length);
  for (const word of WORDS) {
    assert.match(word, /^[a-z]{5,6}$/);
    assert.ok(new Set(word).size < word.length, `${word} repeats a letter`);
  }
  for (const seed of SEEDS) {
    const z = makePuzzle(seed, 8);
    assert.ok(WORDS.includes(z.word));
    assert.equal(z.word, wordForSeed(seed));
    assert.equal(makePuzzle(seed, 20).word, z.word, 'the same message at every size');
    assert.deepEqual(z.plain, [...z.word].map(letterNumber));
    assert.deepEqual(z.cipher, z.plain.map((m) => big(m, z.key.e, z.key.n)), 'what is sent is m^e mod N, by BigInt');
    assert.deepEqual(z.cipher.map((c) => decrypt(c, z.key)), z.plain);
    assert.deepEqual(z.tune, [...z.word].map(letterDegree));
    assert.equal(z.foundAt, trialDivision(z.key.n).steps);
    assert.equal(z.primes.length, trialDivision(z.key.n).most);
    assert.equal(z.cycle, 2 * z.word.length + REST_BEATS);
    // the same letter always gives the same number: this cipher is a substitution code
    const sentAs = new Map();
    [...z.word].forEach((letter, i) => { if (sentAs.has(letter)) assert.equal(z.cipher[i], sentAs.get(letter)); sentAs.set(letter, z.cipher[i]); });
    assert.ok(sentAs.size < z.word.length);
  }
});

// ---------- the simulation

test('time advances by one frame step, and the first beat comes on the first step', () => {
  const sim = make();
  assert.equal(sim.time, 0);
  assert.equal(sim.beats, 0);
  assert.equal(sim.lastBeat, null);
  const event = sim.step(DT);
  assert.deepEqual(event.beat, { phase: 'lock', stage: 0, round: 0 });
  assert.equal(sim.beats, 1);
  assert.ok(Math.abs(sim.time - DT) < 1e-15);
  run(sim, 119);
  assert.equal(sim.time, 1);
});

test('the beats come in order: four to make the lock, then every letter sent, every letter received, a pause, and round again', () => {
  const sim = make({ beat: 6, cracker: false });
  const z = sim.puzzle;
  const L = z.word.length;
  const beats = run(sim, 20 * (LOCK_BEATS + 2 * z.cycle)).map((e) => e.beat).filter(Boolean);
  assert.equal(beats.length, LOCK_BEATS + 2 * z.cycle);
  assert.deepEqual(beats.slice(0, 4).map((b) => [b.phase, b.stage]), [['lock', 0], ['lock', 1], ['lock', 2], ['lock', 3]]);
  for (const round of [0, 1]) {
    const start = LOCK_BEATS + round * z.cycle;
    for (let i = 0; i < L; i++) {
      assert.deepEqual(beats[start + i], { phase: 'send', i, round, m: z.plain[i], c: z.cipher[i], letter: z.word[i], read: false });
      assert.deepEqual(beats[start + L + i], { phase: 'receive', i, round, m: z.plain[i], c: z.cipher[i], letter: z.word[i], read: false });
      // what is received is what decryption really gives
      assert.equal(decrypt(beats[start + i].c, z.key), beats[start + L + i].m);
    }
    for (let i = 0; i < REST_BEATS; i++) assert.deepEqual(beats[start + 2 * L + i], { phase: 'rest', round });
  }
  assert.deepEqual(beatAt(0, 5), { phase: 'lock', stage: 0, round: 0 });
  assert.deepEqual(beatAt(4, 5), { phase: 'send', i: 0, round: 0 });
  assert.deepEqual(beatAt(9, 5), { phase: 'receive', i: 0, round: 0 });
  assert.deepEqual(beatAt(14, 5), { phase: 'rest', round: 0 });
  assert.deepEqual(beatAt(16, 5), { phase: 'send', i: 0, round: 1 });
});

test('progress counts the letters sent and received in the current round', () => {
  const sim = make({ beat: 1, cracker: false });
  const L = sim.puzzle.word.length;
  const step = () => run(sim, 120);
  assert.deepEqual(sim.progress, { round: 0, sent: 0, received: 0 });
  for (let stage = 1; stage <= LOCK_BEATS; stage++) { step(); assert.equal(sim.lockStage, stage); assert.deepEqual(sim.progress, { round: 0, sent: 0, received: 0 }); }
  for (let i = 1; i <= L; i++) { step(); assert.deepEqual(sim.progress, { round: 0, sent: i, received: 0 }); }
  for (let i = 1; i <= L; i++) { step(); assert.deepEqual(sim.progress, { round: 0, sent: L, received: i }); }
  for (let i = 0; i < REST_BEATS; i++) { step(); assert.deepEqual(sim.progress, { round: 0, sent: L, received: L }); }
  step();
  assert.deepEqual(sim.progress, { round: 1, sent: 1, received: 0 });
  assert.equal(sim.lockStage, LOCK_BEATS);
});

test('one press of Step is exactly one beat at every letter rate, from the start or from the middle of a beat', () => {
  assert.equal(MAX_BEAT, 6);
  for (let beat = 1; beat <= MAX_BEAT; beat++) {
    assert.equal(TICKS_PER_SECOND % beat, 0, 'every rate divides 120');
    const p = defaults({ beat, cracker: false });
    const steps = Math.max(1, Math.round(lab.stepSeconds(p) / DT)); // as the frame works it out
    assert.equal(steps, TICKS_PER_SECOND / beat);
    for (const offset of [0, 1, 7, 19]) {
      const sim = createRsa({ seed: SEED, params: p });
      run(sim, offset); // as if Play had been paused part-way through a beat
      for (let press = 0; press < 30; press++) {
        const happened = run(sim, steps).filter((e) => e.beat).length;
        assert.equal(happened, 1, `${beat} a second, offset ${offset}, press ${press + 1}`);
      }
    }
  }
});

test('a person can follow one whole encryption with Step alone: the lock, each letter out, each letter back', () => {
  const p = defaults({ beat: 3 });
  const sim = createRsa({ seed: SEED, params: p });
  const steps = Math.round(lab.stepSeconds(p) / DT);
  const said = [];
  const L = sim.puzzle.word.length;
  for (let press = 0; press < LOCK_BEATS + 2 * L; press++) {
    run(sim, steps);
    said.push(lab.stepLabel(sim));
  }
  assert.match(said[0], /^The owner picks two prime numbers and keeps them secret\./);
  assert.match(said[1], /publishes the answer: N = /);
  assert.match(said[2], /publishes e = \d+ as well/);
  assert.match(said[3], /works out d from the two primes and keeps it secret/);
  [...sim.puzzle.word].forEach((letter, i) => {
    assert.ok(said[LOCK_BEATS + i].startsWith(`Sent “${letter}”, which is the number ${sim.puzzle.plain[i]}: `), said[LOCK_BEATS + i]);
    assert.ok(said[LOCK_BEATS + i].includes(`leaves ${sim.puzzle.cipher[i].toLocaleString('en-GB')}.`), said[LOCK_BEATS + i]);
    assert.ok(said[LOCK_BEATS + L + i].includes(`leaves ${sim.puzzle.plain[i]}, which is “${letter}”.`), said[LOCK_BEATS + L + i]);
  });
  assert.equal(new Set(said.slice(0, 4)).size, 4);
});

/** Divisions the eavesdropper has made after `ticks` frame steps at `rate` a second, if nothing stops it. */
const owed = (ticks, rate) => Math.floor((ticks * rate) / TICKS_PER_SECOND);

test('the eavesdropper keeps its stated speed exactly, at every setting, and divides by the primes in order', () => {
  assert.deepEqual(DIVISION_RATES, [1, 2, 4, 8, 16, 32, 64, 128, 256]);
  DIVISION_RATES.forEach((rate, index) => {
    const sim = make({ size: 24, guesses: index });
    const z = sim.puzzle;
    let total = 0;
    const ticks = Math.min(1200, Math.floor(((z.foundAt - 1) * TICKS_PER_SECOND) / rate));
    assert.ok(ticks > 100, `rate ${rate}: enough primes below p = ${z.key.p}`);
    for (let t = 1; t <= ticks; t++) {
      const event = sim.step(DT);
      total += event.divisions;
      if (total !== owed(t, rate)) assert.fail(`rate ${rate}: ${total} divisions after ${t} steps, expected ${owed(t, rate)}`);
      if (event.divisions) {
        assert.equal(event.miss.divisor, z.primes[total - 1]);
        assert.equal(event.miss.remainder, z.key.n % z.primes[total - 1]);
        assert.ok(event.miss.remainder > 0);
      }
    }
    assert.equal(sim.tried, total);
    assert.equal(sim.rate, rate);
    assert.equal(sim.cracked, false);
    assert.deepEqual(sim.lastDivision, { divisor: z.primes[total - 1], quotient: Math.floor(z.key.n / z.primes[total - 1]), remainder: z.key.n % z.primes[total - 1] });
  });
});

test('the eavesdropper finds the factor on the division it should, at the moment it should, and then stops', () => {
  for (const [size, guesses] of [[6, 0], [8, 0], [8, 3], [12, 2], [16, 5], [20, 6], [24, 8]]) {
    for (const seed of [SEED, 'wild', '42']) {
      const sim = make({ size, guesses }, seed);
      const z = sim.puzzle;
      const rate = DIVISION_RATES[guesses];
      const due = Math.ceil((z.foundAt * TICKS_PER_SECOND) / rate);
      const events = run(sim, due - 1);
      assert.equal(sim.cracked, false, `${size} bits, seed ${seed}: not before its time`);
      assert.ok(events.every((e) => e.win === null));
      const last = sim.step(DT);
      assert.equal(last.win, 'machine');
      assert.equal(last.miss, null);
      assert.equal(sim.cracked, true);
      assert.equal(sim.solvedBy, 'machine');
      assert.equal(sim.tried, z.foundAt);
      assert.equal(sim.tried, trialDivision(z.key.n).steps, 'the count done the other way');
      assert.equal(sim.lastDivision.divisor, z.key.p);
      assert.equal(sim.lastDivision.remainder, 0);
      assert.equal(sim.lastDivision.quotient, z.key.q);
      assert.equal(sim.snapshot().at, due);
      assert.ok(due <= Math.ceil((sim.most * TICKS_PER_SECOND) / rate), 'never later than the whole list');
      // afterwards: no more divisions, and the eavesdropper reads along
      const after = run(sim, 1200);
      assert.equal(sim.tried, z.foundAt);
      assert.ok(after.every((e) => e.divisions === 0 && e.win === null && e.miss === null));
      assert.ok(after.filter((e) => e.beat?.phase === 'send').every((e) => e.beat.read === true));
    }
  }
});

test('a guess by hand: a wrong one gives its remainder, the right one wins for the person, nothing counts twice', () => {
  const sim = make({ cracker: false });
  const { n, p, q } = sim.key;
  run(sim, 200);
  const wrong = [2, 3, 4, 5, 6, 7, 8, 9, 10].find((v) => n % v !== 0);
  assert.deepEqual(sim.guess(wrong), { ok: true, hit: false, remainder: n % wrong, quotient: Math.floor(n / wrong), repeat: false });
  assert.deepEqual(sim.hand, [wrong]);
  assert.equal(sim.guess(wrong).repeat, true);
  assert.deepEqual(sim.hand, [wrong], 'a repeat is not counted twice');
  assert.equal(sim.cracked, false);
  const reported = sim.step(DT);
  assert.deepEqual(reported.hand, { value: wrong, remainder: n % wrong, hit: false, repeat: true });
  assert.equal(reported.win, null);
  for (const bad of [0, 1, n, n + 1, -3, 2.5, NaN, Infinity, '7', null, undefined]) assert.deepEqual(sim.guess(bad), { ok: false, reason: 'range' }, String(bad));
  assert.deepEqual(sim.hand, [wrong]);
  // the larger prime is a factor too
  assert.deepEqual(sim.guess(q), { ok: true, hit: true, remainder: 0, quotient: p, repeat: false });
  assert.equal(sim.cracked, true);
  assert.equal(sim.solvedBy, 'you');
  assert.equal(sim.step(DT).win, 'you');
  assert.equal(sim.step(DT).win, null, 'the win is reported once');
  assert.deepEqual(sim.guess(p), { ok: false, reason: 'cracked' });
  assert.equal(sim.tried, 0, 'the eavesdropper was off');
});

test('the person and the eavesdropper race, and whoever gets there first is named', () => {
  const a = make({ size: 12, guesses: 0 });
  run(a, 300);
  assert.ok(a.tried >= 2 && !a.cracked);
  assert.equal(a.guess(a.key.p).hit, true);
  assert.equal(a.solvedBy, 'you');
  const tried = a.tried;
  run(a, 3000);
  assert.equal(a.tried, tried, 'the eavesdropper stops once the factors are known');
  assert.equal(a.solvedBy, 'you');
  // left alone, the eavesdropper wins, and a late guess is turned away
  const b = make({ size: 12, guesses: 4 });
  run(b, 12000);
  assert.equal(b.solvedBy, 'machine');
  assert.deepEqual(b.guess(b.key.p), { ok: false, reason: 'cracked' });
  assert.equal(b.solvedBy, 'machine');
});

test('a person may guess at most 64 numbers by hand in one puzzle', () => {
  assert.equal(MAX_HAND, 64);
  const sim = make({ size: 20, cracker: false });
  const n = sim.key.n;
  let value = 2;
  for (let made = 0; made < MAX_HAND; value++) {
    if (n % value === 0) continue;
    assert.equal(sim.guess(value).ok, true);
    made++;
  }
  assert.equal(sim.hand.length, MAX_HAND);
  while (n % value === 0) value++;
  assert.deepEqual(sim.guess(value), { ok: false, reason: 'full' });
  assert.equal(sim.guess(sim.hand[0]).repeat, true, 'a number already tried can be looked at again');
  assert.ok(snap(sim).length < 1000, 'the snapshot stays small');
});

test('with the eavesdropper switched off nothing is divided, though the letters keep going', () => {
  const sim = make({ cracker: false });
  const events = run(sim, 3000);
  assert.equal(sim.tried, 0);
  assert.equal(sim.lastDivision, null);
  assert.equal(sim.cracked, false);
  assert.equal(sim.cracker, false);
  assert.ok(events.every((e) => e.divisions === 0));
  assert.equal(sim.beats, 3 * 25);
  assert.equal(sim.time, 25);
});

test('changing a speed keeps the progress; changing the size makes a new key with nothing tried', () => {
  const sim = make({ size: 16, guesses: 0 });
  run(sim, 700);
  const before = { n: sim.key.n, tried: sim.tried, beats: sim.beats };
  assert.ok(before.tried >= 5);
  sim.setParams(defaults({ size: 16, guesses: 3, beat: 5 }));
  assert.deepEqual({ n: sim.key.n, tried: sim.tried, beats: sim.beats }, before);
  assert.equal(sim.rate, 8);
  assert.equal(sim.beatRate, 5);
  sim.setParams(defaults({ size: 16, guesses: 3, beat: 5, real: 512, cores: 3, map: false }));
  assert.deepEqual({ n: sim.key.n, tried: sim.tried, beats: sim.beats }, before, 'the meter’s sliders do not touch the run');
  const time = sim.time;
  sim.setParams(defaults({ size: 17, guesses: 3 }));
  assert.equal(bitLength(sim.key.n), 17);
  assert.equal(sim.tried, 0);
  assert.equal(sim.beats, 0);
  assert.deepEqual(sim.hand, []);
  assert.equal(sim.time, time, 'the clock keeps counting');
  assert.deepEqual(sim.step(DT).beat, { phase: 'lock', stage: 0, round: 0 });
  // junk settings fall back to something sensible
  sim.setParams({ size: 'big', beat: NaN, guesses: 99, cracker: undefined });
  assert.equal(bitLength(sim.key.n), 8);
  assert.equal(sim.rate, 256);
  run(sim, 50);
  assert.ok(Number.isFinite(sim.time));
});

test('the same seed and settings replay the same run, event for event; a different seed does not', () => {
  for (const over of [{}, { size: 6, beat: 2 }, { size: 20, guesses: 6 }, { size: 24, guesses: 8, beat: 6 }]) {
    const a = run(make(over), 1500);
    const b = run(make(over), 1500);
    assert.deepEqual(a, b);
  }
  const keys = new Set(SEEDS.map((seed) => make({ size: 16 }, seed).key.n));
  assert.ok(keys.size >= 8);
});

test('reset goes back to the start of the same puzzle', () => {
  const sim = make({ size: 10, guesses: 2 });
  const first = snap(sim);
  const n = sim.key.n;
  run(sim, 900);
  sim.guess(4);
  sim.reset();
  assert.equal(sim.time, 0);
  assert.equal(snap(sim), first);
  assert.equal(sim.key.n, n);
  assert.deepEqual(sim.hand, []);
});

test('a snapshot restores the run exactly: in the middle, after the eavesdropper wins and after a win by hand', () => {
  const cases = [
    () => { const s = make({ size: 16, guesses: 1 }); run(s, 777); s.guess(6); s.guess(15); run(s, 3); return s; },
    () => { const s = make({ size: 8, guesses: 2 }); run(s, 2000); assert.equal(s.solvedBy, 'machine'); return s; },
    () => { const s = make({ size: 12, guesses: 0 }); run(s, 400); s.guess(s.key.q); run(s, 250); assert.equal(s.solvedBy, 'you'); return s; },
    () => { const s = make({ size: 12, guesses: 0 }); s.guess(9); s.guess(s.key.p); run(s, 1); return s; }, // a win before the first beat
  ];
  for (const build of cases) {
    const original = build();
    const saved = JSON.parse(snap(original));
    assert.ok(!/null|NaN|Infinity/.test(JSON.stringify(saved)));
    assert.ok(JSON.stringify(saved).length < 600, 'small');
    const reopened = createRsa({ seed: SEED, params: defaults({ size: bitLength(original.key.n), guesses: DIVISION_RATES.indexOf(original.rate) }) });
    assert.equal(reopened.restore(saved), true);
    assert.equal(snap(reopened), snap(original));
    assert.equal(reopened.time, original.time);
    assert.equal(reopened.solvedBy, original.solvedBy);
    assert.deepEqual(reopened.lastDivision, original.lastDivision);
    assert.deepEqual(reopened.progress, original.progress);
    // it resumes on the same next prime
    const next = (s) => { for (let i = 0; i < 4000; i++) { const e = s.step(DT); if (e.miss || e.win) return e; } return null; };
    assert.deepEqual(next(reopened), next(original));
    run(original, 500);
    run(reopened, 500);
    assert.equal(snap(reopened), snap(original));
  }
});

test('restore refuses anything that is not a true record of this puzzle, and leaves the run as it was', () => {
  const sim = make({ size: 12, guesses: 1 });
  run(sim, 500);
  sim.guess(10);
  const good = sim.snapshot();
  const z = sim.puzzle;
  const before = snap(sim);
  const forged = [
    null, undefined, 42, 'text', [], {}, { t: 'x' }, { t: 1, state: 'junk' },
    { ...good, v: 2 },
    { ...good, n: good.n + 2 }, // another puzzle's record
    { ...good, t: -1 }, { ...good, t: 1.5 }, { ...good, t: NaN }, { ...good, t: '500' },
    { ...good, ab: 120 }, { ...good, ab: -1 }, { ...good, ad: 120 }, { ...good, ad: 0.5 },
    { ...good, b: -1 }, { ...good, b: 1e9 }, { ...good, b: 2.5 },
    { ...good, k: -1 }, { ...good, k: z.foundAt + 1 }, { ...good, k: 1.5 },
    { ...good, by: 'someone' }, { ...good, by: null },
    { ...good, hand: 'none' }, { ...good, hand: [1] }, { ...good, hand: [z.key.n] }, { ...good, hand: [10, 10] }, { ...good, hand: [2.5] }, { ...good, hand: Array.from({ length: MAX_HAND + 1 }, (_, i) => i + 2) },
    // forged wins
    { ...good, by: 'machine', at: 10 }, // claims the eavesdropper won, but it has not reached the factor
    { ...good, by: 'you', at: 10 }, // claims a win by hand, but no guess divides N
    { ...good, by: 'you', at: 10, hand: [z.key.p, 10] }, // the factor is in the list but was not the last guess
    { ...good, k: z.foundAt }, // the factor has been reached, yet it says nobody has won
    { ...good, hand: [10, z.key.p] }, // a guess divides N, yet it says nobody has won
    { ...good, k: z.foundAt, by: 'machine', at: 10, hand: [z.key.q] }, // two winners
    { ...good, k: z.foundAt, by: 'machine', at: good.t + 1 }, // won in the future
    { ...good, k: z.foundAt, by: 'machine', at: 10, ad: 60 },
    { ...good, at: 5 }, // a time of winning without a win
  ];
  for (const bad of forged) {
    assert.doesNotThrow(() => sim.restore(bad));
    assert.equal(sim.restore(bad), false, JSON.stringify(bad));
    assert.equal(snap(sim), before, 'untouched');
  }
  // true records of both kinds of win are accepted
  assert.equal(sim.restore({ ...good, k: z.foundAt, by: 'machine', at: 10, ad: 0 }), true);
  assert.equal(sim.solvedBy, 'machine');
  assert.equal(sim.restore({ ...good, by: 'you', at: 10, ad: 0, hand: [10, z.key.q] }), true);
  assert.equal(sim.solvedBy, 'you');
  assert.equal(sim.restore(good), true);
  assert.equal(snap(sim), before);
});

test('no setting at either end of its slider gives a number that is not finite', () => {
  for (const end of ['min', 'max']) {
    const params = defaults();
    for (const spec of lab.params) if (!spec.type) params[spec.id] = spec[end];
    const sim = createRsa({ seed: SEED, params });
    run(sim, 600);
    assert.ok(!/NaN|Infinity|null/.test(snap(sim)));
    const values = lab.readout(sim, params);
    for (const r of lab.readouts) assert.ok(typeof values[r.id] === 'string' && !/NaN|Infinity|undefined/.test(values[r.id]), `${r.id}: ${values[r.id]}`);
    for (const spec of lab.params) {
      if (spec.hint) assert.ok(!/NaN|Infinity|undefined/.test(spec.hint(params)), spec.hint(params));
      if (spec.format) assert.ok(!/NaN|Infinity|undefined/.test(spec.format(params[spec.id], params)));
    }
    assert.ok(!/NaN|Infinity|undefined/.test(`${realTime(params)} ${realTrialTime(params)} ${realTime(params, { spoken: true })} ${realTrialTime(params, { spoken: true })}`));
  }
  for (const real of [512, 1024, 1536, 2048, 2560, 3072, 3584, 4096]) {
    for (let cores = 3; cores <= 12; cores++) {
      const text = `${realTime({ real, cores })} | ${realTrialTime({ real, cores })}`;
      assert.ok(!/NaN|Infinity|undefined|unknown/.test(text), text);
    }
  }
});

// ---------- the music

test('a letter sings the same note when it is sent and when it comes back, and the encrypted number sings another part', () => {
  const sim = make({ beat: 6, cracker: false });
  const z = sim.puzzle;
  const events = run(sim, 20 * (LOCK_BEATS + z.cycle));
  const sends = events.filter((e) => e.beat?.phase === 'send');
  const receives = events.filter((e) => e.beat?.phase === 'receive');
  assert.equal(sends.length, z.word.length);
  assert.equal(receives.length, z.word.length);
  sends.forEach((event, i) => {
    const [plain, scrambled] = rsaMusic.notes(event);
    const [back] = rsaMusic.notes(receives[i]);
    assert.equal(plain.degree, letterDegree(z.word[i]), `letter ${z.word[i]} going out`);
    assert.equal(back.degree, letterDegree(z.word[i]), `letter ${z.word[i]} coming back`);
    assert.equal(plain.degree, z.tune[i]);
    assert.ok(plain.pan < 0 && scrambled.pan > 0, 'the message on the left, what travels on the right');
    assert.equal(scrambled.degree, z.cipher[i] % 15);
    assert.ok(scrambled.timbre > plain.timbre, 'the scrambled part is brighter');
    assert.ok(back.gain > plain.gain, 'the tune comes back clearly');
  });
});

test('the music: lock beats are low notes, failed divisions tick quietly, a factor found is a chord, and nothing is random', () => {
  assert.equal(rsaMusic.notes(null), null);
  assert.equal(rsaMusic.notes({ beat: null, divisions: 0, miss: null, win: null, hand: null }), null);
  assert.equal(rsaMusic.notes({ beat: { phase: 'rest', round: 0 }, divisions: 0, miss: null, win: null, hand: null }), null);
  const lock = rsaMusic.notes({ beat: { phase: 'lock', stage: 0, round: 0 }, divisions: 0, miss: null, win: null, hand: null });
  assert.equal(lock.length, 1);
  assert.equal(lock[0].degree, 0);
  const tick = rsaMusic.notes({ beat: null, divisions: 1, miss: { divisor: 7, remainder: 5 }, win: null, hand: null });
  assert.equal(tick.length, 1);
  assert.ok(tick[0].gain < 0.1 && tick[0].length < 0.1, 'quiet and short');
  const chord = rsaMusic.notes({ beat: null, divisions: 1, miss: null, win: 'machine', hand: null });
  assert.equal(chord.length, 3);
  assert.ok(chord.every((note) => note.gain > 0.3));
  assert.deepEqual(rsaMusic.notes({ beat: null, divisions: 0, miss: null, win: 'you', hand: { value: 11, remainder: 0, hit: true, repeat: false } }), chord);
  // after the factors are found the eavesdropper reads along: the letter moves to the middle and gets louder
  const open = rsaMusic.notes({ beat: { phase: 'send', i: 0, round: 1, m: 9, c: 70, letter: 'h', read: true }, divisions: 0, miss: null, win: null, hand: null });
  const shut = rsaMusic.notes({ beat: { phase: 'send', i: 0, round: 1, m: 9, c: 70, letter: 'h', read: false }, divisions: 0, miss: null, win: null, hand: null });
  assert.equal(open[0].degree, shut[0].degree);
  assert.equal(open[0].pan, 0);
  assert.ok(open[0].gain > shut[0].gain);
  for (const params of [defaults(), defaults(lab.presets[0].params), defaults({ size: 24, guesses: 8, beat: 6 })]) {
    const notes = () => collectNotes({ sim: createRsa({ seed: SEED, params }), music: rsaMusic, params, steps: 1800 });
    const first = notes();
    assert.ok(first.length >= 20, `plenty of notes in 15 seconds: ${first.length}`);
    assert.deepEqual(notes(), first);
    for (const note of first) assert.ok(note.frequency > 50 && note.frequency < 5000 && note.gain > 0 && note.gain <= 1);
  }
  // the first preset is heard well inside 2.5 seconds
  const p = defaults(lab.presets[0].params);
  const early = collectNotes({ sim: createRsa({ seed: SEED, params: p }), music: rsaMusic, params: p, steps: 150 });
  assert.ok(early.length >= 1 && early[0].t < 1, JSON.stringify(early[0]));
  assert.ok(rsaMusic.mappings.length >= 2);
});

// ---------- the words on the page

test('the times and counts quoted in the presets and hints are the ones the lab produces', () => {
  const preset = (label) => { const found = lab.presets.find((q) => q.label === label); assert.ok(found, label); return found; };
  assert.equal(lab.presets.length, 7);
  // "Eight bits": at most 6 divisions. "Find the factors": at most 18. Checked on the keys themselves.
  for (const seed of SEEDS) {
    assert.ok(makePuzzle(seed, 6).primes.length <= 4);
    assert.ok(makePuzzle(seed, 8).primes.length <= 6);
    assert.ok(makePuzzle(seed, 12).primes.length <= 18);
    assert.ok(makePuzzle(seed, 20).primes.length <= 172);
    assert.ok(makePuzzle(seed, 24).primes.length <= 564);
  }
  assert.match(preset('Eight bits').note, /at most 6 divisions, one a second/);
  assert.deepEqual(defaults(preset('Eight bits').params), defaults(), 'the second preset is the starting point');
  assert.match(preset('Find the factors').note, /one division a second for at most 18/);
  assert.equal(DIVISION_RATES[preset('Hard for you, easy for it').params.guesses], 64);
  assert.ok(172 / 64 < 3);
  assert.match(preset('Hard for you, easy for it').note, /At 64 divisions a second the eavesdropper needs under 3 seconds/);
  assert.equal(DIVISION_RATES[preset('A real key').params.guesses], 256);
  assert.ok(564 / 256 > 1.5 && 564 / 256 < 2.5);
  assert.ok(preset('A real key').note.includes(`would take about ${describeDuration(rsaLog10Seconds(4096, 9))}.`));
  assert.match(describeDuration(rsaLog10Seconds(4096, 9)), /^5\.\d × 10¹⁷ years$/);
  assert.equal(realTime(defaults(preset('A real key').params)), describeDuration(rsaLog10Seconds(4096, 9)));
  // 1024 bits and a million cores: about half a year
  const retired = describeDuration(rsaLog10Seconds(1024, 6));
  assert.match(retired, /^\d{3} days$/);
  assert.ok(Number(retired.split(' ')[0]) > 120 && Number(retired.split(' ')[0]) < 250, retired);
  assert.ok(preset('A size now retired').note.includes(`about ${retired} by this estimate`));
  assert.ok(!/broken/.test(preset('A size now retired').note));
  // the hints
  const hint = (id, over) => lab.params.find((spec) => spec.id === id).hint(defaults(over));
  assert.match(hint('guesses', { size: 8, guesses: 0 }), /at most 6 primes to try: 6 seconds at this speed/);
  assert.match(hint('guesses', { size: 20, guesses: 6 }), /at most 172 primes to try: 2\.7 seconds at this speed/);
  assert.match(hint('size', { size: 8 }), /between 128 and 255/);
  assert.match(hint('real', { real: 4096, cores: 9 }), /would take about 5\.\d × 10¹⁷ years/);
  assert.match(hint('real', { real: 2048 }), /112-bit key/);
  assert.match(hint('real', { real: 3072 }), /128-bit key/);
  assert.match(hint('cores', {}), /not a measurement/);
  // the toy's own method at real size is beyond any ruler, and is still a finite figure
  // 2^2048 = 10^616.5 candidates, at 10^9 a second on each of 10^9 computers, in years of 10^7.5 seconds
  assert.equal(realTrialTime({ real: 4096, cores: 9 }), '1 × 10⁵⁹¹ years');
  assert.equal(lab.stepSeconds(defaults({ beat: 4 })), 0.25);
});

test('the words name the key, the divisions and the two endings', () => {
  const sim = make({ size: 8, guesses: 0 });
  assert.match(beatText(sim), /^Nothing has happened yet/);
  assert.match(bannerText(sim), /^A lock is being made/);
  assert.equal(spyText(sim), 'The eavesdropper has not divided yet.');
  run(sim, 4 * 40 + 1);
  const { n, p, q, e, d } = sim.key;
  assert.equal(sim.tried, 1);
  assert.equal(spyText(sim), `The eavesdropper has tried 1 of at most ${sim.most} primes: ${n} ÷ 2 leaves 1.`);
  assert.ok(bannerText(sim).endsWith('No factor yet, so the message is still secret.'));
  assert.ok(lab.stepLabel(sim).includes('The eavesdropper has tried 1 of at most'));
  let values = lab.readout(sim, defaults());
  assert.equal(values.lock, `N = ${n}, e = ${e}`);
  assert.equal(values.spy, `tried 1 of ${sim.most} at most`);
  assert.equal(values.seen, sim.puzzle.cipher.slice(0, sim.progress.sent).join(' '));
  run(sim, 3000);
  assert.equal(sim.solvedBy, 'machine');
  const machine = bannerText(sim);
  assert.ok(machine.startsWith(`The eavesdropper found a factor on division ${sim.tried}: ${n} = ${p} × ${q}. With the two primes anyone can work out d = ${d} and read every message: “${sim.puzzle.word}”.`), machine);
  assert.match(machine, /only because N is tiny\.$/);
  assert.equal(spyText(sim), `${n} = ${p} × ${q}.`);
  values = lab.readout(sim, defaults());
  assert.equal(values.spy, `found ${p} × ${q}`);
  assert.ok(/^“[a-z]*”$/.test(values.seen) || values.seen === 'reading along', values.seen);
  assert.ok(!lab.stepLabel(sim).includes('has tried'), 'no stale division report after the end');

  const hand = make({ size: 8, cracker: false });
  run(hand, 500);
  assert.match(bannerText(hand), /^The lock is public: N = \d+ and e = \d+\./);
  assert.equal(spyText(hand), 'The eavesdropper is switched off.');
  assert.equal(lab.readout(hand, defaults({ cracker: false })).spy, 'switched off');
  hand.guess(hand.key.p);
  const you = bannerText(hand);
  assert.ok(you.startsWith(`You found a factor before the eavesdropper: ${hand.key.n} = ${hand.key.p} × ${hand.key.q}.`), you);
  assert.notEqual(you, machine);
  assert.ok(!/You found/.test(machine) && !/eavesdropper found/.test(you));
  assert.match(lab.readout(hand, defaults()).spy, /^you found \d+ × \d+$/);
  // before N is published the readout gives nothing away
  const early = make();
  early.step(DT);
  assert.equal(lab.readout(early, defaults()).lock, 'not made yet');
  // while d is secret, the words do not print it
  const quiet = make({ cracker: false, beat: 6 });
  run(quiet, 20 * (LOCK_BEATS + quiet.puzzle.word.length + 1));
  assert.equal(quiet.lastBeat.phase, 'receive');
  assert.match(beatText(quiet), /to the secret power d/);
  assert.ok(lab.describe(defaults(), SEED).includes('8 bits'));
  assert.ok(lab.stageLabel.length > 20);
});

test('honesty: the page says these are toys, never says a real key falls this way, and has no long dashes', () => {
  assert.equal(WARNING, 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.');
  assert.equal(WARNING, CRACK_WARNING, 'the same warning as the other cipher lab');
  const explore = JSON.stringify(tinyRsaExplore, (key, value) => (typeof value === 'function' ? undefined : value));
  const said = [
    lab.title, lab.stageLabel, lab.seedHint, lab.viewHint, rsaMusic.hint,
    ...lab.presets.flatMap((p) => [p.label, p.note]),
    ...lab.params.flatMap((spec) => [spec.label, ...[512, 1024, 2048, 3072, 4096].flatMap((real) => [3, 6, 9, 12].map((cores) => spec.hint?.(defaults({ real, cores })) ?? '')), spec.hint?.(defaults({ size: 6, cracker: false, map: false })) ?? '', spec.hint?.(defaults({ size: 24 })) ?? '']),
    ...rsaMusic.mappings.flatMap((mapping) => [mapping.from, mapping.to]),
    ...lab.actions.flatMap((action) => [action.label, action.hint]),
    ...lab.readouts.map((r) => r.label),
    explore,
  ].join('\n');
  assert.ok(!said.includes('\u2014'), 'no em dashes');
  assert.ok(!/\b(color|center|analyze|organization|factorization)\b/.test(said.replace(/"title":"[^"]*"/g, '')), 'British spelling outside quoted titles');
  assert.ok(!/2⁴⁰⁹⁶|2<sup>4096<\/sup>/.test(said), 'nothing in the fixed copy mentions 2 to the 4096');
  assert.ok(!/has been broken|is broken|was broken|can be broken/.test(said));
  // what the explorer must say plainly
  const simulated = tinyRsaExplore.simulated.map(plainText).join(' ');
  assert.match(simulated, /Not proved by anyone: that factoring is hard/);
  assert.match(simulated, /Not proved either: that reading RSA messages requires factoring/);
  assert.match(simulated, /insecure for reasons that have nothing to do with size/);
  assert.match(simulated, /random padding/);
  assert.match(simulated, /well-tested libraries/);
  assert.match(simulated, /No such machine has been built/);
  assert.match(tinyRsaExplore.proved.map(plainText).join(' '), /^Proved above/);
  assert.equal(tinyRsaExplore.proof.kind, 'proof');
  const hypotheses = tinyRsaExplore.proof.hypotheses.map(plainText).join(' ');
  assert.match(hypotheses, /p and q are prime, and they are different/);
  assert.match(hypotheses, /mod lambda/);
  assert.match(hypotheses, /Fermat’s little theorem is taken as known/);
  assert.match(plainText(tinyRsaExplore.proof.claim), /including every m that shares a factor with N/);
  assert.ok(tinyRsaExplore.sources.some((s) => /Rivest/.test(s.authors) && s.year === 1978));
  assert.equal(tinyRsaExplore.sources[tinyRsaExplore.application.source - 1].title.includes('PKCS #1'), true);
});
