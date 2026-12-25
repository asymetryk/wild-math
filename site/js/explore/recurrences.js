// Explorer content for the recurrence lab (Fibonacci, Tribonacci and k-step sequences).
// Holds the proof of Binet's formula. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const SQRT5 = Math.sqrt(5);
const PHI = (1 + SQRT5) / 2;
const PSI = (1 - SQRT5) / 2;

function fibonacci(count) {
  const out = [0, 1];
  while (out.length < count) out.push(out[out.length - 1] + out[out.length - 2]);
  return out.slice(0, count);
}

export const recurrencesExplore = {
  lab: 'recurrences',
  title: 'Fibonacci and friends',
  question: 'Each term is the sum of the few before it. Why does a rule that simple hide an irrational number?',

  challenge: {
    goal: ['Watch the ratio of neighbouring terms settle, then find what it settles to when each term adds the previous three instead of two.'],
    steps: [
      { do: ['This is the Fibonacci rule: each term is the sum of the previous two. The ratio readout closes in on ', m('φ ≈ 1.618', 'phi, about 1.618'), ' from alternate sides.'], set: { order: 2, terms: 20 } },
      { do: ['Each term now adds the previous three (Tribonacci). The ratio settles near ', m('1.839', '1.839'), '.'], set: { order: 3 } },
      { do: ['Each term now adds the previous six. Move “Terms added, k” up and down to compare: with more terms in the rule, the settled ratio climbs towards 2 and never reaches it.'], set: { order: 6 } },
      { do: 'Back to the Fibonacci rule. Each term is now divided by 7, and the remainder picks the note. Turn the sound on and listen while it plays: the pattern of remainders always repeats.', set: { order: 2, modulus: 7 } },
    ],
    success: ['The ratio of neighbours tends to the largest root of the rule’s characteristic equation: ', m('x² = x + 1', 'x squared equals x plus 1'), ' for Fibonacci, ', m('x³ = x² + x + 1', 'x cubed equals x squared plus x plus 1'), ' for Tribonacci. With k terms the root lies between ', m('2 − 2<sup>1−k</sup>', '2 minus 2 to the power 1 minus k'), ' and 2.'],
  },

  intuition: [
    'The bars in the picture are the terms themselves, plotted to scale. Because each bar is the sum of the last few, the bars soon grow by nearly the same factor each time, which is why they look like a staircase that keeps its shape as it climbs.',
    ['The spiral of squares below them is decoration with a true fact inside it: squares whose sides are consecutive Fibonacci numbers fit together into a rectangle with no gaps, because ', m('F<sub>1</sub>² + F<sub>2</sub>² + … + F<sub>n</sub>² = F<sub>n</sub> · F<sub>n+1</sub>', 'the sum of the squares of the first n Fibonacci numbers equals F n times F n plus 1'), '. The quarter circles drawn through the squares are not a plot of the sequence and only approximate a true golden spiral.'],
  ],

  equations: [
    {
      math: m('a<sub>n</sub> = a<sub>n−1</sub> + a<sub>n−2</sub> + … + a<sub>n−k</sub>', 'a n equals a n minus 1, plus a n minus 2, and so on down to a n minus k'),
      caption: 'The k-step rule. Fibonacci is k = 2 starting 0, 1. Tribonacci is k = 3 starting 0, 0, 1.',
    },
    {
      math: m('x<sup>k</sup> = x<sup>k−1</sup> + x<sup>k−2</sup> + … + x + 1', 'x to the k equals x to the k minus 1, plus x to the k minus 2, and so on down to x plus 1'),
      caption: 'The characteristic equation. Its largest root is the factor the terms grow by in the long run.',
    },
    {
      math: m('F<sub>n</sub> = (φ<sup>n</sup> − ψ<sup>n</sup>) / √5', 'F n equals phi to the n minus psi to the n, all over the square root of 5'),
      caption: 'Binet’s formula for the Fibonacci numbers, proved below.',
    },
  ],

  variables: [
    { symbol: m('a<sub>n</sub>', 'a n'), meaning: 'Term number n of the sequence, counting from n = 0.' },
    { symbol: m('k', 'k'), meaning: 'How many previous terms are added to make the next one.', control: 'order' },
    { symbol: m('n', 'n'), meaning: 'How many terms are shown.', control: 'terms' },
    { symbol: m('m', 'm'), meaning: 'The modulus for the music: each term is divided by m and the remainder picks the note.', control: 'modulus' },
    { symbol: m('φ', 'phi'), meaning: ['The golden ratio ', m('(1 + √5)/2 ≈ 1.6180', 'one plus root 5, over 2, about 1.6180'), ', the positive root of ', m('x² = x + 1', 'x squared equals x plus 1'), '.'] },
    { symbol: m('ψ', 'psi'), meaning: ['The other root, ', m('(1 − √5)/2 ≈ −0.6180', 'one minus root 5, over 2, about minus 0.6180'), '.'] },
  ],

  example: {
    title: 'Binet’s formula for n = 10, by hand',
    steps: [
      ['The rule gives 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, so ', m('F<sub>10</sub> = 55', 'F 10 equals 55'), '.'],
      [m('φ<sup>10</sup> ≈ 122.99187', 'phi to the 10 is about 122.99187'), ' and ', m('ψ<sup>10</sup> ≈ 0.00813', 'psi to the 10 is about 0.00813'), '.'],
      ['Their difference is ', m('122.98374', '122.98374'), '. Dividing by ', m('√5 ≈ 2.23607', 'root 5, about 2.23607'), ' gives ', m('55.00000', '55'), '.'],
      ['The ratio check: ', m('55 / 34 ≈ 1.61765', '55 over 34 is about 1.61765'), ', already within 0.0004 of φ.'],
    ],
    result: ['Formula and rule agree: ', m('F<sub>10</sub> = 55', 'F 10 equals 55'), '. The ψ term is so small that rounding ', m('φ<sup>n</sup>/√5', 'phi to the n over root 5'), ' to the nearest whole number gives the same answer.'],
    check() {
      const f = fibonacci(61);
      let worst = 0;
      for (let n = 0; n <= 60; n++) {
        const binet = (PHI ** n - PSI ** n) / SQRT5;
        if (Math.round(binet) !== f[n]) return { ok: false, detail: `n = ${n}: formula ${binet}, rule ${f[n]}` };
        worst = Math.max(worst, Math.abs(binet - f[n]) / Math.max(1, f[n]));
        if (n >= 1 && Math.round(PHI ** n / SQRT5) !== f[n]) return { ok: false, detail: `rounding fails at n = ${n}` };
      }
      const tri = [0, 0, 1];
      while (tri.length < 12) tri.push(tri.at(-1) + tri.at(-2) + tri.at(-3));
      // the largest root of x^k = x^(k-1) + ... + 1, by bisection between 1 and 2
      const root = (k) => {
        const g = (x) => { let sum = 0; for (let j = 0; j < k; j++) sum += x ** j; return x ** k - sum; };
        let [lo, hi] = [1, 2];
        for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (g(mid) > 0) hi = mid; else lo = mid; }
        return (lo + hi) / 2;
      };
      let bounded = true;
      for (let k = 2; k <= 12; k++) bounded = bounded && root(k) > 2 - 2 ** (1 - k) && root(k) < 2;
      const ok = f.slice(0, 6).join() === '0,1,1,2,3,5' && tri.slice(0, 7).join() === '0,0,1,1,2,4,7'
        && f.slice(0, 11).join() === '0,1,1,2,3,5,8,13,21,34,55'
        && f[10] === 55 && Math.abs(PHI ** 10 - 122.99187) < 1e-5 && Math.abs(PSI ** 10 - 0.00813) < 1e-5
        && Math.abs(PHI ** 10 - PSI ** 10 - 122.98374) < 1e-5 && Math.abs(SQRT5 - 2.23607) < 5e-6
        && Math.abs(122.98374 / 2.23607 - 55) < 1e-4
        && Math.abs(55 / 34 - 1.61765) < 5e-6 && Math.abs(55 / 34 - PHI) < 0.0004
        && Math.abs(PHI - 1.618) < 5e-4 && Math.abs(PSI + 0.618) < 5e-4
        && Math.abs(root(2) - PHI) < 1e-12 && Math.abs(root(3) - 1.839) < 5e-4
        && Math.abs(tri[11] / tri[10] - root(3)) < 0.01 && bounded;
      return { ok, detail: `rule and formula agree for n = 0 to 60 (largest relative gap ${worst.toExponential(1)}); F10 = ${f[10]}` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Binet’s formula, and where the √5 comes from',
    claim: ['For every whole number ', m('n ≥ 0', 'n at least 0'), ', ', m('F<sub>n</sub> = (φ<sup>n</sup> − ψ<sup>n</sup>) / √5', 'F n equals phi to the n minus psi to the n, all over root 5'), '.'],
    hypotheses: [
      [m('F<sub>0</sub> = 0', 'F 0 equals 0'), ', ', m('F<sub>1</sub> = 1', 'F 1 equals 1'), ' and ', m('F<sub>n</sub> = F<sub>n−1</sub> + F<sub>n−2</sub>', 'F n equals F n minus 1 plus F n minus 2'), ' for ', m('n ≥ 2', 'n at least 2'), '.'],
      [m('φ', 'phi'), ' and ', m('ψ', 'psi'), ' are the two roots of ', m('x² = x + 1', 'x squared equals x plus 1'), '.'],
    ],
    steps: [
      { title: 'Look for sequences that grow by a fixed factor', text: ['Try ', m('a<sub>n</sub> = x<sup>n</sup>', 'a n equals x to the n'), '. It obeys the rule when ', m('x<sup>n</sup> = x<sup>n−1</sup> + x<sup>n−2</sup>', 'x to the n equals x to the n minus 1 plus x to the n minus 2'), '. Dividing by ', m('x<sup>n−2</sup>', 'x to the n minus 2'), ' leaves ', m('x² = x + 1', 'x squared equals x plus 1'), '.'] },
      { title: 'Solve the quadratic: here is the √5', text: ['The quadratic formula applied to ', m('x² − x − 1 = 0', 'x squared minus x minus 1 equals 0'), ' gives ', m('x = (1 ± √(1 + 4)) / 2', 'x equals 1 plus or minus the square root of 1 plus 4, over 2'), '. The 5 is the discriminant ', m('b² − 4ac = 1 + 4', 'b squared minus 4 a c, which is 1 plus 4'), '. So ', m('φ = (1 + √5)/2', 'phi equals 1 plus root 5 over 2'), ' and ', m('ψ = (1 − √5)/2', 'psi equals 1 minus root 5 over 2'), '.'] },
      { title: 'Mix the two', text: ['The rule only adds terms, so any mix ', m('A·φ<sup>n</sup> + B·ψ<sup>n</sup>', 'A times phi to the n plus B times psi to the n'), ' obeys it too. Choose A and B to match the first two terms: ', m('A + B = 0', 'A plus B equals 0'), ' and ', m('A·φ + B·ψ = 1', 'A phi plus B psi equals 1'), '.'] },
      { title: 'The √5 again, as the gap between the roots', text: ['From the first, ', m('B = −A', 'B equals minus A'), '. Then ', m('A·(φ − ψ) = 1', 'A times phi minus psi equals 1'), ', and ', m('φ − ψ = √5', 'phi minus psi equals root 5'), '. So ', m('A = 1/√5', 'A equals 1 over root 5'), ' and ', m('B = −1/√5', 'B equals minus 1 over root 5'), '. Dividing by √5 is what makes the first two terms come out as 0 and 1.'] },
      { title: 'Two starting terms settle everything', text: ['The formula and the Fibonacci numbers agree at ', m('n = 0', 'n equals 0'), ' and ', m('n = 1', 'n equals 1'), ' and obey the same rule, so by induction they agree for every n: if they match at ', m('n − 1', 'n minus 1'), ' and ', m('n − 2', 'n minus 2'), ', the rule forces them to match at n.'] },
    ],
    conclusion: ['The formula is exact even though it is built from irrational numbers: the √5 parts cancel every time and leave a whole number. And because ', m('|ψ| &lt; 1', 'the size of psi is less than 1'), ', the term ', m('ψ<sup>n</sup>', 'psi to the n'), ' fades away, so ', m('F<sub>n+1</sub> / F<sub>n</sub> → φ', 'F n plus 1 over F n tends to phi'), '.'],
  },

  proved: [
    'Binet’s formula is proved above for every n, with no approximation.',
    ['The ratio of neighbouring Fibonacci numbers tends to ', m('φ', 'phi'), '. This follows from the formula. The ratio is undefined where the lower term is zero, and the lab shows a dash there instead of dividing.'],
    'Remainders of any such sequence after division by m repeat forever, because only finitely many runs of k remainders exist and each run fixes the next.',
  ],
  simulated: [
    ['The lab computes terms with exact whole-number arithmetic, so the bars are exact. The ratios and the roots of the characteristic equation are shown as rounded decimals.'],
    ['For k above 2 the lab finds the largest root numerically. That it lies between ', m('2 − 2<sup>1−k</sup>', '2 minus 2 to the 1 minus k'), ' and 2 is a known result, quoted here without proof.'],
  ],

  prerequisites: [
    'Solving a quadratic equation with the quadratic formula.',
    'Powers and what it means for a quantity to grow by a fixed factor.',
    'Proof by induction, used once in the last step.',
  ],

  related: [
    { lab: 'phyllotaxis', why: 'The golden ratio turns into the golden angle, and the spiral counts in a seed head are neighbouring Fibonacci numbers.' },
    { lab: 'automata', why: 'Another rule that builds each row from the one before, with far less predictable results.' },
    { lab: 'mandelbrot', why: 'Repeating a simple rule again, but multiplying instead of adding.' },
  ],

  application: {
    kind: 'documented',
    text: 'Linear recurrences like these are the standard tool for counting step-by-step structures and for analysing algorithms: the worst case of Euclid’s algorithm is a pair of neighbouring Fibonacci numbers (Lamé’s theorem). Using the terms as rhythms and notes, as this lab does, is an artistic choice, not an application.',
    source: 2,
  },

  sources: [
    { authors: 'R. L. Graham, D. E. Knuth, O. Patashnik', year: 1994, title: 'Concrete Mathematics, 2nd edition (chapters 6 and 7)', where: 'Addison-Wesley' },
    { authors: 'D. E. Knuth', year: 1997, title: 'The Art of Computer Programming, Volume 2: Seminumerical Algorithms, 3rd edition (section 4.5.3, Lamé’s theorem)', where: 'Addison-Wesley' },
    { authors: 'E. P. Miles Jr.', year: 1960, title: 'Generalized Fibonacci numbers and associated matrices', where: 'The American Mathematical Monthly 67, 745–752' },
  ],
};
