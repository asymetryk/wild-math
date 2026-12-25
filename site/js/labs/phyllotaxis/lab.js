// Phyllotaxis lab: the definition the lab frame mounts, the canvas view and the lesson.
//
// The stage is 200 units wide. A seed with spacing c sits c·√n units from the centre, so a
// larger spacing pushes the outer seeds off the picture. With "Compare" on, two heads are
// drawn side by side at half that scale: the main angle on the left, the second on the right.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import { stageCanvas, beginFrame, caption, captionSize, fold, INK, SANS } from '../shared/stage-canvas.js';
import {
  createPhyllotaxis, turnFraction, spokeCount, seedDirection, growTime,
  GOLDEN_ANGLE, GOLDEN_PRESET, MIN_COUNT, MAX_COUNT, BEAT,
} from './model.js';
import { phyllotaxisExplore } from '../../explore/phyllotaxis.js';

/** Units across the stage. */
const STAGE_UNITS = 200;
const BUCKETS = 24;
const ARMS = 13;
const TAU = Math.PI * 2;

const degrees = (v) => `${Number(v).toFixed(3)}°`;
const inC = (v, places = 2) => (Number.isFinite(v) ? `${v.toFixed(places)} c` : '–');
const plural = (n, word) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;
const spokesText = (stats) => (stats.spokes > 0 ? plural(stats.spokes, 'spoke') : 'no spokes');

/** One sentence on what an angle does to a head of `count` seeds. */
function angleSentence(angle, count) {
  const { p, q } = turnFraction(angle);
  const { spokes } = spokeCount(angle, count);
  const outer = Math.max(0, count - 1);
  if (p === 0) return `${degrees(angle)} is no turn at all, so every seed lies on one straight spoke.`;
  const fraction = `${degrees(angle)} is ${p.toLocaleString('en-GB')}/${q.toLocaleString('en-GB')} of a turn`;
  if (spokes > 0) return `${fraction}, so the seeds queue on ${plural(q, 'straight spoke')}.`;
  if (q >= outer) return `${fraction}. That allows ${plural(q, 'direction')}, more than the ${plural(outer, 'seed')} placed around the centre, so no two of them line up.`;
  return `${fraction}. Its ${plural(q, 'spoke')} would need more than ${plural(2 * q, 'seed')} to show.`;
}

function createView({ stage, aux, api }) {
  const verdict = h('p', { class: 'hint phy-verdict' });
  aux.append(verdict);
  let palette = api.getPalette?.() ?? PALETTES[0];
  const surface = stageCanvas(stage, api);
  const { g } = surface;
  const groupCache = {};

  /** Seeds sorted into colour groups, each in the order placed. */
  function groups(sim, which) {
    const angle = which === 'b' ? sim.angleB : sim.angle;
    const key = `${angle}|${sim.count}|${sim.colour}`;
    if (groupCache[which]?.key === key) return groupCache[which];
    const n = sim.count;
    const size = sim.colour === 'arms' ? ARMS : BUCKETS;
    const lists = Array.from({ length: size }, () => []);
    for (let i = 0; i < n; i++) {
      let b;
      if (sim.colour === 'arms') b = i % ARMS;
      else if (sim.colour === 'direction') b = Math.min(size - 1, Math.floor(fold(seedDirection(i, angle) / 360) * size));
      else b = Math.min(size - 1, Math.floor((i / Math.max(1, n - 1)) * size));
      lists[b].push(i);
    }
    groupCache[which] = { key, lists, at: lists.map((_, b) => (size > 1 ? b / (size - 1) : 0.5)) };
    return groupCache[which];
  }

  /** One head centred at (cx, cy), `unit` CSS pixels per unit, drawn inside the box. */
  function drawHead(sim, which, cx, cy, unit, box) {
    const points = sim.points(which);
    const shown = sim.shown;
    const n = sim.count;
    const c = sim.spacing * unit;
    const dot = Math.max(0.7, 0.46 * c);
    const X = (i) => cx + points[2 * i] * c;
    const Y = (i) => cy - points[2 * i + 1] * c;
    const inside = (x, y) => x > box.x - dot && x < box.x + box.w + dot && y > box.y - dot && y < box.y + box.h + dot;

    g.save();
    g.beginPath();
    g.rect(box.x, box.y, box.w, box.h);
    g.clip();

    // seeds still to come: where they will land, drawn small and dim
    if (shown < n) {
      const ghost = Math.max(0.6, dot * 0.5);
      g.fillStyle = 'rgba(163, 174, 203, 0.3)';
      g.beginPath();
      for (let i = shown; i < n; i++) {
        const x = X(i);
        const y = Y(i);
        if (!inside(x, y)) continue;
        g.moveTo(x + ghost, y);
        g.arc(x, y, ghost, 0, TAU);
      }
      g.fill();
    }

    const { lists, at } = groups(sim, which);
    for (let b = 0; b < lists.length; b++) {
      const list = lists[b];
      if (list.length === 0 || list[0] >= shown) continue;
      g.fillStyle = colourAt(palette, at[b]);
      g.beginPath();
      for (const i of list) {
        if (i >= shown) break;
        const x = X(i);
        const y = Y(i);
        if (!inside(x, y)) continue;
        g.moveTo(x + dot, y);
        g.arc(x, y, dot, 0, TAU);
      }
      g.fill();
    }

    // the marker: a line from the centre to the seed just placed, and the turn that led to it
    const m = sim.marker;
    if (m >= 1) {
      const angle = which === 'b' ? sim.angleB : sim.angle;
      const to = (seedDirection(m, angle) * Math.PI) / 180;
      const from = (seedDirection(m - 1, angle) * Math.PI) / 180;
      const reach = Math.max(Math.hypot(X(m) - cx, Y(m) - cy), unit * 14);
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(232, 236, 248, 0.28)';
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + reach * Math.cos(from), cy - reach * Math.sin(from));
      g.stroke();
      g.strokeStyle = palette.accent;
      g.globalAlpha = 0.75;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(X(m), Y(m));
      g.stroke();
      // the turn from the last seed to this one, anticlockwise (the canvas y axis points down)
      const turn = (((angle % 360) + 360) % 360) * (Math.PI / 180);
      if (turn > 0) {
        g.beginPath();
        g.arc(cx, cy, unit * 11, -from, -from - turn, true);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineWidth = Math.max(1.5, dot * 0.45);
      g.beginPath();
      g.arc(X(m), Y(m), dot + Math.max(2, dot * 0.6), 0, TAU);
      g.stroke();
    }
    g.restore();
  }

  function describe(sim) {
    const a = sim.stats('a');
    const gap = (s) => `A typical seed has its nearest neighbour ${inC(s.typical)} away, and the tightest pair is ${inC(s.closest, 3)} apart.`;
    let text = `${angleSentence(sim.angle, sim.count)} ${gap(a)}`;
    if (sim.compare) text += ` Second angle: ${angleSentence(sim.angleB, sim.count)} ${gap(sim.stats('b'))}`;
    text += ' Here c is the spacing. These figures are for the whole head, not only the seeds placed so far.';
    if (verdict.textContent !== text) verdict.textContent = text;
  }

  function draw(sim) {
    const S = surface.size;
    if (!S) return;
    beginFrame(surface, palette.bg);
    const font = captionSize(S);
    const pad = S * 0.035;
    const reach = sim.spacing * Math.sqrt(Math.max(0, sim.count - 1));
    const placed = `${sim.shown.toLocaleString('en-GB')} of ${plural(sim.count, 'seed')}`;

    if (sim.compare) {
      const unit = S / (2 * STAGE_UNITS);
      const top = S * 0.15;
      const box = { y: top, h: S * 0.7, w: S / 2 };
      drawHead(sim, 'a', S / 4, S / 2, unit, { ...box, x: 0 });
      drawHead(sim, 'b', (3 * S) / 4, S / 2, unit, { ...box, x: S / 2 });
      g.fillStyle = INK.line;
      g.fillRect(S / 2 - 0.5, pad, 1, S - 2 * pad - font * 3.2);
      const sides = [['a', S / 4, `α = ${degrees(sim.angle)}`, palette.accent], ['b', (3 * S) / 4, `second angle ${degrees(sim.angleB)}`, INK.text]];
      for (const [which, x, title, colour] of sides) {
        const stats = sim.stats(which);
        caption(g, title, x, pad, font, { align: 'center', colour });
        caption(g, spokesText(stats), x, pad + font * 1.45, font, { align: 'center' });
        caption(g, `nearest seed ${inC(stats.typical)}`, x, S - pad - font * 1.5, font, { align: 'center', baseline: 'bottom', colour: INK.faint, weight: 400 });
      }
      caption(g, placed, S / 2, S - pad, font, { align: 'center', baseline: 'bottom', colour: INK.faint, weight: 400 });
    } else {
      const unit = S / STAGE_UNITS;
      drawHead(sim, 'a', S / 2, S / 2, unit, { x: 0, y: 0, w: S, h: S });
      // captions sit on a dark plate so that seeds underneath do not make them hard to read
      const plate = (text, x, y, options) => {
        g.font = `600 ${font}px ${SANS}`;
        const w = g.measureText(text).width + font * 0.8;
        const left = options.align === 'right' ? x - w + font * 0.4 : x - font * 0.4;
        const topY = options.baseline === 'bottom' ? y - font * 1.25 : y - font * 0.25;
        g.fillStyle = palette.bg;
        g.globalAlpha = 0.72;
        g.fillRect(left, topY, w, font * 1.5);
        g.globalAlpha = 1;
        caption(g, text, x, y, font, options);
      };
      plate(`α = ${degrees(sim.angle)}`, pad, pad, { colour: palette.accent });
      plate(spokesText(sim.stats('a')), S - pad, pad, { align: 'right' });
      plate(placed, pad, S - pad, { baseline: 'bottom', colour: INK.faint });
      if (reach > STAGE_UNITS / 2) plate('outer seeds are off the picture', S - pad, S - pad, { align: 'right', baseline: 'bottom', colour: INK.warn });
    }
    describe(sim);
  }

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    simChanged() { api.requestDraw(); },
  };
}

/**
 * Music: one note a beat for the seed under the marker. Its direction round the head picks
 * the note, so a quarter turn can only ever play four notes and the golden angle never
 * settles into a loop.
 */
export const phyllotaxisMusic = {
  hint: 'Each beat plays the newest seed. Its direction picks the note. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: `The seed under the marker, every ${BEAT} seconds`, to: 'One beat. For the first seconds that is every seed; after that the head grows faster than the beat' },
    { from: 'The direction of that seed around the head', to: 'Which note: ten notes round the full turn, so 4 spokes give 4 notes' },
    { from: 'How far the seed is from the centre', to: 'Timbre: pure near the centre, brighter at the rim' },
    { from: 'Whether the seed lies left or right of the centre', to: 'Left or right in the stereo field' },
  ],
  notes(events) {
    if (!events || events.length === 0) return null;
    return events.map((e) => ({
      degree: unitToDegree(e.turn, 10),
      gain: 0.24,
      pan: Math.max(-0.8, Math.min(0.8, e.x * 0.8)),
      timbre: 0.1 + 0.6 * e.radial,
      length: 0.28,
    }));
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to try an angle.');
  function setup(label, params) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        api.setParams({ compare: false, ...params });
        const sim = api.getSim();
        const a = sim.stats('a');
        let text = `${angleSentence(sim.angle, sim.count)} A typical nearest neighbour is ${inC(a.typical)} away.`;
        if (sim.compare) {
          const b = sim.stats('b');
          text += ` Beside it, ${degrees(sim.angleB)} gives ${spokesText(b)} and a typical nearest neighbour only ${inC(b.typical)} away.`;
        }
        result.textContent = text;
      },
    }, label);
  }
  el.append(
    h('p', {}, 'Each button sets one angle with 600 seeds. Predict the number of spokes first, then read the answer under the buttons. Press Reset and Play to see the seeds placed again, one turn at a time.'),
    h('div', { class: 'row wrap' },
      setup('90°: a quarter turn', { angle: 90, count: 600 }),
      setup('120°: a third', { angle: 120, count: 600 }),
      setup('136°: 17/45', { angle: 136, count: 600 }),
      setup('137.5°: 55/144', { angle: 137.5, count: 600 }),
      setup('Golden: 137.508°', { angle: GOLDEN_PRESET, count: 600 }),
      setup('90° beside golden', { angle: GOLDEN_PRESET, count: 600, compare: true, angleB: 90 })),
    result,
    h('h4', {}, 'What to notice'),
    h('ul', {},
      h('li', {}, 'A fraction p/q of a turn sends seed q back to the direction of seed 0. From then on the same q directions repeat, so the seeds queue up and the wedges between spokes stay empty.'),
      h('li', {}, `The golden angle is ${GOLDEN_ANGLE.toFixed(4)}°. The slider holds three decimal places, so the lab uses ${GOLDEN_PRESET}°. That is still a fraction of a turn, with 30,000 directions: far more than the seeds here.`),
      h('li', {}, 'The nearest-neighbour figure measures crowding. On a spoke each seed sits just behind the next one, so the figure is small. At the golden angle every seed keeps about the same room.')),
  );
}

const nudge = (amount) => (api) => api.setParams({ angle: api.getParams().angle + amount });

export const phyllotaxisLab = {
  id: 'phyllotaxis',
  title: 'Phyllotaxis',
  stageLabel: 'A seed head: dots placed one at a time, each turned by the same angle from the last and a little further from the centre. With Compare on, two heads sit side by side.',
  defaultSeed: '1',
  usesSeed: false, // nothing here is random
  stepSeconds: BEAT,
  stepLabel: (sim) => `${sim.shown} of ${sim.count} seeds placed.`,

  params: [
    {
      id: 'angle', label: 'Angle between seeds, α', min: 0, max: 360, step: 0.001, value: GOLDEN_PRESET,
      format: degrees,
      hint: (p) => `${angleSentence(p.angle, p.count)} For small changes use the buttons under the controls, or the arrow keys.`,
    },
    {
      id: 'count', label: 'Seeds, N', min: MIN_COUNT, max: MAX_COUNT, step: 10, value: 600,
      format: (v) => v.toLocaleString('en-GB'),
      hint: (p) => `Seed 0 is the centre and seeds 1 to ${(p.count - 1).toLocaleString('en-GB')} turn around it. Play places them one at a time, slowly at first, and finishes in ${growTime(p.count).toFixed(0)} seconds.`,
    },
    {
      id: 'spacing', label: 'Spacing, c', min: 1, max: 12, step: 0.1, value: 3.8,
      format: (v) => v.toFixed(1),
      hint: (p) => {
        const reach = p.spacing * Math.sqrt(p.count - 1);
        return `Seed n sits c·√n from the centre, so the head is ${reach.toFixed(0)} units in radius. The picture reaches 100 units from its centre${reach > 100 ? ': the outer seeds are off the picture, so lower the spacing to see them' : ''}. Spacing changes the size, never the pattern.`;
      },
    },
    {
      id: 'compare', label: 'Compare with a second angle, side by side', type: 'toggle', value: false,
      hint: (p) => (p.compare
        ? 'Two heads at half size, grown together: the angle above on the left, the second angle on the right.'
        : 'Switch on to draw a second head beside this one, with the same seeds and spacing but its own angle.'),
    },
    {
      id: 'angleB', label: 'Second angle', min: 0, max: 360, step: 0.001, value: 90,
      format: degrees,
      visible: (p) => p.compare,
      hint: (p) => angleSentence(p.angleB, p.count),
    },
    {
      id: 'colour', label: 'Colour the seeds by', type: 'select', value: 'order',
      options: [
        { value: 'order', label: 'Order placed' },
        { value: 'direction', label: 'Direction' },
        { value: 'arms', label: 'Every 13th seed alike' },
      ],
      hint: (p) => ({
        order: 'The first seeds take the start of the palette and the last seeds its end, so colour shows age.',
        direction: 'Seeds pointing the same way share a colour, so each spoke is one colour.',
        arms: 'Seed n is coloured by its remainder after dividing by 13. At the golden angle that picks out 13 spiral arms.',
      })[p.colour],
    },
  ],
  basic: ['angle', 'count'],
  actions: [
    { id: 'golden', label: 'Golden angle', run: (api) => api.setParams({ angle: GOLDEN_PRESET }) },
    { id: 'down', label: 'Angle −0.1°', run: nudge(-0.1) },
    { id: 'up', label: 'Angle +0.1°', run: nudge(0.1) },
    { id: 'down-fine', label: 'Angle −0.001°', run: nudge(-0.001) },
    { id: 'up-fine', label: 'Angle +0.001°', run: nudge(0.001) },
  ],

  presets: [
    { label: 'Golden angle', params: { angle: GOLDEN_PRESET }, note: 'The golden angle. No spokes and no gaps: the eye finds curved spirals instead, in Fibonacci numbers.' },
    { label: '90° beside golden', params: { angle: GOLDEN_PRESET, compare: true, angleB: 90 }, note: 'Left, the golden angle. Right, a quarter turn: the same 600 seeds queue on four spokes and leave four empty wedges.' },
    { label: 'Quarter turn', params: { angle: 90 }, note: 'Every fourth seed points the same way, so there are exactly 4 spokes.' },
    { label: 'A third', params: { angle: 120 }, note: '120° is one third of a turn: 3 spokes.' },
    { label: '136°', params: { angle: 136 }, note: '136° is 17/45 of a turn. The middle looks like a spiral, but towards the rim the seeds settle onto 45 spokes.' },
    { label: '137.5°', params: { angle: 137.5, count: 2000, spacing: 2.1 }, note: 'Rounded to 137.5° the angle is 55/144 of a turn. With 2,000 seeds the 144 spokes show at the rim.' },
    { label: 'Just off golden', params: { angle: 137.3 }, note: 'Only 0.2° below the golden angle, and the seeds already fall into curved arms with gaps between them.' },
    { label: 'Root 2', params: { angle: 149.117 }, note: '360° × (√2 − 1), rounded. Another angle that avoids simple fractions: no spokes, and the seeds stay well spread.' },
  ],

  readouts: [
    { id: 'spokes', label: 'Spokes', primary: true },
    { id: 'gap', label: 'Nearest seed' },
    { id: 'placed', label: 'Seeds placed' },
    { id: 'second', label: 'Second angle' },
  ],
  readout(sim) {
    return {
      spokes: spokesText(sim.stats('a')),
      gap: inC(sim.stats('a').typical),
      placed: `${sim.shown}/${sim.count}`,
      second: sim.compare ? spokesText(sim.stats('b')) : '–',
    };
  },

  describe: (p) => `${degrees(p.angle)} · ${p.count} seeds${p.compare ? ` · beside ${degrees(p.angleB)}` : ''}`,

  createSim: ({ params }) => createPhyllotaxis({ params }),
  createView,
  music: phyllotaxisMusic,
  explore: phyllotaxisExplore,
  lesson: { title: 'Which angle leaves no gaps?', render: renderLesson },
};
