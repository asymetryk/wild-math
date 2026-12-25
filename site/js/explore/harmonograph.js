// Explorer content for the harmonograph lab. The shape is described in core/explore.js.
// Control ids must match the lab's params.

import { m } from '../core/explore.js';

const TAU = Math.PI * 2;

/** The pen position for one swing on each axis, both of size 1. */
const pen = (t, { f1, f2, p = 0, d = 0 }) => [
  Math.sin(f1 * t + p) * Math.exp(-d * t),
  Math.sin(f2 * t) * Math.exp(-d * t),
];

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const near = (value, quoted, tolerance = 5e-6) => Math.abs(value - quoted) < tolerance;

export const harmonographExplore = {
  lab: 'harmonograph',
  title: 'Harmonograph',
  question: 'Two pendulums move one pen. When does the line come back to where it began, and when does it wander for ever?',

  challenge: {
    goal: ['Draw a figure that closes exactly, then break it in two different ways: by a tiny change of frequency and by friction.'],
    steps: [
      { do: ['The two frequencies are 2 and 3, and there is no damping (friction). Watch the pen: it retraces the same closed figure again and again.'], set: { freqX: 2, freqY: 3, phase: 0, damping: 0, detune: 0 } },
      { do: ['The phase has moved from 0° to 45°. The figure has a new shape, but it still closes: the phase does not affect the frequencies.'], set: { phase: 45 } },
      { do: ['The second pendulum is now out of tune by 0.01. The figure drifts a little on each pass and fills in a ribbon.'], set: { detune: 0.01 } },
      { do: ['The detuning is gone, and there is a little damping instead. Each pass is smaller than the last, and the line spirals in towards the centre.'], set: { detune: 0, damping: 0.02 } },
    ],
    success: ['The undamped 2 and 3 figure closes after ', m('t = 2π', 't equals 2 pi'), '. Detuned to 2 and 3.01 it needs one hundred times as long. With damping it never closes at all.'],
  },

  intuition: [
    'One pendulum moves the pen left and right. The other moves it up and down. Each swing on its own is dull; the picture comes from doing both at once.',
    'If one pendulum makes exactly 2 swings while the other makes exactly 3, both are back at the start together, moving the same way as before. From then on the pen can only repeat itself. If the swings never line up again, the pen never repeats.',
    'Friction makes each swing a little smaller than the last. That is what gives a real harmonograph drawing its nested, shell-like lines.',
  ],

  equations: [
    {
      math: m('x(t) = A<sub>1</sub> · sin(f<sub>1</sub>·t + p) · e<sup>−d·t</sup>', 'x of t equals A 1 times sine of f 1 t plus p, times e to the minus d t'),
      caption: 'The sideways swing. The last factor is the slow loss of size to friction.',
    },
    {
      math: m('y(t) = A<sub>2</sub> · sin((f<sub>2</sub> + δ)·t) · e<sup>−d·t</sup>', 'y of t equals A 2 times sine of f 2 plus delta, times t, times e to the minus d t'),
      caption: 'The up and down swing. A machine with four pendulums adds a second swing of the same kind to each line.',
    },
    {
      math: m('T = 2π / gcd(f<sub>1</sub>, f<sub>2</sub>)', 'T equals 2 pi over the greatest common divisor of f 1 and f 2'),
      caption: 'The time for one complete figure when there is no damping or detuning and both frequencies are whole numbers.',
    },
  ],

  variables: [
    { symbol: m('t', 't'), meaning: 'Time since the pen was released, in the units of the formula.' },
    { symbol: m('f<sub>1</sub>', 'f 1'), meaning: ['The frequency of the sideways swing: how many swings it makes in a time of ', m('2π', '2 pi'), '.'], control: 'freqX' },
    { symbol: m('f<sub>2</sub>', 'f 2'), meaning: 'The frequency of the up and down swing, counted the same way.', control: 'freqY' },
    { symbol: m('p', 'p'), meaning: 'The phase: the head start of the sideways swing. The slider shows degrees.', control: 'phase' },
    { symbol: m('d', 'd'), meaning: 'The damping. Zero means no friction, so the swings never shrink.', control: 'damping' },
    { symbol: m('δ', 'delta'), meaning: 'The detuning: a small amount added to the second frequency.', control: 'detune' },
    { symbol: m('A<sub>1</sub>, A<sub>2</sub>', 'A 1 and A 2'), meaning: 'The sizes of the two swings at the start.' },
  ],

  example: {
    title: 'Frequencies 2 and 3, followed by hand',
    steps: [
      ['Take no damping, no phase and swings of size 1: ', m('x = sin(2t)', 'x equals sine of 2 t'), ' and ', m('y = sin(3t)', 'y equals sine of 3 t'), '.'],
      ['At ', m('t = π/6', 't equals pi over 6'), ' the pen is at ', m('(sin 60°, sin 90°) ≈ (0.86603, 1)', 'sine 60 degrees, sine 90 degrees, about 0.86603 and 1'), '. At ', m('t = π/4', 't equals pi over 4'), ' it is at ', m('(sin 90°, sin 135°) ≈ (1, 0.70711)', 'sine 90 degrees, sine 135 degrees, about 1 and 0.70711'), '.'],
      ['Add ', m('2π', '2 pi'), ' to t. Then 2t grows by ', m('4π', '4 pi'), ', which is 2 whole turns, and 3t grows by ', m('6π', '6 pi'), ', which is 3 whole turns. Both sines are unchanged, so the pen is back at the same points.'],
      ['At ', m('t = π', 't equals pi'), ' the pen also passes through its starting point ', m('(0, 0)', '0, 0'), ', but it is moving in a different direction: its velocity is ', m('(2, −3)', '2, minus 3'), ' instead of ', m('(2, 3)', '2, 3'), '. It is a crossing, not the end of the figure.'],
      ['Now add damping ', m('d = 0.02', 'd equals 0.02'), '. After one circuit every swing is ', m('e<sup>−0.02·2π</sup> ≈ 0.8819', 'e to the minus 0.02 times 2 pi, about 0.8819'), ' of its old size, so the line lands inside the previous pass.'],
    ],
    result: ['Undamped, the figure closes after exactly ', m('t = 2π', 't equals 2 pi'), '. With damping of 0.02 each circuit is about 88% of the size of the one before.'],
    check() {
      const f = { f1: 2, f2: 3 };
      const [x1, y1] = pen(Math.PI / 6, f);
      const [x2, y2] = pen(Math.PI / 4, f);
      let gap = 0;
      for (const t of [0, 0.3, Math.PI / 6, Math.PI / 4, 1, 2.5, 5]) {
        const [xa, ya] = pen(t, f);
        const [xb, yb] = pen(t + TAU, f);
        gap = Math.max(gap, Math.abs(xa - xb), Math.abs(ya - yb));
      }
      const [xm, ym] = pen(Math.PI, f);
      const velocity = (t) => [2 * Math.cos(2 * t), 3 * Math.cos(3 * t)];
      const [vx, vy] = velocity(Math.PI);
      const [ux, uy] = velocity(0);
      const shrink = Math.exp(-0.02 * TAU);
      const damped = pen(1 + TAU, { ...f, d: 0.02 })[0] / pen(1, { ...f, d: 0.02 })[0];
      // 2 and 3.01 are 200 and 301 hundredths, which share no factor: 100 times the period
      const detunedRatio = 100 / gcd(200, 301);
      const ok = near(x1, 0.86603) && near(y1, 1) && near(x2, 1) && near(y2, 0.70711) && gap < 1e-12
        && Math.abs(xm) < 1e-12 && Math.abs(ym) < 1e-12
        && near(vx, 2) && near(vy, -3) && ux === 2 && uy === 3
        && near(shrink, 0.8819, 5e-5) && near(damped, shrink, 1e-12) && detunedRatio === 100;
      return { ok, detail: `largest gap after 2π: ${gap.toExponential(1)}; one damped circuit keeps ${shrink.toFixed(4)} of the size; detuned by 0.01 the figure takes ${detunedRatio} times as long` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Whole-number frequencies close, irrational ratios never do',
    claim: ['With no damping and whole-number frequencies, the motion repeats exactly after ', m('T = 2π / gcd(f<sub>1</sub>, f<sub>2</sub>)', 'T equals 2 pi over the greatest common divisor of f 1 and f 2'), ' and not sooner. If ', m('f<sub>1</sub> / f<sub>2</sub>', 'f 1 over f 2'), ' is irrational, it never repeats.'],
    hypotheses: [
      ['No damping: ', m('d = 0', 'd equals 0'), '.'],
      ['One swing on each axis, neither of size 0, with constant positive frequencies ', m('f<sub>1</sub>', 'f 1'), ' and ', m('f<sub>2</sub>', 'f 2'), '. Any detuning is already included in the second one.'],
      ['Repeats after a time ', m('T', 'T'), ' means that T is positive and the pen’s position at ', m('t + T', 't plus T'), ' equals its position at t for every t. Passing through one old point is not enough.'],
    ],
    steps: [
      { title: 'When a single swing repeats', text: ['The swing ', m('sin(f·t + p)', 'sine of f t plus p'), ' repeats after T exactly when ', m('f·T', 'f times T'), ' is a whole number of turns. Whole turns work, because they leave the sine unchanged. For the other direction, look at a moment when the sine is 1. A time T later it must be 1 again, and a sine equals 1 only at whole turns from there. So ', m('f·T = 2π·k', 'f T equals 2 pi k'), ' for a whole number k.'] },
      { title: 'Both swings must agree', text: ['The pen repeats after T exactly when both axes do. That means ', m('f<sub>1</sub>·T = 2π·k<sub>1</sub>', 'f 1 T equals 2 pi k 1'), ' and ', m('f<sub>2</sub>·T = 2π·k<sub>2</sub>', 'f 2 T equals 2 pi k 2'), ', with ', m('k<sub>1</sub>', 'k 1'), ' and ', m('k<sub>2</sub>', 'k 2'), ' positive whole numbers.'] },
      { title: 'Whole-number frequencies: a time that works', text: ['Let g be the greatest common divisor, and write ', m('f<sub>1</sub> = g·a', 'f 1 equals g a'), ' and ', m('f<sub>2</sub> = g·b', 'f 2 equals g b'), ', where a and b share no factor. With ', m('T = 2π/g', 'T equals 2 pi over g'), ' the two swings make exactly a and b whole turns. So the pen repeats.'] },
      { title: 'Nothing shorter works', text: ['For any repeat time, dividing the two conditions gives ', m('k<sub>1</sub>/k<sub>2</sub> = a/b', 'k 1 over k 2 equals a over b'), ', so ', m('k<sub>1</sub>·b = k<sub>2</sub>·a', 'k 1 b equals k 2 a'), '. Since a and b share no factor, a divides ', m('k<sub>1</sub>', 'k 1'), ', so ', m('k<sub>1</sub> ≥ a', 'k 1 is at least a'), '. Then ', m('T = 2π·k<sub>1</sub>/(g·a) ≥ 2π/g', 'T equals 2 pi k 1 over g a, which is at least 2 pi over g'), '.'] },
      { title: 'Irrational ratio: no time works', text: ['If the pen did repeat after some T, the same division would give ', m('f<sub>1</sub>/f<sub>2</sub> = k<sub>1</sub>/k<sub>2</sub>', 'f 1 over f 2 equals k 1 over k 2'), ', a fraction of whole numbers. An irrational ratio is not such a fraction, so there is no such T.'] },
    ],
    conclusion: ['For 2 and 3 the greatest common divisor is 1, so the figure closes after ', m('2π', '2 pi'), '. For 2 and 3.01, count in hundredths: 200 and 301 share no factor, so the time is ', m('2π · 100', '2 pi times 100'), '. A small detuning can turn a short figure into a very long one.'],
  },

  proved: [
    'The closing time for whole-number frequencies, and the fact that an irrational ratio never repeats, are proved above.',
    ['With damping and swings that are not zero, the motion never repeats. A repeating motion would keep coming back to its starting size, but the factor ', m('e<sup>−d·t</sup>', 'e to the minus d t'), ' shrinks every swing towards nothing.'],
    'With more than one swing on an axis, whole-number frequencies still close by the same argument. The time given by the greatest common divisor of all of them always works.',
  ],
  simulated: [
    'The lab draws a finite stretch of time, as a chain of short straight lines. A damped curve approaches the centre for ever, so the drawing stops before the curve does.',
    'A computer stores every frequency as a rounded decimal, which is a fraction. So a ratio on screen is never truly irrational. It can only take a very long time to close.',
    'The formula is an idealised pendulum. A real one swings at a rate that depends slightly on how wide it swings, and real friction is not exactly exponential.',
  ],

  prerequisites: [
    'Sine and cosine as steady back and forth motion, with angles in radians.',
    'The greatest common divisor of two whole numbers.',
    'What it means for a number to be irrational.',
  ],

  related: [
    { lab: 'kuramoto', why: 'Swings that pull on each other until they agree. Here they ignore each other completely.' },
    { lab: 'phyllotaxis', why: 'The same split between fractions, which repeat, and irrational numbers, which never do.' },
    { lab: 'hopf', why: 'Two circular motions at once, this time wound around a shape in three dimensions.' },
  ],

  application: {
    kind: 'documented',
    text: 'The undamped figures are Lissajous figures. They were a standard way to compare two frequencies on an oscilloscope: a steady figure means the frequencies are in a whole-number ratio, and a slow drift shows a small error. The harmonograph itself was a Victorian drawing device, made for pleasure and display. The ratios are also musical: 2 to 3 is a perfect fifth, 1 to 2 an octave and 4 to 5 a major third, which is why the lab’s music follows them.',
    source: 3,
  },

  sources: [
    { authors: 'A. Ashton', year: 2003, title: 'Harmonograph: A Visual Guide to the Mathematics of Music', where: 'Wooden Books' },
    { authors: 'J. Goold, C. E. Benham, R. Kerr, L. R. Wilberforce', year: 1909, title: 'Harmonic Vibrations and Vibration Figures', where: 'Newton and Co., London' },
    { authors: 'F. J. Rasmussen', year: 1926, title: 'Frequency measurements with the cathode ray oscillograph', where: 'Transactions of the American Institute of Electrical Engineers 45, 1256–1265' },
    { authors: 'J. A. Lissajous', year: 1857, title: 'Mémoire sur l’étude optique des mouvements vibratoires', where: 'Annales de chimie et de physique, 3rd series, 51, 147–231' },
  ],
};
