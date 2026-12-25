// Explorer content for the Mandelbulb lab. Holds the proof that a bailout radius of 2 is safe.
// The convention for "v to the n" is stated in the equations and must match the lab's model.
// Control ids must match the lab's params.

import { m } from '../core/explore.js';

const length = (v) => Math.hypot(v[0], v[1], v[2]);

/** v to the n: theta measured from the z axis, phi around it from the x axis. */
function power(v, n) {
  const r = length(v);
  if (r === 0) return [0, 0, 0];
  const theta = Math.acos(v[2] / r);
  const phi = Math.atan2(v[1], v[0]);
  const s = r ** n;
  return [
    s * Math.sin(n * theta) * Math.cos(n * phi),
    s * Math.sin(n * theta) * Math.sin(n * phi),
    s * Math.cos(n * theta),
  ];
}

const add = (a, b) => a.map((x, i) => x + b[i]);
const near = (a, b, tolerance = 1e-9) => a.every((x, i) => Math.abs(x - b[i]) < tolerance);

export const mandelbulbExplore = {
  lab: 'mandelbulb',
  title: 'Mandelbulb',
  question: 'The Mandelbrot set comes from multiplying points of a plane. What happens if you force the same recipe on points in space?',

  challenge: {
    goal: ['Work out how the power ', m('n', 'n'), ' sets the number of times the shape repeats as you go once around the z axis.'],
    steps: [
      { do: ['The power is ', m('n = 8', 'n equals 8'), ', the best-known version. Press “Look down the z axis” and count the matching sectors around the centre.'], set: { power: 8, iterations: 8 } },
      { do: ['The power is now 3. Look down the z axis and count the matching sectors again.'], set: { power: 3 } },
      { do: ['The power is now ', m('n = 5', 'n equals 5'), '. Guess how many matching sectors there are, then look down the z axis and count.'], set: { power: 5 } },
      { do: 'The power is back to 8, and the iterations are cut to 3. The large bulbs stay and the fine detail goes, because fewer points have had time to escape.', set: { power: 8, iterations: 3 } },
    ],
    success: ['The pattern around the axis repeats ', m('n − 1', 'n minus 1'), ' times: 7 for power 8, 2 for power 3 and 4 for power 5. Turning the start point by ', m('360°/(n − 1)', '360 degrees over n minus 1'), ' turns its whole orbit by the same angle.'],
  },

  intuition: [
    ['Multiplying a point of the plane by itself does two things: it squares the distance from the centre and doubles the angle. The Mandelbulb copies that idea in space. A point has one distance and two angles, like the height, latitude and longitude of a satellite. Raise the distance to the power ', m('n', 'n'), ' and multiply both angles by ', m('n', 'n'), '.'],
    ['Every point ', m('c', 'c'), ' in space gets its own test. Start at the centre, apply the power, add ', m('c', 'c'), ', and repeat. If the moving point runs away, ', m('c', 'c'), ' is outside. The solid on screen is made of the points whose orbit has not run away within the number of steps allowed.'],
    'To draw it, the lab sends a ray from your eye through each pixel and moves along it in steps, asking at each stop roughly how far away the surface is. The step is long in empty space and short near the surface.',
  ],

  equations: [
    {
      math: m('v → v<sup>n</sup> + c, starting from v = 0', 'v goes to v to the n plus c, starting from v equals 0'),
      caption: 'The iteration. Here v and c are points in space, and c is the point being tested.',
    },
    {
      math: m('r = |v|, θ = arccos(z/r), φ = atan2(y, x)', 'r is the length of v, theta is the arc cosine of z over r, and phi is the angle of the point x, y around the z axis'),
      caption: 'The convention for v = (x, y, z): θ is the angle measured from the z axis, and φ is the angle around it.',
    },
    {
      math: m('v<sup>n</sup> = r<sup>n</sup> · (sin nθ · cos nφ, sin nθ · sin nφ, cos nθ)', 'v to the n equals r to the n times the vector: sine n theta cosine n phi, sine n theta sine n phi, cosine n theta'),
      caption: 'The White–Nylander power used in this lab. Other versions measure θ from the xy-plane or change a sign, and they give visibly different shapes.',
    },
    {
      math: m('d ≈ ½ · r · ln(r/2) / r′, with r′ → n · r<sup>n−1</sup> · r′ + 1', 'd is about one half times r times the natural log of r over 2, all over r prime, where r prime is updated to n times r to the n minus 1 times r prime, plus 1'),
      caption: 'The estimate of the distance to the surface, taken at the last step computed, where r′ tracks how fast the orbit stretches. Dividing r by the escape radius 2 makes the estimate shrink to zero at the surface of the solid drawn after N steps. It is a rule of thumb for this map, not a proven bound.',
    },
  ],

  variables: [
    { symbol: m('n', 'n'), meaning: 'The power, a whole number. Distances are raised to it and both angles are multiplied by it.', control: 'power' },
    { symbol: m('N', 'N'), meaning: 'The number of iterations: how many times the rule is applied before a point that has not escaped is counted as inside.', control: 'iterations' },
    { symbol: m('q', 'q'), meaning: 'Picture quality. The reduced setting takes fewer steps along each ray and draws at a lower resolution, for phones. It changes the picture, not the mathematics.', control: 'quality' },
    { symbol: m('c', 'c'), meaning: 'The point in space being tested. It stays fixed while v moves.' },
    { symbol: m('v', 'v'), meaning: 'The moving point (x, y, z). The lab writes its first few positions v₁, v₂, v₃.' },
    { symbol: m('r', 'r'), meaning: ['The distance of v from the centre: ', m('√(x² + y² + z²)', 'the square root of x squared plus y squared plus z squared'), '.'] },
    { symbol: m('θ, φ', 'theta and phi'), meaning: 'The two angles of v: down from the z axis, and around it.' },
  ],

  example: {
    title: 'Testing the point c = (1, 0, 0) with n = 8',
    steps: [
      ['Start at the centre. Its power is still the centre, so the first step gives ', m('v<sub>1</sub> = c = (1, 0, 0)', 'v 1 equals c, which is 1, 0, 0'), '.'],
      ['For this point ', m('r = 1', 'r equals 1'), ', ', m('θ = π/2', 'theta equals pi over 2'), ' and ', m('φ = 0', 'phi equals 0'), '. Multiply the angles by 8: ', m('8θ = 4π', '8 theta equals 4 pi'), ', which is two whole turns. So ', m('v<sub>1</sub><sup>8</sup> = (sin 4π, 0, cos 4π) = (0, 0, 1)', 'v 1 to the 8 equals sine 4 pi, 0, cosine 4 pi, which is 0, 0, 1'), '.'],
      ['Add c: ', m('v<sub>2</sub> = (1, 0, 1)', 'v 2 equals 1, 0, 1'), ', at distance ', m('√2 ≈ 1.4142', 'root 2, about 1.4142'), '. Not yet past 2.'],
      ['Now ', m('r<sup>8</sup> = (√2)<sup>8</sup> = 16', 'r to the 8 equals root 2 to the 8, which is 16'), ', ', m('θ = π/4', 'theta equals pi over 4'), ' and ', m('8θ = 2π', '8 theta equals 2 pi'), '. So ', m('v<sub>2</sub><sup>8</sup> = (0, 0, 16)', 'v 2 to the 8 equals 0, 0, 16'), ' and ', m('v<sub>3</sub> = (1, 0, 16)', 'v 3 equals 1, 0, 16'), '.'],
      ['Its distance is ', m('√257 ≈ 16.0312', 'root 257, about 16.0312'), ', well past 2. The next distance is within 1 of ', m('257<sup>4</sup> = 4,362,470,401', '257 to the 4, which is 4,362,470,401'), '.'],
    ],
    result: ['The distances run 1, 1.4142, 16.0312 and then more than four thousand million. The point ', m('(1, 0, 0)', '1, 0, 0'), ' escapes, so it lies outside the Mandelbulb.'],
    check() {
      const c = [1, 0, 0];
      const v1 = add(power([0, 0, 0], 8), c);
      const p1 = power(v1, 8);
      const v2 = add(p1, c);
      const p2 = power(v2, 8);
      const v3 = add(p2, c);
      const v4 = add(power(v3, 8), c);
      // the repeat around the z axis: a turn of v by t turns its power by n times t
      const turn = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];
      const sample = [0.3, -0.5, 0.4];
      const turns = [3, 5, 8].every((n) => {
        const t = (2 * Math.PI) / (n - 1);
        return near(power(turn(sample, t), n), turn(power(sample, n), n * t)) && near(turn(power(sample, n), n * t), turn(power(sample, n), t));
      });
      const ok = near(v1, [1, 0, 0]) && near(p1, [0, 0, 1]) && near(v2, [1, 0, 1])
        && near(p2, [0, 0, 16]) && near(v3, [1, 0, 16])
        && Math.abs(length(v2) - 1.4142) < 5e-5 && Math.abs(length(v3) - 16.0312) < 5e-5
        && Math.abs(length(v3) - Math.sqrt(257)) < 1e-9
        && 257 ** 4 === 4362470401 && Math.abs(length(v4) - 257 ** 4) <= 1.001 && turns;
      return { ok, detail: `lengths ${[v1, v2, v3].map((v) => length(v).toFixed(4)).join(', ')} and then ${length(v4).toExponential(4)}` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Why a point past distance 2 never comes back',
    claim: ['If the moving point ', m('v', 'v'), ' reaches a distance greater than 2 from the centre, and that distance is at least ', m('|c|', 'the length of c'), ', then its distance grows without limit. So 2 is a safe escape radius for every ', m('c', 'c'), ' with ', m('|c| ≤ 2', 'the length of c at most 2'), '.'],
    hypotheses: [
      [m('n', 'n'), ' is a whole number and ', m('n ≥ 2', 'n is at least 2'), '.'],
      ['The rule is ', m('v → v<sup>n</sup> + c', 'v goes to v to the n plus c'), ', with ', m('v<sup>n</sup>', 'v to the n'), ' defined by the angle formula above.'],
      ['At some step ', m('|v| &gt; 2', 'the length of v is greater than 2'), ' and ', m('|v| ≥ |c|', 'the length of v is at least the length of c'), '.'],
    ],
    steps: [
      { title: 'The power multiplies the length by itself', text: ['The bracket in the formula has squared length ', m('sin²nθ · (cos²nφ + sin²nφ) + cos²nθ', 'sine squared n theta, times cosine squared n phi plus sine squared n phi, plus cosine squared n theta'), '. The inner bracket is 1, which leaves ', m('sin²nθ + cos²nθ = 1', 'sine squared n theta plus cosine squared n theta, which equals 1'), '. So the bracket is an arrow of length 1, and ', m('|v<sup>n</sup>| = |v|<sup>n</sup>', 'the length of v to the n equals the length of v, to the n'), '.'] },
      { title: 'Adding c cannot undo much', text: ['Write ', m('r = |v|', 'r for the length of v'), '. Adding an arrow of length ', m('|c|', 'the length of c'), ' can shorten another by at most ', m('|c|', 'the length of c'), ' (the triangle inequality). So the new length is at least ', m('r<sup>n</sup> − |c|', 'r to the n minus the length of c'), ', and since ', m('|c| ≤ r', 'the length of c is at most r'), ' it is at least ', m('r<sup>n</sup> − r', 'r to the n minus r'), '.'] },
      { title: 'Take out a factor of r', text: [m('r<sup>n</sup> − r = r · (r<sup>n−1</sup> − 1)', 'r to the n minus r equals r times the bracket r to the n minus 1, minus 1'), '. Because ', m('r &gt; 1', 'r is greater than 1'), ' and ', m('n − 1 ≥ 1', 'n minus 1 is at least 1'), ', we have ', m('r<sup>n−1</sup> ≥ r', 'r to the n minus 1 is at least r'), '. So the new length is at least ', m('r · (r − 1)', 'r times r minus 1'), '.'] },
      { title: 'Each step multiplies by more than 1', text: ['Let ', m('g = r − 1', 'g equals r minus 1'), ' at this moment. Since ', m('r &gt; 2', 'r is greater than 2'), ', ', m('g &gt; 1', 'g is greater than 1'), '. The new length is at least ', m('g · r', 'g times r'), ', which is larger than ', m('r', 'r'), '. So it is still greater than 2 and still at least ', m('|c|', 'the length of c'), ', and the argument applies again, with a factor at least as large as ', m('g', 'g'), '.'] },
      { title: 'Repeat', text: ['By induction, after ', m('k', 'k'), ' more steps the length is at least ', m('g<sup>k</sup> · r', 'g to the k times r'), '. With ', m('g &gt; 1', 'g greater than 1'), ' fixed, this grows past any limit.'] },
    ],
    conclusion: ['The lab can stop as soon as ', m('|v|', 'the length of v'), ' passes 2. Points with ', m('|c| &gt; 2', 'the length of c greater than 2'), ' need no separate rule: their first step is ', m('v<sub>1</sub> = c', 'v 1 equals c'), ', which already meets both conditions, so they all escape. The whole Mandelbulb therefore fits inside a ball of radius 2.'],
  },

  proved: [
    ['Proved above: ', m('|v<sup>n</sup>| = |v|<sup>n</sup>', 'the length of v to the n equals the length of v, to the n'), ', and an orbit that passes distance 2 under the stated conditions never returns.'],
    ['The repeat around the z axis follows from the formula. Turning v about that axis by an angle turns ', m('v<sup>n</sup>', 'v to the n'), ' by n times that angle. For ', m('360°/(n − 1)', '360 degrees over n minus 1'), ' those two turns differ by one full turn, so they are the same, and the whole orbit turns with c.'],
    'Quoted, not proved here: by Frobenius’s theorem, a finite-dimensional number system over the real numbers that has division and an associative multiplication has dimension 1, 2 or 4. There is none of dimension 3. The power used here is a construction with angles, not multiplication in a number system, so the Mandelbulb is not “the” three-dimensional Mandelbrot set.',
  ],
  simulated: [
    'A point counts as inside if it has not escaped after a fixed number of iterations. Some of those points would escape later, so the solid on screen is slightly too large and more iterations trim it.',
    'The surface is found by stepping along rays using an estimated distance. The estimate uses one number for the stretching, but this map stretches by different amounts in different directions. A step can therefore overshoot, and thin features may be missed or look broken.',
    'Reduced quality takes fewer steps and draws fewer pixels. Fine detail in that mode is less trustworthy still.',
  ],

  prerequisites: [
    'Points in space given by three coordinates, and Pythagoras in three dimensions.',
    'Sine and cosine, and angles in radians.',
    'Helpful, not needed: the Mandelbrot set, where the same test is done in the plane.',
  ],

  related: [
    { lab: 'mandelbrot', why: 'The original: the same escape test in the plane, where multiplication is genuine and the theory is far deeper.' },
    { lab: 'julia', why: 'The same kind of iteration, with c held fixed and the starting point varied.' },
    { lab: 'hopf', why: 'Another look at higher dimensions, built on four-dimensional space, where the algebra does work.' },
  ],

  application: {
    kind: 'artistic',
    text: 'The Mandelbulb was found by people looking for a beautiful object, and its main use is in images, animation and as a test scene for ray-marching programs. We know of no scientific quantity that it measures.',
  },

  sources: [
    { authors: 'D. White', year: 2009, title: 'The Unravelling of the Real 3D Mandelbulb', where: 'Web article, skytopia.com' },
    { authors: 'J. C. Hart, D. J. Sandin, L. H. Kauffman', year: 1989, title: 'Ray tracing deterministic 3-D fractals', where: 'Computer Graphics (SIGGRAPH ’89 Proceedings) 23(3), 289–296' },
    { authors: 'H.-D. Ebbinghaus, H. Hermes, F. Hirzebruch, M. Koecher, K. Mainzer, J. Neukirch, A. Prestel, R. Remmert', year: 1991, title: 'Numbers (includes Frobenius’s theorem on real division algebras)', where: 'Graduate Texts in Mathematics 123, Springer' },
  ],
};
