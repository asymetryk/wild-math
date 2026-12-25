// Explorer content for the Mandelbrot lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

/** The first `count` + 1 points of the orbit of 0 under z -> z² + c, as [re, im] pairs. */
function orbit(cRe, cIm, count) {
  const out = [[0, 0]];
  for (let n = 0; n < count; n++) {
    const [x, y] = out[n];
    out.push([x * x - y * y + cRe, 2 * x * y + cIm]);
  }
  return out;
}

/** The first n with |z_n| greater than 2, or -1 if that has not happened by `limit`. */
function escapeStep(cRe, cIm, limit) {
  let x = 0;
  let y = 0;
  for (let n = 0; n <= limit; n++) {
    if (x * x + y * y > 4) return n;
    [x, y] = [x * x - y * y + cRe, 2 * x * y + cIm];
  }
  return -1;
}

const realOrbit = (c, count) => orbit(c, 0, count).map(([x]) => x);

const Z2C = m('z → z² + c', 'z goes to z squared plus c');

export const mandelbrotExplore = {
  lab: 'mandelbrot',
  title: 'Mandelbrot set',
  question: 'Square a number, add a constant, repeat. For which constants does the result stay within reach forever?',

  challenge: {
    goal: ['Find a point that looks as if it belongs to the set, then show that it does not by giving it more steps. Work near ', m('c = −0.75', 'c equals minus 0.75'), ', the pinch between the large heart shape and the disc to its left.'],
    steps: [
      { do: ['The limit is now low, only 25 steps. Press “Zoom in” twice to see the pinch, just left of the small cross. Points a little above it, such as ', m('c = −0.75 + 0.1i', 'c equals minus 0.75 plus 0.1 i'), ', are drawn as inside.'], set: { iterations: 25 } },
      { do: ['The limit is now 100. The point ', m('c = −0.75 + 0.1i', 'c equals minus 0.75 plus 0.1 i'), ' needs 33 steps to pass distance 2, so it now gets an outside colour.'], set: { iterations: 100 } },
      { do: ['The limit is now 500. Tap the pinch, press “Centre on the selected point”, then press “Zoom in” three times. Look just above the middle, at ', m('c = −0.75 + 0.01i', 'c equals minus 0.75 plus 0.01 i'), '. With 500 steps it turns out to be outside too. Set “Iteration limit N” back to 100 and it looks inside again.'], set: { iterations: 500 } },
    ],
    success: 'The shape drawn as inside shrinks as the limit rises, and never grows. Points coloured as outside stay outside. Points drawn as inside are only waiting for a longer test.',
  },

  intuition: [
    ['Every point of the picture is a different constant ', m('c', 'c'), '. For each one the lab starts at 0, applies ', Z2C, ' again and again, and watches where the result goes. This list of results is called the orbit.'],
    'If the orbit gets further than 2 from the centre it can never come back, and the point is coloured by how many steps that took. The lab blends the colour between one step count and the next, so it changes smoothly. Each ring of colour around the set marks places that left after about the same number of steps.',
    'If the orbit has not left by the last allowed step, the point gets the inside colour. The crowded detail lies along the edge, where a tiny change in the constant decides whether the orbit stays or leaves.',
  ],

  equations: [
    {
      math: m('z<sub>0</sub> = 0, z<sub>n+1</sub> = z<sub>n</sub>² + c', 'z 0 equals 0, and z n plus 1 equals z n squared plus c'),
      caption: 'The rule. The start is always 0. Only the constant c changes from point to point.',
    },
    {
      math: m('M = { c : the orbit of 0 stays bounded }', 'M is the set of all c for which the orbit of 0 stays bounded'),
      caption: 'The Mandelbrot set. Bounded means that some fixed distance is never exceeded.',
    },
    {
      math: m('c is in M exactly when |z<sub>n</sub>| ≤ 2 for every n', 'c is in M exactly when the size of z n is at most 2 for every n'),
      caption: 'The practical test, which follows from the proof below.',
    },
  ],

  variables: [
    { symbol: m('c', 'c'), meaning: 'The constant being tested. It is a complex number: its real part is the distance across the picture and its imaginary part is the height.' },
    { symbol: m('z<sub>n</sub>', 'z n'), meaning: 'The result after n steps, starting from 0. Also a complex number.' },
    { symbol: m('|z|', 'the size of z'), meaning: ['The distance of ', m('z = x + iy', 'z equals x plus i y'), ' from 0, which is ', m('√(x² + y²)', 'the square root of x squared plus y squared'), '.'] },
    { symbol: m('N', 'N'), meaning: 'The iteration limit: how many steps the lab tries before it gives up and draws the point as inside.', control: 'iterations' },
  ],

  example: {
    title: 'Three orbits by hand',
    steps: [
      [m('c = 0', 'c equals 0'), ': the orbit is ', m('0, 0, 0, …', '0, 0, 0 and so on'), '. It never moves, so 0 is in the set.'],
      [m('c = 2', 'c equals 2'), ': the orbit is ', m('0, 2, 6, 38, …', '0, 2, 6, 38 and so on'), ' because ', m('2² + 2 = 6', '2 squared plus 2 equals 6'), ' and ', m('6² + 2 = 38', '6 squared plus 2 equals 38'), '. It has passed 2 and escapes, so 2 is not in the set.'],
      [m('c = −1', 'c equals minus 1'), ': the orbit is ', m('0, −1, 0, −1, …', '0, minus 1, 0, minus 1 and so on'), ' because ', m('(−1)² − 1 = 0', 'minus 1 squared, minus 1, equals 0'), '. It repeats every two steps, so −1 is in the set.'],
      [m('c = −2', 'c equals minus 2'), ': the orbit is ', m('0, −2, 2, 2, …', '0, minus 2, 2, 2 and so on'), '. It reaches distance 2 exactly and stays there, so −2 is in the set, at its far left tip.'],
    ],
    result: 'In the set: 0, −1 and −2. Not in the set: 2. The first three are certain, because an orbit that repeats is bounded forever.',
    check() {
      const same = (c, expected) => realOrbit(c, expected.length - 1).every((x, n) => x === expected[n]);
      const ok = same(0, [0, 0, 0, 0]) && same(2, [0, 2, 6, 38]) && same(-1, [0, -1, 0, -1, 0]) && same(-2, [0, -2, 2, 2])
        // the two step counts used in the challenge
        && escapeStep(-0.75, 0.1, 1000) === 33
        && escapeStep(-0.75, 0.01, 100) === -1 && escapeStep(-0.75, 0.01, 500) > 100;
      return {
        ok,
        detail: `c = 0: ${realOrbit(0, 3).join(', ')}; c = 2: ${realOrbit(2, 3).join(', ')}; c = -1: ${realOrbit(-1, 3).join(', ')}; c = -2: ${realOrbit(-2, 3).join(', ')}; -0.75 + 0.1i passes 2 at step ${escapeStep(-0.75, 0.1, 1000)}, -0.75 + 0.01i at step ${escapeStep(-0.75, 0.01, 1000)}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Why passing distance 2 means escape',
    claim: ['If some point of the orbit has ', m('|z<sub>n</sub>| &gt; 2', 'the size of z n greater than 2'), ' and ', m('|z<sub>n</sub>| ≥ |c|', 'the size of z n at least the size of c'), ', the orbit goes to infinity. Hence the whole set lies in the disc ', m('|c| ≤ 2', 'size of c at most 2'), ', and any orbit that leaves the disc of radius 2 belongs to a constant outside the set.'],
    hypotheses: [
      [m('c', 'c'), ' is any complex number, ', m('z<sub>0</sub> = 0', 'z 0 equals 0'), ' and ', m('z<sub>n+1</sub> = z<sub>n</sub>² + c', 'z n plus 1 equals z n squared plus c'), ' in exact arithmetic.'],
      ['Two facts about size are used: ', m('|z²| = |z|²', 'the size of z squared is the square of the size of z'), ' and the triangle inequality ', m('|u + v| ≥ |u| − |v|', 'the size of u plus v is at least the size of u minus the size of v'), '.'],
    ],
    steps: [
      { title: 'One step pushes outward', text: ['Suppose ', m('|z| &gt; 2', 'the size of z is greater than 2'), ' and ', m('|z| ≥ |c|', 'the size of z is at least the size of c'), '. Then ', m('|z² + c| ≥ |z|² − |c| ≥ |z|² − |z| = |z| · (|z| − 1)', 'the size of z squared plus c is at least size of z squared minus size of c, which is at least size of z squared minus size of z, which equals size of z times size of z minus 1'), '.'] },
      { title: 'The push does not fade', text: ['Write ', m('|z| = 2 + d', 'the size of z equals 2 plus d'), ' with ', m('d &gt; 0', 'd greater than 0'), '. The next size is at least ', m('(1 + d) · |z|', '1 plus d, times the size of z'), '. That is larger than before, so it is still above 2 and still at least ', m('|c|', 'the size of c'), '. The same step applies again, with an excess over 2 at least as large as ', m('d', 'd'), '.'] },
      { title: 'So the orbit escapes', text: ['By induction, after k more steps the size is at least ', m('(1 + d)<sup>k</sup> · |z|', '1 plus d to the k, times the size of z'), ', which grows without limit.'] },
      { title: 'Constants beyond distance 2', text: ['If ', m('|c| &gt; 2', 'the size of c is greater than 2'), ', look at ', m('z<sub>1</sub> = c', 'z 1 equals c'), '. It satisfies both conditions, so the orbit escapes and c is not in the set. The set therefore lies in the disc of radius 2.'] },
      { title: 'Orbits that leave the disc', text: ['Suppose some ', m('|z<sub>n</sub>| &gt; 2', 'size of z n is greater than 2'), '. If ', m('|c| ≤ 2', 'the size of c is at most 2'), ' then ', m('|z<sub>n</sub>| &gt; |c|', 'the size of z n is greater than the size of c'), ' and the orbit escapes. If ', m('|c| &gt; 2', 'the size of c is greater than 2'), ' it escapes by the previous step. Either way c is outside.'] },
    ],
    conclusion: ['So c is in the set exactly when its orbit never leaves the disc of radius 2. The number 2 cannot be made smaller: ', m('c = −2', 'c equals minus 2'), ' is in the set and its orbit sits at distance 2.'],
  },

  proved: [
    'Proved above: the escape radius 2, and that the whole set fits in the disc of radius 2.',
    'Also certain: any constant whose orbit repeats exactly, such as 0, −1 and −2, is in the set.',
    'Cited, not proved here: the set is connected, all one piece (Douady and Hubbard). The thin threads that join the islands are there even when the picture misses them.',
    'Cited, not proved here: the boundary has fractal (Hausdorff) dimension 2, the largest possible in a plane (Shishikura, 1998).',
  ],
  simulated: [
    'Inside only means that the orbit has not escaped within the iteration limit. Points near the boundary are uncertain, and a higher limit can move them outside.',
    'Each pixel tests one constant and stands for a small square of them. Detail finer than a pixel is missed.',
    'The computer rounds every step to about 16 significant digits at best. Rounding can change an orbit close to the boundary, and in deep zooms neighbouring pixels stop being different numbers, so the picture breaks into blocks.',
  ],

  prerequisites: [
    'Squaring numbers, including negative ones, and repeating a rule.',
    ['Complex numbers as points in the plane, with ', m('i² = −1', 'i squared equals minus 1'), '. The worked example needs only ordinary numbers.'],
    'Inequalities, and proof by induction for the escape radius.',
  ],

  related: [
    { lab: 'julia', why: 'The same rule with the constant fixed and the starting point varied. Each point of this picture has its own Julia set.' },
    { lab: 'mandelbulb', why: 'An attempt to carry the same repeat-and-test idea into three dimensions.' },
    { lab: 'recurrences', why: 'Another list of numbers in which each term is made from earlier ones, but by adding instead of squaring.' },
  ],

  application: {
    kind: 'artistic',
    text: 'The set is mainly an object of research in complex dynamics, where it serves as a map of how the squaring rule behaves for every constant. Outside mathematics its best-known use is in pictures. We do not know of an everyday engineering use of the set itself, and its likeness to coastlines or plants is only a likeness.',
  },

  sources: [
    { authors: 'A. Douady, J. H. Hubbard', year: 1984, title: 'Étude dynamique des polynômes complexes (parts I and II, 1984–85)', where: 'Publications Mathématiques d’Orsay' },
    { authors: 'B. B. Mandelbrot', year: 1982, title: 'The Fractal Geometry of Nature', where: 'W. H. Freeman' },
    { authors: 'H.-O. Peitgen, P. H. Richter', year: 1986, title: 'The Beauty of Fractals: Images of Complex Dynamical Systems', where: 'Springer' },
    { authors: 'J. Milnor', year: 2006, title: 'Dynamics in One Complex Variable, 3rd edition', where: 'Annals of Mathematics Studies 160, Princeton University Press' },
    { authors: 'M. Shishikura', year: 1998, title: 'The Hausdorff dimension of the boundary of the Mandelbrot set and Julia sets', where: 'Annals of Mathematics 147, 225–267' },
  ],
};
