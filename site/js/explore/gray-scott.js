// Explorer content for the Gray–Scott lab. The shape is described in core/explore.js.
// Control ids must match the lab's params.

import { m } from '../core/explore.js';

/** The two reaction rates in one cell, leaving out diffusion. */
function rates(u, v, F, k) {
  const reaction = u * v * v;
  return { reaction, du: -reaction + F * (1 - u), dv: reaction - (F + k) * v };
}

/** The five-point Laplacian of a checkerboard of +1 and −1, measured on a small wrapped grid. */
function checkerboardFactor(size = 4) {
  const at = (x, y) => ((((x + size) % size) + ((y + size) % size)) % 2 === 0 ? 1 : -1);
  const lap = at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1) - 4 * at(0, 0);
  return lap / at(0, 0);
}

const near = (value, quoted, tolerance = 1e-12) => Math.abs(value - quoted) < tolerance;

export const grayScottExplore = {
  lab: 'gray-scott',
  title: 'Gray–Scott patterns',
  question: 'Two chemicals spread, react and drain away. How can that alone draw spots, stripes and coral?',

  challenge: {
    goal: ['Visit three different patterns by changing the feed ', m('F', 'F'), ' and the kill rate ', m('k', 'k'), ', then find a setting where everything dies.'],
    steps: [
      { do: ['The feed is 0.0367 and the kill rate is 0.0649. The grid starts with a scatter of dabs of the second chemical. Watch a spot stretch, pinch and split in two, a little like a dividing cell.'], set: { feed: 0.0367, kill: 0.0649, diffusionU: 0.16, diffusionV: 0.08, start: 'scatter' } },
      { do: ['The feed is now 0.029 and the kill rate 0.057, and the grid has started again from four dabs. Give it time: lines grow and join into a maze.'], set: { feed: 0.029, kill: 0.057, start: 'few' } },
      { do: ['The feed is now 0.0545 and the kill rate 0.062, and the grid has started again from one dab in the middle. Growth spreads outward in branching, coral-like fingers.'], set: { feed: 0.0545, kill: 0.062, start: 'centre' } },
      { do: ['The picture stays, but the feed is back to 0.0367 and the kill rate is up to 0.075. The second chemical drains faster than it can be made, and the picture fades to blank.'], set: { feed: 0.0367, kill: 0.075 } },
    ],
    success: 'Small changes in two numbers give quite different patterns. Give each setting time: patterns can take thousands of steps to fill the grid. A sudden change of feed or kill rate can also wipe out a pattern that has already grown, which is why the second and third steps start again from fresh dabs. If the screen is blank, add some of the second chemical with your finger, because a blank grid stays blank.',
  },

  intuition: [
    ['Think of ', m('U', 'U'), ' as food, dripping in everywhere, and ', m('V', 'V'), ' as something that eats it. Two parts of V meeting one part of U turn it into more V. So V makes more of itself, but only where there is already enough V and enough food.'],
    'Food spreads faster than V does. A patch of V eats the food around it, so growth slows in the crowded middle and carries on at the edges, where fresh food arrives. That is why patches stretch, split or grow fingers instead of filling the screen.',
    'The colours show how much of the chemicals each cell holds. Nothing in the rules mentions spots or stripes.',
  ],

  equations: [
    {
      math: m('∂u/∂t = D<sub>u</sub>·∇²u − u·v² + F·(1 − u)', 'the rate of change of u equals D u times the Laplacian of u, minus u v squared, plus F times 1 minus u'),
      caption: 'Food spreads out, is eaten in the reaction, and is topped up towards 1 by the feed.',
    },
    {
      math: m('∂v/∂t = D<sub>v</sub>·∇²v + u·v² − (F + k)·v', 'the rate of change of v equals D v times the Laplacian of v, plus u v squared, minus F plus k, times v'),
      caption: 'The second chemical spreads out, is made by the reaction, and is drained away.',
    },
    {
      math: m('∇²u ≈ u<sub>left</sub> + u<sub>right</sub> + u<sub>up</sub> + u<sub>down</sub> − 4·u', 'the Laplacian of u is approximately the sum of u in the four neighbouring cells minus 4 times u'),
      caption: 'How the lab measures spreading on a grid with cells of width 1. A cell on one edge has the cell on the opposite edge as its neighbour.',
    },
  ],

  variables: [
    { symbol: m('u', 'u'), meaning: 'The amount of the first chemical, the food, in a cell.' },
    { symbol: m('v', 'v'), meaning: 'The amount of the second chemical, the one that makes more of itself.' },
    { symbol: m('F', 'F'), meaning: 'The feed rate: how fast fresh food flows in. The same flow washes both chemicals out.', control: 'feed' },
    { symbol: m('k', 'k'), meaning: 'The kill rate: how fast the second chemical is removed, on top of the wash-out.', control: 'kill' },
    { symbol: m('D<sub>u</sub>', 'D u'), meaning: 'How fast the food spreads between cells.', control: 'diffusionU' },
    { symbol: m('D<sub>v</sub>', 'D v'), meaning: 'How fast the second chemical spreads between cells.', control: 'diffusionV' },
    { symbol: m('∇²', 'the Laplacian'), meaning: 'The Laplacian: how far the neighbours of a cell are, in total, above or below it.' },
    { symbol: m('Δt', 'delta t'), meaning: 'The time step. The lab keeps it fixed at 1.' },
  ],

  example: {
    title: 'The blank state, and one step for one cell',
    steps: [
      ['Blank grid: ', m('u = 1', 'u equals 1'), ' and ', m('v = 0', 'v equals 0'), ' everywhere. All neighbours are equal, so nothing spreads. The reaction ', m('u·v²', 'u v squared'), ' is 0, the feed ', m('F·(1 − u)', 'F times 1 minus u'), ' is 0 and the drain ', m('(F + k)·v', 'F plus k, times v'), ' is 0. Both rates are 0, so the blank state never changes.'],
      ['Now one cell with ', m('u = 0.5', 'u equals 0.5'), ' and ', m('v = 0.25', 'v equals 0.25'), ', where the neighbours are the same, so nothing spreads. Take ', m('F = 0.04', 'F equals 0.04'), ', ', m('k = 0.06', 'k equals 0.06'), ' and ', m('Δt = 1', 'delta t equals 1'), '. The reaction is ', m('0.5 · 0.0625 = 0.03125', '0.5 times 0.0625, which is 0.03125'), '.'],
      ['Food: the feed adds ', m('0.04 · 0.5 = 0.02', '0.04 times 0.5, which is 0.02'), ', so the rate is ', m('−0.03125 + 0.02 = −0.01125', 'minus 0.03125 plus 0.02, which is minus 0.01125'), '. After one step ', m('u = 0.48875', 'u equals 0.48875'), '.'],
      ['Second chemical: the drain takes ', m('0.10 · 0.25 = 0.025', '0.10 times 0.25, which is 0.025'), ', so the rate is ', m('0.03125 − 0.025 = 0.00625', '0.03125 minus 0.025, which is 0.00625'), '. After one step ', m('v = 0.25625', 'v equals 0.25625'), '.'],
      ['Why v grew: its rate is ', m('v·(u·v − (F + k))', 'v times, u v minus F plus k'), ', and here ', m('u·v = 0.125', 'u v equals 0.125'), ' is more than ', m('F + k = 0.10', 'F plus k, which is 0.10'), '.'],
    ],
    result: ['The blank state stays put. The test cell moves from ', m('(0.5, 0.25)', '0.5, 0.25'), ' to ', m('(0.48875, 0.25625)', '0.48875, 0.25625'), ': food falls and the second chemical rises.'],
    check() {
      const blank = rates(1, 0, 0.04, 0.06);
      const cell = rates(0.5, 0.25, 0.04, 0.06);
      const u = 0.5 + cell.du;
      const v = 0.25 + cell.dv;
      const factor = checkerboardFactor();
      const limits = [0.16, 0.2, 0.08, 0.1].map((D) => 2 / (-factor * D));
      const ok = blank.du === 0 && blank.dv === 0
        && near(cell.reaction, 0.03125) && near(0.04 * 0.5, 0.02) && near(cell.du, -0.01125)
        && near((0.04 + 0.06) * 0.25, 0.025) && near(cell.dv, 0.00625)
        && near(u, 0.48875) && near(v, 0.25625)
        && near(cell.dv, 0.25 * (0.5 * 0.25 - 0.1)) && 0.5 * 0.25 === 0.125
        && factor === -8 && [1.5625, 1.25, 3.125, 2.5].every((q, i) => near(limits[i], q))
        && near(1 + factor * 0.16, -0.28);
      return { ok, detail: `blank rates ${blank.du} and ${blank.dv}; cell after one step u = ${u.toFixed(5)}, v = ${v.toFixed(5)}; time step limits ${limits.map((x) => x.toFixed(4)).join(', ')}` };
    },
  },

  proof: {
    kind: 'derivation',
    title: 'How large a time step the grid can stand',
    claim: ['For spreading alone, the lab’s step-by-step rule keeps every pattern from growing exactly when ', m('Δt ≤ 1 / (4·D)', 'delta t is at most 1 over 4 D'), '. The usual settings with ', m('Δt = 1', 'delta t equals 1'), ' are inside that limit.'],
    hypotheses: [
      ['Diffusion only. The reaction, feed and kill terms are left out.'],
      ['A square grid with cells of width 1, the five-point Laplacian, and edges that wrap around, so there is no boundary.'],
      ['Explicit Euler steps of fixed size ', m('Δt', 'delta t'), ', with a constant ', m('D', 'D'), ' above 0. For the limit to be exact, the grid has an even number of cells each way, so that a checkerboard fits.'],
    ],
    steps: [
      { title: 'One step', text: ['Each cell becomes ', m('u + D·Δt·∇²u', 'u plus D times delta t times the Laplacian of u'), ', where ', m('∇²u', 'the Laplacian of u'), ' is the sum of the four neighbours minus ', m('4u', '4 u'), '.'] },
      { title: 'Split the picture into waves', text: ['On a wrapped grid, any picture is a sum of waves (this is the discrete Fourier transform). Take a wave that advances by angle α per cell across and β per cell down. The Laplacian multiplies it by ', m('−4 + 2·cos α + 2·cos β', 'minus 4 plus 2 cosine alpha plus 2 cosine beta'), '. Cosines lie between −1 and 1, so this number lies between −8 and 0.'] },
      { title: 'The most extreme wave is the checkerboard', text: ['On a checkerboard of +1 and −1 every neighbour is the opposite of the cell itself. A +1 cell gives ', m('−4 − 4 = −8', 'minus 4 minus 4, which is minus 8'), ', the lowest value possible.'] },
      { title: 'What one step does to a wave', text: ['One step multiplies a wave by ', m('G = 1 − s·D·Δt', 'G equals 1 minus s times D times delta t'), ', where s lies between 0 and 8. The wave does not grow when G lies between −1 and 1. G is never above 1, so the only danger is falling below −1, and the checkerboard with ', m('s = 8', 's equals 8'), ' gets there first.'] },
      { title: 'The limit', text: ['We need ', m('1 − 8·D·Δt ≥ −1', '1 minus 8 D delta t is at least minus 1'), ', which rearranges to ', m('Δt ≤ 1/(4·D)', 'delta t is at most 1 over 4 D'), '. Beyond it, the smallest checkerboard ripple flips sign and grows at every step until the numbers blow up.'] },
      { title: 'The lab’s numbers', text: ['For ', m('D<sub>u</sub> = 0.16', 'D u equals 0.16'), ' the limit is ', m('1.5625', '1.5625'), ', and for ', m('0.2', '0.2'), ' it is ', m('1.25', '1.25'), '. For ', m('D<sub>v</sub> = 0.08', 'D v equals 0.08'), ' it is ', m('3.125', '3.125'), ', and for ', m('0.1', '0.1'), ' it is ', m('2.5', '2.5'), '. A step of 1 is below all four. At ', m('D = 0.16', 'D equals 0.16'), ' the checkerboard is multiplied by ', m('−0.28', 'minus 0.28'), ' each step, so it dies out quickly.'] },
    ],
    conclusion: ['With a time step of 1, neither diffusion rate may go above ', m('0.25', '0.25'), '. This covers the spreading part only. The reaction terms change the numbers a little, so for the full equations it is a well-founded guide, not a guarantee.'],
  },

  proved: [
    ['The blank state ', m('u = 1, v = 0', 'u equals 1, v equals 0'), ' is steady for every feed, kill and diffusion setting. The worked example shows why.'],
    'The time step limit is derived above for diffusion alone on the wrapped grid.',
    ['Without spreading, v grows in a cell only while ', m('u·v', 'u v'), ' is more than ', m('F + k', 'F plus k'), '. This is exact algebra, and it is why a faint trace of V dies out while a strong dab can take hold.'],
  ],
  simulated: [
    ['Every pattern you see (spots, splitting spots, stripes, mazes) is a numerical result on a finite grid with a fixed time step. None of them is proved here.'],
    ['Which pattern appears at which ', m('F', 'F'), ' and ', m('k', 'k'), ' is known from simulation. Pearson mapped it in 1993. The borders between patterns are not sharp, and they can shift with the grid, the diffusion rates and the starting dab.'],
    'The edges of the grid wrap around: what leaves on the right returns on the left. A real dish has walls, so patterns near its rim would differ.',
  ],

  prerequisites: [
    'A rate of change: how much something gains or loses per unit of time.',
    'Cosine, and the idea that a picture can be split into waves (for the derivation only).',
    'Helpful, not needed: having seen a differential equation before.',
  ],

  related: [
    { lab: 'automata', why: 'A grid where every cell follows a local rule, with whole-number states instead of smooth amounts.' },
    { lab: 'lorenz', why: 'Differential equations again, advanced in small time steps, without any space to spread through.' },
    { lab: 'phyllotaxis', why: 'A different route to patterns that look alive.' },
  ],

  application: {
    kind: 'documented',
    text: 'Gray and Scott studied this reaction as a model of a chemical that speeds up its own production in a stirred tank, where the mixing removes the spreading terms. Pearson added diffusion, for an unstirred layer. Experiments with a related reaction in a gel have shown similar labyrinth patterns. The likeness to animal coats and corals is an analogy only: this lab is not evidence that they form this way.',
    source: 1,
  },

  sources: [
    { authors: 'P. Gray, S. K. Scott', year: 1984, title: 'Autocatalytic reactions in the isothermal, continuous stirred tank reactor: oscillations and instabilities in the system A + 2B → 3B; B → C', where: 'Chemical Engineering Science 39, 1087–1097' },
    { authors: 'J. E. Pearson', year: 1993, title: 'Complex patterns in a simple system', where: 'Science 261, 189–192', url: 'https://arxiv.org/abs/patt-sol/9304003' },
    { authors: 'A. M. Turing', year: 1952, title: 'The chemical basis of morphogenesis', where: 'Philosophical Transactions of the Royal Society of London B 237, 37–72' },
    { authors: 'K. J. Lee, W. D. McCormick, Q. Ouyang, H. L. Swinney', year: 1993, title: 'Pattern formation by interacting chemical fronts', where: 'Science 261, 192–194' },
  ],
};
