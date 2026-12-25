// Explorer content for the Kuramoto lab. The shape is described in core/explore.js and
// checked by tests/explore.test.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const TAU = Math.PI * 2;

/** R for a list of phases, written out the long way so the worked example checks itself. */
function coherence(phases) {
  let c = 0;
  let s = 0;
  for (const t of phases) { c += Math.cos(t); s += Math.sin(t); }
  return Math.hypot(c / phases.length, s / phases.length);
}

export const kuramotoExplore = {
  lab: 'kuramoto',
  title: 'Kuramoto fireflies',
  question: 'How strong must the pull between the lights be before a crowd of different clocks keeps one beat?',

  challenge: {
    goal: ['Find the coupling at which order first appears, then compare it with the prediction ', m('K<sub>c</sub> = σ·√(8/π)', 'K c equals sigma times the square root of 8 over pi'), '.'],
    steps: [
      { do: 'The coupling, the pull between the lights, is now 0. Every light keeps its own speed and the amber arrow stays short.', set: { coupling: 0, count: 120, spread: 1 } },
      { do: ['The coupling is now 1. That is below the predicted threshold of about 1.60, and ', m('R', 'R'), ', the length of the amber arrow, still only flickers.'], set: { coupling: 1 } },
      { do: ['The coupling is now 2, just past the threshold. Wait ten seconds and watch ', m('R', 'R'), ' lift off the floor in the plot.'], set: { coupling: 2 } },
      { do: 'The coupling is now 4, well past the threshold. Most lights now travel as one group.', set: { coupling: 4 } },
    ],
    success: ['You should see ', m('R', 'R'), ' stay small up to roughly K = 1.6 and grow steadily beyond it. With 120 lights the change is blurred, not sharp: the formula is exact only for infinitely many.'],
  },

  intuition: [
    ['Give every light an arrow of length 1 from the centre of the ring, pointing at the light. Lay all the arrows tip to tail and divide by how many there are: the result is the amber arrow in the picture. Its length is the coherence ', m('R', 'R'), '.'],
    'When the lights are scattered the arrows cancel and the amber arrow is short. When they bunch together the arrows add up and it reaches almost to the ring.',
  ],

  equations: [
    {
      math: m('dθ<sub>i</sub>/dt = ω<sub>i</sub> + (K/N) · Σ<sub>j</sub> sin(θ<sub>j</sub> − θ<sub>i</sub>)',
        'the rate of change of theta i equals omega i, plus K over N times the sum over j of sine of theta j minus theta i'),
      caption: 'How each light moves: its own speed, plus a pull towards every other light.',
    },
    {
      math: m('R · e<sup>iψ</sup> = (1/N) · Σ<sub>j</sub> e<sup>iθ<sub>j</sub></sup>',
        'R times e to the i psi equals one over N times the sum over j of e to the i theta j'),
      caption: 'The amber arrow: the average of all the unit arrows. R is its length and ψ its direction.',
    },
  ],

  variables: [
    { symbol: m('θ<sub>i</sub>', 'theta i'), meaning: 'The phase of light i: its angle around the ring, in radians.' },
    { symbol: m('ω<sub>i</sub>', 'omega i'), meaning: 'The natural speed of light i, in radians per second. The seed draws these from a bell curve.' },
    { symbol: m('K', 'K'), meaning: 'Coupling: how hard each light is pulled towards the others.', control: 'coupling' },
    { symbol: m('N', 'N'), meaning: 'How many lights there are.', control: 'count' },
    { symbol: m('σ', 'sigma'), meaning: 'The width of the bell curve of natural speeds. Zero makes every light identical.', control: 'spread' },
    { symbol: m('R', 'R'), meaning: 'Coherence, from 0 (the arrows cancel) to 1 (all lights at the same place).' },
    { symbol: m('ψ', 'psi'), meaning: 'The mean phase: where the amber arrow points.' },
  ],

  example: {
    title: 'Coherence of three lights, by hand',
    steps: [
      ['Put three lights at 0°, 90° and 180°. Their arrows are ', m('(1, 0)', 'one, zero'), ', ', m('(0, 1)', 'zero, one'), ' and ', m('(−1, 0)', 'minus one, zero'), '.'],
      ['Add them: the first and third cancel, leaving ', m('(0, 1)', 'zero, one'), '. Divide by 3 to get the average arrow ', m('(0, 1/3)', 'zero, one third'), '.'],
      ['Its length is ', m('R = 1/3 ≈ 0.333', 'R equals one third, about 0.333'), ', pointing at 90°.'],
      ['Now move all three to 90°. The sum is ', m('(0, 3)', 'zero, three'), ', the average is ', m('(0, 1)', 'zero, one'), ' and ', m('R = 1', 'R equals 1'), '.'],
    ],
    result: ['Spread out: ', m('R = 1/3', 'R equals one third'), '. Aligned: ', m('R = 1', 'R equals 1'), '. Three lights spaced evenly at 0°, 120° and 240° give ', m('R = 0', 'R equals 0'), '.'],
    check() {
      const a = coherence([0, Math.PI / 2, Math.PI]);
      const b = coherence([Math.PI / 2, Math.PI / 2, Math.PI / 2]);
      const c = coherence([0, TAU / 3, (2 * TAU) / 3]);
      // evenly spaced lights cancel for every count from 2 up, and the threshold quoted in the challenge
      let even = 0;
      for (let n = 2; n <= 12; n++) even = Math.max(even, coherence(Array.from({ length: n }, (_, j) => (j * TAU) / n)));
      const ok = Math.abs(a - 1 / 3) < 1e-12 && Math.abs(b - 1) < 1e-12 && c < 1e-12 && even < 1e-12
        && Math.abs(a - 0.333) < 5e-4 && Math.abs(Math.sqrt(8 / Math.PI) - 1.6) < 0.005;
      return { ok, detail: `R = ${a.toFixed(6)}, ${b.toFixed(6)} and ${c.toFixed(6)}` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'Why aligned phases give R = 1',
    claim: [m('0 ≤ R ≤ 1', 'R lies between 0 and 1'), ' always, and ', m('R = 1', 'R equals 1'), ' exactly when every light has the same phase.'],
    hypotheses: [
      ['There is at least one light, and each phase ', m('θ<sub>j</sub>', 'theta j'), ' is a real number.'],
    ],
    steps: [
      { title: 'Each arrow has length 1', text: [m('e<sup>iθ</sup> = cos θ + i·sin θ', 'e to the i theta equals cosine theta plus i sine theta'), ' has length ', m('√(cos²θ + sin²θ) = 1', 'the square root of cosine squared theta plus sine squared theta, which is 1'), '.'] },
      { title: 'A sum cannot outreach its parts', text: ['Laying arrows tip to tail can never reach further than their total length (the triangle inequality). So the sum of N unit arrows is at most N long, and after dividing by N, ', m('R ≤ 1', 'R is at most 1'), '. A length is never negative, so ', m('R ≥ 0', 'R is at least 0'), '.'] },
      { title: 'Aligned means equal to 1', text: ['If every phase equals the same ', m('θ', 'theta'), ', the average of N copies of ', m('e<sup>iθ</sup>', 'e to the i theta'), ' is ', m('e<sup>iθ</sup>', 'e to the i theta'), ' itself, which has length 1.'] },
      { title: 'Equal to 1 means aligned', text: ['The triangle inequality is an equality only when no length is wasted on turning a corner, which means every arrow points the same way. Two unit arrows that point the same way are the same arrow, so all the phases agree (up to whole turns).'] },
    ],
    conclusion: ['So the amber arrow touches the ring only when the lights sit on top of each other. Anything less than perfect agreement gives ', m('R &lt; 1', 'R less than 1'), '.'],
  },

  proved: [
    ['The bounds ', m('0 ≤ R ≤ 1', 'R between 0 and 1'), ', and the fact that R is 1 exactly when the lights are aligned, are proved above for any number of lights.'],
    ['Two or more lights spaced evenly around the ring give ', m('R = 0', 'R equals 0'), '. Turning the whole ring by one spacing puts every light where its neighbour was, so the sum of the arrows is unchanged by a turn that is less than a full one. The only arrow that such a turn leaves unchanged is the one of length 0.'],
    ['The identity that turns the pull into ', m('K·R·sin(ψ − θ<sub>i</sub>)', 'K times R times sine of psi minus theta i'), ' is exact algebra. The lab uses it to step the lights.'],
  ],
  simulated: [
    ['The threshold ', m('K<sub>c</sub> = σ·√(8/π)', 'K c equals sigma times the square root of 8 over pi'), ' is derived for infinitely many lights with bell-curve speeds. For the 2 to 300 lights here it is a guide, and what you see near it is a finite-crowd blur.'],
    'The run itself is a numerical approximation: time advances in steps of 1/120 second using Heun’s method (a second-order rule), so the curves are close to the true solution, not equal to it.',
  ],

  prerequisites: [
    'Angles in radians, and sine and cosine as the two coordinates of a point on a circle.',
    'Adding arrows (vectors) tip to tail.',
    'Helpful, not needed: complex numbers as points in the plane.',
  ],

  related: [
    { lab: 'lorenz', why: 'Another system of differential equations stepped the same way, where nearby starts drift apart instead of pulling together.' },
    { lab: 'harmonograph', why: 'Sums of rotating arrows again, this time drawn as curves.' },
    { lab: 'hopf', why: 'Phases on circles, arranged so that every circle links every other.' },
  ],

  application: {
    kind: 'documented',
    text: 'The model was proposed for crowds of biological oscillators such as flashing fireflies and pacemaker cells, and the equations for arrays of Josephson junctions (superconducting circuit elements) can be reduced to it when the coupling is weak. For living systems it is a simplified description: real fireflies are not sine-coupled phase points.',
    source: 3,
  },

  sources: [
    { authors: 'Y. Kuramoto', year: 1984, title: 'Chemical Oscillations, Waves, and Turbulence', where: 'Springer' },
    { authors: 'S. H. Strogatz', year: 2000, title: 'From Kuramoto to Crawford: exploring the onset of synchronization in populations of coupled oscillators', where: 'Physica D 143, 1–20' },
    { authors: 'J. A. Acebrón, L. L. Bonilla, C. J. Pérez Vicente, F. Ritort, R. Spigler', year: 2005, title: 'The Kuramoto model: a simple paradigm for synchronization phenomena', where: 'Reviews of Modern Physics 77, 137–185' },
  ],
};
