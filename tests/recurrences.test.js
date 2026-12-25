// The recurrence lab's mathematics: exact terms, ratios that never divide by zero, the
// largest root of the characteristic equation, remainder cycles, the decorative spiral
// and the simulation the frame drives.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  startingTerms, terms, ratio, successiveRatios, characteristic, dominantRoot, rootLowerBound,
  residue, residues, residuePeriod, spiralSquares, spiralBounds, createRecurrence,
  formatExact, formatShort, formatRatio, equationText, BEAT, MAX_ORDER,
} from '../site/js/labs/recurrences/model.js';
import { recurrencesLab, recurrencesMusic } from '../site/js/labs/recurrences/lab.js';
import { normalizeParams } from '../site/js/core/session.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const TRIBONACCI = 1.839286755214161; // real root of x³ = x² + x + 1
const DT = 1 / 120;
const big = (list) => list.map((v) => BigInt(v));
const params = (over = {}) => normalizeParams(recurrencesLab.params, over);
const sim = (over) => createRecurrence({ params: params(over) });
const run = (s, steps) => { let last = null; for (let i = 0; i < steps; i++) last = s.step(DT) ?? last; return last; };

test('the standard starts give Fibonacci 0,1,1,2,3,5 and Tribonacci 0,0,1,1,2,4,7', () => {
  assert.deepEqual(startingTerms('standard', 2), [0n, 1n]);
  assert.deepEqual(startingTerms('standard', 3), [0n, 0n, 1n]);
  assert.equal(terms(startingTerms('standard', 2), 6).join(), '0,1,1,2,3,5');
  assert.equal(terms(startingTerms('standard', 3), 7).join(), '0,0,1,1,2,4,7');
  assert.equal(terms(startingTerms('standard', 3), 15).join(), '0,0,1,1,2,4,7,13,24,44,81,149,274,504,927');
  assert.equal(terms(startingTerms('standard', 4), 10).join(), '0,0,0,1,1,2,4,8,15,29');
  // the lab's defaults are the Fibonacci numbers, and k = 3 gives Tribonacci
  assert.equal(sim().terms.slice(0, 6).join(), '0,1,1,2,3,5');
  assert.equal(sim({ order: 3 }).terms.slice(0, 7).join(), '0,0,1,1,2,4,7');
});

test('terms are exact far beyond what floating point can hold', () => {
  const f = terms([0n, 1n], 301);
  assert.equal(f[100], 354224848179261915075n);
  assert.equal(f[300], 222232244629420445529739893461909967206666939096499764990979600n);
  for (let n = 2; n <= 300; n++) assert.equal(f[n], f[n - 1] + f[n - 2]);
  // every term is the sum of the k before it, for every k the lab offers
  for (let k = 2; k <= MAX_ORDER; k++) {
    const list = terms(startingTerms('lucas', k), 80);
    for (let n = k; n < 80; n++) {
      let sum = 0n;
      for (let j = 1; j <= k; j++) sum += list[n - j];
      assert.equal(list[n], sum, `k = ${k}, n = ${n}`);
    }
  }
  // the fact inside the decoration: F1² + … + Fn² = Fn · Fn+1
  let squares = 0n;
  for (let n = 1; n <= 90; n++) {
    squares += f[n] * f[n];
    assert.equal(squares, f[n] * f[n + 1]);
  }
});

test('other starts: Lucas, all ones, custom with negative numbers', () => {
  assert.equal(terms(startingTerms('lucas', 2), 11).join(), '2,1,3,4,7,11,18,29,47,76,123');
  assert.equal(terms(startingTerms('lucas', 3), 8).join(), '3,1,3,7,11,21,39,71');
  assert.equal(terms(startingTerms('ones', 3), 6).join(), '1,1,1,3,5,9');
  assert.equal(terms(startingTerms('custom', 2, [-3, 2]), 10).join(), '-3,2,-1,1,0,1,1,2,3,5');
  assert.equal(terms(startingTerms('custom', 2, [13, -8]), 11).join(), '13,-8,5,-3,2,-1,1,0,1,1,2');
  // Lucas numbers are the sums of the n-th powers of the roots
  const lucas = terms(startingTerms('lucas', 2), 40);
  for (let n = 0; n < 40; n++) assert.equal(Number(lucas[n]), Math.round(PHI ** n + (1 - PHI) ** n));
  assert.equal(sim({ start: 'custom', c0: -3, c1: 2 }).terms.slice(0, 6).join(), '-3,2,-1,1,0,1');
});

test('a zero denominator gives no ratio: never NaN, never infinite', () => {
  assert.equal(ratio(1n, 0n), null);
  assert.equal(ratio(0n, 0n), null);
  assert.equal(ratio(-5n, 0n), null);
  assert.equal(ratio(0n, 7n), 0);
  assert.equal(ratio(3n, 2n), 1.5);
  assert.equal(ratio(-1n, 2n), -0.5);
  assert.equal(ratio(2n, -3n), 2 / -3);
  assert.deepEqual(successiveRatios(big([0, 1, 1, 2, 3, 5])), [null, null, 1, 2, 1.5, 5 / 3]);
  assert.deepEqual(successiveRatios(big([0, 0, 1, 1, 2, 4, 7])), [null, null, null, 1, 2, 2, 1.75]);
  assert.deepEqual(successiveRatios(big([-3, 2, -1, 1, 0, 1, 1])), [null, 2 / -3, -0.5, -1, 0, null, 1]);
  assert.ok(successiveRatios(terms([0n, 0n], 30)).every((r) => r === null), 'the zero sequence has no ratios at all');
  // every start the lab can make, at every k: each ratio is a finite number or null
  for (let k = 2; k <= MAX_ORDER; k++) {
    for (const start of ['standard', 'lucas', 'ones', 'custom']) {
      for (const custom of [[0, 0, 0, 0, 0, 0, 0, 0], [-21, 21, -21, 21, -21, 21, -21, 21], [0, -1, 0, 1, 0, 0, 0, -2], [21, 21, 21, 21, 21, 21, 21, 21]]) {
        const list = terms(startingTerms(start, k, custom), 60);
        successiveRatios(list).forEach((r, n) => {
          assert.ok(r === null || Number.isFinite(r), `k ${k} ${start} n ${n}: ${r}`);
          if (n > 0) assert.equal(r === null, list[n - 1] === 0n, 'null exactly where the lower term is zero');
        });
      }
    }
  }
  // huge terms keep their precision
  const f = terms([0n, 1n], 2001);
  assert.ok(Math.abs(ratio(f[2000], f[1999]) - PHI) < 1e-15);
  assert.equal(formatRatio(null), '–');
  assert.equal(formatRatio(NaN), '–');
  assert.equal(formatRatio(-0.5), '−0.500000');
});

test('the lab shows a dash, not a number, where the ratio does not exist', () => {
  const zero = sim({ start: 'custom', c0: 0, c1: 0 });
  run(zero, 2000);
  assert.equal(zero.allZero, true);
  for (const value of Object.values(recurrencesLab.readout(zero, params()))) assert.ok(!/NaN|Infinity/.test(value), value);
  assert.equal(recurrencesLab.readout(zero, params()).ratio, '–');
  const through = sim({ start: 'custom', c0: -3, c1: 2 });
  run(through, 48 * 4); // a0 … a5 reached: a5 ÷ a4 = 1 ÷ 0
  assert.equal(through.shown, 6);
  assert.equal(through.latestRatio(), null);
  assert.equal(recurrencesLab.readout(through, params()).ratio, '–');
  run(through, 48);
  assert.equal(recurrencesLab.readout(through, params()).ratio, '1.000000');
  // at the very start of the standard runs the lower term is 0 as well
  assert.equal(recurrencesLab.readout(sim(), params()).ratio, '–');
});

test('the largest root solves the characteristic equation and lies between 2 − 2^(1−k) and 2', () => {
  assert.ok(Math.abs(dominantRoot(2) - PHI) < 1e-14);
  assert.ok(Math.abs(dominantRoot(3) - TRIBONACCI) < 1e-14);
  assert.ok(Math.abs(dominantRoot(4) - 1.9275619754829254) < 1e-13); // Tetranacci constant
  assert.equal(characteristic(2, 2), 1); // 4 − (1 + 2)
  assert.equal(characteristic(3, 2), 1); // 8 − (1 + 2 + 4)
  assert.equal(rootLowerBound(2), 1.5);
  assert.equal(rootLowerBound(3), 1.75);
  let previous = 0;
  for (let k = 2; k <= 30; k++) {
    const x = dominantRoot(k);
    assert.ok(Math.abs(characteristic(k, x)) < 1e-6 * 2 ** k, `k = ${k}: residual ${characteristic(k, x)}`);
    assert.ok(x > rootLowerBound(k) && x < 2, `k = ${k}: ${rootLowerBound(k)} < ${x} < 2`);
    assert.ok(x > previous, 'the root grows with k');
    previous = x;
    // the bracket is honest: negative below the root, positive above
    assert.ok(characteristic(k, x - 1e-6) < 0 && characteristic(k, x + 1e-6) > 0);
  }
  assert.equal(equationText(2), 'x² = x + 1');
  assert.equal(equationText(3), 'x³ = x² + x + 1');
  assert.equal(equationText(6), 'x⁶ = x⁵ + x⁴ + … + x + 1');
});

test('ratios converge to φ, to the Tribonacci constant, and to the largest root for every k', () => {
  const fib = successiveRatios(terms([0n, 1n], 80));
  assert.ok(Math.abs(fib[10] - PHI) < 0.0004 && Math.abs(fib[10] - PHI) > 1e-5, 'close but not there at n = 10');
  assert.ok(Math.abs(fib[40] - PHI) < 1e-14);
  // from alternate sides, the gap shrinking every time
  for (let n = 3; n < 30; n++) {
    assert.ok((fib[n] - PHI) * (fib[n + 1] - PHI) < 0, `sides alternate at n = ${n}`);
    assert.ok(Math.abs(fib[n + 1] - PHI) < Math.abs(fib[n] - PHI));
  }
  const tri = successiveRatios(terms([0n, 0n, 1n], 80));
  assert.ok(Math.abs(tri[12] - TRIBONACCI) < 0.01);
  assert.ok(Math.abs(tri[70] - TRIBONACCI) < 1e-13);
  for (let k = 2; k <= MAX_ORDER; k++) {
    for (const start of ['standard', 'lucas', 'ones']) {
      const r = successiveRatios(terms(startingTerms(start, k), 200));
      assert.ok(Math.abs(r[199] - dominantRoot(k)) < 1e-12, `k = ${k}, ${start}`);
    }
  }
  // awkward whole-number starts still converge: negative, through zero, nearly on the other root
  for (const custom of [[-3, 2], [13, -8], [-21, 13], [0, -1], [21, -13]]) {
    const r = successiveRatios(terms(startingTerms('custom', 2, custom), 120));
    assert.ok(Math.abs(r[119] - PHI) < 1e-12, `start ${custom}`);
  }
  // 13, −8 follows the other root ψ = −0.618… at first, as the lesson says
  const back = successiveRatios(terms([13n, -8n], 12));
  for (let n = 1; n <= 4; n++) assert.ok(Math.abs(back[n] - (1 - PHI)) < 0.06, `n = ${n}: ${back[n]}`);
  assert.equal(sim().root, dominantRoot(2));
  assert.equal(sim({ order: 3 }).root, dominantRoot(3));
});

test('remainders repeat: Pisano periods and their k-step cousins', () => {
  assert.equal(residuePeriod([0n, 1n], 7), 16);
  assert.equal(residuePeriod([0n, 1n], 2), 3);
  assert.equal(residuePeriod([0n, 1n], 3), 8);
  assert.equal(residuePeriod([0n, 1n], 5), 20);
  assert.equal(residuePeriod([0n, 1n], 10), 60);
  assert.equal(residuePeriod([0n, 1n], 12), 24);
  assert.equal(residuePeriod([2n, 1n], 5), 4); // Lucas numbers mod 5: 2, 1, 3, 4
  assert.equal(residuePeriod([0n, 0n, 1n], 2), 4);
  assert.equal(residuePeriod([0n, 0n, 1n], 3), 13);
  assert.equal(residuePeriod([0n, 0n], 7), 1);
  assert.equal(residuePeriod([0n, 1n], 7, 15), null, 'gives up at the limit');
  assert.equal(residues([0n, 1n], 7, 18).join(), '0,1,1,2,3,5,1,6,0,6,6,5,4,2,6,1,0,1');
  assert.equal(residue(-1n, 7), 6);
  assert.equal(residue(-14n, 7), 0);
  // the claimed period really is a period of the exact terms, and no shorter one exists
  for (const [seeds, m] of [[[0n, 1n], 7], [[0n, 0n, 1n], 5], [[-3n, 2n], 4], [[3n, 1n, 3n, 7n], 6], [[13n, -8n], 11]]) {
    const p = residuePeriod(seeds, m);
    const exact = terms(seeds, 3 * p + 20).map((v) => residue(v, m));
    assert.deepEqual(residues(seeds, m, exact.length), exact, 'small-number remainders match the exact terms');
    for (let n = 0; n + p < exact.length; n++) assert.equal(exact[n + p], exact[n]);
    const k = seeds.length;
    for (let q = 1; q < p; q++) {
      let same = true;
      for (let j = 0; j < k; j++) if (exact[q + j] !== exact[j]) same = false;
      assert.ok(!same, `no shorter period than ${p} (tried ${q})`);
    }
  }
  assert.equal(sim({ modulus: 7 }).period, 16);
});

test('the simulation adds one term per beat and Step adds exactly one', () => {
  const s = sim();
  assert.equal(s.shown, 2, 'the starting terms are there at time 0');
  assert.equal(s.index, 1);
  const steps = Math.round(recurrencesLab.stepSeconds / DT);
  assert.equal(steps, 48);
  for (let n = 2; n < 20; n++) {
    const events = run(s, steps);
    assert.equal(s.shown, n + 1);
    assert.equal(events.at(-1).index, n);
    assert.equal(events.at(-1).residue, residue(s.terms[n], 5));
    assert.equal(events.at(-1).inPicture, true);
    assert.ok(Math.abs(s.time - (n - 1) * BEAT) < 1e-9);
  }
  // the picture is full; the remainders carry on and still match the exact sequence
  const exact = terms([0n, 1n], 400);
  for (let n = 20; n < 400; n++) {
    const events = run(s, steps);
    assert.equal(s.shown, 20);
    assert.equal(s.index, n);
    assert.equal(events.at(-1).inPicture, false);
    assert.equal(events.at(-1).residue, residue(exact[n], 5), `remainder of term ${n}`);
    assert.equal(s.tail.at(-1), events.at(-1).residue);
  }
  assert.equal(s.tail.join(), exact.slice(400 - s.tail.length, 400).map((v) => residue(v, 5)).join());
  // changing settings mid-run keeps the place and recomputes everything
  s.setParams(params({ order: 3, modulus: 7, terms: 30 }));
  const tri = terms([0n, 0n, 1n], 500);
  assert.equal(s.terms.join(), tri.slice(0, 30).join());
  assert.equal(s.tail.at(-1), residue(tri[s.index], 7));
  // a restored run has the same remainders as the one that was saved
  const copy = sim({ order: 3, modulus: 7, terms: 30 });
  assert.equal(copy.restore(JSON.parse(JSON.stringify(s.snapshot()))), true);
  assert.equal(copy.tail.join(), s.tail.join());
  assert.equal(copy.index, s.index);
  for (const bad of [{ t: -1 }, { t: Infinity }, { t: '3' }, { t: 1e9 }, { t: NaN }]) assert.equal(copy.restore(bad), false);
  s.reset();
  assert.equal(s.shown, 3);
  assert.equal(s.tail.join(), '0,0,1');
});

test('the decorative squares tile a rectangle exactly for Fibonacci, and only then', () => {
  const f = terms([0n, 1n], 17).map(Number);
  for (let n = 3; n <= 15; n++) {
    const squares = spiralSquares(f.slice(0, n + 1));
    const box = spiralBounds(squares);
    const dims = [box.maxX - box.minX, box.maxY - box.minY].sort((a, b) => a - b);
    // squares F1 … Fn fill an Fn × Fn+1 rectangle
    assert.ok(Math.abs(dims[0] - f[n]) < 1e-9 && Math.abs(dims[1] - f[n + 1]) < 1e-9, `n = ${n}: ${dims}`);
    const area = squares.reduce((sum, sq) => sum + sq.side * sq.side, 0);
    assert.ok(Math.abs(area - dims[0] * dims[1]) < 1e-6, 'no gaps and no overlaps: the areas agree');
  }
  // every piece is a true square and the quarter circles join end to end
  const mixed = spiralSquares([3, -2, 0, 5, 1]);
  mixed.forEach((sq, i) => {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (const [a, b] of [[sq.centre, sq.from], [sq.from, sq.corner], [sq.corner, sq.to], [sq.to, sq.centre]]) assert.ok(Math.abs(d(a, b) - sq.side) < 1e-12);
    assert.ok(Math.abs(d(sq.centre, sq.corner) - sq.side * Math.SQRT2) < 1e-12);
    if (i > 0) assert.ok(d(sq.from, mixed[i - 1].to) < 1e-12);
    assert.ok(Math.abs(Math.abs(sq.endAngle - sq.startAngle) - Math.PI / 2) < 1e-12);
  });
  assert.equal(mixed[1].turn, -1);
  assert.equal(mixed[2].side, 0);
  // Tribonacci squares do not tile: the decoration says so rather than pretending
  const tri = spiralSquares(terms([0n, 0n, 1n], 12).map(Number));
  const tbox = spiralBounds(tri);
  const tarea = tri.reduce((sum, sq) => sum + sq.side * sq.side, 0);
  assert.ok(Math.abs(tarea - (tbox.maxX - tbox.minX) * (tbox.maxY - tbox.minY)) > 1);
  assert.equal(spiralBounds(spiralSquares([0, 0, 0])), null);
});

test('music: the remainder picks the note and a multiple of m is an accent', () => {
  const s = sim({ modulus: 7 });
  const heard = [];
  for (let i = 0; i < 48 * 18; i++) {
    const notes = recurrencesMusic.notes(s.step(DT), s, params({ modulus: 7 }));
    if (notes) heard.push(notes);
  }
  assert.equal(heard.length, 18);
  const exact = terms([0n, 1n], 20).map((v) => residue(v, 7));
  heard.forEach((notes, i) => {
    const r = exact[i + 2];
    if (r === 0) assert.deepEqual(notes.map((n) => n.degree), [0, 7], `term ${i + 2} is a multiple of 7`);
    else assert.deepEqual(notes.map((n) => n.degree), [r]);
    for (const n of notes) assert.ok(n.gain > 0 && n.gain <= 1 && n.timbre >= 0 && n.timbre <= 1 && Math.abs(n.pan) <= 1);
  });
  assert.equal(recurrencesMusic.notes(null, s, params()), null);
  // the tone is brighter while the ratio is still far from its limit
  assert.ok(heard[1][0].timbre > heard[15][0].timbre);
});

test('numbers are written for people', () => {
  assert.equal(formatExact(1234567n), '1,234,567');
  assert.equal(formatExact(-1234n), '−1,234');
  assert.equal(formatExact(0n), '0');
  assert.equal(formatShort(4181n), '4,181');
  assert.equal(formatShort(354224848179261915075n), '3.542 × 10²⁰');
  assert.equal(formatShort(-99996000000000n), '−1.000 × 10¹⁴');
  assert.equal(recurrencesLab.describe(params(), '1'), 'k 2 · starts 0, 1 · 20 terms · mod 5');
});
