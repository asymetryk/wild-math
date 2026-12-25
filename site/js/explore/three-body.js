// Explorer content for the three-body lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const PAIRS = [[0, 1], [0, 2], [1, 2]];

/** Total energy of bodies given as { m, x, y, vx, vy }, with G = 1. */
function energy(bodies) {
  let e = 0;
  for (const b of bodies) e += 0.5 * b.m * (b.vx ** 2 + b.vy ** 2);
  for (const [i, j] of PAIRS) e -= (bodies[i].m * bodies[j].m) / Math.hypot(bodies[i].x - bodies[j].x, bodies[i].y - bodies[j].y);
  return e;
}

const angularMomentum = (bodies) => bodies.reduce((sum, b) => sum + b.m * (b.x * b.vy - b.y * b.vx), 0);
const centre = (bodies) => {
  const total = bodies.reduce((sum, b) => sum + b.m, 0);
  return [bodies.reduce((sum, b) => sum + b.m * b.x, 0) / total, bodies.reduce((sum, b) => sum + b.m * b.y, 0) / total];
};

/** The 3-4-5 start: masses 3, 4 and 5 at rest, each opposite the side of its own length. */
const PYTHAGORAS = [
  { m: 3, x: 1, y: 3, vx: 0, vy: 0 },
  { m: 4, x: -2, y: -1, vx: 0, vy: 0 },
  { m: 5, x: 1, y: -1, vx: 0, vy: 0 },
];

/** The figure-eight start, digits by Simó. */
const EIGHT = (() => {
  const x = 0.97000436;
  const y = -0.24308753;
  const vx = -0.93240737;
  const vy = -0.86473146;
  return [
    { m: 1, x, y, vx: -vx / 2, vy: -vy / 2 },
    { m: 1, x: -x, y: -y, vx: -vx / 2, vy: -vy / 2 },
    { m: 1, x: 0, y: 0, vx, vy },
  ];
})();

export const threeBodyExplore = {
  lab: 'three-body',
  title: 'Three-body problem',
  question: 'If you know exactly how three stars pull on each other, why can you not say where they will be?',

  challenge: {
    goal: 'Give four systems the same tiny nudge, a millionth of a unit, and compare how long each one keeps its twin beside it.',
    steps: [
      { do: 'Three equal stars chase each other round a figure-eight. The thin rings are the twin, a copy that started a millionth of a unit away. Watch the Twin gap readout: it creeps upwards, slowly.', set: { scene: 'eight', m1: 1, m2: 1, m3: 1, speed: 1, twin: true, gap: -6 } },
      { do: ['Body 3 is now a twentieth heavier, ', m('m<sub>3</sub> = 1.05', 'm 3 equals 1.05'), '. The curve wobbles, the gap grows faster, and within twenty seconds the three-note rhythm skips a beat.'], set: { m3: 1.05 } },
      { do: ['The mass is back to 1, and the starting speed is down to ', m('0.95', '0.95'), '. The eight is gone, and the three notes come in a different order.'], set: { m3: 1, speed: 0.95 } },
      { do: ['Now masses 3, 4 and 5 drop from rest at the corners of a 3-4-5 triangle, with the same nudge of ', m('10<sup>−6</sup>', '10 to the minus 6'), '. Watch the Twin gap readout again.'], set: { scene: 'pythagoras', m1: 3, m2: 4, m3: 5, speed: 1 } },
    ],
    success: ['In the figure-eight the gap is still below a hundredth after ten minutes. In the 3-4-5 system the same millionth has grown to the size of the whole picture in under a minute. Same law of gravity, same nudge: what differs is how fast each motion magnifies a small error.'],
  },

  intuition: [
    'Every body pulls on every other, harder the closer they are. Two bodies alone settle into an ellipse that repeats for ever. A third keeps tugging that ellipse out of shape, and its own path is tugged in turn.',
    'A close pass works like a lever. Two paths that enter it a hair apart leave it pointing in visibly different directions, and the next close pass multiplies the difference again.',
    'Forget how big the triangle is and which way it faces, and look only at its shape. Each time the shape flattens into a line, one body is in the middle. The list of middle bodies is a signature of the motion, and it is what this lab plays as a tune.',
  ],

  equations: [
    {
      math: m('d²r<sub>i</sub>/dt² = Σ<sub>j≠i</sub> m<sub>j</sub> · (r<sub>j</sub> − r<sub>i</sub>) / |r<sub>j</sub> − r<sub>i</sub>|³',
        'the acceleration of body i equals the sum, over the other two bodies j, of m j times the arrow from i to j, divided by the cube of the distance between them'),
      caption: 'Newton’s law of gravity with the constant G set to 1. Each body is pulled towards each of the others, with a strength that falls as the square of the distance.',
    },
    {
      math: m('E = ½ · Σ<sub>i</sub> m<sub>i</sub> · |v<sub>i</sub>|² − Σ<sub>i&lt;j</sub> m<sub>i</sub> · m<sub>j</sub> / |r<sub>i</sub> − r<sub>j</sub>|',
        'E equals one half of the sum of m i times the squared speed of body i, minus the sum over the three pairs of m i times m j over the distance between them'),
      caption: 'The total energy. The exact motion keeps it constant, so the “Energy drift” readout measures the error of the arithmetic.',
    },
    {
      math: m('L = Σ<sub>i</sub> m<sub>i</sub> · (x<sub>i</sub> · v<sub>y,i</sub> − y<sub>i</sub> · v<sub>x,i</sub>)',
        'L equals the sum of m i times the quantity x i times the upward speed of i, minus y i times the sideways speed of i'),
      caption: 'The angular momentum about the centre of mass: how much the whole system is turning. It is constant too.',
    },
  ],

  variables: [
    { symbol: m('r<sub>i</sub> = (x<sub>i</sub>, y<sub>i</sub>)', 'r i, with coordinates x i and y i'), meaning: 'Where body i is, measured from the centre of mass of all three.' },
    { symbol: m('v<sub>i</sub>', 'v i'), meaning: 'The velocity of body i.' },
    { symbol: m('m<sub>1</sub>', 'm 1'), meaning: 'The mass of body 1.', control: 'm1' },
    { symbol: m('m<sub>2</sub>', 'm 2'), meaning: 'The mass of body 2.', control: 'm2' },
    { symbol: m('m<sub>3</sub>', 'm 3'), meaning: 'The mass of body 3.', control: 'm3' },
    { symbol: m('M', 'capital M'), meaning: 'The total mass, the three masses added together.' },
    { symbol: m('s', 's'), meaning: 'The starting-speed control: every starting velocity is multiplied by it.', control: 'speed' },
    { symbol: m('t', 't'), meaning: 'Time, in units fixed by setting G to 1.' },
  ],

  example: {
    title: 'The energy of the 3-4-5 start, by hand',
    steps: [
      ['Put mass 3 at ', m('(1, 3)', '1, 3'), ', mass 4 at ', m('(−2, −1)', 'minus 2, minus 1'), ' and mass 5 at ', m('(1, −1)', '1, minus 1'), '. The distances are 5 between masses 3 and 4, 4 between masses 3 and 5, and 3 between masses 4 and 5: each mass sits opposite the side of its own length.'],
      ['The centre of mass is at the origin: across, ', m('3·1 + 4·(−2) + 5·1 = 0', '3 times 1, plus 4 times minus 2, plus 5 times 1, equals 0'), '; up, ', m('3·3 + 4·(−1) + 5·(−1) = 0', '3 times 3, plus 4 times minus 1, plus 5 times minus 1, equals 0'), '.'],
      ['Nothing is moving, so the energy of motion is 0 and so is the angular momentum.'],
      ['Each pair contributes minus the product of its masses over its distance: ', m('−(3·4/5 + 3·5/4 + 4·5/3) = −(2.4 + 3.75 + 6.667)', 'minus the sum of 3 times 4 over 5, 3 times 5 over 4, and 4 times 5 over 3, which is minus the sum of 2.4, 3.75 and 6.667'), '.'],
    ],
    result: ['The energy is ', m('E = −769/60 ≈ −12.817', 'E equals minus 769 over 60, about minus 12.817'), '. It is negative, so the three cannot all fly apart: at least two must stay bound together.'],
    check() {
      const e = energy(PYTHAGORAS);
      const c = centre(PYTHAGORAS);
      const sides = PAIRS.map(([i, j]) => Math.hypot(PYTHAGORAS[i].x - PYTHAGORAS[j].x, PYTHAGORAS[i].y - PYTHAGORAS[j].y));
      // the figure-eight numbers quoted in "proved" and the triangle numbers quoted in the proof
      const eightEnergy = energy(EIGHT);
      const eightTurning = angularMomentum(EIGHT);
      const eightCentre = centre(EIGHT);
      const omega = Math.sqrt(3 / Math.sqrt(3) ** 3);
      const period = (2 * Math.PI) / omega;
      const trojan = (1 * 0.01 + 0.01 * 0.01 + 0.01 * 1) / 1.02 ** 2;
      const ok = Math.abs(e + 769 / 60) < 1e-12 && Math.abs(e + 12.817) < 0.0005
        && [5, 4, 3].every((side, i) => Math.abs(sides[i] - side) < 1e-12) && Math.abs(c[0]) < 1e-12 && Math.abs(c[1]) < 1e-12
        && Math.abs(eightEnergy + 1.2871) < 0.00005 && Math.abs(eightTurning) < 1e-12
        && Math.abs(eightCentre[0]) < 1e-12 && Math.abs(eightCentre[1]) < 1e-12
        && Math.abs(omega - 0.7598) < 0.00005 && Math.abs(period - 8.269) < 0.0005
        && Math.abs(trojan - 0.0193) < 0.00005 && trojan < 1 / 27 && 1 / 3 > 1 / 27;
      return {
        ok,
        detail: `3-4-5: sides ${sides.map((side) => side.toFixed(0)).join(', ')}, centre of mass (${c[0].toFixed(3)}, ${c[1].toFixed(3)}), energy ${e.toFixed(4)}; figure-eight: energy ${eightEnergy.toFixed(5)}, angular momentum ${eightTurning.toFixed(3)}; equal-mass triangle: turning rate ${omega.toFixed(4)}, period ${period.toFixed(3)}; Trojan test ${trojan.toFixed(4)} against ${(1 / 27).toFixed(4)}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'A turning triangle works for any three masses',
    claim: ['Put any three masses at the corners of an equilateral triangle with side ', m('a', 'a'), ' and set the triangle turning about its centre of mass at the steady rate ', m('ω', 'omega'), ' with ', m('ω² = M/a³', 'omega squared equals capital M over a cubed'), '. Then it keeps turning as a rigid triangle for ever: this is an exact solution of the equations of motion (Lagrange, 1772).'],
    hypotheses: [
      'Three point masses, all positive, attracting each other by Newton’s law with G = 1 and moving in a plane.',
      'The centre of mass is at rest at the origin. This loses nothing: the equations look the same from a frame moving at a steady velocity.',
      'Standard theorem used: away from collisions, the motion is fixed uniquely by the starting positions and velocities.',
    ],
    steps: [
      { title: 'Use the equal sides', text: ['While all three distances equal ', m('a', 'a'), ', every denominator in the first equation is ', m('a³', 'a cubed'), ', so the acceleration of body i is ', m('(1/a³) · Σ<sub>j≠i</sub> m<sub>j</sub> · (r<sub>j</sub> − r<sub>i</sub>)', 'one over a cubed, times the sum over the other two bodies of m j times r j minus r i'), '.'] },
      { title: 'Recognise the centre of mass', text: ['Adding the missing term for ', m('j = i', 'j equals i'), ' changes nothing, since it is zero. The full sum is ', m('Σ<sub>j</sub> m<sub>j</sub> · r<sub>j</sub> − M · r<sub>i</sub>', 'the sum over all j of m j times r j, minus capital M times r i'), '. The first part is M times the position of the centre of mass, which is the origin. So the acceleration of body i is exactly ', m('−(M/a³) · r<sub>i</sub>', 'minus capital M over a cubed, times r i'), ': it points straight at the centre of mass, with a strength in proportion to the distance from it.'] },
      { title: 'Compare with steady turning', text: ['A point carried round the origin at the steady rate ', m('ω', 'omega'), ' has acceleration ', m('−ω² · r', 'minus omega squared times r'), ', towards the origin. That is the same rule, provided ', m('ω² = M/a³', 'omega squared equals capital M over a cubed'), '.'] },
      { title: 'Check that it is consistent', text: ['Turn all three starting positions about the origin at that rate. Turning keeps every distance, so the sides stay equal to ', m('a', 'a'), ' and the centre of mass stays at the origin. Step 2 therefore applies at every moment, and the acceleration gravity supplies is the one steady turning needs. By uniqueness, this turning triangle is the motion from those starting positions and velocities.'] },
    ],
    conclusion: ['Nothing was assumed about the masses, so the triangle works for any three. The lab’s triangle has side ', m('a = √3', 'a equals the square root of 3'), '; with equal masses, ', m('ω = √(3/3<sup>3/2</sup>) ≈ 0.7598', 'omega equals the square root of 3 over 3 to the power three halves, about 0.7598'), ' and one turn takes about ', m('8.269', '8.269'), ' time units. The proof says the solution exists. It says nothing about whether the triangle survives a nudge.'],
  },

  proved: [
    'Proved above: the turning equilateral triangle is an exact solution for any three masses.',
    ['Standard results, used here without proof: the exact motion keeps the energy, the momentum and the angular momentum constant.'],
    ['Cited, not proved here (Chenciner and Montgomery, 2000): three equal masses can chase each other round a single figure-eight curve. The lab starts that orbit from published digits; its energy is about ', m('−1.2871', 'minus 1.2871'), ' and its angular momentum is 0.'],
    ['Cited, not proved here (Gascheau, 1843): the turning triangle survives small nudges only if ', m('(m<sub>1</sub>m<sub>2</sub> + m<sub>2</sub>m<sub>3</sub> + m<sub>3</sub>m<sub>1</sub>) / M² &lt; 1/27', 'the sum of the three products of two masses, divided by capital M squared, is less than 1 over 27'), '. For masses 1, 0.01 and 0.01 the left side is about ', m('0.0193', '0.0193'), ', below ', m('1/27 ≈ 0.0370', '1 over 27, about 0.0370'), '. For equal masses it is ', m('1/3', 'one third'), ', far above.'],
    'Cited, not proved here (Sundman, 1912): when the angular momentum is not zero the three-body problem does have a solution as an infinite series that always converges. It converges far too slowly to be used. So the honest statement is that there is no general formula of practical use, not that there is no solution.',
  ],
  simulated: [
    'Every path on screen is computed in small time steps with rounded arithmetic. Where the motion magnifies small errors, the path drawn after a while is one possible future, not the future of exactly those starting numbers. The twin shows how fast that happens.',
    'The long life of the figure-eight here is numerical evidence. So are the moments at which the other presets break up: they depend on rounding in the last decimal place, and a different computer program would give different moments.',
    'The escape test is practical, not a theorem: a body counts as gone when it is far out, moving away, and fast enough not to fall back if the other two acted as one.',
    'When two bodies come closer than the smallest time step can follow, the run stops and starts again. Gravity is not softened to get past the moment, because that would quietly change the law being shown.',
  ],

  prerequisites: [
    'Position, velocity and acceleration as arrows in a plane.',
    'Newton’s law of gravity: the pull falls as the square of the distance.',
    'For the proof: the centre of mass, and the acceleration of a point moving steadily round a circle.',
  ],

  related: [
    { lab: 'lorenz', why: 'Another exact rule with no chance in it, and two starts a hair apart that go their own ways.' },
    { lab: 'hopf', why: 'The shapes a triangle of three bodies can take form a sphere, and the map from the motion to that sphere is the Hopf map.' },
    { lab: 'harmonograph', why: 'Closed curves traced by motion under simple forces, there without any surprises.' },
  ],

  application: {
    kind: 'documented',
    text: 'Jupiter shares its orbit with thousands of Trojan asteroids. They gather around the two points that make an equilateral triangle with the Sun and Jupiter, the arrangement of the proof above. The Sun is about a thousand times heavier than Jupiter and the asteroids weigh next to nothing, so the stability condition holds comfortably.',
    source: 4,
  },

  sources: [
    { authors: 'A. Chenciner and R. Montgomery', year: 2000, title: 'A remarkable periodic solution of the three-body problem in the case of equal masses', where: 'Annals of Mathematics 152, 881–901', url: 'https://doi.org/10.2307/2661357' },
    { authors: 'C. Moore', year: 1993, title: 'Braids in classical dynamics', where: 'Physical Review Letters 70, 3675–3679', url: 'https://doi.org/10.1103/PhysRevLett.70.3675' },
    { authors: 'V. Szebehely and C. F. Peters', year: 1967, title: 'Complete solution of a general problem of three bodies', where: 'The Astronomical Journal 72, 876–883', url: 'https://doi.org/10.1086/110355' },
    { authors: 'C. D. Murray and S. F. Dermott', year: 1999, title: 'Solar System Dynamics (chapter 3, the restricted three-body problem)', where: 'Cambridge University Press' },
    { authors: 'K. F. Sundman', year: 1912, title: 'Mémoire sur le problème des trois corps', where: 'Acta Mathematica 36, 105–179', url: 'https://doi.org/10.1007/BF02422379' },
    { authors: 'C. Burrau', year: 1913, title: 'Numerische Berechnung eines Spezialfalles des Dreikörperproblems', where: 'Astronomische Nachrichten 195, 113–118', url: 'https://doi.org/10.1002/asna.19131950602' },
  ],
};
