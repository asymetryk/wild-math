// Explorer content for the Hopf fibration lab. Holds the proof that the Hopf map lands on the
// sphere and that its fibres are exactly the circles drawn. The formulas for the map and the
// projection must match the lab's model. Control ids must match the lab's params.

import { m } from '../core/explore.js';

// A point of the 3-sphere is [x1, x2, x3, x4], with z1 = x1 + i x2 and z2 = x3 + i x4.

/** The Hopf map: (2 Re(z1 conj z2), 2 Im(z1 conj z2), |z1|^2 - |z2|^2). */
const hopfMap = ([a, b, c, d]) => [2 * (a * c + b * d), 2 * (b * c - a * d), a * a + b * b - c * c - d * d];

/** Move along the fibre: multiply both complex numbers by e^(it). */
function along([a, b, c, d], t) {
  const k = Math.cos(t);
  const s = Math.sin(t);
  return [a * k - b * s, a * s + b * k, c * k - d * s, c * s + d * k];
}

/** Stereographic projection from (0, 0, 0, 1). */
const project = ([a, b, c, d]) => [a / (1 - d), b / (1 - d), c / (1 - d)];

const near = (a, b, tolerance = 1e-9) => a.every((x, i) => Math.abs(x - b[i]) < tolerance);
const show = (v) => `(${v.map((x) => x.toFixed(4)).join(', ')})`;

export const hopfExplore = {
  lab: 'hopf',
  title: 'Hopf fibration',
  question: 'Can space be filled with circles that never touch, so that every one of them is linked through every other?',

  challenge: {
    goal: 'Move the sample points from the top of the small sphere to the bottom, and see how the circles in space change from a thin ring to loops that run off the screen.',
    steps: [
      { do: 'The sample points sit on the equator of the small sphere. Each point there gives one circle, and together they lie on a ring-shaped surface called a torus.', set: { fibres: 24, latitude: 0, poles: true } },
      { do: 'The points are now close to the north pole. The torus shrinks to a thin tube around one circle.', set: { latitude: 80 } },
      { do: 'The points are now in the south. The torus swells and the hole in the middle narrows, so the circles begin to look like nearly straight lines near the vertical axis.', set: { latitude: -60 } },
      { do: 'Back on the equator, with only two sample points and so two circles, called fibres. The two pole fibres are switched off so that you see these two alone. Turn the view until you can see that each passes once through the other.', set: { fibres: 2, latitude: 0, poles: false } },
    ],
    success: ['Every fibre you saw is a circle, and no two meet. At latitude 0 the torus has a tube of radius 1 whose centre line has radius ', m('√2 ≈ 1.414', 'root 2, about 1.414'), '. The south pole itself would give a straight line, which is why the slider stops at −80°.'],
  },

  intuition: [
    'There are two pictures. The small sphere is the base: an ordinary sphere of points. The circles in space are the fibres. Each point on the base sphere owns one circle, and points of the same latitude share a torus.',
    ['The circles really live on the 3-sphere, the set of points at distance 1 from the centre of four-dimensional space. We cannot see that directly, so the lab projects it into ordinary space, much as a map projects the globe onto paper. Shapes stay round but sizes do not: circles that pass near the projection point look enormous.'],
    'The circles on one torus all lean the same way. Each goes once around the hole and once around the tube, which is how they manage to link without touching.',
  ],

  equations: [
    {
      math: m('|z<sub>1</sub>|² + |z<sub>2</sub>|² = 1', 'the squared size of z 1 plus the squared size of z 2 equals 1'),
      caption: 'The 3-sphere, written with two complex numbers z₁ = x₁ + i·x₂ and z₂ = x₃ + i·x₄.',
    },
    {
      math: m('h(z<sub>1</sub>, z<sub>2</sub>) = (2·Re(z<sub>1</sub>z̄<sub>2</sub>), 2·Im(z<sub>1</sub>z̄<sub>2</sub>), |z<sub>1</sub>|² − |z<sub>2</sub>|²)', 'h of z 1, z 2 equals the point with coordinates: twice the real part of z 1 times the conjugate of z 2, twice the imaginary part of the same product, and the squared size of z 1 minus the squared size of z 2'),
      caption: 'The Hopf map. The bar means the complex conjugate: change the sign of the imaginary part.',
    },
    {
      math: m('(e<sup>it</sup>·z<sub>1</sub>, e<sup>it</sup>·z<sub>2</sub>)', 'e to the i t times z 1, e to the i t times z 2'),
      caption: 'The fibre through (z₁, z₂). As t runs from 0 to 2π the point goes once around a circle, and h does not change.',
    },
    {
      math: m('(x<sub>1</sub>, x<sub>2</sub>, x<sub>3</sub>, x<sub>4</sub>) → (x<sub>1</sub>, x<sub>2</sub>, x<sub>3</sub>) / (1 − x<sub>4</sub>)', 'the point x 1, x 2, x 3, x 4 goes to x 1, x 2, x 3, all divided by 1 minus x 4'),
      caption: 'Stereographic projection from the pole (0, 0, 0, 1). It breaks down only at the pole itself, where the bottom is zero.',
    },
    {
      math: m('(ρ − 1/|z<sub>1</sub>|)² + z² = |z<sub>2</sub>|² / |z<sub>1</sub>|²', 'rho minus 1 over the size of z 1, all squared, plus z squared, equals the squared size of z 2 over the squared size of z 1'),
      caption: 'The torus that holds all fibres of one latitude, where ρ is the distance from the z axis. Its centre line has radius 1/|z₁| and its tube has radius |z₂|/|z₁|.',
    },
  ],

  variables: [
    { symbol: m('N', 'N'), meaning: 'How many fibres are drawn. Their base points are spread evenly around one circle of latitude.', control: 'fibres' },
    { symbol: m('λ', 'lambda'), meaning: ['The latitude of the base points, in degrees, from −80 to 80. It fixes the sizes: ', m('|z<sub>1</sub>|² = (1 + sin λ)/2', 'the squared size of z 1 equals 1 plus sine lambda, over 2'), '.'], control: 'latitude' },
    { symbol: m('z<sub>1</sub>, z<sub>2</sub>', 'z 1 and z 2'), meaning: 'Two complex numbers that together name one point of the 3-sphere.' },
    { symbol: m('h', 'h'), meaning: 'The Hopf map, from the 3-sphere to the ordinary sphere.' },
    { symbol: m('t', 't'), meaning: 'The position along a fibre, an angle from 0 to 2π.' },
  ],

  example: {
    title: 'Two special fibres and one ordinary one',
    steps: [
      ['Take ', m('(z<sub>1</sub>, z<sub>2</sub>) = (1, 0)', 'z 1, z 2 equals 1, 0'), '. The product term is 0 and ', m('1 − 0 = 1', '1 minus 0 equals 1'), ', so ', m('h = (0, 0, 1)', 'h equals 0, 0, 1'), ', the north pole. The fibre is ', m('(e<sup>it</sup>, 0)', 'e to the i t, 0'), ', which has ', m('x<sub>4</sub> = 0', 'x 4 equals 0'), ', so it projects to ', m('(cos t, sin t, 0)', 'cosine t, sine t, 0'), ': the unit circle in the xy-plane.'],
      ['Take ', m('(0, 1)', '0, 1'), '. Now ', m('h = (0, 0, −1)', 'h equals 0, 0, minus 1'), ', the south pole. The fibre ', m('(0, e<sup>it</sup>)', '0, e to the i t'), ' projects to ', m('(0, 0, cos t / (1 − sin t))', '0, 0, cosine t over 1 minus sine t'), '. That is the whole z axis, and it runs off to infinity as t nears ', m('π/2', 'pi over 2'), ', where the fibre passes through the projection pole.'],
      ['Now an ordinary point: ', m('z<sub>1</sub> = 0.6', 'z 1 equals 0.6'), ' and ', m('z<sub>2</sub> = 0.48 + 0.64i', 'z 2 equals 0.48 plus 0.64 i'), '. The sizes squared are 0.36 and ', m('0.2304 + 0.4096 = 0.64', '0.2304 plus 0.4096, which is 0.64'), ', and they add to 1.'],
      [m('z<sub>1</sub>z̄<sub>2</sub> = 0.288 − 0.384i', 'z 1 times the conjugate of z 2 equals 0.288 minus 0.384 i'), ', so ', m('h = (0.576, −0.768, −0.28)', 'h equals 0.576, minus 0.768, minus 0.28'), '. Check the length: ', m('0.331776 + 0.589824 + 0.0784 = 1', '0.331776 plus 0.589824 plus 0.0784 equals 1'), '.'],
      ['The point has ', m('x<sub>4</sub> = 0.64', 'x 4 equals 0.64'), ', so it is drawn at ', m('(0.6, 0, 0.48) / 0.36 ≈ (1.6667, 0, 1.3333)', '0.6, 0, 0.48, all over 0.36, which is about 1.6667, 0, 1.3333'), '.'],
      ['Go a quarter turn along the fibre by multiplying both numbers by i: ', m('(0.6i, −0.64 + 0.48i)', '0.6 i, minus 0.64 plus 0.48 i'), '. The drawn point moves to about ', m('(0, 1.1538, −1.2308)', '0, 1.1538, minus 1.2308'), ', and h is still ', m('(0.576, −0.768, −0.28)', '0.576, minus 0.768, minus 0.28'), '.'],
    ],
    result: ['One point of the base sphere, one whole circle above it. The north pole gives the unit circle, the south pole gives a straight line, and everything between gives a circle.'],
    check() {
      const turns = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);
      const north = turns.every((t) => {
        const p = along([1, 0, 0, 0], t);
        return near(hopfMap(p), [0, 0, 1]) && near(project(p), [Math.cos(t), Math.sin(t), 0]);
      });
      // Skip t = pi/2, where this fibre goes through the projection pole.
      const south = turns.filter((_, i) => i !== 6).every((t) => {
        const p = along([0, 0, 1, 0], t);
        return near(hopfMap(p), [0, 0, -1]) && near(project(p), [0, 0, Math.cos(t) / (1 - Math.sin(t))]);
      });
      const pole = near(along([0, 0, 1, 0], Math.PI / 2), [0, 0, 0, 1]);

      const p = [0.6, 0, 0.48, 0.64];
      const h = hopfMap(p);
      const quarter = along(p, Math.PI / 2);
      const generic = Math.abs(0.48 ** 2 - 0.2304) < 1e-12 && Math.abs(0.64 ** 2 - 0.4096) < 1e-12
        && Math.abs(Math.hypot(...p) - 1) < 1e-12
        && near([h[0] / 2, h[1] / 2], [0.288, -0.384])
        && near(h, [0.576, -0.768, -0.28]) && near(h.map((x) => x * x), [0.331776, 0.589824, 0.0784])
        && Math.abs(Math.hypot(...h) - 1) < 1e-12
        && near(project(p), [1.6667, 0, 1.3333], 5e-5)
        && near(quarter, [0, 0.6, -0.64, 0.48]) && near(project(quarter), [0, 1.1538, -1.2308], 5e-5);
      const fibre = turns.every((t) => {
        const q = along(p, t);
        const [x, y, z] = project(q);
        // the torus for |z1| = 0.6, |z2| = 0.8
        const torus = (Math.hypot(x, y) - 1 / 0.6) ** 2 + z * z;
        return near(hopfMap(q), h) && Math.abs(torus - (0.8 / 0.6) ** 2) < 1e-9;
      });
      // the torus quoted for latitude 0
      const a = Math.sqrt((1 + Math.sin(0)) / 2);
      const equator = Math.abs(1 / a - 1.414) < 5e-4 && Math.abs(Math.sqrt(1 - a * a) / a - 1) < 1e-12;
      return {
        ok: north && south && pole && generic && fibre && equator,
        detail: `h = ${show(h)}, length ${Math.hypot(...h).toFixed(6)}, unchanged at 24 points of the fibre; drawn at ${show(project(p))}, then ${show(project(quarter))}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'The Hopf map lands on the sphere, and its fibres are circles',
    claim: ['For every point of the 3-sphere, ', m('|h(z<sub>1</sub>, z<sub>2</sub>)| = 1', 'the length of h of z 1, z 2 equals 1'), '. Two points have the same image exactly when one is ', m('e<sup>it</sup>', 'e to the i t'), ' times the other for some real t. And every point of the ordinary sphere is the image of some point.'],
    hypotheses: [
      [m('z<sub>1</sub>', 'z 1'), ' and ', m('z<sub>2</sub>', 'z 2'), ' are complex numbers with ', m('|z<sub>1</sub>|² + |z<sub>2</sub>|² = 1', 'the squared size of z 1 plus the squared size of z 2 equal to 1'), '.'],
      ['The map h is the one given by the formula above.'],
    ],
    steps: [
      { title: 'The image has length 1', text: ['The first two coordinates are twice the real and imaginary parts of ', m('z<sub>1</sub>z̄<sub>2</sub>', 'z 1 times the conjugate of z 2'), ', so their squares add to ', m('4·|z<sub>1</sub>|²·|z<sub>2</sub>|²', '4 times the squared size of z 1 times the squared size of z 2'), '. Write ', m('A = |z<sub>1</sub>|²', 'A for the squared size of z 1'), ' and ', m('B = |z<sub>2</sub>|²', 'B for the squared size of z 2'), '. Then ', m('|h|² = 4AB + (A − B)² = (A + B)² = 1', 'the squared length of h equals 4 A B plus A minus B squared, which is A plus B squared, which is 1'), '.'] },
      { title: 'Moving along the fibre changes nothing', text: ['Replace ', m('z<sub>1</sub>', 'z 1'), ' and ', m('z<sub>2</sub>', 'z 2'), ' by ', m('e<sup>it</sup>z<sub>1</sub>', 'e to the i t times z 1'), ' and ', m('e<sup>it</sup>z<sub>2</sub>', 'e to the i t times z 2'), '. The conjugate of the second is ', m('e<sup>−it</sup>z̄<sub>2</sub>', 'e to the minus i t times the conjugate of z 2'), ', so in the product the two factors cancel: ', m('e<sup>it</sup>·e<sup>−it</sup> = 1', 'e to the i t times e to the minus i t equals 1'), '. The sizes do not change either, because ', m('|e<sup>it</sup>| = 1', 'the size of e to the i t is 1'), '. So h is the same.'] },
      { title: 'Same image means same sizes', text: ['Suppose ', m('(w<sub>1</sub>, w<sub>2</sub>)', 'w 1, w 2'), ' is also on the 3-sphere and has the same image. The third coordinates agree, so ', m('|z<sub>1</sub>|² − |z<sub>2</sub>|²', 'the squared size of z 1 minus that of z 2'), ' is the same for both. The sums are both 1. Adding and subtracting gives ', m('|w<sub>1</sub>| = |z<sub>1</sub>|', 'the size of w 1 equals the size of z 1'), ' and ', m('|w<sub>2</sub>| = |z<sub>2</sub>|', 'the size of w 2 equals the size of z 2'), '. The first two coordinates give ', m('w<sub>1</sub>w̄<sub>2</sub> = z<sub>1</sub>z̄<sub>2</sub>', 'w 1 times the conjugate of w 2 equals z 1 times the conjugate of z 2'), '.'] },
      { title: 'Same image means same fibre', text: ['If ', m('z<sub>1</sub> ≠ 0', 'z 1 is not 0'), ', let ', m('u = w<sub>1</sub>/z<sub>1</sub>', 'u equal w 1 over z 1'), ', which has size 1. Put ', m('w<sub>1</sub> = u·z<sub>1</sub>', 'w 1 equals u times z 1'), ' into the last equation and divide by ', m('z<sub>1</sub>', 'z 1'), ': ', m('u·w̄<sub>2</sub> = z̄<sub>2</sub>', 'u times the conjugate of w 2 equals the conjugate of z 2'), '. Take conjugates and multiply by u, using ', m('u·ū = 1', 'u times its conjugate equals 1'), ': ', m('w<sub>2</sub> = u·z<sub>2</sub>', 'w 2 equals u times z 2'), '. If ', m('z<sub>1</sub> = 0', 'z 1 equals 0'), ', then ', m('w<sub>1</sub> = 0', 'w 1 equals 0'), ' and both second numbers have size 1, so ', m('u = w<sub>2</sub>/z<sub>2</sub>', 'u equals w 2 over z 2'), ' works. A number of size 1 is ', m('e<sup>it</sup>', 'e to the i t'), ' for some t.'] },
      { title: 'Every point of the sphere is reached', text: ['Take a point ', m('(a, b, s)', 'a, b, s'), ' with ', m('a² + b² + s² = 1', 'a squared plus b squared plus s squared equal to 1'), '. If ', m('s ≠ −1', 's is not minus 1'), ', put ', m('z<sub>1</sub> = √((1 + s)/2)', 'z 1 equals the square root of 1 plus s over 2'), ' and ', m('z<sub>2</sub> = (a − ib)/(2z<sub>1</sub>)', 'z 2 equals a minus i b, over 2 z 1'), '. Then ', m('2z<sub>1</sub>z̄<sub>2</sub> = a + ib', 'twice z 1 times the conjugate of z 2 equals a plus i b'), ' and ', m('|z<sub>2</sub>|² = (1 − s²)/(2(1 + s)) = (1 − s)/2', 'the squared size of z 2 equals 1 minus s squared over 2 times 1 plus s, which is 1 minus s over 2'), '. The squared sizes add to 1 and differ by s, as needed. If ', m('s = −1', 's equals minus 1'), ', use ', m('(0, 1)', '0, 1'), '.'] },
    ],
    conclusion: ['So the 3-sphere splits into separate circles, one for each point of the ordinary sphere. Each is a true circle: the point ', m('cos t · p + sin t · ip', 'cosine t times p plus sine t times i p'), ' moves around the unit circle in the plane spanned by p and ip, which are at right angles and both of length 1.'],
  },

  proved: [
    'Proved above: the Hopf map lands on the ordinary sphere, reaches every point of it, and has exactly the drawn circles as its fibres. So two different fibres never meet.',
    'Quoted, not proved here: stereographic projection turns every circle on the sphere into a circle or a straight line. That is why the fibres still look round after projection.',
    'Quoted, not proved here: any two different fibres are linked exactly once.',
    'Quoted, not proved here: the map cannot be deformed continuously into one that sends everything to a single point (Hopf, 1931).',
  ],
  simulated: [
    'Nothing here is chaotic or guessed. The fibres come from exact formulas, evaluated at finitely many points, rounded by the computer and joined by short straight pieces.',
    'The fibre over the south pole is a straight line of infinite length. The lab draws only a dashed piece of it, and it clips very large circles nearby, so a loop that seems to stop at the edge of the scene does in fact close.',
    'The linking number shown for a picked pair is a numerical integral over the two drawn circles, or a count of their crossings when they run very close together. It is evidence for the quoted theorem, not a proof of it.',
    'Only a sample of fibres is drawn. The full family has one for every point of the sphere and leaves no gaps.',
  ],

  prerequisites: [
    ['Complex numbers: size, conjugate, and the fact that multiplying by ', m('e<sup>it</sup>', 'e to the i t'), ' is a turn by the angle t.'],
    'Coordinates in space, and the idea of adding a fourth.',
  ],

  related: [
    { lab: 'kuramoto', why: 'Points on circles described by a phase. There the phase is what matters; here the Hopf map forgets it.' },
    { lab: 'harmonograph', why: 'A fibre is two oscillations of equal frequency run together, which is why it closes after one turn.' },
    { lab: 'mandelbulb', why: 'Another attempt to extend complex numbers beyond the plane, with much less algebra behind it.' },
  ],

  application: {
    kind: 'documented',
    text: 'The state of a single quantum bit is a pair of complex numbers whose squared sizes add to 1, so it is a point of the 3-sphere. Multiplying both by the same phase changes nothing that can be measured. The Hopf map removes that phase, and the base sphere is what physicists call the Bloch sphere (with the sign convention used here, a mirror image of the usual one).',
    source: 4,
  },

  sources: [
    { authors: 'H. Hopf', year: 1931, title: 'Über die Abbildungen der dreidimensionalen Sphäre auf die Kugelfläche', where: 'Mathematische Annalen 104, 637–665' },
    { authors: 'D. W. Lyons', year: 2003, title: 'An elementary introduction to the Hopf fibration', where: 'Mathematics Magazine 76(2), 87–98' },
    { authors: 'H. K. Urbantke', year: 2003, title: 'The Hopf fibration—seven times in physics', where: 'Journal of Geometry and Physics 46, 125–150' },
    { authors: 'R. Mosseri, R. Dandoloff', year: 2001, title: 'Geometry of entangled states, Bloch spheres and Hopf fibrations', where: 'Journal of Physics A: Mathematical and General 34, 10243–10252' },
  ],
};
