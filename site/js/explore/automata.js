// Explorer content for the cellular automata lab (Rule 30, Rule 110 and the Game of Life).
// Holds the finite case check that the blinker has period 2. Control ids must match the
// lab's params.

import { m } from '../core/explore.js';

/** The truth table of an elementary rule, for neighbourhoods 111, 110, ... 001, 000. */
const ruleBits = (number) => number.toString(2).padStart(8, '0');

/** The first rows grown from one live cell, each two cells wider than the last. */
function rowsFromOneCell(number, count) {
  const rows = ['1'];
  while (rows.length < count) {
    const padded = `00${rows[rows.length - 1]}00`;
    let next = '';
    for (let i = 1; i < padded.length - 1; i++) {
      next += (number >> parseInt(padded.slice(i - 1, i + 2), 2)) & 1;
    }
    rows.push(next);
  }
  return rows;
}

const key = (x, y) => `${x},${y}`;

/** How many live neighbours each cell has. `size` 0 means no edges. */
function neighbourCounts(cells, size, wrap) {
  const counts = new Map();
  for (const cell of cells) {
    const [x, y] = cell.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        let nx = x + dx;
        let ny = y + dy;
        if (size && wrap) { nx = (nx + size) % size; ny = (ny + size) % size; }
        if (size && !wrap && (nx < 0 || ny < 0 || nx >= size || ny >= size)) continue;
        counts.set(key(nx, ny), (counts.get(key(nx, ny)) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/** Some generations of Life, starting from a list of live cells. */
function life(cells, generations, { size = 0, wrap = false } = {}) {
  let live = new Set(cells);
  for (let g = 0; g < generations; g++) {
    const next = new Set();
    for (const [cell, n] of neighbourCounts(live, size, wrap)) {
      if (n === 3 || (n === 2 && live.has(cell))) next.add(cell);
    }
    live = next;
  }
  return [...live].sort();
}

const shift = (cells, d) => cells.map((cell) => key(...cell.split(',').map((v) => Number(v) + d))).sort();
const same = (a, b) => [...a].sort().join(' ') === [...b].sort().join(' ');

const BLINKER = [key(-1, 0), key(0, 0), key(1, 0)];
const UPRIGHT = [key(0, -1), key(0, 0), key(0, 1)];
const GLIDER = [key(1, 0), key(2, 1), key(0, 2), key(1, 2), key(2, 2)];

export const automataExplore = {
  lab: 'automata',
  title: 'Cellular automata',
  question: 'Each cell looks only at its nearest neighbours. How does so little information produce disorder, moving shapes and even a computer?',

  challenge: {
    goal: 'Run three small rules, sort them by how predictable they look, then find out what the edge of the grid does to a glider.',
    steps: [
      { do: ['This is Rule 30, starting from a single live cell. Each new row appears below the last. Compare the left side of the triangle, which has regular stripes, with the middle, which looks random.'], set: { rule: 'rule30', start: 'classic', wrap: false, speed: 8 } },
      { do: 'This is Rule 110. From one cell the pattern grows only to the left, with small triangles that fall into regular bands and then disturb each other.', set: { rule: 'rule110' } },
      { do: ['This is the Game of Life with wrapped edges, running slowly. Look for a row of three cells that flips between lying flat and standing up: that is the blinker.'], set: { rule: 'life', wrap: true, speed: 4 } },
      { do: 'The same game now runs faster. Follow the glider, the five-cell shape that crawls diagonally. If nothing gets in its way, it leaves at one edge and comes back in at the opposite one.', set: { speed: 12 } },
      { do: 'Wrapping is now off, so everything beyond the edge counts as dead. Watch what happens when the glider reaches the wall.', set: { wrap: false } },
    ],
    success: ['The rules did not change between the last two steps. Only the edges did. With wrapped edges a lone glider travels for ever. With dead edges it breaks up at the wall, because the cells it needs next do not exist. A few still cells may be left behind.'],
  },

  intuition: [
    'For Rule 30 and Rule 110 the picture is a history. The top row is the start, and each row below it is one generation later. To colour a cell, look at the three cells above it: upper left, directly above and upper right. Those three cells are all the rule may use.',
    ['Three cells that are each on or off can be arranged in ', m('2 × 2 × 2 = 8', '2 times 2 times 2, which is 8'), ' ways. A rule is a list of eight answers, one for each arrangement. Read that list as a number written in binary and you have the rule’s name.'],
    'The Game of Life is played on a flat grid, so there the picture is one moment and the history is the animation. Each cell counts its eight neighbours. Too few or too many and it dies; three is right for a birth.',
  ],

  equations: [
    {
      math: m('30 = 00011110<sub>2</sub>', '30 is 0 0 0 1 1 1 1 0 in binary'),
      caption: 'Rule 30. The eight digits are the answers for the neighbourhoods 111, 110, 101, 100, 011, 010, 001 and 000, in that order.',
    },
    {
      math: m('110 = 01101110<sub>2</sub>', '110 is 0 1 1 0 1 1 1 0 in binary'),
      caption: 'Rule 110, read in the same order.',
    },
    {
      math: m('next = 1 if S = 3, or if S = 2 and now = 1; otherwise 0', 'the next state is 1 if S equals 3, or if S equals 2 and the cell is live now; otherwise it is 0'),
      caption: 'The Game of Life, written B3/S23: birth on 3 live neighbours, survival on 2 or 3. S is the number of live neighbours among the eight around a cell.',
    },
  ],

  variables: [
    { symbol: m('W', 'W'), meaning: ['The rule in use. For the one-row rules W is a number from 0 to 255 whose binary digits are the truth table: here ', m('W = 30', 'W equals 30'), ' or ', m('W = 110', 'W equals 110'), '. The third choice is the Game of Life.'], control: 'rule' },
    { symbol: m('S', 'S'), meaning: 'In the Game of Life, the number of live cells among the eight neighbours of a cell, from 0 to 8.' },
    { symbol: m('g', 'g'), meaning: 'Generations per second. This changes only how fast you watch, never the result.', control: 'speed' },
    { symbol: m('edge', 'edge'), meaning: 'The boundary condition. Wrapped: the left edge touches the right, and in Life the top touches the bottom. Not wrapped: every cell outside the grid is dead for ever.', control: 'wrap' },
    { symbol: m('t', 't'), meaning: 'The generation number, starting from 0.' },
  ],

  example: {
    title: 'Two truth tables, four rows, a blinker and a glider',
    steps: [
      ['Write 30 in binary with eight digits: ', m('16 + 8 + 4 + 2 = 30', '16 plus 8 plus 4 plus 2 equals 30'), ', so the digits are 00011110. The answer is 1 for the neighbourhoods 100, 011, 010 and 001, and 0 for the other four.'],
      ['Do the same for 110: ', m('64 + 32 + 8 + 4 + 2 = 110', '64 plus 32 plus 8 plus 4 plus 2 equals 110'), ', so the digits are 01101110. The answer is 1 for 110, 101, 011, 010 and 001.'],
      ['Grow Rule 30 from one live cell with dead cells on both sides. The first four rows are 1, then 111, then 11001, then 1101111. For example, the third cell of 11001 sits below the middle of 111, and the neighbourhood 111 gives 0.'],
      ['Game of Life: put three live cells in a row on a grid with no edge nearby. After one generation they form a column of three. After two they are the same row again, so the blinker has period 2.'],
      ['Now the glider: the rows 010, 001, 111. After 4 generations the same shape is back, moved one cell right and one cell down. It is not back in place at any point, so it travels.'],
      ['Put that glider alone on a wrapped grid 16 cells wide and 16 high. It moves one cell every 4 generations, so it is back at its start after ', m('16 × 4 = 64', '16 times 4, which is 64'), ' generations. On the same grid with dead edges it never comes back.'],
    ],
    result: ['The rule numbers are truth tables, the blinker repeats every 2 generations, and the glider repeats its shape every 4 while moving one cell diagonally. Every figure here is a whole number, so there is no rounding anywhere.'],
    check() {
      const fail = (detail) => ({ ok: false, detail });
      if (ruleBits(30) !== '00011110' || 16 + 8 + 4 + 2 !== 30) return fail(`rule 30 is ${ruleBits(30)}`);
      if (ruleBits(110) !== '01101110' || 64 + 32 + 8 + 4 + 2 !== 110) return fail(`rule 110 is ${ruleBits(110)}`);
      const names = ['111', '110', '101', '100', '011', '010', '001', '000'];
      const ones = (number) => names.filter((_, i) => ruleBits(number)[i] === '1').join();
      if (ones(30) !== '100,011,010,001') return fail(`rule 30 gives 1 for ${ones(30)}`);
      if (ones(110) !== '110,101,011,010,001') return fail(`rule 110 gives 1 for ${ones(110)}`);

      const rows = rowsFromOneCell(30, 4).join(', ');
      if (rows !== '1, 111, 11001, 1101111') return fail(`rule 30 rows: ${rows}`);

      if (!same(life(BLINKER, 1), UPRIGHT)) return fail('the blinker does not stand up after one generation');
      if (!same(life(BLINKER, 2), BLINKER)) return fail('the blinker does not return after two generations');
      const counts = neighbourCounts(new Set(BLINKER), 0, false);
      const block = [-1, 0, 1].map((y) => [-2, -1, 0, 1, 2].map((x) => counts.get(key(x, y)) ?? 0).join('')).join(' ');
      if (block !== '12321 11211 12321' || counts.size !== 15) return fail(`blinker neighbour counts: ${block}`);

      if (!same(life(GLIDER, 4), shift(GLIDER, 1))) return fail('the glider is not shifted by one after four generations');
      for (let g = 1; g < 4; g++) if (same(life(GLIDER, g), GLIDER)) return fail(`the glider is back in place after ${g}`);
      const start = shift(GLIDER, 6);
      const wrapped = { size: 16, wrap: true };
      let first = 0;
      for (let g = 1; g <= 64 && !first; g++) if (same(life(start, g, wrapped), start)) first = g;
      if (first !== 64) return fail(`on the wrapped grid the glider first returns after ${first}`);

      // With dead edges, run until the pattern stops changing; it must never revisit its start.
      const dead = { size: 16, wrap: false };
      let now = start;
      let settled = 0;
      for (let g = 1; g <= 200 && !settled; g++) {
        const next = life(now, 1, dead);
        if (same(next, start)) return fail(`with dead edges the glider returned after ${g}`);
        if (same(next, now)) settled = g;
        now = next;
      }
      if (!settled) return fail('with dead edges the pattern never settled');
      return {
        ok: true,
        detail: `30 = ${ruleBits(30)}, 110 = ${ruleBits(110)}; Rule 30 rows ${rows}; blinker period 2; glider moves (1, 1) in 4 generations, returns after ${first} on a wrapped 16 by 16 grid, and with dead edges stops moving, leaving ${now.length} still cells`,
      };
    },
  },

  proof: {
    kind: 'proof',
    title: 'The blinker has period 2',
    claim: ['Under the Life rule, three live cells in a horizontal row, with every other cell dead, become three in a vertical column after one generation and return to the same row after two.'],
    hypotheses: [
      'The rule is B3/S23: a dead cell with exactly 3 live neighbours is born, a live cell with 2 or 3 live neighbours survives, and every other cell is dead in the next generation.',
      ['The grid has no edges. The same argument works on a finite grid, wrapped or with dead edges, if the 5 by 5 block of cells centred on the blinker fits inside it.'],
      'At the start the only live cells are the three in the row.',
    ],
    steps: [
      { title: 'Name the cells', text: ['Put the live cells at ', m('(−1, 0)', 'minus 1, 0'), ', ', m('(0, 0)', '0, 0'), ' and ', m('(1, 0)', '1, 0'), '. The first number is the column and the second is the row.'] },
      { title: 'Only fifteen cells matter', text: ['A cell can be live next time only if it has at least 2 live neighbours now. Any cell with a live neighbour lies in columns −2 to 2 and rows −1 to 1, which is ', m('5 × 3 = 15', '5 times 3, which is 15'), ' cells. Everything outside that block has 0 live neighbours and stays dead.'] },
      { title: 'Count the rows above and below', text: ['Take a cell in row 1 or row −1. It touches the live cells whose column differs from its own by at most 1. For columns −2, −1, 0, 1, 2 that gives 1, 2, 3, 2, 1 live neighbours. All these cells are dead, and birth needs exactly 3, so only the one in column 0 is born, in each of the two rows.'] },
      { title: 'Count the middle row', text: ['For columns −2, −1, 0, 1, 2 the counts are 1, 1, 2, 1, 1, because a cell does not count itself. The centre is live with 2 live neighbours and survives. The two ends are live with 1 each and die. The two outer cells are dead with 1 each and stay dead.'] },
      { title: 'Read off the next generation', text: ['The live cells are now exactly ', m('(0, −1)', '0, minus 1'), ', ', m('(0, 0)', '0, 0'), ' and ', m('(0, 1)', '0, 1'), ': a vertical column with the same centre.'] },
      { title: 'Turn the page', text: ['Swapping columns with rows turns the grid on its side. The eight neighbours of a cell are still its eight neighbours, so the rule is unchanged. The same count, read sideways, shows that the vertical column becomes the horizontal row we started from. This is why the hypothesis asks for a square 5 by 5 block.'] },
    ],
    conclusion: ['After two generations every cell is as it was, and after one it was not, since a row is not a column. So the period is exactly 2. All fifteen cells that could change were checked, which makes this a complete proof and not a sample.'],
  },

  proved: [
    'The blinker’s period is proved above by checking every cell that could change.',
    ['The glider’s move of one cell diagonally in 4 generations is a finite calculation on a grid with no edge nearby. The worked example carries it out exactly, so it is settled too.'],
    'On a finite grid every run must repeat in the end. There are only finitely many patterns, so one has to come up twice, and the rule then forces the same future.',
    'Quoted, not proved here: Rule 110 can carry out any computation, given an unlimited row and a suitable background pattern that repeats for ever (Cook, 2004).',
    'Quoted, not proved here: the Game of Life can also carry out any computation on an unlimited grid (Berlekamp, Conway and Guy, 1982).',
  ],
  simulated: [
    'Each step is exact. Cells are 0 or 1 and there is nothing to round, unlike the labs that approximate a flowing motion.',
    'What the lab cannot show is an unlimited grid. Once a pattern reaches an edge, the picture depends on whether the edges wrap or are dead, and it stops matching the unlimited version. The results on universal computation do not apply to a grid this size.',
    'Long-run behaviour is observed, not proved. The centre column of Rule 30 passes many tests for randomness, but nobody has proved that its 0s and 1s are equally common in the long run, or that the column never settles into a repeating cycle.',
  ],

  prerequisites: [
    'Counting, and following a rule one cell at a time.',
    'Binary numbers: the digits stand for 128, 64, 32, 16, 8, 4, 2 and 1.',
  ],

  related: [
    { lab: 'recurrences', why: 'Each term is fixed by the few before it, as each row here is fixed by the row above. There a formula predicts the future; for Rule 30 no shortcut is known.' },
    { lab: 'gray-scott', why: 'Another grid where each point responds only to its neighbours, but with smoothly varying amounts instead of on and off.' },
    { lab: 'lorenz', why: 'Another fixed rule with no chance in it whose results are hard to predict.' },
  ],

  application: {
    kind: 'documented',
    text: 'Rule 30 has been proposed and used as a source of pseudo-random numbers, by reading off its centre column. Looking random is not the same as being secure: Meier and Staffelbach later showed how to attack it when it is used for secret codes.',
    source: 5,
  },

  sources: [
    { authors: 'M. Gardner', year: 1970, title: 'Mathematical Games: The fantastic combinations of John Conway’s new solitaire game “life”', where: 'Scientific American 223(4), 120–123' },
    { authors: 'S. Wolfram', year: 1983, title: 'Statistical mechanics of cellular automata', where: 'Reviews of Modern Physics 55, 601–644' },
    { authors: 'M. Cook', year: 2004, title: 'Universality in elementary cellular automata', where: 'Complex Systems 15, 1–40' },
    { authors: 'E. R. Berlekamp, J. H. Conway, R. K. Guy', year: 1982, title: 'Winning Ways for your Mathematical Plays, Volume 2', where: 'Academic Press' },
    { authors: 'S. Wolfram', year: 1986, title: 'Random sequence generation by cellular automata', where: 'Advances in Applied Mathematics 7, 123–169' },
    { authors: 'W. Meier, O. Staffelbach', year: 1991, title: 'Analysis of pseudo random sequences generated by cellular automata', where: 'Advances in Cryptology: EUROCRYPT ’91, Lecture Notes in Computer Science 547, Springer' },
  ],
};
