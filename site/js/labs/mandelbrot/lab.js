// Mandelbrot lab: every pixel is a different constant c, and the orbit always starts at 0.
// The picture, the camera and the pointer handling are shared with the Julia lab
// (plane-view.js); the mathematics is in model.js.

import { h } from '../../core/dom.js';
import { mandelbrotExplore } from '../../explore/mandelbrot.js';
import {
  createOrbitSim, orbitNotes, ORBIT_MAPPINGS, MANDELBROT_HOME, MAX_ITERATIONS, formatComplex, formatReal,
} from './model.js';
import { createPlaneView, viewActions, viewFor } from './plane-view.js';

/**
 * The point selected when the lab opens. It lies on the edge of the large heart shape, at
 * the golden-mean angle, where the orbit of 0 neither settles nor leaves: it keeps tracing
 * the same crinkled loop, which makes a long tune.
 */
export const DEFAULT_C = Object.freeze([-0.390541, -0.586788]);

const view = (x, y, zoom, sel) => ({ x, y, zoom, sel });

function orbitWords(sim, count = 5) {
  const real = sim.selection[1] === 0;
  const shown = Math.min(sim.last, count - 1);
  const terms = [];
  for (let k = 0; k <= shown; k++) {
    const [re, im] = sim.point(k);
    terms.push(real ? formatReal(re, Number.isInteger(re) ? 0 : 4) : formatComplex(re, im, 3));
  }
  return terms.join(', ') + (sim.last > shown ? ', …' : '');
}

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to select that constant and read its orbit.');
  const pick = (label, re, im, camera, comment) => h('button', {
    type: 'button', class: 'btn',
    onclick: () => {
      api.pause();
      const sim = api.getSim();
      sim.select(re, im);
      viewFor(api)?.goTo(camera);
      api.markChanged();
      const verdict = sim.escapedAt >= 0
        ? `It passes distance 2 at step ${sim.escapedAt}, so this c is outside the set.`
        : `It is still within distance 2 after all ${sim.limit} steps, so it is drawn as inside.`;
      result.textContent = `${label}: starting from 0 the orbit runs ${orbitWords(sim)}. ${verdict} ${comment} Paused: press Play or Step to walk along it.`;
    },
  }, label);
  const wide = { x: 0, y: 0, zoom: 0.5 };
  const home = { x: MANDELBROT_HOME.x, y: MANDELBROT_HOME.y, zoom: 1 };
  el.append(
    h('p', {}, 'In this picture the start is fixed at 0 and the constant c changes from pixel to pixel. Each button selects one constant; the white ring marks it and the line shows where its orbit goes.'),
    h('div', { class: 'row wrap' },
      pick('c = 0', 0, 0, home, 'The orbit never moves.'),
      pick('c = 2', 2, 0, wide, 'After 2 comes 6, then 38: it only grows.'),
      pick('c = −1', -1, 0, home, 'The orbit repeats every two steps, so it stays for ever.'),
      pick('c = i', 0, 1, home, 'After two steps the orbit hops between −1 + i and −i for ever.'),
      pick('c = −2', -2, 0, wide, 'The orbit sits exactly at distance 2, which is not beyond it.'),
      pick('c = −0.75 + 0.1i', -0.75, 0.1, { x: -0.75, y: 0.05, zoom: 6 }, 'Try this one with the limit at 25 and again at 100.')),
    result,
    h('h4', {}, 'More to try'),
    h('ul', {},
      h('li', {}, 'Tap anywhere in the picture to select that constant. The small picture below the main one is its Julia set, where c stays fixed and the start varies.'),
      h('li', {}, 'Tap just inside the edge of the set, then just outside it: the Julia set changes from one piece to dust.'),
      h('li', {}, 'Turn the sound on. A bounded orbit keeps singing; an escaping one climbs, rings out and starts again.')),
  );
}

export const mandelbrotLab = {
  id: 'mandelbrot',
  title: 'Mandelbrot set',
  stageLabel: 'The Mandelbrot set in the complex plane. Each pixel is a constant c, coloured by how many steps the orbit of 0 takes to pass distance 2, or near black if it has not by the limit. A line traces the orbit for the selected constant, marked with a ring.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: (params) => Math.ceil(120 / params.speed) / 120,
  stepLabel: (sim) => {
    const [re, im] = sim.point(sim.n);
    return sim.resting && sim.n >= sim.last
      ? `The orbit has ended at step ${sim.n}. It replays after a short rest.`
      : `Orbit step ${sim.n}: z = ${formatComplex(re, im, 3)}, at distance ${formatReal(Math.hypot(re, im), 3)} from 0.`;
  },
  viewHint: 'Tap or click a point to select it as c. Drag to pan, pinch or scroll to zoom; the buttons in Controls do the same from the keyboard. Escape is decided at distance 2, and a few more steps are then run only to blend the colours smoothly. The orbit is drawn on the same axes as the picture, so when you zoom in most of it is off screen. Zoom stops at ×1e13: the browser keeps about 16 digits of each number, and past that neighbouring pixels are the same number and the picture turns to blocks. The Julia lab takes c to three decimal places.',

  params: [
    {
      id: 'iterations', label: 'Iteration limit N', min: 5, max: MAX_ITERATIONS, step: 5, value: 300,
      format: (v) => `${v} steps`,
      hint: (p) => `Each point gets at most ${p.iterations} steps. A point drawn as inside has only not escaped in that many: a higher limit can move it outside, never the other way.`,
    },
    {
      id: 'bands', label: 'Colour bands', min: 1, max: 12, step: 0.5, value: 3,
      format: (v) => v.toFixed(1),
      hint: () => 'How quickly the colours cycle as the step count rises. This changes the colouring only, not the mathematics.',
    },
    {
      id: 'speed', label: 'Orbit speed', min: 1, max: 30, step: 1, value: 4,
      format: (v) => `${v} per second`,
      hint: () => 'How many points of the selected orbit are added each second while playing.',
    },
  ],
  basic: ['iterations', 'bands'],
  actions: viewActions('mandelbrot'),

  presets: [
    { label: 'Whole set', params: { iterations: 300 }, camera: view(-0.6, 0, 1, [...DEFAULT_C]), note: 'The whole set. The ring marks a constant on its edge whose orbit keeps circling without settling or leaving.' },
    { label: 'The pinch', params: { iterations: 100 }, camera: view(-0.75, 0.05, 8, [-0.75, 0.1]), note: 'Where the heart meets the disc. The selected point looks inside at a limit of 25 but leaves at step 33.' },
    { label: 'Seahorse valley', params: { iterations: 600 }, camera: view(-0.7453, 0.1127, 60, [-0.7453, 0.1127]), note: 'Spiral tails line the valley above the pinch. Orbits here wind round many times before they leave.' },
    { label: 'Elephant valley', params: { iterations: 800 }, camera: view(0.285, 0.011, 40, [0.26, 0]), note: 'The cusp of the heart at c = 0.25. The selected constant, 0.26, creeps upward for thirty steps before it escapes.' },
    { label: 'Top bulb', params: { iterations: 200 }, camera: view(-0.1226, 0.7449, 5, [-0.1226, 0.7449]), note: 'The bulb on top of the heart. Orbits of constants inside it settle into a triangle of three points.' },
    { label: 'Small copy', params: { iterations: 500 }, camera: view(-1.7585, 0, 60, [-1.7549, 0]), note: 'A small copy of the whole set, far out on the left spike. Its selected constant has an orbit of three points.' },
    { label: 'Deep spiral', params: { iterations: 1500 }, camera: view(-0.743643887037151, 0.13182590420533, 2000, [-0.743643887037151, 0.13182590420533]), note: 'Two thousand times closer, among the seahorse tails. The selected point at the centre is drawn as inside, yet it leaves at step 3086: raise the limit past that and see.' },
  ],

  readouts: [
    { id: 'escape', label: 'Escape step', primary: true },
    { id: 'n', label: 'Orbit step' },
    { id: 'size', label: 'Distance |z|' },
  ],
  readout(sim) {
    const [re, im] = sim.point(sim.n);
    return {
      escape: sim.escapedAt >= 0 ? String(sim.escapedAt) : `not by ${sim.limit}`,
      n: String(sim.n),
      size: formatReal(Math.hypot(re, im), 3),
    };
  },

  describe: (p) => `Mandelbrot · limit ${p.iterations} steps`,

  createSim: ({ params }) => createOrbitSim({ kind: 'mandelbrot', params, selection: DEFAULT_C }),
  createView: ({ stage, aux, api }) => createPlaneView({ stage, aux, api, kind: 'mandelbrot' }),
  music: {
    hint: 'One note for each new point of the selected orbit. If you hear nothing on iPhone, turn the volume up.',
    mappings: ORBIT_MAPPINGS,
    notes: (events, sim) => orbitNotes(events, sim),
  },
  explore: mandelbrotExplore,
  lesson: { title: 'Fixed start, varying constant: try c = 0 and c = 2', render: renderLesson },
};
