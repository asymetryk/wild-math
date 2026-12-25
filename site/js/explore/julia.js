// Explorer content for the Julia set lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

/** The first `count` + 1 points of an orbit of z -> z² + c, as [re, im] pairs. */
function orbit(zRe, zIm, cRe, cIm, count) {
  const out = [[zRe, zIm]];
  for (let n = 0; n < count; n++) {
    const [x, y] = out[n];
    out.push([x * x - y * y + cRe, 2 * x * y + cIm]);
  }
  return out;
}

/** The first n with |z_n| greater than `radius`, or -1 if none up to `limit`. */
function firstBeyond(points, radius) {
  return points.findIndex(([x, y]) => Math.hypot(x, y) > radius);
}

export const juliaExplore = {
  lab: 'julia',
  title: 'Julia sets',
  question: 'Take a starting point, square it, add a fixed constant, and repeat. Which starts stay close for ever, and what does the border between staying and leaving look like?',

  challenge: {
    goal: 'Turn a perfect circle into a connected fractal, then break the shape into dust, by moving one constant.',
    steps: [
      { do: ['The constant is now 0. The starts that stay form a plain round disc.'], set: { cRe: 0, cIm: 0, iterations: 200 } },
      { do: ['Now ', m('c = −1', 'c equals minus 1'), '. The disc pinches into a chain of rounded regions, still in one piece.'], set: { cRe: -1, cIm: 0 } },
      { do: ['Now ', m('c = −0.12 + 0.75i', 'c equals minus 0.12 plus 0.75 i'), '. Regions now meet in threes. This shape is known as the Douady rabbit.'], set: { cRe: -0.12, cIm: 0.75 } },
      { do: ['Now ', m('c = 0.5', 'c equals 0.5'), ', which lies outside the Mandelbrot set. The inside colour all but disappears.'], set: { cRe: 0.5, cIm: 0 } },
    ],
    success: ['For the first three constants there is a solid region of starts that stay. For ', m('c = 0.5', 'c equals 0.5'), ' the set is still there, but it is a dust of separate points with no solid part, so almost every pixel misses it.'],
  },

  intuition: [
    ['Every point of the picture is a different starting point ', m('z<sub>0</sub>', 'z 0'), ', and all of them follow the same rule with the same constant. In the Mandelbrot picture it is the other way round: the start is fixed and the constant varies.'],
    'Starts far from the centre fly off, and their colour shows how soon. Starts that have not left by the last allowed step get the inside colour. The Julia set is the border of the region that stays.',
    ['The picture looks the same after a half turn. A start ', m('z', 'z'), ' and its opposite ', m('−z', 'minus z'), ' have the same square, so they land on the same point after one step and share the same fate.'],
  ],

  equations: [
    {
      math: m('z<sub>n+1</sub> = z<sub>n</sub>² + c', 'z n plus 1 equals z n squared plus c'),
      caption: 'The rule. The constant c is the same everywhere in the picture. The start changes from point to point.',
    },
    {
      math: m('K<sub>c</sub> = { z<sub>0</sub> : the orbit stays bounded }', 'K c is the set of all starts z 0 whose orbit stays bounded'),
      caption: 'The filled Julia set. The Julia set itself is the boundary of this region.',
    },
    {
      math: m('R = max(2, |c|)', 'R equals the larger of 2 and the size of c'),
      caption: 'A safe escape radius: an orbit that gets further out than R never returns.',
    },
  ],

  variables: [
    { symbol: m('c<sub>x</sub>', 'c x'), meaning: 'The real part of the constant c.', control: 'cRe' },
    { symbol: m('c<sub>y</sub>', 'c y'), meaning: ['The imaginary part of the constant, so that ', m('c = c<sub>x</sub> + i·c<sub>y</sub>', 'c equals c x plus i times c y'), '.'], control: 'cIm' },
    { symbol: m('N', 'N'), meaning: 'The iteration limit: how many steps are tried before a start is drawn as staying.', control: 'iterations' },
    { symbol: m('z<sub>0</sub>', 'z 0'), meaning: 'The starting point: the place in the picture being coloured.' },
    { symbol: m('|z|', 'the size of z'), meaning: 'The distance of z from 0.' },
    { symbol: m('R', 'R'), meaning: 'The escape radius.' },
  ],

  example: {
    title: 'The constant 0, where the Julia set is a circle',
    steps: [
      ['With ', m('c = 0', 'c equals 0'), ' each step only squares. Sizes square as well: ', m('|z<sub>n+1</sub>| = |z<sub>n</sub>|²', 'the size of z n plus 1 is the square of the size of z n'), '.'],
      ['Start at 0.5: ', m('0.5, 0.25, 0.0625, 0.00390625, …', '0.5, 0.25, 0.0625, 0.00390625 and so on'), ' shrinks to 0, so this start stays.'],
      ['Start at 2: ', m('2, 4, 16, 256, …', '2, 4, 16, 256 and so on'), ' escapes.'],
      ['Start at 1: ', m('1, 1, 1, …', '1, 1, 1 and so on'), ' stays at distance 1. So does ', m('i, −1, 1, 1, …', 'i, minus 1, 1, 1 and so on'), '.'],
      ['Start a little outside, at 1.01. After 6 steps the size is ', m('1.01<sup>64</sup> ≈ 1.89', '1.01 to the 64, about 1.89'), ' and after 7 it is ', m('1.01<sup>128</sup> ≈ 3.57', '1.01 to the 128, about 3.57'), ', so it has passed 2.'],
    ],
    result: ['Every start with ', m('|z<sub>0</sub>| ≤ 1', 'size of z 0 at most 1'), ' stays and every start with ', m('|z<sub>0</sub>| &gt; 1', 'size of z 0 greater than 1'), ' escapes. The filled set is the unit disc, and the Julia set is its edge, the unit circle.'],
    check() {
      const same = (z, expected) => orbit(z, 0, 0, 0, expected.length - 1).every(([x], n) => x === expected[n]);
      const fromI = orbit(0, 1, 0, 0, 3);
      const near = orbit(1.01, 0, 0, 0, 7).map(([x]) => x);
      const dust = orbit(0, 0, 0.5, 0, 10);
      // the other challenge constants: the orbit of 0 repeats for -1 and is still inside radius 2 after 2000 steps for the rabbit
      const basilica = orbit(0, 0, -1, 0, 4).map(([x]) => x).join();
      const rabbit = firstBeyond(orbit(0, 0, -0.12, 0.75, 2000), 2);
      const ok = same(0.5, [0.5, 0.25, 0.0625, 0.00390625]) && same(2, [2, 4, 16, 256]) && same(1, [1, 1, 1])
        && fromI.every(([x, y], n) => x === [0, -1, 1, 1][n] && Math.abs(y) === [1, 0, 0, 0][n])
        && Math.abs(near[6] - 1.89) < 0.005 && Math.abs(near[7] - 3.57) < 0.005
        && Math.abs(near[7] - 1.01 ** 128) < 1e-9
        // the constant 0.5 of the challenge really is outside the Mandelbrot set
        && firstBeyond(dust, 2) === 5 && basilica === '0,-1,0,-1,0' && rabbit === -1;
      return {
        ok,
        detail: `from 0.5: ${orbit(0.5, 0, 0, 0, 3).map(([x]) => x).join(', ')}; from 2: ${orbit(2, 0, 0, 0, 3).map(([x]) => x).join(', ')}; from 1.01: ${near[6].toFixed(4)} after 6 steps, ${near[7].toFixed(4)} after 7; with c = 0.5 the orbit of 0 passes 2 at step ${firstBeyond(dust, 2)}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'An escape radius for every constant',
    claim: ['Let ', m('R = max(2, |c|)', 'R be the larger of 2 and the size of c'), '. If an orbit ever has ', m('|z<sub>n</sub>| &gt; R', 'size of z n greater than R'), ', it goes to infinity. So a start is in the filled Julia set exactly when its orbit never leaves the disc of radius R.'],
    hypotheses: [
      [m('c', 'c'), ' and the start ', m('z<sub>0</sub>', 'z 0'), ' are any complex numbers, and ', m('z<sub>n+1</sub> = z<sub>n</sub>² + c', 'z n plus 1 equals z n squared plus c'), ' in exact arithmetic.'],
      ['Two facts about size are used: ', m('|z²| = |z|²', 'the size of z squared is the square of the size of z'), ' and ', m('|u + v| ≥ |u| − |v|', 'the size of u plus v is at least the size of u minus the size of v'), '.'],
    ],
    steps: [
      { title: 'What being beyond R gives', text: ['If ', m('|z| &gt; R', 'the size of z is greater than R'), ' then ', m('|z| &gt; 2', 'the size of z is greater than 2'), ' and ', m('|z| &gt; |c|', 'the size of z is greater than the size of c'), ', because R is at least as large as both.'] },
      { title: 'One step', text: [m('|z² + c| ≥ |z|² − |c| ≥ |z|² − |z| = |z| · (|z| − 1)', 'the size of z squared plus c is at least size of z squared minus size of c, which is at least size of z squared minus size of z, which equals size of z times size of z minus 1'), '. With ', m('|z| = 2 + d', 'the size of z equal to 2 plus d'), ' and ', m('d &gt; 0', 'd greater than 0'), ', the last expression is ', m('(1 + d) · |z|', '1 plus d, times the size of z'), '.'] },
      { title: 'Repeat', text: ['The new size is larger than the old one, so it is still beyond R, and its excess over 2 is at least ', m('d', 'd'), '. By induction, after k more steps the size is at least ', m('(1 + d)<sup>k</sup> · |z|', '1 plus d to the k, times the size of z'), ', which grows without limit.'] },
      { title: 'Both directions', text: ['An orbit that leaves the disc of radius R is therefore unbounded, so its start is not in the filled set. An orbit that never leaves the disc is bounded by R, so its start is in the filled set.'] },
    ],
    conclusion: ['The case ', m('n = 0', 'n equals 0'), ' shows that the whole filled Julia set fits inside the disc of radius R. When ', m('|c| ≤ 2', 'the size of c is at most 2'), ' the radius is 2, the same as for the Mandelbrot set.'],
  },

  proved: [
    ['Proved above: the escape radius ', m('R = max(2, |c|)', 'R equals the larger of 2 and the size of c'), ' for every constant, and the unit circle for ', m('c = 0', 'c equals 0'), '.'],
    ['The half-turn symmetry is exact, because ', m('(−z)² = z²', 'minus z squared equals z squared'), '.'],
    ['The filled set is never empty. The equation ', m('z² + c = z', 'z squared plus c equals z'), ' always has a complex solution, and a start there never moves.'],
    ['Cited, not proved here (Fatou and Julia): the filled Julia set is connected exactly when the orbit of 0 stays bounded, which means exactly when c is in the Mandelbrot set. Otherwise it is a Cantor dust: uncountably many points, no two of them joined.'],
  ],
  simulated: [
    'The inside colour only means that the start has not escaped within the iteration limit. Starts near the border can change to an outside colour when the limit is raised.',
    'A dust has no solid part, so the pixels almost always miss it. What you see are the bands of colour that crowd around it, and any inside-coloured specks are starts that need more steps.',
    'Arithmetic is rounded. Near the Julia set small errors grow from step to step, so an orbit that starts there on the computer soon differs from the true one. Deep zooms run out of digits.',
  ],

  prerequisites: [
    'Squaring numbers and repeating a rule.',
    ['Complex numbers as points in the plane, with ', m('i² = −1', 'i squared equals minus 1'), '.'],
    'Inequalities and proof by induction, for the escape radius.',
  ],

  related: [
    { lab: 'mandelbrot', why: 'The map of all these pictures: a constant is in the Mandelbrot set exactly when its filled Julia set is in one piece.' },
    { lab: 'mandelbulb', why: 'The same escape test used to draw a solid shape in three dimensions.' },
    { lab: 'lorenz', why: 'Another place where a tiny change in the start leads to a very different future, here in continuous time.' },
  ],

  application: {
    kind: 'artistic',
    text: 'Julia sets are studied for their own sake in complex dynamics, and they are widely used to make pictures. Similar sets appear when Newton’s method for solving equations is applied in the complex plane, where they separate the starts that lead to different solutions. This lab does not show that case, and we claim no practical use for the pictures here.',
  },

  sources: [
    { authors: 'G. Julia', year: 1918, title: 'Mémoire sur l’itération des fonctions rationnelles', where: 'Journal de Mathématiques Pures et Appliquées, 8th series, volume 1, 47–245' },
    { authors: 'P. Fatou', year: 1919, title: 'Sur les équations fonctionnelles', where: 'Bulletin de la Société Mathématique de France 47, 161–271 (continued in volume 48, 1920)' },
    { authors: 'J. Milnor', year: 2006, title: 'Dynamics in One Complex Variable, 3rd edition', where: 'Annals of Mathematics Studies 160, Princeton University Press' },
    { authors: 'H.-O. Peitgen, P. H. Richter', year: 1986, title: 'The Beauty of Fractals: Images of Complex Dynamical Systems', where: 'Springer' },
  ],
};
