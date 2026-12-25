// Explorer content for the Clifford attractor lab. The shape is described in core/explore.js
// and checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const FIRST = { a: -1.4, b: 1.6, c: 1, d: 0.7 };
const CALM = { a: 0.4, b: 0.4, c: 0.5, d: 0.5 };
const OTHER = { a: 1.5, b: -1.8, c: 1.6, d: 0.9 };

/** One hop of the map. */
function hop([x, y], { a, b, c, d }) {
  return [Math.sin(a * y) + c * Math.cos(a * x), Math.sin(b * x) + d * Math.cos(b * y)];
}

/** Whether `count` hops from `start` all land in the box of the proof. */
function staysInBox(start, params, count) {
  let p = start;
  for (let n = 0; n < count; n++) {
    p = hop(p, params);
    if (Math.abs(p[0]) > 1 + Math.abs(params.c) || Math.abs(p[1]) > 1 + Math.abs(params.d)) return false;
  }
  return true;
}

/** The distance between two starts after `count` hops, as the larger coordinate gap. */
function gapAfter(p, q, params, count) {
  for (let n = 0; n < count; n++) { p = hop(p, params); q = hop(q, params); }
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]));
}

export const cliffordExplore = {
  lab: 'clifford',
  title: 'Clifford attractor',
  question: 'One point hops around the plane by a fixed rule. How do its landing places add up to something like folded silk?',

  challenge: {
    goal: 'Find settings where the point wanders without settling, and settings where the whole picture collapses to a single dot.',
    steps: [
      { do: 'The lab now uses a well-known set of four numbers, and the first 100 hops are thrown away. Curved, layered bands appear.', set: { a: -1.4, b: 1.6, c: 1, d: 0.7, transient: 100 } },
      { do: 'All four numbers are now small, and every hop is kept. The point homes in on one place, leaving a few stray landings on the way.', set: { a: 0.4, b: 0.4, c: 0.5, d: 0.5, transient: 0 } },
      { do: 'The first 100 hops are now thrown away again. The stray landings are gone and only one dot is left.', set: { transient: 100 } },
      { do: 'This is a second well-known set of four numbers. The bands return in a new shape.', set: { a: 1.5, b: -1.8, c: 1.6, d: 0.9 } },
    ],
    success: 'You should see that the same rule can settle to one dot or fill out intricate bands, depending only on four numbers. The single dot is proved for the small settings. The endless wandering is what the picture suggests.',
  },

  intuition: [
    'The curves on screen are not drawn as curves. The point jumps, often right across the picture, and each landing adds a little brightness. Bright places are visited often and dark places rarely or never.',
    'Sine and cosine fold the plane: however far out a point is, they bring it back to a number between −1 and 1. Folding the plane over itself again and again is what makes the bands look like pleats.',
    'The first few hops depend on where the point happened to start. Throwing them away leaves the places it returns to in the long run.',
  ],

  equations: [
    {
      math: m('x′ = sin(a·y) + c·cos(a·x)', 'new x equals sine of a y, plus c times cosine of a x'),
      caption: 'The next horizontal position, made from both old coordinates.',
    },
    {
      math: m('y′ = sin(b·x) + d·cos(b·y)', 'new y equals sine of b x, plus d times cosine of b y'),
      caption: 'The next vertical position. Both lines use the old x and y, and angles are in radians.',
    },
  ],

  variables: [
    { symbol: m('x, y', 'x and y'), meaning: 'Where the point is now.' },
    { symbol: m('x′, y′', 'new x and new y'), meaning: 'Where it lands after one hop.' },
    { symbol: m('a', 'a'), meaning: 'How fast the waves in the x rule repeat. Larger sizes fold the picture more often.', control: 'a' },
    { symbol: m('b', 'b'), meaning: 'The same for the y rule.', control: 'b' },
    { symbol: m('c', 'c'), meaning: 'The weight of the cosine in the x rule. It limits how wide the picture can be.', control: 'c' },
    { symbol: m('d', 'd'), meaning: 'The weight of the cosine in the y rule. It limits how tall the picture can be.', control: 'd' },
    { symbol: m('T', 'T'), meaning: 'How many first hops are thrown away before drawing begins.', control: 'transient' },
  ],

  example: {
    title: 'The first two hops from (0, 0)',
    steps: [
      ['Take ', m('a = −1.4, b = 1.6, c = 1, d = 0.7', 'a equals minus 1.4, b equals 1.6, c equals 1, d equals 0.7'), '. At ', m('(0, 0)', '0, 0'), ' every sine is 0 and every cosine is 1, so the first hop lands on ', m('(c, d) = (1, 0.7)', 'c, d, which is 1, 0.7'), '.'],
      ['Second hop, horizontal: ', m('sin(−1.4 × 0.7) + cos(−1.4 × 1) = sin(−0.98) + cos(−1.4)', 'sine of minus 1.4 times 0.7, plus cosine of minus 1.4 times 1, which is sine of minus 0.98 plus cosine of minus 1.4'), ', which is ', m('−0.8305 + 0.1700 ≈ −0.6605', 'minus 0.8305 plus 0.1700, about minus 0.6605'), '.'],
      ['Second hop, vertical: ', m('sin(1.6 × 1) + 0.7 × cos(1.6 × 0.7) = sin(1.6) + 0.7 × cos(1.12)', 'sine of 1.6 times 1, plus 0.7 times cosine of 1.6 times 0.7, which is sine of 1.6 plus 0.7 times cosine of 1.12'), ', which is ', m('0.9996 + 0.3050 ≈ 1.3046', '0.9996 plus 0.3050, about 1.3046'), '.'],
      ['Compare with the limits proved below: ', m('|x| ≤ 1 + 1 = 2', 'the size of x is at most 1 plus 1, which is 2'), ' and ', m('|y| ≤ 1 + 0.7 = 1.7', 'the size of y is at most 1 plus 0.7, which is 1.7'), '. Both landings are inside.'],
    ],
    result: ['The orbit begins ', m('(0, 0) → (1, 0.7) → (−0.6605, 1.3046)', '0, 0, then 1, 0.7, then minus 0.6605, 1.3046'), '.'],
    check() {
      const one = hop([0, 0], FIRST);
      const two = hop(one, FIRST);
      const close = (value, quoted) => Math.abs(value - quoted) <= 0.00005 + 1e-12;
      const calmGap = gapAfter([0, 0], [1, -1], CALM, 100);
      const ok = one[0] === 1 && one[1] === 0.7
        && close(Math.sin(-0.98), -0.8305) && close(Math.cos(-1.4), 0.17)
        && close(Math.sin(1.6), 0.9996) && close(0.7 * Math.cos(1.12), 0.305)
        && close(two[0], -0.6605) && close(two[1], 1.3046)
        && 1 + Math.abs(FIRST.c) === 2 && Math.abs(1 + Math.abs(FIRST.d) - 1.7) < 1e-12
        && [FIRST, OTHER, CALM].every((params) => staysInBox([0, 0], params, 5000) && staysInBox([50, -80], params, 5000))
        // the small settings of the challenge: shrinking factor 0.6, so all starts meet
        && Math.abs(CALM.a) * (1 + Math.abs(CALM.c)) < 0.6 + 1e-12 && calmGap < 1e-12;
      return {
        ok,
        detail: `first hop (${one.join(', ')}), second hop (${two.map((v) => v.toFixed(5)).join(', ')}); 5000 hops stay in the box; with the small settings two starts are ${calmGap.toExponential(1)} apart after 100 hops`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'The point can never leave a box',
    claim: ['Wherever the point starts, every position after the first hop satisfies ', m('|x| ≤ 1 + |c|', 'size of x at most 1 plus the size of c'), ' and ', m('|y| ≤ 1 + |d|', 'size of y at most 1 plus the size of d'), '.'],
    hypotheses: [
      [m('a, b, c, d', 'a, b, c and d'), ' and the starting coordinates are any real numbers.'],
      'Sine and cosine of a real number always lie between −1 and 1.',
    ],
    steps: [
      { title: 'Bound the x rule', text: ['The size of a sum is at most the sum of the sizes, so ', m('|x′| ≤ |sin(a·y)| + |c| · |cos(a·x)|', 'the size of new x is at most the size of sine a y plus the size of c times the size of cosine a x'), '. Neither wave is larger than 1 in size, so ', m('|x′| ≤ 1 + |c|', 'the size of new x is at most 1 plus the size of c'), '.'] },
      { title: 'Bound the y rule', text: ['In the same way ', m('|y′| ≤ |sin(b·x)| + |d| · |cos(b·y)| ≤ 1 + |d|', 'the size of new y is at most the size of sine b x plus the size of d times the size of cosine b y, which is at most 1 plus the size of d'), '.'] },
      { title: 'Every later hop', text: ['Nothing was assumed about ', m('(x, y)', 'x, y'), ', so the two bounds hold for the result of any hop at all: the first, the second and every one after that.'] },
    ],
    conclusion: 'So the picture always fits in a fixed box that can be worked out from c and d before the first hop. Only the starting point itself can lie outside it. The box says nothing about the pattern inside.',
  },

  proved: [
    'Proved above: the box holds for all settings and all starts.',
    ['If ', m('|a|(1 + |c|)', 'the size of a times 1 plus the size of c'), ' and ', m('|b|(1 + |d|)', 'the size of b times 1 plus the size of d'), ' are both below 1, every start ends at the same single point. The reason is that sine and cosine never change faster than their input, so each hop multiplies the larger of the two coordinate gaps between any two points by at most the larger of those numbers. The contraction mapping theorem (Banach) then gives one resting point that attracts everything. The small settings in the challenge give ', m('0.4 × 1.5 = 0.6', '0.4 times 1.5 equals 0.6'), '.'],
  ],
  simulated: [
    'The picture is a density made from finitely many hops. More hops smooth out the grain and fill in places that are rarely visited.',
    'Whether a given setting is chaotic is judged by eye or numerically. This page proves no chaos for any setting, including the well-known ones.',
    'Arithmetic is rounded. When nearby points separate, the computed path soon differs from the exact one, so the drawing is evidence about the long-run pattern and not a record of one true orbit.',
    'Throwing away the first hops is a practical choice. No fixed number is proved to be enough for every setting.',
  ],

  prerequisites: [
    'Sine and cosine, and the fact that they stay between −1 and 1.',
    'Coordinates in the plane.',
    'Repeating a rule: the output of one hop is the input of the next.',
  ],

  related: [
    { lab: 'lorenz', why: 'A strange attractor traced by a flowing path, where its existence has been proved at the classic settings.' },
    { lab: 'harmonograph', why: 'Sines and cosines again, but added up along a smooth curve instead of fed back into themselves.' },
    { lab: 'julia', why: 'Another rule repeated in the plane, coloured by what happens to each start instead of by where one point lands.' },
  ],

  application: {
    kind: 'artistic',
    text: 'The formula is attributed to Clifford Pickover and is used to make images. It was not derived from a physical system, and we know of no scientific or engineering use for it. The likeness to silk or smoke is only a likeness.',
  },

  sources: [
    { authors: 'P. Bourke', year: 2004, title: 'Clifford Attractors', where: 'Web page by Paul Bourke, which gives this formula and both well-known settings and attributes it to Pickover', url: 'https://paulbourke.net/fractals/clifford/' },
    { authors: 'C. A. Pickover', year: 1990, title: 'Computers, Pattern, Chaos and Beauty', where: 'St. Martin’s Press (background on computer-made patterns of this kind)' },
    { authors: 'S. H. Strogatz', year: 1994, title: 'Nonlinear Dynamics and Chaos', where: 'Addison-Wesley (background on maps, chaos and strange attractors)' },
  ],
};
