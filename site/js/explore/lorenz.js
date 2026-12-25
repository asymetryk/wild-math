// Explorer content for the Lorenz lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const CLASSIC = { sigma: 10, rho: 28, beta: 8 / 3 };

/** The Lorenz velocity at a point. */
function velocity([x, y, z], { sigma, rho, beta }) {
  return [sigma * (y - x), x * (rho - z) - y, x * y - beta * z];
}

const move = (p, v, h) => p.map((value, i) => value + h * v[i]);

const eulerStep = (p, params, h) => move(p, velocity(p, params), h);

/** One classical fourth-order Runge–Kutta step. */
function rk4Step(p, params, h) {
  const k1 = velocity(p, params);
  const k2 = velocity(move(p, k1, h / 2), params);
  const k3 = velocity(move(p, k2, h / 2), params);
  const k4 = velocity(move(p, k3, h), params);
  return p.map((value, i) => value + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

const near = (a, b, tolerance) => a.every((value, i) => Math.abs(value - b[i]) <= tolerance);
const show = (p) => `(${p.map((value) => value.toFixed(5)).join(', ')})`;

export const lorenzExplore = {
  lab: 'lorenz',
  title: 'Lorenz butterfly',
  question: 'Three short equations with no chance in them at all. Why can nobody say which wing the point will visit a minute from now?',

  challenge: {
    goal: ['Raise ', m('ρ', 'rho'), ' from a small value and find the three behaviours: rest at the origin, rest at one side, and endless wandering between two wings.'],
    steps: [
      { do: ['“Heating ρ” is now set low, at ', m('ρ = 0.5', 'rho equals 0.5'), '. Watch the trail run into the origin and stop there.'], set: { sigma: 10, beta: 2.667, rho: 0.5 } },
      { do: ['Now ', m('ρ = 10', 'rho equals 10'), '. The trail spirals into a single resting point at height ', m('z = 9', 'z equals 9'), ', to one side of the centre.'], set: { rho: 10 } },
      { do: ['This is Lorenz’s own value, ', m('ρ = 28', 'rho equals 28'), '. The trail circles one wing, crosses to the other and never settles.'], set: { rho: 28 } },
    ],
    success: ['At the classic settings the two side points still exist but have stopped attracting. By a standard calculation they lose their hold at ', m('ρ ≈ 24.74', 'rho about 24.74'), '. Count the loops on each wing: no pattern settles in.'],
  },

  intuition: [
    'The moving point has a velocity at every place in space, fixed by the three equations. The curve on screen is the path you get by following those velocities.',
    'Two things happen at once. Nearby paths are pulled apart along the wings, and the space around them is squeezed flat. Stretching and squeezing together keep the path in a small region without letting it repeat.',
    'The butterfly looks like two flat sheets. They are not quite flat: it is a great many thin layers pressed together, too close to tell apart on screen.',
  ],

  equations: [
    {
      math: m('dx/dt = σ · (y − x)', 'the rate of change of x equals sigma times y minus x'),
      caption: 'x is pulled towards y. In the convection model x measures how fast the fluid turns over.',
    },
    {
      math: m('dy/dt = x · (ρ − z) − y', 'the rate of change of y equals x times rho minus z, minus y'),
      caption: 'y is driven by x while z is below ρ, and pushed the other way when z is above it.',
    },
    {
      math: m('dz/dt = x·y − β·z', 'the rate of change of z equals x times y, minus beta times z'),
      caption: 'The product x·y feeds z when x and y have the same sign and drains it when they differ. The last term makes z decay on its own.',
    },
  ],

  variables: [
    { symbol: m('x, y, z', 'x, y and z'), meaning: 'The three coordinates of the moving point. They describe the state of a flow, not a place in the fluid.' },
    { symbol: m('t', 't'), meaning: 'Time, in the units of the model.' },
    { symbol: m('σ', 'sigma'), meaning: 'The Prandtl number: how readily the fluid spreads motion compared with heat. Lorenz used 10.', control: 'sigma' },
    { symbol: m('ρ', 'rho'), meaning: 'The strength of the heating, measured against the value at which convection starts. Lorenz used 28.', control: 'rho' },
    { symbol: m('β', 'beta'), meaning: ['A number set by the shape of the rolling cells. Lorenz used ', m('8/3', '8 thirds'), '.'], control: 'beta' },
  ],

  example: {
    title: 'One step from (1, 1, 1), by hand',
    steps: [
      ['Take ', m('σ = 10, ρ = 28, β = 8/3', 'sigma equals 10, rho equals 28, beta equals 8 thirds'), ' and start at ', m('(1, 1, 1)', '1, 1, 1'), '.'],
      ['The velocity there is ', m('dx/dt = 10 · (1 − 1) = 0', 'x rate: 10 times 1 minus 1, which is 0'), ', ', m('dy/dt = 1 · (28 − 1) − 1 = 26', 'y rate: 1 times 28 minus 1, minus 1, which is 26'), ' and ', m('dz/dt = 1 − 8/3 ≈ −1.66667', 'z rate: 1 minus 8 thirds, about minus 1.66667'), '.'],
      ['Follow that velocity in a straight line for a time ', m('0.01', '0.01'), ' (an Euler step). The new point is ', m('(1, 1 + 0.26, 1 − 0.0166667) = (1, 1.26, 0.98333)', '1, 1 plus 0.26, 1 minus 0.0166667, which is 1, 1.26, 0.98333'), '.'],
      ['The lab uses a more accurate rule, the fourth-order Runge–Kutta step, which samples the velocity four times and averages. For the same time step it gives ', m('(1.01257, 1.25992, 0.98489)', '1.01257, 1.25992, 0.98489'), '.'],
    ],
    result: ['Euler: ', m('(1, 1.26, 0.98333)', '1, 1.26, 0.98333'), '. Runge–Kutta: ', m('(1.01257, 1.25992, 0.98489)', '1.01257, 1.25992, 0.98489'), '. The largest difference, about 0.013, is in x: Euler does not notice that y has begun to pull x along.'],
    check() {
      const start = [1, 1, 1];
      const v = velocity(start, CLASSIC);
      const euler = eulerStep(start, CLASSIC, 0.01);
      const rk4 = rk4Step(start, CLASSIC, 0.01);
      const gaps = euler.map((value, i) => Math.abs(value - rk4[i]));
      // the resting points quoted in the challenge and the proof
      const side = (rho) => [Math.sqrt(CLASSIC.beta * (rho - 1)), Math.sqrt(CLASSIC.beta * (rho - 1)), rho - 1];
      const still = [10, 28].every((rho) => near(velocity(side(rho), { ...CLASSIC, rho }), [0, 0, 0], 1e-9));
      const { sigma, beta } = CLASSIC;
      const loss = (sigma * (sigma + beta + 3)) / (sigma - beta - 1);
      const shrink = Math.exp(-(sigma + 1 + beta));
      const ok = near(v, [0, 26, -1.66667], 1e-5)
        && near(euler, [1, 1.26, 0.98333], 1e-5)
        && near(rk4, [1.01257, 1.25992, 0.98489], 1e-5)
        && Math.max(...gaps) === gaps[0] && Math.abs(gaps[0] - 0.013) < 0.0005
        && still && side(10)[2] === 9 && Math.abs(side(28)[0] - 8.485) < 0.0005
        && Math.abs(loss - 24.74) < 0.005
        && Math.abs(sigma + 1 + beta - 13.667) < 0.0005 && Math.abs(shrink - 1.16e-6) < 0.005e-6;
      return {
        ok,
        detail: `Euler ${show(euler)}; Runge–Kutta ${show(rk4)}; resting points at x = ±${side(28)[0].toFixed(3)}, z = ${side(28)[2]}; they lose stability at rho = ${loss.toFixed(2)}; volume factor per unit time ${shrink.toExponential(2)}`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Volumes shrink at a constant rate',
    claim: ['Take any blob of starting points and let every point follow the equations. Its volume is ', m('V(t) = V(0) · e<sup>−(σ + 1 + β)t</sup>', 'V of t equals V of 0 times e to the minus sigma plus 1 plus beta, times t'), '. Also, for ', m('ρ &gt; 1', 'rho greater than 1'), ' there are exactly three resting points.'],
    hypotheses: [
      [m('σ', 'sigma'), ', ', m('ρ', 'rho'), ' and ', m('β', 'beta'), ' are constants with ', m('σ &gt; 0', 'sigma greater than 0'), ' and ', m('β &gt; 0', 'beta greater than 0'), '.'],
      'The blob has a finite volume, and the solutions that start in it exist up to time t.',
      'Standard theorem used: solutions are unique and depend smoothly on where they start, because the right-hand sides are polynomials.',
    ],
    steps: [
      { title: 'Measure the local spreading', text: ['The divergence adds up how fast each velocity component grows in its own direction. Here ', m('∂(σ(y − x))/∂x = −σ', 'the x derivative of the x velocity is minus sigma'), ', ', m('∂(x(ρ − z) − y)/∂y = −1', 'the y derivative of the y velocity is minus 1'), ' and ', m('∂(xy − βz)/∂z = −β', 'the z derivative of the z velocity is minus beta'), '. The sum is ', m('−(σ + 1 + β)', 'minus the sum sigma plus 1 plus beta'), ', the same at every point.'] },
      { title: 'From spreading to volume', text: ['Let ', m('J(t)', 'J of t'), ' be the factor by which the flow scales a tiny volume (the determinant of its matrix of derivatives), so ', m('J(0) = 1', 'J of 0 equals 1'), '. In a short time h the flow multiplies tiny displacements by ', m('I + hA', 'the identity plus h times A'), ' up to an error that is negligible compared with h, where A is the matrix of derivatives of the velocity. The determinant of that is ', m('1 + h · (trace of A)', '1 plus h times the trace of A'), ' up to an error that is negligible compared with h, and the trace of A is the divergence.'] },
      { title: 'Solve for the factor', text: ['Flowing for a time t and then for a further time h multiplies the two factors, because determinants multiply. So ', m('J(t + h) = J(t) · (1 − (σ + 1 + β)·h)', 'J of t plus h equals J of t times 1 minus sigma plus 1 plus beta, times h'), ' up to an error that is negligible compared with h. Letting h shrink to 0 gives ', m('dJ/dt = −(σ + 1 + β) · J', 'the rate of change of J equals minus sigma plus 1 plus beta, times J'), '. With ', m('J(0) = 1', 'J of 0 equals 1'), ' the solution is ', m('J(t) = e<sup>−(σ + 1 + β)t</sup>', 'J of t equals e to the minus sigma plus 1 plus beta, times t'), '. It does not depend on the starting point.'] },
      { title: 'Add up the blob', text: ['Different starts never merge, so the volume at time t is the sum (integral) of ', m('J(t)', 'J of t'), ' over the starting blob. Since the factor is the same everywhere, it comes out in front and gives ', m('V(t) = V(0) · J(t)', 'V of t equals V of 0 times J of t'), '.'] },
      { title: 'Find the resting points', text: ['Set all three velocities to 0. The first gives ', m('y = x', 'y equals x'), '. The second becomes ', m('x · (ρ − 1 − z) = 0', 'x times rho minus 1 minus z equals 0'), ' and the third ', m('x² = β·z', 'x squared equals beta times z'), '. If ', m('x = 0', 'x equals 0'), ' then all three coordinates are 0. Otherwise ', m('z = ρ − 1', 'z equals rho minus 1'), ' and ', m('x = y = ±√(β(ρ − 1))', 'x equals y equals plus or minus the square root of beta times rho minus 1'), ', two real points because ', m('ρ &gt; 1', 'rho is greater than 1'), '.'] },
    ],
    conclusion: ['With the classic values the rate is ', m('13.667', '13.667'), ', so in one unit of time every blob shrinks to about ', m('1.16 × 10<sup>−6</sup>', '1.16 times 10 to the minus 6'), ' of its volume. Any bounded region that the flow carries exactly onto itself must therefore have volume 0. The side points are at ', m('x = y ≈ ±8.485, z = 27', 'x equals y, about plus or minus 8.485, with z equal to 27'), ', near the centres of the two wings.'],
  },

  proved: [
    ['Proved above: the constant rate of shrinking, and the three resting points for ', m('ρ &gt; 1', 'rho greater than 1'), '. Shrinking volume alone does not prove chaos: a system that comes to rest also shrinks volumes.'],
    ['Cited, not proved here (Tucker, 2002): at ', m('σ = 10, ρ = 28, β = 8/3', 'sigma equals 10, rho equals 28, beta equals 8 thirds'), ' the equations really do have a strange attractor. The proof used computer arithmetic with guaranteed error bounds.'],
    ['Cited, not proved here (Lorenz, 1963): with ', m('σ = 10', 'sigma equals 10'), ' and ', m('β = 8/3', 'beta equals 8 thirds'), ' the two side points become unstable at ', m('ρ = σ(σ + β + 3)/(σ − β − 1) ≈ 24.74', 'rho equals sigma times sigma plus beta plus 3, over sigma minus beta minus 1, about 24.74'), '.'],
  ],
  simulated: [
    'The curve is computed in small time steps with a fourth-order Runge–Kutta rule and rounded arithmetic. Each step is very accurate, but at the classic settings small errors grow quickly, so after a while the curve is not the true path from the same start. Its overall shape is much more reliable than its position at a given moment.',
    'Sensitive dependence on the start is shown here as numerical evidence, not proved: two runs that begin almost together soon travel separately.',
    'For slider settings other than the classic ones, whether the motion is chaotic is judged from the picture. Tucker’s theorem does not cover every setting.',
  ],

  prerequisites: [
    'A rate of change as a velocity: how fast a quantity is growing now.',
    'Coordinates in three dimensions.',
    'For the proof: derivatives, the exponential function and the determinant as a volume factor.',
  ],

  related: [
    { lab: 'clifford', why: 'A strange-looking attractor in the plane, made by hops instead of a flowing path.' },
    { lab: 'kuramoto', why: 'Another set of differential equations, in which the parts are drawn together instead of being driven apart.' },
    { lab: 'mandelbrot', why: 'Another exact rule whose outcome can hinge on a tiny change, there in the constant.' },
  ],

  application: {
    kind: 'documented',
    text: 'Lorenz obtained the equations by cutting a model of a fluid layer heated from below down to three quantities. They describe convection reasonably only when the heating is close to the value at which rolling begins. At ρ = 28 they no longer describe a real fluid layer accurately, and they were never a weather forecast. Their importance is as a clear example of a rule without chance whose future is hard to predict.',
    source: 1,
  },

  sources: [
    { authors: 'E. N. Lorenz', year: 1963, title: 'Deterministic nonperiodic flow', where: 'Journal of the Atmospheric Sciences 20, 130–141' },
    { authors: 'W. Tucker', year: 2002, title: 'A rigorous ODE solver and Smale’s 14th problem', where: 'Foundations of Computational Mathematics 2, 53–117', url: 'https://doi.org/10.1007/s002080010018' },
    { authors: 'S. H. Strogatz', year: 1994, title: 'Nonlinear Dynamics and Chaos (chapter 9, Lorenz equations)', where: 'Addison-Wesley' },
    { authors: 'C. Sparrow', year: 1982, title: 'The Lorenz Equations: Bifurcations, Chaos, and Strange Attractors', where: 'Springer' },
  ],
};
