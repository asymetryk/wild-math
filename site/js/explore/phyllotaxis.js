// Explorer content for the phyllotaxis lab (Vogel's model of a seed head). The shape is
// described in core/explore.js. Control ids must match the lab's params.

import { m } from '../core/explore.js';

const PHI = (1 + Math.sqrt(5)) / 2;

/** How many different directions the seeds 1..count use. Whole thousandths of a degree keep it exact. */
function spokes(angleDegrees, count) {
  const step = Math.round(angleDegrees * 1000);
  const seen = new Set();
  for (let n = 1; n <= count; n++) seen.add((n * step) % 360000);
  return seen.size;
}

export const phyllotaxisExplore = {
  lab: 'phyllotaxis',
  title: 'Phyllotaxis',
  question: 'Place seeds one at a time, turning by the same angle before each one. Which angle leaves no wasted gaps?',

  challenge: {
    goal: ['Count the spokes at a few easy angles, then find an angle near ', m('137.5°', '137.5 degrees'), ' where the spokes disappear.'],
    steps: [
      { do: 'The angle is now 90 degrees. The seeds line up on four straight spokes, with wide empty wedges between them. Before you go on, predict how many spokes one third of a turn will give.', set: { angle: 90, count: 600 } },
      { do: ['The angle is now 120 degrees, which is one third of a turn. Count the spokes. Is it the number you expected?'], set: { angle: 120 } },
      { do: ['The angle is now 136 degrees. The middle looks like a spiral, but towards the rim the seeds settle onto 45 spokes, because ', m('136/360 = 17/45', '136 over 360 equals 17 over 45'), '.'], set: { angle: 136 } },
      { do: ['The angle is now the golden angle. The spokes are gone and the seeds fill the disc evenly.'], set: { angle: 137.508 } },
    ],
    success: ['You should count 4 spokes, then 3, then 45 near the rim. At the golden angle you see curved spirals instead. Count the ones near the rim: the counts that stand out are Fibonacci numbers such as 34, 55 and 89.'],
  },

  intuition: [
    'Seed 0 sits at the centre. Each new seed turns by the same angle from the last one and sits a little further out. Nothing else is decided: the whole picture comes from that one angle.',
    'If the angle is a simple fraction of a full turn, the seeds soon come back to a direction they have already used. They queue up behind each other in spokes and leave empty wedges. An angle that avoids simple fractions keeps finding fresh directions.',
    ['The distance from the centre grows like a square root, not in equal steps. Outer rings are longer and hold more seeds, so the head must widen more slowly as it grows to keep the crowding the same.'],
  ],

  equations: [
    {
      math: m('θ<sub>n</sub> = n · α', 'theta n equals n times alpha'),
      caption: 'The direction of seed n: n turns of the same angle.',
    },
    {
      math: m('r<sub>n</sub> = c · √n', 'r n equals c times the square root of n'),
      caption: 'The distance of seed n from the centre.',
    },
    {
      math: m('α<sub>golden</sub> = 360° / φ² = 360° · (1 − 1/φ) ≈ 137.5078°', 'the golden angle equals 360 degrees over phi squared, which is 360 degrees times 1 minus 1 over phi, about 137.5078 degrees'),
      caption: 'The golden angle: the smaller part when a full turn is cut in the golden ratio.',
    },
  ],

  variables: [
    { symbol: m('n', 'n'), meaning: 'The number of a seed, counting 0, 1, 2 and so on from the centre.' },
    { symbol: m('α', 'alpha'), meaning: 'The divergence angle: how far to turn before placing the next seed, in degrees.', control: 'angle' },
    { symbol: m('N', 'N'), meaning: 'How many seeds are drawn.', control: 'count' },
    { symbol: m('c', 'c'), meaning: 'The spacing. It scales the whole picture and does not change the pattern.', control: 'spacing' },
    { symbol: m('θ<sub>n</sub>', 'theta n'), meaning: 'The direction of seed n from the centre. Whole turns make no difference.' },
    { symbol: m('r<sub>n</sub>', 'r n'), meaning: 'The distance of seed n from the centre.' },
    { symbol: m('φ', 'phi'), meaning: ['The golden ratio, ', m('(1 + √5)/2 ≈ 1.6180', '1 plus root 5, over 2, about 1.6180'), '. It satisfies ', m('φ² = φ + 1', 'phi squared equals phi plus 1'), '.'] },
  ],

  example: {
    title: 'A quarter turn, and then the golden angle',
    steps: [
      ['Take ', m('α = 90°', 'alpha equals 90 degrees'), '. Seeds 0, 1, 2, 3 and 4 have angles 0°, 90°, 180°, 270° and 360°.'],
      ['360° is a full turn, so seed 4 points the same way as 0°. From there the four directions repeat for ever: 4 spokes.'],
      ['With ', m('c = 1', 'c equals 1'), ', seeds 1 to 4 sit at distances ', m('1', '1'), ', ', m('√2 ≈ 1.414', 'root 2, about 1.414'), ', ', m('√3 ≈ 1.732', 'root 3, about 1.732'), ' and ', m('2', '2'), '.'],
      ['For the golden angle, ', m('φ² ≈ 2.618034', 'phi squared is about 2.618034'), ', and ', m('360° / 2.618034 ≈ 137.5078°', '360 degrees divided by 2.618034 is about 137.5078 degrees'), '.'],
      ['The rounded value 137.5° is a fraction of a turn after all: ', m('137.5/360 = 55/144', '137.5 over 360 equals 55 over 144'), '. It gives 144 spokes, too many to notice until there are well over a thousand seeds.'],
    ],
    result: ['90° gives exactly 4 spokes. The golden angle is about ', m('137.5078°', '137.5078 degrees'), ', and the nearby 137.5° has 144 spokes hidden in it.'],
    check() {
      const angles = [0, 1, 2, 3, 4].map((n) => n * 90);
      const radii = [1, 2, 3, 4].map(Math.sqrt);
      const golden = 360 / PHI ** 2;
      const other = 360 * (1 - 1 / PHI);
      const counts = [90, 120, 136, 137.5].map((a) => spokes(a, 2000));
      const ok = angles.join() === '0,90,180,270,360' && angles[4] % 360 === 0
        && [1, 1.414, 1.732, 2].every((r, i) => Math.abs(radii[i] - r) < 0.0005)
        && Math.abs(PHI ** 2 - 2.618034) < 5e-7
        && Math.abs(golden - 137.5078) < 5e-5 && Math.abs(golden - other) < 1e-10
        && counts.join() === '4,3,45,144'
        && 136 * 45 === 360 * 17 && 137.5 * 144 === 360 * 55;
      return { ok, detail: `golden angle ${golden.toFixed(6)}°; spokes at 90°, 120°, 136° and 137.5°: ${counts.join(', ')}` };
    },
  },

  proof: {
    kind: 'proof',
    title: 'A fraction of a turn gives exactly that many spokes',
    claim: ['If ', m('α', 'alpha'), ' is the fraction ', m('p/q', 'p over q'), ' of a full turn, in lowest terms, the seeds lie on exactly ', m('q', 'q'), ' straight spokes.'],
    hypotheses: [
      [m('p', 'p'), ' and ', m('q', 'q'), ' are whole numbers with no common factor, and ', m('q ≥ 1', 'q is at least 1'), '.'],
      ['There are at least ', m('q', 'q'), ' seeds after seed 0. Seed 0 sits at the centre and has no direction of its own.'],
      'A spoke means a straight ray from the centre outward, so two opposite spokes count as two.',
    ],
    steps: [
      { title: 'Only the remainder matters', text: ['Seed n has turned through ', m('n·p/q', 'n p over q'), ' full turns. Whole turns change nothing, so its direction depends only on the remainder when ', m('n·p', 'n times p'), ' is divided by ', m('q', 'q'), '. There are only q possible remainders, so there are at most q directions.'] },
      { title: 'Seeds with the same remainder are in line', text: ['Two seeds with the same remainder point in exactly the same direction and differ only in distance. So each remainder in use gives one straight spoke, and different remainders give different spokes.'] },
      { title: 'Every remainder is used', text: ['Suppose two of the seeds 1 to q, numbers n and k, have the same remainder. Then q divides ', m('(n − k)·p', 'n minus k, times p'), '. Since p and q share no factor, q divides ', m('n − k', 'n minus k'), '. But n and k are less than q apart, so they are the same seed. The seeds 1 to q therefore have q different remainders, which is all of them.'] },
      { title: 'The other case: no fraction, no spokes', text: ['If two different seeds n and k do share a direction, then ', m('(n − k)·α', 'n minus k, times alpha'), ' is a whole number of turns, so α is a fraction of a turn. Turned around: if α is not a fraction of a turn, no two seeds ever share a direction.'] },
    ],
    conclusion: ['Simple fractions give few spokes and large gaps. The golden angle is an irrational part of a turn, because ', m('√5', 'root 5'), ' is irrational, so in exact arithmetic it never makes a straight spoke. This does not yet say that its packing is the best.'],
  },

  proved: [
    ['The spoke count for a rational angle, and the absence of repeated directions for an irrational one, are proved above.'],
    ['The square root gives every seed the same area. The disc of radius ', m('c·√n', 'c root n'), ' has area ', m('π·c²·n', 'pi c squared n'), ', so the ring between seed n and seed ', m('n + 1', 'n plus 1'), ' always has area ', m('π·c²', 'pi c squared'), '. This is true for every angle. It concerns the rings, not how evenly seeds sit within them.'],
  ],
  simulated: [
    'That the golden angle gives the most even packing is not proved here. Vogel chose it in his model of the sunflower head, and Ridley analysed a measure of packing efficiency for the same model that peaks at the golden angle. The picture is a demonstration, not evidence for every number of seeds.',
    'The computer stores the golden angle as a rounded decimal, which is itself a fraction of a turn. Its spokes are far too many to see at the seed counts used here.',
    'The spiral arms are found by your eye, which joins each seed to its nearest neighbours. They are not drawn by the model.',
  ],

  prerequisites: [
    'Angles in degrees, and the idea that a full turn of 360° changes nothing.',
    'Fractions in lowest terms and remainders after division.',
    'The area of a circle.',
  ],

  related: [
    { lab: 'recurrences', why: 'The Fibonacci numbers you count in the spirals come from there, and so does the golden ratio.' },
    { lab: 'harmonograph', why: 'Whole-number ratios again decide whether a pattern repeats.' },
    { lab: 'gray-scott', why: 'Another model of natural pattern, built from chemistry instead of placement.' },
  ],

  application: {
    kind: 'documented',
    text: 'Vogel’s formula is used in computer graphics to model flower heads such as sunflowers and daisies. Real plants vary: a large count of sunflower heads by volunteers found that most spiral counts were Fibonacci numbers, but not all. The formula describes where seeds sit, not how a plant grows them. Douady and Couder showed in a laboratory experiment how such spirals can arise from elements that repel each other as they appear.',
    source: 4,
  },

  sources: [
    { authors: 'H. Vogel', year: 1979, title: 'A better way to construct the sunflower head', where: 'Mathematical Biosciences 44, 179–189' },
    { authors: 'J. N. Ridley', year: 1982, title: 'Packing efficiency in sunflower heads', where: 'Mathematical Biosciences 58, 129–139' },
    { authors: 'S. Douady, Y. Couder', year: 1992, title: 'Phyllotaxis as a physical self-organized growth process', where: 'Physical Review Letters 68, 2098–2101' },
    { authors: 'P. Prusinkiewicz, A. Lindenmayer', year: 1990, title: 'The Algorithmic Beauty of Plants (chapter 4, Phyllotaxis)', where: 'Springer' },
    { authors: 'J. Swinton, E. Ochu, MSI Turing’s Sunflower Consortium', year: 2016, title: 'Novel Fibonacci and non-Fibonacci structure in the sunflower: results of a citizen science experiment', where: 'Royal Society Open Science 3, 160091', url: 'https://doi.org/10.1098/rsos.160091' },
  ],
};
