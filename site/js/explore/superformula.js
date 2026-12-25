// Explorer content for the superformula lab. The shape is described in core/explore.js.
// Control ids must match the lab's params.

import { m } from '../core/explore.js';

/** The radius, straight from the equation, with no guards. */
function radius(phi, { m: folds, n1, n2, n3, a, b }) {
  const x = (folds * phi) / 4;
  return (Math.abs(Math.cos(x) / a) ** n2 + Math.abs(Math.sin(x) / b) ** n3) ** (-1 / n1);
}

const near = (value, quoted, tolerance = 5e-5) => Math.abs(value - quoted) < tolerance;

export const superformulaExplore = {
  lab: 'superformula',
  title: 'Superformula',
  question: 'How can one equation draw a circle, a square and a starfish, and what decides how many arms you get?',

  challenge: {
    goal: ['Start from a circle, grow five arms from it, then find out why an odd number of arms is more delicate than an even one.'],
    steps: [
      { do: ['All three exponents are 2, and a and b are both 1. That gives a circle. Move “Symmetry number, ', m('m', 'm'), '”, or “Overall exponent, ', m('n<sub>1</sub>', 'n 1'), '” under More controls. The circle does not change.'], set: { m: 5, n1: 2, n2: 2, n3: 2, a: 1, b: 1 } },
      { do: ['The exponents ', m('n<sub>2</sub>', 'n 2'), ' and ', m('n<sub>3</sub>', 'n 3'), ' have both gone up to 7, and ', m('m', 'm'), ' is 5. Five equal arms push out of the circle.'], set: { n2: 7, n3: 7 } },
      { do: [m('b', 'b'), ' has gone up from 1 to 1.2. After one full turn the radius is about 1.89, but it started at 1, so one turn no longer closes the outline.'], set: { b: 1.2 } },
      { do: [m('m', 'm'), ' is now 6. One turn closes the outline again. The six arms now come in three pairs, so the figure has 3-fold symmetry.'], set: { m: 6 } },
    ],
    success: ['With ', m('a = b', 'a equal to b'), ' and ', m('n<sub>2</sub> = n<sub>3</sub>', 'n 2 equal to n 3'), ', any whole number m gives a closed outline with m-fold symmetry. Once the two halves of the formula differ, an even m still closes in one turn, with half as many repeats, and an odd m can need a second turn.'],
  },

  intuition: [
    'Imagine a hand sweeping once around the centre like a clock hand that can change its length. The formula gives the length for each direction, and the tip draws the outline on screen.',
    ['The cosine part and the sine part take turns. When one is large the other is small. The exponents decide how sharply each part fades, which makes the outline bulge, flatten or pinch. The number ', m('m', 'm'), ' sets how many times they swap over in one full turn.'],
  ],

  equations: [
    {
      math: m('r(φ) = ( |cos(m·φ/4) / a|<sup>n<sub>2</sub></sup> + |sin(m·φ/4) / b|<sup>n<sub>3</sub></sup> )<sup>−1/n<sub>1</sub></sup>',
        'r of phi equals, open bracket, the size of cosine of m phi over 4, divided by a, to the power n 2, plus the size of sine of m phi over 4, divided by b, to the power n 3, close bracket, to the power minus 1 over n 1'),
      caption: 'The distance from the centre to the outline in the direction φ.',
    },
    {
      math: m('x = r(φ)·cos φ, y = r(φ)·sin φ', 'x equals r of phi times cosine phi, and y equals r of phi times sine phi'),
      caption: 'Turning a direction and a distance into a point on the screen.',
    },
    {
      math: m('|x/a|<sup>n</sup> + |y/b|<sup>n</sup> = 1', 'the size of x over a to the n, plus the size of y over b to the n, equals 1'),
      caption: 'The special case m = 4 with all three exponents equal to n: a Lamé curve, or superellipse. With n = 2 it is an ordinary ellipse.',
    },
  ],

  variables: [
    { symbol: m('φ', 'phi'), meaning: 'The direction from the centre, in radians. One full turn is 2π.' },
    { symbol: m('r', 'r'), meaning: 'The distance from the centre to the outline in that direction.' },
    { symbol: m('m', 'm'), meaning: 'The symmetry number. With equal halves, a whole number m gives m matching arms or corners.', control: 'm' },
    { symbol: m('n<sub>1</sub>', 'n 1'), meaning: 'The overall exponent. Small values exaggerate every bump. It must not be 0.', control: 'n1' },
    { symbol: m('n<sub>2</sub>', 'n 2'), meaning: 'The exponent on the cosine part.', control: 'n2' },
    { symbol: m('n<sub>3</sub>', 'n 3'), meaning: 'The exponent on the sine part.', control: 'n3' },
    { symbol: m('a', 'a'), meaning: 'The scale of the cosine part. It must not be 0.', control: 'a' },
    { symbol: m('b', 'b'), meaning: 'The scale of the sine part. It must not be 0.', control: 'b' },
  ],

  example: {
    title: 'A circle, a square and an arm tip, by hand',
    steps: [
      ['Circle. Put ', m('n<sub>2</sub> = n<sub>3</sub> = 2', 'n 2 and n 3 equal to 2'), ' and ', m('a = b = 1', 'a and b equal to 1'), '. The bracket is ', m('cos² + sin² = 1', 'cosine squared plus sine squared, which is 1'), ', and 1 to any power is 1. So ', m('r = 1', 'r equals 1'), ' in every direction.'],
      ['Square. Put ', m('m = 4', 'm equals 4'), ' and set every other dial to 1. At ', m('φ = 45°', 'phi equals 45 degrees'), ' the bracket is ', m('0.70711 + 0.70711 = 1.41421', '0.70711 plus 0.70711, which is 1.41421'), ', so ', m('r = 1/1.41421 ≈ 0.70711', 'r equals 1 over 1.41421, about 0.70711'), '.'],
      ['That is the point ', m('(0.5, 0.5)', '0.5, 0.5'), '. It lies halfway along the straight edge from ', m('(1, 0)', '1, 0'), ' to ', m('(0, 1)', '0, 1'), ': the figure is a square standing on its corner.'],
      ['Arm tip. Put ', m('m = 5', 'm equals 5'), ', ', m('n<sub>1</sub> = 2', 'n 1 equals 2'), ', ', m('n<sub>2</sub> = n<sub>3</sub> = 7', 'n 2 and n 3 equal to 7'), '. At ', m('φ = 36°', 'phi equals 36 degrees'), ' the inner angle is ', m('5 · 36° / 4 = 45°', '5 times 36 degrees over 4, which is 45 degrees'), '.'],
      ['The bracket is ', m('2 · 0.70711<sup>7</sup> ≈ 0.17678', '2 times 0.70711 to the 7, about 0.17678'), ', and ', m('r = 0.17678<sup>−1/2</sup> ≈ 2.3784', 'r equals 0.17678 to the minus one half, about 2.3784'), '. At ', m('φ = 0', 'phi equals 0'), ', between two arms, ', m('r = 1', 'r equals 1'), '.'],
    ],
    result: ['The circle has ', m('r = 1', 'r equals 1'), ' everywhere, the square has ', m('r ≈ 0.7071', 'r about 0.7071'), ' at 45°, and the five-armed figure reaches from 1 out to about ', m('2.378', '2.378'), '.'],
    check() {
      let worst = 0;
      for (const folds of [0, 1, 3, 4, 5, 7.5]) {
        for (const n1 of [-2, 0.3, 1, 2, 9]) {
          for (let i = 0; i < 90; i++) {
            worst = Math.max(worst, Math.abs(radius((i * Math.PI) / 45, { m: folds, n1, n2: 2, n3: 2, a: 1, b: 1 }) - 1));
          }
        }
      }
      const ones = { m: 4, n1: 1, n2: 1, n3: 1, a: 1, b: 1 };
      const square = radius(Math.PI / 4, ones);
      const half = Math.SQRT1_2;
      const five = { m: 5, n1: 2, n2: 7, n3: 7, a: 1, b: 1 };
      const tip = radius(Math.PI / 5, five);
      const dip = radius(0, five);
      const uneven = { ...five, b: 1.2 };
      const start = radius(0, uneven);
      const oneTurn = radius(2 * Math.PI, uneven);
      const twoTurns = radius(4 * Math.PI, uneven);
      // m = 6 with the same uneven halves: closed after one turn, and repeating three times in it
      const six = { ...uneven, m: 6 };
      let sixGap = Math.abs(radius(2 * Math.PI, six) - radius(0, six));
      for (let i = 0; i < 40; i++) sixGap = Math.max(sixGap, Math.abs(radius(i / 7 + (2 * Math.PI) / 3, six) - radius(i / 7, six)));
      // the counterexample in the proof: exponents 2, a = 1, b = 2, odd m
      const open = [1, 3, 5, 7].every((folds) => {
        const p = { m: folds, n1: 2, n2: 2, n3: 2, a: 1, b: 2 };
        return near(radius(0, p), 1, 1e-12) && near(radius(2 * Math.PI, p), 2, 1e-9);
      });
      const ok = worst < 1e-12
        && near(half, 0.70711, 5e-6) && near(2 * half, 1.41421, 5e-6) && near(square, 0.70711, 5e-6)
        && near(square * half, 0.5, 1e-12)
        && (5 * 36) / 4 === 45 && near(2 * half ** 7, 0.17678, 5e-6) && near(tip, 2.3784) && near(dip, 1, 1e-12)
        && near(start, 1, 1e-12) && near(oneTurn, 1.89, 0.005) && near(twoTurns, 1, 1e-9)
        && sixGap < 1e-9 && open && near(tip, 2.378, 5e-4);
      return { ok, detail: `circle off by at most ${worst.toExponential(0)}; square r = ${square.toFixed(5)}; arm tip r = ${tip.toFixed(4)}; with b = 1.2, r = ${start.toFixed(2)} at the start and ${oneTurn.toFixed(2)} after one turn` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'When the outline is a circle, and when it has m-fold symmetry',
    claim: ['First, ', m('n<sub>2</sub> = n<sub>3</sub> = 2', 'n 2 equals n 3 equals 2'), ' with ', m('a = b = 1', 'a equals b equals 1'), ' gives a circle of radius 1. Second, for a whole number m, if ', m('n<sub>2</sub> = n<sub>3</sub>', 'n 2 equals n 3'), ' and ', m('a = b', 'a equals b'), ', the outline closes after one turn and looks the same after a rotation by ', m('2π/m', '2 pi over m'), '.'],
    hypotheses: [
      [m('n<sub>1</sub>', 'n 1'), ', ', m('a', 'a'), ' and ', m('b', 'b'), ' are not 0.'],
      [m('n<sub>2</sub>', 'n 2'), ' and ', m('n<sub>3</sub>', 'n 3'), ' are positive. Cosine and sine are never both 0, so the bracket is always a positive finite number, and so is r.'],
      ['For the second part, ', m('m', 'm'), ' is a whole number, 1 or more. For the circle, m can be any number.'],
    ],
    steps: [
      { title: 'The circle', text: ['Squaring removes the need for absolute values, so the bracket is ', m('cos²(m·φ/4) + sin²(m·φ/4)', 'cosine squared of m phi over 4 plus sine squared of m phi over 4'), '. That equals 1 for every angle. Then ', m('r = 1<sup>−1/n<sub>1</sub></sup> = 1', 'r equals 1 to the power minus 1 over n 1, which is 1'), ', whatever m and n1 are.'] },
      { title: 'A quarter turn inside swaps the two parts', text: ['Write ', m('x = m·φ/4', 'x equals m phi over 4'), '. Increasing φ by ', m('2π/m', '2 pi over m'), ' increases x by ', m('π/2', 'pi over 2'), '. Since ', m('cos(x + π/2) = −sin x', 'cosine of x plus pi over 2 equals minus sine x'), ' and ', m('sin(x + π/2) = cos x', 'sine of x plus pi over 2 equals cosine x'), ', the sizes ', m('|cos x|', 'the size of cosine x'), ' and ', m('|sin x|', 'the size of sine x'), ' change places.'] },
      { title: 'If the two parts are treated alike, the swap is invisible', text: ['With ', m('n<sub>2</sub> = n<sub>3</sub>', 'n 2 equals n 3'), ' and ', m('a = b', 'a equals b'), ', swapping the two sizes only changes the order of the sum. So ', m('r(φ + 2π/m) = r(φ)', 'r of phi plus 2 pi over m equals r of phi'), ', and rotating the outline by ', m('2π/m', '2 pi over m'), ' lays it on top of itself. Doing this m times is one full turn, so ', m('r(φ + 2π) = r(φ)', 'r of phi plus 2 pi equals r of phi'), ' and the curve closes.'] },
      { title: 'If they are not alike, two swaps are needed', text: ['Swapping twice always restores the bracket, so in every case r repeats after ', m('4π/m', '4 pi over m'), '. If m is even, one full turn is ', m('m/2', 'm over 2'), ' of these repeats, so the curve closes in one turn with at least ', m('m/2', 'm over 2'), '-fold symmetry. If m is odd, two full turns are m repeats, so the curve closes after two turns at the latest.'] },
      { title: 'Odd m really can fail to close in one turn', text: ['Take all three exponents equal to 2, ', m('a = 1', 'a equals 1'), ', ', m('b = 2', 'b equals 2'), ' and any odd m. At ', m('φ = 0', 'phi equals 0'), ' the cosine is 1 and the sine is 0, so ', m('r = 1', 'r equals 1'), '. At ', m('φ = 2π', 'phi equals 2 pi'), ' the cosine is 0 and the sine has size 1, so ', m('r = (1/4)<sup>−1/2</sup> = 2', 'r equals one quarter to the minus one half, which is 2'), '. The ends do not meet.'] },
    ],
    conclusion: ['The absolute values repeat every ', m('4π/m', '4 pi over m'), ', not every ', m('2π/m', '2 pi over m'), '. The full m-fold symmetry in one turn comes from treating the cosine and sine parts alike. A figure can have more symmetry than this guarantees: the circle has every rotation.'],
  },

  proved: [
    'The circle case, for any m and any non-zero n1, is proved above.',
    ['For whole m, the m-fold symmetry with equal halves, the closing of every even m in one turn, and the closing of every odd m within two turns are proved above.'],
    ['With ', m('m = 4', 'm equals 4'), ' and equal exponents the formula is the superellipse. This follows by putting ', m('x = r·cos φ', 'x equals r cosine phi'), ' and ', m('y = r·sin φ', 'y equals r sine phi'), ' into its equation.'],
  ],
  simulated: [
    'The outline on screen is a polygon through many computed points. Very sharp tips can be cut slightly short between two of them.',
    ['Some settings have no sensible picture. ', m('n<sub>1</sub> = 0', 'n 1 equals 0'), ', ', m('a = 0', 'a equals 0'), ' and ', m('b = 0', 'b equals 0'), ' mean dividing by zero. A negative n2 or n3 makes the bracket infinite where the cosine or sine is 0. The lab limits the slider ranges and skips any radius that is not a finite number.'],
    'If m is not a whole number, nothing above promises that the ends meet after one turn or two.',
  ],

  prerequisites: [
    'Sine and cosine, and the identity cos² + sin² = 1.',
    'Describing a point by a direction and a distance (polar coordinates).',
    'Powers, including negative and fractional ones.',
  ],

  related: [
    { lab: 'harmonograph', why: 'Sines and cosines drawing closed figures, with whole numbers again deciding when the ends meet.' },
    { lab: 'phyllotaxis', why: 'Another short formula that resembles plants, with the same need for care about what it explains.' },
    { lab: 'clifford', why: 'A few dials on a short equation, used there to paint a cloud of points instead of an outline.' },
  ],

  application: {
    kind: 'documented',
    text: 'The formula is used to describe shapes: a simplified version was fitted to the scanned outlines of leaves from 42 bamboo species, with close agreement. That is a description, not an explanation. A good fit does not show that a leaf or a starfish grows according to this equation, and claims that it reveals how natural forms arise are not established.',
    source: 2,
  },

  sources: [
    { authors: 'J. Gielis', year: 2003, title: 'A generic geometric transformation that unifies a wide range of natural and abstract shapes', where: 'American Journal of Botany 90(3), 333–338', url: 'https://doi.org/10.3732/ajb.90.3.333' },
    { authors: 'S. Lin, L. Zhang, G. V. P. Reddy, C. Hui, J. Gielis, Y. Ding, P. Shi', year: 2016, title: 'A geometrical model for testing bilateral symmetry of bamboo leaf with a simplified Gielis equation', where: 'Ecology and Evolution 6(19), 6798–6806', url: 'https://doi.org/10.1002/ece3.2407' },
    { authors: 'M. Gardner', year: 1975, title: 'Piet Hein’s superellipse, in Mathematical Carnival', where: 'Alfred A. Knopf' },
    { authors: 'N. T. Gridgeman', year: 1970, title: 'Lamé ovals', where: 'The Mathematical Gazette 54, 31–37' },
  ],
};
