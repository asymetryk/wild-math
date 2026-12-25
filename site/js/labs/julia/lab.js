// Julia lab: the constant c is fixed by two sliders and every pixel is a different starting
// point. The picture, the camera and the pointer handling are shared with the Mandelbrot lab.

import { h } from '../../core/dom.js';
import { juliaExplore } from '../../explore/julia.js';
import {
  createJuliaSim, orbitNotes, ORBIT_MAPPINGS, MAX_ITERATIONS, JULIA_HOME, juliaRadius, formatComplex, formatReal,
} from './model.js';
import { createPlaneView, viewActions, viewFor } from '../mandelbrot/plane-view.js';

const cText = (p) => formatComplex(p.cRe, p.cIm, 3);

function orbitWords(sim, count = 5) {
  const real = sim.selection[1] === 0 && sim.c[1] === 0;
  const shown = Math.min(sim.last, count - 1);
  const terms = [];
  for (let k = 0; k <= shown; k++) {
    const [re, im] = sim.point(k);
    terms.push(real ? String(Number(re.toPrecision(6))).replace('-', '−') : formatComplex(re, im, 3));
  }
  return terms.join(', ') + (sim.last > shown ? ', …' : '');
}

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set c = 0 and start an orbit there.');
  const pick = (label, re, im, comment) => h('button', {
    type: 'button', class: 'btn',
    onclick: () => {
      api.pause();
      api.setParams({ cRe: 0, cIm: 0 });
      const sim = api.getSim();
      sim.select(re, im);
      viewFor(api)?.goTo({ x: JULIA_HOME.x, y: JULIA_HOME.y, zoom: 0.75 });
      api.markChanged();
      const verdict = sim.escapedAt >= 0
        ? `It passes distance 2 at step ${sim.escapedAt}, so this start escapes.`
        : `It is still within distance 2 after all ${sim.limit} steps, so this start is drawn as staying.`;
      result.textContent = `${label}, with c = 0: the orbit runs ${orbitWords(sim)}. ${verdict} ${comment} Paused: press Play or Step to walk along it.`;
    },
  }, label);
  el.append(
    h('p', {}, 'In this picture the constant c is fixed and the start changes from pixel to pixel. The buttons set c = 0, where each step only squares, and choose a start. The dashed circle is the escape radius.'),
    h('div', { class: 'row wrap' },
      pick('Start at 0.5', 0.5, 0, 'Squaring a number smaller than 1 makes it smaller still.'),
      pick('Start at 1', 1, 0, 'It sits on the unit circle, which is the Julia set for c = 0.'),
      pick('Start at i', 0, 1, 'It lands on 1 after two steps and stays on the unit circle.'),
      pick('Start at 1.01', 1.01, 0, 'Just outside the circle: slow at first, then away.'),
      pick('Start at 2', 2, 0, 'The start itself is at distance 2, which is not beyond it; the next point, 4, is.')),
    result,
    h('h4', {}, 'More to try'),
    h('ul', {},
      h('li', {}, 'Tap anywhere in the picture to start an orbit there. Starts in the dark region stay; starts in the colours leave.'),
      h('li', {}, 'Drag on the small Mandelbrot map to move c. While c is inside the black shape the Julia set is one piece; outside it falls to dust.'),
      h('li', {}, 'Start an orbit at 0. That single orbit is the Mandelbrot test for this c.')),
  );
}

export const juliaLab = {
  id: 'julia',
  title: 'Julia sets',
  stageLabel: 'The Julia set of one fixed constant c in the complex plane. Each pixel is a starting point, coloured by how many steps its orbit takes to pass the escape radius, or near black if it has not by the limit. A line traces the orbit from the selected start, marked with a ring.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: (params) => Math.ceil(120 / params.speed) / 120,
  stepLabel: (sim) => {
    const [re, im] = sim.point(sim.n);
    return sim.resting && sim.n >= sim.last
      ? `The orbit has ended at step ${sim.n}. It replays after a short rest.`
      : `Orbit step ${sim.n}: z = ${formatComplex(re, im, 3)}, at distance ${formatReal(Math.hypot(re, im), 3)} from 0.`;
  },
  viewHint: 'Tap or click a point to start an orbit there. Drag to pan, pinch or scroll to zoom; the buttons in Controls do the same from the keyboard. Escape is decided at the radius R, the larger of 2 and the size of c, and a few more steps are then run only to blend the colours smoothly. Zoom stops at ×1e13: the browser keeps about 16 digits of each number, and past that neighbouring pixels are the same number. Close to the Julia set rounding errors grow at every step, so a long orbit drawn there soon differs from the true one.',

  params: [
    {
      id: 'cRe', label: 'Constant c, real part', min: -2, max: 2, step: 0.001, value: -0.123,
      format: (v) => formatReal(v, 3),
      hint: (p) => `The constant is c = ${cText(p)}, the same for every pixel. Only the starting point changes across the picture.`,
    },
    {
      id: 'cIm', label: 'Constant c, imaginary part', min: -2, max: 2, step: 0.001, value: 0.745,
      format: (v) => `${formatReal(v, 3)}i`,
      hint: (p) => `An orbit that gets further than R = ${formatReal(juliaRadius(p.cRe, p.cIm), 3)} from 0 never returns. R is the larger of 2 and the size of c.`,
    },
    {
      id: 'iterations', label: 'Iteration limit N', min: 5, max: MAX_ITERATIONS, step: 5, value: 200,
      format: (v) => `${v} steps`,
      hint: (p) => `Each start gets at most ${p.iterations} steps. A start drawn as staying has only not escaped in that many: a higher limit can move it outside, never the other way.`,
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
  basic: ['cRe', 'cIm', 'iterations'],
  actions: viewActions('julia'),

  presets: [
    { label: 'Rabbit', params: { cRe: -0.123, cIm: 0.745 }, note: 'The Douady rabbit: regions meet in threes. The selected start circles the meeting point, then falls into a loop of three.' },
    { label: 'Circle', params: { cRe: 0, cIm: 0 }, note: 'With c = 0 each step only squares, so the starts that stay are exactly the disc of radius 1.' },
    { label: 'Basilica', params: { cRe: -1, cIm: 0 }, camera: { x: 0, y: 0, zoom: 1, sel: [0.2, 0.1] }, note: 'With c = −1 the disc pinches into a chain of rounded regions, still in one piece. The selected start ends up hopping between 0 and −1.' },
    { label: 'Dendrite', params: { cRe: 0, cIm: 1 }, note: 'With c = i the set is a branching thread with no solid part. Almost every pixel misses it, so you see only the colours crowding round.' },
    { label: 'Siegel disc', params: { cRe: -0.391, cIm: -0.587 }, camera: { x: 0, y: 0, zoom: 1, sel: [-0.3, -0.3] }, note: 'Here c is on the edge of the Mandelbrot heart. The selected start circles a still point, turning by the golden angle at each step and drifting outward only very slowly.' },
    { label: 'San Marco', params: { cRe: -0.75, cIm: 0 }, note: 'With c = −0.75, the pinch of the Mandelbrot set, the regions touch at single points all along the real line.' },
    { label: 'Spiral dust', params: { cRe: -0.8, cIm: 0.156 }, note: 'Just outside the Mandelbrot set. The set has broken into a dust of points, arranged in spirals.' },
    { label: 'Aeroplane', params: { cRe: -1.755, cIm: 0 }, camera: { x: 0, y: 0, zoom: 0.9, sel: [0.02, 0.01] }, note: 'From the small copy on the Mandelbrot spike. The body repeats along the real line, and the selected start visits three places in turn.' },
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

  describe: (p) => `Julia · c = ${cText(p)} · limit ${p.iterations}`,

  createSim: ({ params }) => createJuliaSim({ params }),
  createView: ({ stage, aux, api }) => createPlaneView({ stage, aux, api, kind: 'julia' }),
  music: {
    hint: 'One note for each new point of the selected orbit. If you hear nothing on iPhone, turn the volume up.',
    mappings: ORBIT_MAPPINGS,
    notes: (events, sim) => orbitNotes(events, sim),
  },
  explore: juliaExplore,
  lesson: { title: 'Fixed constant, varying start: try c = 0', render: renderLesson },
};
