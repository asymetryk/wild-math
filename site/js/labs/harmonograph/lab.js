// Harmonograph lab: the definition the lab frame mounts, the canvas view and the lesson.
//
// The stage shows the whole curve the lab will draw, dimmed, and over it the part the pen
// has covered so far. Marks on the bottom and left edges show the two pendulums on their own.
// Colour runs along the curve with time.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { stageCanvas, beginFrame, caption, captionSize, INK } from '../shared/stage-canvas.js';
import {
  createHarmonograph, closure, span, pen, semitones, intervalName, frequencies,
  TAU, SPEED, MAX_SPAN, FADE,
} from './model.js';
import { harmonographExplore } from '../../explore/harmonograph.js';

/** The curve is stroked in this many colour runs. */
const RUNS = 96;

const num = (v, places = 3) => String(Number(Number(v).toFixed(places))).replace('-', '−');
const timeText = (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));

/** The closing time in words, for the readout and the text under the stage. */
function closureText(c) {
  if (c.kind === 'still') return 'does not move';
  if (c.kind === 'damped') return 'never closes';
  return `closed, period ${c.period >= 100 ? c.period.toFixed(1) : c.period.toFixed(3)}`;
}

function closureSentence(p) {
  const c = closure(p);
  const [fx, fy] = frequencies(p);
  if (c.kind === 'still') return 'Both frequencies are 0, so neither pendulum swings and the pen stays where it is. There is no period to give.';
  if (c.kind === 'damped') {
    const each = Math.exp(-p.damping * TAU);
    return `With damping ${num(p.damping)} every swing is smaller than the last, so the curve never closes. After each 2π of time it is ${(each * 100).toFixed(1)}% of the size it was.`;
  }
  const circuits = c.circuits;
  const times = Number.isInteger(circuits) ? circuits : Number(circuits.toFixed(3));
  const period = times === 1 ? '2π' : `2π × ${times}`;
  if (fx === 0 || fy === 0) return `One pendulum has frequency 0 and stands still, so the pen swings along a straight line. It repeats after t = ${period} ≈ ${timeText(c.period)}.`;
  return `No damping, and frequencies ${num(fx)} and ${num(fy)}: the curve closes exactly after t = ${period} ≈ ${timeText(c.period)}${p.detune !== 0 ? ', because in thousandths the two frequencies are whole numbers' : ''}.`;
}

function createView({ stage, aux, api }) {
  const verdict = h('p', { class: 'hint hg-verdict' });
  aux.append(verdict);
  let palette = api.getPalette?.() ?? PALETTES[0];
  // Two off-screen layers: the whole curve dimmed, and the part drawn so far. The second is
  // only ever added to while the pen moves forward, so a long curve costs little per frame.
  const ghost = document.createElement('canvas');
  const trail = document.createElement('canvas');
  let ghostKey = '';
  let trailKey = '';
  let trailTo = 0;
  const surface = stageCanvas(stage, api, () => { ghostKey = ''; trailKey = ''; });
  const { g } = surface;

  const reach = (S) => S * 0.41;

  function layer(canvas) {
    const px = Math.round(surface.size * surface.dpr);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const c = canvas.getContext('2d');
    c.setTransform(surface.dpr, 0, 0, surface.dpr, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    return c;
  }

  /** Stroke points from..to of the curve on a layer, in colour runs along the whole curve. */
  function strokeCurve(c, shape, from, to, width, alpha) {
    if (to <= from) return;
    const S = surface.size;
    const R = reach(S);
    const per = Math.max(1, Math.ceil(shape.n / RUNS));
    c.lineWidth = width;
    for (let start = Math.floor(from / per) * per; start < to; start += per) {
      const a = Math.max(from, start);
      const b = Math.min(to, start + per);
      c.strokeStyle = colourAt(palette, Math.min(1, start / shape.n), alpha);
      c.beginPath();
      c.moveTo(S / 2 + shape.points[2 * a] * R, S / 2 - shape.points[2 * a + 1] * R);
      for (let i = a + 1; i <= b; i++) c.lineTo(S / 2 + shape.points[2 * i] * R, S / 2 - shape.points[2 * i + 1] * R);
      c.stroke();
    }
  }

  function draw(sim) {
    const S = surface.size;
    if (!S) return;
    const p = sim.params;
    const shape = sim.curve;
    const line = Math.max(1, S / 350);
    const key = `${JSON.stringify(p)}|${S}|${surface.dpr}|${palette.id}`;

    if (ghostKey !== key) {
      ghostKey = key;
      const c = layer(ghost);
      c.clearRect(0, 0, S, S);
      strokeCurve(c, shape, 0, shape.n, line * 0.9, shape.n > 6000 ? 0.22 : 0.34);
    }
    // how much of the curve the pen has covered
    const whole = api.reducedMotion && sim.time === 0;
    const upTo = whole ? shape.n : Math.min(shape.n, Math.floor((sim.tau / shape.length) * shape.n + 1e-9));
    if (trailKey !== key || upTo < trailTo) {
      trailKey = key;
      trailTo = 0;
      layer(trail).clearRect(0, 0, S, S);
    }
    if (upTo > trailTo) {
      const c = layer(trail);
      strokeCurve(c, shape, trailTo, upTo, line * 1.5, shape.n > 6000 ? 0.8 : 1);
      trailTo = upTo;
    }

    beginFrame(surface, palette.bg);
    const R = reach(S);
    const c0 = S / 2;
    // the frame the swings fill at full size
    g.strokeStyle = INK.line;
    g.lineWidth = 1;
    g.strokeRect(c0 - R + 0.5, c0 - R + 0.5, 2 * R - 1, 2 * R - 1);
    g.drawImage(ghost, 0, 0, S, S);
    g.drawImage(trail, 0, 0, S, S);

    // the pen and the two pendulums on their own
    const [x, y] = sim.pen;
    const px = c0 + x * R;
    const py = c0 - y * R;
    const edge = c0 + R + S * 0.025;
    const left = c0 - R - S * 0.025;
    g.strokeStyle = 'rgba(232, 236, 248, 0.2)';
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px, edge);
    g.moveTo(px, py);
    g.lineTo(left, py);
    g.stroke();
    g.fillStyle = INK.text;
    g.beginPath();
    g.arc(px, edge, Math.max(2.5, line * 2.6), 0, TAU);
    g.arc(left, py, Math.max(2.5, line * 2.6), 0, TAU);
    g.fill();
    g.fillStyle = palette.accent;
    g.globalAlpha = 0.25;
    g.beginPath();
    g.arc(px, py, Math.max(7, line * 7), 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(px, py, Math.max(3, line * 3.2), 0, TAU);
    g.fill();

    const font = captionSize(S);
    const pad = S * 0.02;
    const [fx, fy] = frequencies(p);
    const c = sim.closure;
    caption(g, `${num(fx)} : ${num(fy)} · phase ${num(p.phase, 0)}°`, pad, pad, font, { colour: palette.accent });
    caption(g, closureText(c), S - pad, pad, font, { align: 'right' });
    const drawn = Math.min(sim.tau, shape.length);
    caption(g, `t = ${timeText(drawn)} of ${timeText(shape.length)}${sim.tau > shape.length ? ' drawn' : ''}`, S - pad, S - S * 0.012, font, { align: 'right', baseline: 'bottom', colour: INK.faint, weight: 400 });
    describe(p, shape);
  }

  function describe(p, shape) {
    const c = closure(p);
    let text = closureSentence(p);
    if (c.kind === 'damped') {
      text += shape.cut
        ? ` The drawing stops at t = ${timeText(shape.length)}, when the swings are still ${(Math.exp(-p.damping * shape.length) * 100).toFixed(0)}% of their first size. The curve itself goes on.`
        : ` The drawing stops at t = ${timeText(shape.length)}, when the swings are down to ${FADE * 100}% of their first size. The curve itself goes on towards the centre for ever.`;
    } else if (c.kind === 'closed' && shape.cut) {
      text += ` That is too long to draw: the picture stops at t = ${timeText(shape.length)}, before the curve has closed.`;
    }
    text += ` The curve is drawn as ${shape.n.toLocaleString('en-GB')} short straight lines, coloured from the start of the palette to its end as time passes.`;
    if (verdict.textContent !== text) verdict.textContent = text;
  }

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    simChanged() {
      trailKey = '';
      api.requestDraw();
    },
  };
}

/**
 * Music: each pendulum plays a note every time it starts a new swing. The two notes stand in
 * the same ratio as the two frequencies, to the nearest semitone, and so do the two rhythms.
 */
export const harmonographMusic = {
  hint: 'Each pendulum plays its own note once a swing. The notes are a true interval on the chromatic scale; other scales bend it. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'The sideways pendulum starts a new swing', to: 'One note, on the left' },
    { from: 'The up and down pendulum starts a new swing', to: 'One note, on the right' },
    { from: 'The ratio of the two frequencies', to: 'The interval between the two notes, to the nearest semitone on the chromatic scale: 2 to 3 is a fifth, 1 to 2 an octave. The rhythms are in the same ratio' },
    { from: 'The size of the swings, which damping shrinks', to: 'Loudness and brightness. A pendulum with frequency 0 never sounds' },
  ],
  notes(events, sim) {
    if (!events || events.length === 0) return null;
    const pitch = semitones(sim.params);
    const notes = [];
    for (const e of events) {
      const degree = pitch[e.axis === 'x' ? 0 : 1];
      if (degree === null || !(e.size > 0.02)) continue;
      notes.push({
        degree,
        gain: 0.06 + 0.22 * e.size,
        pan: e.axis === 'x' ? -0.5 : 0.5,
        timbre: 0.08 + 0.5 * e.size,
        length: 0.45,
      });
    }
    return notes.length ? notes : null;
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set up a case.');
  /** The largest distance between the pen at t and at t + T, over a spread of times. */
  const gap = (p, T) => {
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      const t = i * 0.173;
      const [x1, y1] = pen(t, p);
      const [x2, y2] = pen(t + T, p);
      worst = Math.max(worst, Math.abs(x1 - x2), Math.abs(y1 - y2));
    }
    return worst;
  };
  function setup(label, params) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        api.setParams(params);
        const p = api.getSim().params;
        const c = closure(p);
        let text = closureSentence(p);
        if (c.kind === 'closed') {
          const off = gap(p, c.period);
          text += ` Checked at 200 times: after one period the pen is back within ${off < 1e-9 ? 'a billionth' : off.toExponential(1)} of where it was.`;
        } else if (c.kind === 'damped') {
          text += ` Checked at 200 times: 2π later the pen is up to ${gap(p, TAU).toFixed(3)} away from where it was.`;
        }
        result.textContent = text;
      },
    }, label);
  }
  const still = { phase: 0, damping: 0, detune: 0 };
  el.append(
    h('p', {}, 'Each button sets up one case from the proof and checks it by computing the pen position one period later. Press Reset and Play to see the pen draw it.'),
    h('div', { class: 'row wrap' },
      setup('2 and 3: closes at 2π', { ...still, freqX: 2, freqY: 3 }),
      setup('4 and 6: closes at π', { ...still, freqX: 4, freqY: 6 }),
      setup('2 and 3.01: a hundred times longer', { ...still, freqX: 2, freqY: 3, detune: 0.01 }),
      setup('Damped: never closes', { ...still, freqX: 2, freqY: 3, damping: 0.02 }),
      setup('0 and 0: no swing', { ...still, freqX: 0, freqY: 0 })),
    result,
    h('h4', {}, 'What decides it'),
    h('ul', {},
      h('li', {}, 'With no damping the curve closes when both pendulums have made a whole number of swings at the same moment. For whole-number frequencies that first happens at 2π divided by their greatest common divisor.'),
      h('li', {}, 'The sliders move in steps of a thousandth, so every detuned pair is still a pair of fractions and still closes, sometimes only after a very long time. A truly irrational ratio never would.'),
      h('li', {}, `The lab draws at most t = ${timeText(MAX_SPAN)}, one hundred circuits of 2π, and says so when it stops early.`)),
  );
}

export const harmonographLab = {
  id: 'harmonograph',
  title: 'Harmonograph',
  stageLabel: 'A looping curve drawn by a pen that two pendulums move, one sideways and one up and down. Marks on the bottom and left edges show each pendulum on its own.',
  defaultSeed: '1',
  usesSeed: false, // nothing here is random
  defaultSound: { scale: 'chromatic' }, // so that the two notes are the true interval
  stepSeconds: 0.05,
  stepLabel: (sim) => `The pen is at time ${sim.tau.toFixed(1)}, and the swings are ${(sim.size * 100).toFixed(0)}% of their first size.`,

  params: [
    {
      id: 'freqX', label: 'Sideways frequency, f₁', min: 0, max: 10, step: 1, value: 2,
      format: (v) => String(v),
      hint: (p) => (p.freqX === 0
        ? 'At 0 this pendulum does not swing: the pen keeps the sideways position the phase gives it.'
        : `The sideways pendulum makes ${p.freqX} ${p.freqX === 1 ? 'swing' : 'swings'} in a time of 2π.`),
    },
    {
      id: 'freqY', label: 'Up and down frequency, f₂', min: 0, max: 10, step: 1, value: 3,
      format: (v) => String(v),
      hint: (p) => {
        const name = p.detune === 0 ? intervalName(p.freqX, p.freqY) : '';
        const [, fy] = frequencies(p);
        if (fy === 0) return 'With the detuning this frequency is 0: the pendulum does not swing.';
        return `With the detuning it swings at ${num(fy)}.${name ? ` Heard as notes, ${Math.min(p.freqX, p.freqY)} to ${Math.max(p.freqX, p.freqY)} is ${name}.` : ''}`;
      },
    },
    {
      id: 'phase', label: 'Phase, p', min: 0, max: 360, step: 1, value: 45,
      format: (v) => `${v}°`,
      hint: () => 'The head start of the sideways pendulum. It changes the shape of the figure but not whether it closes.',
    },
    {
      id: 'damping', label: 'Damping, d', min: 0, max: 0.1, step: 0.001, value: 0.012,
      format: (v) => v.toFixed(3),
      hint: (p) => (p.damping === 0
        ? 'No friction: the swings never shrink.'
        : `Friction. After each 2π of time the swings are ${(Math.exp(-p.damping * TAU) * 100).toFixed(1)}% of the size they were.`),
    },
    {
      id: 'detune', label: 'Detuning, δ', min: -0.2, max: 0.2, step: 0.001, value: 0.006,
      format: (v) => (v > 0 ? '+' : '') + v.toFixed(3).replace('-', '−'),
      hint: (p) => (p.detune === 0
        ? 'Added to the second frequency. At 0 the two frequencies are whole numbers.'
        : 'Added to the second frequency. The figure no longer quite repeats on each pass, so it drifts.'),
    },
  ],
  basic: ['freqX', 'freqY', 'damping'],

  presets: [
    { label: 'Fifth, 2 : 3', params: { freqX: 2, freqY: 3, phase: 45, damping: 0, detune: 0 }, note: 'No damping, no detuning. The pen retraces one closed figure every 2π, and the two notes are a perfect fifth.' },
    { label: 'Octave, 1 : 2', params: { freqX: 1, freqY: 2, phase: 0, damping: 0, detune: 0 }, note: 'One swing against two: a figure of eight on its side, closed after 2π.' },
    { label: 'Third, 4 : 5', params: { freqX: 4, freqY: 5, phase: 0, damping: 0, detune: 0 }, note: 'Four swings against five. The curve touches the left and right edges 4 times each, and the top and bottom 5 times each.' },
    { label: 'Unison', params: { freqX: 1, freqY: 1, phase: 90, damping: 0, detune: 0 }, note: 'Equal frequencies a quarter swing apart: a circle. Change the phase and it flattens into an ellipse.' },
    { label: 'Slow drift', params: { freqX: 2, freqY: 3, phase: 45, damping: 0, detune: 0.01 }, note: 'Detuned by 0.01. The figure shifts a little on each pass and takes 100 circuits to close.' },
    { label: 'Spiral in', params: { freqX: 2, freqY: 3, phase: 45, damping: 0.02, detune: 0 }, note: 'Damping 0.02. Each pass is about 88% of the size of the one before, so the line never meets itself.' },
    { label: 'Shell', params: { freqX: 2, freqY: 3, phase: 45, damping: 0.012, detune: 0.006 }, note: 'A little damping and a little detuning together, as on a real machine: the figure turns as it shrinks.' },
    { label: 'Rosette', params: { freqX: 3, freqY: 3, phase: 90, damping: 0.008, detune: 0.02 }, note: 'Almost equal frequencies. The circle slowly leans into an ellipse and back as it spirals in.' },
  ],

  readouts: [
    { id: 'closes', label: 'Curve', primary: true },
    { id: 'ratio', label: 'Frequencies' },
    { id: 'time', label: 'Pen time t' },
    { id: 'size', label: 'Swing size' },
  ],
  readout(sim) {
    const [fx, fy] = frequencies(sim.params);
    return {
      closes: closureText(sim.closure),
      ratio: `${num(fx)} : ${num(fy)}`,
      time: timeText(sim.tau),
      size: `${(sim.size * 100).toFixed(0)}%`,
    };
  },

  describe: (p) => `${p.freqX} : ${num(p.freqY + p.detune)} · phase ${p.phase}° · damping ${p.damping}`,

  createSim: ({ params }) => createHarmonograph({ params }),
  createView,
  music: harmonographMusic,
  explore: harmonographExplore,
  lesson: { title: 'When does the line come back?', render: renderLesson },
};
