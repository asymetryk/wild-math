// Superformula lab: the definition the lab frame mounts, the canvas view and the lesson.
//
// The stage shows the outline scaled so that its largest finite radius just fits, with a
// dashed circle at r = 1 for size. The whole outline is always there, dimmed; Play sweeps a
// pen round it and brightens the part it has passed. The strip under the stage plots the
// same radius against the direction, unrolled.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import { stageCanvas, beginFrame, caption, captionSize, fold, INK } from '../shared/stage-canvas.js';
import {
  createSuperformula, radius, outline, turnsToClose, symmetryOrder, equalHalves,
  TAU, TURN_SECONDS, TICKS_PER_TURN,
} from './model.js';
import { superformulaExplore } from '../../explore/superformula.js';

/** Colour runs per full turn: the outline is stroked in this many pieces. */
const RUNS = 48;
const SUPER = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

const num = (v) => String(Number(Number(v).toFixed(2))).replace('-', '−');
/** A radius for people: three decimals, or powers of ten when it is very large or very small. */
export function formatRadius(r) {
  if (!Number.isFinite(r)) return '–';
  if (r === 0) return '0';
  if (r >= 0.001 && r < 100000) return r.toFixed(3);
  const [mantissa, exponent] = r.toExponential(1).split('e');
  return `${mantissa} × 10${[...String(Number(exponent))].map((ch) => SUPER[ch]).join('')}`;
}
const turnsText = (turns) => (turns === 1 ? '1 turn' : `${turns} turns`);
const symmetryText = (order) => (order === 0 ? 'any turn' : order === 1 ? 'none' : `${order}-fold`);
const negative = (p) => p.n2 < 0 || p.n3 < 0;

/** Why the outline needs the number of turns it does. */
function closingSentence(p) {
  const turns = turnsToClose(p);
  const order = symmetryOrder(p);
  const whole = Number.isInteger(p.m);
  if (p.m === 0) return 'With m = 0 the radius is the same in every direction, so the outline is a circle.';
  if (equalHalves(p)) {
    return whole
      ? `The cosine and sine halves are alike, so the outline closes in one turn and looks the same after a rotation of 360°/${order}.`
      : `m is not a whole number, so one turn does not close the outline. It closes after ${turnsText(turns)}, with ${symmetryText(order)} symmetry.`;
  }
  if (!whole) return `The two halves differ and m is not a whole number: the outline closes only after ${turnsText(turns)}.`;
  return p.m % 2 === 0
    ? `The two halves differ, but m is even, so the outline still closes in one turn. It repeats ${order === 1 ? 'once' : `${order} times`} in that turn.`
    : 'The two halves differ and m is odd. After one turn the cosine and sine have swapped places, so the pen is not back at its start: it needs 2 turns.';
}

function createView({ stage, aux, api }) {
  const plot = document.createElement('canvas');
  plot.className = 'sf-plot';
  plot.setAttribute('role', 'img');
  const plotTitle = h('p', { class: 'plot-title' }, 'The radius r against the direction φ, unrolled');
  const verdict = h('p', { class: 'hint sf-verdict' });
  aux.append(plotTitle, plot, verdict);
  const pg = plot.getContext('2d');
  let palette = api.getPalette?.() ?? PALETTES[0];
  let geometry = { shape: null, size: 0, xy: null };
  const surface = stageCanvas(stage, api);
  const { g } = surface;
  function sizePlot() {
    plot.width = Math.round(plot.clientWidth * surface.dpr);
    plot.height = Math.round(plot.clientHeight * surface.dpr);
    api.requestDraw();
  }
  new ResizeObserver(sizePlot).observe(aux);

  /** Screen positions of the outline's points; NaN where the radius was skipped. */
  function positions(shape, S) {
    if (geometry.shape === shape && geometry.size === S) return geometry;
    const scale = shape.empty ? 0 : (S * 0.42) / shape.max;
    const xy = new Float32Array(2 * (shape.n + 1));
    for (let i = 0; i <= shape.n; i++) {
      const phi = (i * TAU) / shape.perTurn;
      xy[2 * i] = S / 2 + shape.r[i] * scale * Math.cos(phi);
      xy[2 * i + 1] = S / 2 - shape.r[i] * scale * Math.sin(phi);
    }
    geometry = { shape, size: S, xy, scale };
    return geometry;
  }

  /** Add points from..to (inclusive) to the current path, lifting the pen over skipped points. */
  function trace(xy, from, to) {
    let down = false;
    for (let i = from; i <= to; i++) {
      const x = xy[2 * i];
      if (Number.isNaN(x)) { down = false; continue; }
      if (down) g.lineTo(x, xy[2 * i + 1]);
      else g.moveTo(x, xy[2 * i + 1]);
      down = true;
    }
  }

  function strokeRuns(shape, xy, upTo, width, alpha) {
    const per = shape.perTurn / RUNS;
    g.lineWidth = width;
    for (let k = 0; k * per < upTo; k++) {
      const from = Math.round(k * per);
      const to = Math.min(upTo, Math.round((k + 1) * per));
      g.strokeStyle = colourAt(palette, fold((k + 0.5) / RUNS), alpha);
      g.beginPath();
      trace(xy, from, to);
      g.stroke();
    }
  }

  function draw(sim) {
    const S = surface.size;
    if (!S) return;
    beginFrame(surface, palette.bg);
    const p = sim.params;
    const shape = sim.shape;
    const { xy, scale } = positions(shape, S);
    const font = captionSize(S);
    const pad = S * 0.035;
    const c = S / 2;
    const line = Math.max(1, S / 350);

    if (shape.empty) {
      caption(g, 'No radius above 0 at these settings:', c, c - font * 0.8, font, { align: 'center', colour: INK.warn });
      caption(g, 'there is nothing to draw.', c, c + font * 0.6, font, { align: 'center', colour: INK.warn });
    } else {
      // r = 1, for size
      const one = scale;
      if (one >= 10 && one <= S * 0.5) {
        g.setLineDash([4, 5]);
        g.strokeStyle = INK.line;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(c, c, one, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      g.lineJoin = 'round';
      g.lineCap = 'round';
      // the body of the shape
      g.fillStyle = colourAt(palette, 0.5, 0.1);
      g.beginPath();
      let started = false;
      for (let i = 0; i <= shape.n; i++) {
        if (Number.isNaN(xy[2 * i])) continue;
        if (started) g.lineTo(xy[2 * i], xy[2 * i + 1]);
        else g.moveTo(xy[2 * i], xy[2 * i + 1]);
        started = true;
      }
      g.closePath();
      g.fill();
      // the whole outline, dimmed, then the part the pen has passed
      strokeRuns(shape, xy, shape.n, line, 0.38);
      const upTo = api.reducedMotion && sim.time === 0 ? shape.n : sim.drawn;
      if (upTo > 0) {
        strokeRuns(shape, xy, upTo, line * 5.5, 0.16);
        strokeRuns(shape, xy, upTo, line * 2.1, 1);
      }
      // the hand
      const r = sim.penRadius;
      const phi = sim.phi;
      const reach = Number.isNaN(r) ? S * 0.45 : r * scale;
      g.strokeStyle = palette.accent;
      g.globalAlpha = Number.isNaN(r) ? 0.35 : 0.8;
      g.lineWidth = 1.25;
      if (Number.isNaN(r)) g.setLineDash([3, 5]);
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(c + reach * Math.cos(phi), c - reach * Math.sin(phi));
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      if (!Number.isNaN(r)) {
        g.fillStyle = palette.accent;
        g.beginPath();
        g.arc(c + reach * Math.cos(phi), c - reach * Math.sin(phi), Math.max(3, line * 3.4), 0, TAU);
        g.fill();
      }
      g.fillStyle = INK.faint;
      g.beginPath();
      g.arc(c, c, 1.6, 0, TAU);
      g.fill();
      if (one >= 24 && one <= S * 0.5) caption(g, 'r = 1', c + one * 0.72 + 3, c - one * 0.72 - 3, font * 0.92, { colour: INK.faint, weight: 400, baseline: 'bottom' });
    }

    caption(g, `m ${num(p.m)} · n₁ ${num(p.n1)} · n₂ ${num(p.n2)} · n₃ ${num(p.n3)}`, pad, pad, font, { colour: palette.accent });
    caption(g, `a ${num(p.a)} · b ${num(p.b)}`, pad, pad + font * 1.45, font, { colour: palette.accent });
    caption(g, `closes in ${turnsText(shape.turns)}`, S - pad, pad, font, { align: 'right' });
    if (!shape.empty) caption(g, `largest radius ${formatRadius(shape.max)}, drawn to fit`, pad, S - pad, font, { baseline: 'bottom', colour: INK.faint, weight: 400 });
    if (shape.skipped > 0 && !shape.empty) caption(g, `${shape.skipped} points skipped`, S - pad, S - pad, font, { align: 'right', baseline: 'bottom', colour: INK.warn });

    drawPlot(sim, shape);
    describe(p, shape);
  }

  function drawPlot(sim, shape) {
    const dpr = surface.dpr;
    const w = plot.width / dpr;
    const ht = plot.height / dpr;
    if (!w || !ht) return;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.clearRect(0, 0, w, ht);
    const left = 6;
    const right = w - 6;
    const top = 8;
    const bottom = ht - 16;
    pg.strokeStyle = '#2a3557';
    pg.lineWidth = 1;
    pg.beginPath();
    pg.moveTo(left, bottom + 0.5);
    pg.lineTo(right, bottom + 0.5);
    pg.stroke();
    pg.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    pg.fillStyle = '#9aa6c4';
    pg.textBaseline = 'top';
    pg.textAlign = 'left';
    pg.fillText('φ = 0°', left, bottom + 3);
    pg.textAlign = 'right';
    pg.fillText(`${360 * shape.turns}°`, right, bottom + 3);
    if (shape.empty) return;
    const X = (i) => left + (i / shape.n) * (right - left);
    const Y = (r) => bottom - (r / shape.max) * (bottom - top);
    // each full turn gets a faint divider
    pg.strokeStyle = 'rgba(163, 174, 203, 0.25)';
    for (let k = 1; k < shape.turns; k++) {
      pg.beginPath();
      pg.moveTo(X(k * shape.perTurn), top);
      pg.lineTo(X(k * shape.perTurn), bottom);
      pg.stroke();
    }
    pg.strokeStyle = colourAt(palette, 0.35);
    pg.lineWidth = 1.5;
    pg.lineJoin = 'round';
    pg.beginPath();
    let down = false;
    for (let i = 0; i <= shape.n; i++) {
      const r = shape.r[i];
      if (Number.isNaN(r)) { down = false; continue; }
      if (down) pg.lineTo(X(i), Y(r));
      else pg.moveTo(X(i), Y(r));
      down = true;
    }
    pg.stroke();
    // where the pen is
    const total = shape.turns * TAU;
    const at = ((sim.phi % total) / total) * shape.n;
    pg.strokeStyle = palette.accent;
    pg.lineWidth = 1.5;
    pg.beginPath();
    pg.moveTo(X(at), top - 4);
    pg.lineTo(X(at), bottom);
    pg.stroke();
  }

  function describe(p, shape) {
    let text;
    if (shape.empty) {
      text = 'With these settings the formula gives no radius above 0 in any direction, so there is nothing to draw. Raise n₂ or n₃ above 0, or move m off 0.';
    } else {
      const flat = shape.max - shape.min <= 1e-9 * shape.max;
      text = flat
        ? `The radius is ${formatRadius(shape.max)} in every direction: a circle.`
        : `The radius runs from ${formatRadius(shape.min)} to ${formatRadius(shape.max)}.`;
      text += ` The picture is scaled so that the largest radius just fits. ${closingSentence(p)}`;
      if (negative(p)) text += ' A negative exponent makes the bracket infinite where its cosine or sine is 0. The radius there is 0, so the outline touches the centre.';
      if (shape.skipped > 0) text += ` ${shape.skipped} of ${shape.n + 1} points had no finite radius and were skipped.`;
    }
    text += ` The outline is a polygon through ${shape.n} computed points.`;
    if (verdict.textContent !== text) verdict.textContent = text;
    const label = `The radius against the direction over ${turnsText(shape.turns)}. ${text}`;
    if (plot.getAttribute('aria-label') !== label) plot.setAttribute('aria-label', label);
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
 * Music: sixteen notes a turn. The radius under the pen picks the note, so a circle is one
 * repeated note and a star is a tune that repeats once for every arm.
 */
export const superformulaMusic = {
  hint: 'The pen plays the radius it passes, sixteen notes a turn. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: `The pen passes one of ${TICKS_PER_TURN} evenly spaced directions`, to: `One beat, ${TICKS_PER_TURN / TURN_SECONDS} a second` },
    { from: 'The radius in that direction, between the smallest and the largest', to: 'Which note: the smallest radius is the root, the largest the top note. A circle repeats one note' },
    { from: 'How fast the radius is changing there', to: 'Timbre: pure where the outline is round, bright on a steep flank' },
    { from: 'A direction where the radius is not a finite number', to: 'Silence for that beat' },
  ],
  notes(events) {
    if (!events || events.length === 0) return null;
    const notes = [];
    for (const e of events) {
      if (e.level === null) continue;
      notes.push({
        degree: unitToDegree(e.level, 11),
        gain: 0.22,
        pan: Math.cos(e.phi) * 0.7,
        timbre: 0.1 + 0.7 * e.slope,
        length: 0.3,
      });
    }
    return notes.length ? notes : null;
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set up a case.');
  function setup(label, params, say) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        api.setParams(params);
        result.textContent = say(api.getSim().params);
      },
    }, label);
  }
  const base = { m: 5, n1: 2, n2: 7, n3: 7, a: 1, b: 1 };
  const at = (turnCount, p) => formatRadius(radius(turnCount * TAU, p));
  el.append(
    h('p', {}, 'Each button sets up one case from the proof and reads the radius straight from the formula. Press Reset and Play to see the pen go round.'),
    h('div', { class: 'row wrap' },
      setup('Circle', { ...base, n2: 2, n3: 2 }, (p) => {
        const s = outline(p);
        let worst = 0;
        for (const r of s.r) worst = Math.max(worst, Math.abs(r - 1));
        return `Exponents 2, 2, 2 with a = b = 1. Over ${s.n} directions the radius is never further from 1 than ${worst === 0 ? '0' : worst.toExponential(0)}, which is rounding error. Move m and n₁: nothing changes.`;
      }),
      setup('Five arms', base, (p) => `Five equal arms. Between two arms r = ${at(0, p)}; at an arm tip, φ = 36°, r = ${formatRadius(radius(TAU / 10, p))}.`),
      setup('Odd and uneven', { ...base, b: 1.2 }, (p) => `b = 1.2 and m = 5. The radius is ${at(0, p)} at the start, ${at(1, p)} after one turn and ${at(2, p)} after two: the outline closes only after ${turnsText(turnsToClose(p))}.`),
      setup('Even and uneven', { ...base, m: 6, b: 1.2 }, (p) => `b = 1.2 and m = 6. The radius is ${at(0, p)} at the start and ${at(1, p)} after one turn: closed in ${turnsText(turnsToClose(p))}, with ${symmetryText(symmetryOrder(p))} symmetry.`),
      setup('Negative exponents', { m: 6, n1: 2, n2: -2, n3: -2, a: 1, b: 1 }, (p) => {
        const s = outline(p);
        return `n₂ = n₃ = −2. Where the cosine or sine is 0 the bracket is infinite and the radius is ${formatRadius(s.min)}. The largest radius is ${formatRadius(s.max)}, and ${s.skipped === 0 ? 'no point' : `${s.skipped} points`} had to be skipped.`;
      })),
    result,
    h('h4', {}, 'Where the formula breaks'),
    h('ul', {},
      h('li', {}, 'n₁ = 0, a = 0 and b = 0 mean dividing by zero. The sliders stop short of them.'),
      h('li', {}, 'With a negative n₂ or n₃ the bracket is infinite in a few directions. Raised to the power −1/n₁ that gives a radius of 0, which is drawn: the outline pinches to the centre.'),
      h('li', {}, 'Any radius that still comes out as not a finite number is skipped, the pen lifts over the gap, and the picture is scaled to the largest finite radius.')),
  );
}

const exponentHint = (name, part, zero) => (p) => (p[name] < 0
  ? `Negative: the ${part} part is infinite where the ${part} is 0. The radius there is 0 and the outline touches the centre.`
  : `The exponent on the ${part} part. ${zero}`);

export const superformulaLab = {
  id: 'superformula',
  title: 'Superformula',
  stageLabel: 'A closed outline around the centre, drawn from one formula for the radius in each direction. A hand sweeps round it and a dashed circle marks radius 1.',
  defaultSeed: '1',
  usesSeed: false, // nothing here is random
  stepSeconds: TURN_SECONDS / TICKS_PER_TURN,
  stepLabel: (sim) => {
    const r = sim.penRadius;
    return `The pen is at ${Math.round((sim.phi * 360) / TAU)} degrees, where the radius is ${Number.isNaN(r) ? 'not a finite number' : formatRadius(r)}.`;
  },

  params: [
    {
      id: 'm', label: 'Symmetry number, m', min: 0, max: 20, step: 0.5, value: 5,
      format: num,
      hint: (p) => (p.m === 0
        ? 'With m = 0 nothing changes as the pen goes round: a circle.'
        : `The cosine and sine parts swap over ${num(p.m)} times in one turn. ${closingSentence(p)}`),
    },
    {
      id: 'n1', label: 'Overall exponent, n₁', min: 0.2, max: 20, step: 0.1, value: 2,
      format: (v) => v.toFixed(1),
      hint: () => 'Small values exaggerate every bump, large ones flatten them. At 0 the formula has no value, so the slider stops at 0.2.',
    },
    {
      id: 'n2', label: 'Cosine exponent, n₂', min: -8, max: 20, step: 0.1, value: 7,
      format: (v) => v.toFixed(1).replace('-', '−'),
      hint: exponentHint('n2', 'cosine', 'Equal to n₃, with a = b, the arms all match.'),
    },
    {
      id: 'n3', label: 'Sine exponent, n₃', min: -8, max: 20, step: 0.1, value: 7,
      format: (v) => v.toFixed(1).replace('-', '−'),
      hint: exponentHint('n3', 'sine', 'Different from n₂, every other arm changes.'),
    },
    {
      id: 'a', label: 'Cosine scale, a', min: 0.2, max: 3, step: 0.05, value: 1,
      format: (v) => v.toFixed(2),
      hint: () => 'Divides the cosine. At 0 that would be dividing by zero, so the slider stops at 0.2.',
    },
    {
      id: 'b', label: 'Sine scale, b', min: 0.2, max: 3, step: 0.05, value: 1,
      format: (v) => v.toFixed(2),
      hint: (p) => (p.a === p.b ? 'Divides the sine. Equal to a here.' : 'Divides the sine. It differs from a, so the two halves of the formula are no longer alike.'),
    },
  ],
  basic: ['m', 'n2', 'n3'],

  presets: [
    { label: 'Five arms', params: { m: 5, n1: 2, n2: 7, n3: 7, a: 1, b: 1 }, note: 'Five equal arms. The radius is 1 between the arms and about 2.378 at each tip.' },
    { label: 'Circle', params: { m: 5, n1: 2, n2: 2, n3: 2, a: 1, b: 1 }, note: 'Exponents 2, 2, 2 with a = b = 1: the radius is 1 in every direction, whatever m and n₁ are.' },
    { label: 'Square', params: { m: 4, n1: 1, n2: 1, n3: 1, a: 1, b: 1 }, note: 'Every exponent 1 and m = 4: a square standing on its corner, with radius 0.707 at 45°.' },
    { label: 'Squircle', params: { m: 4, n1: 4, n2: 4, n3: 4, a: 1, b: 1 }, note: 'Every exponent 4 and m = 4: a superellipse, between a circle and a square.' },
    { label: 'Uneven five', params: { m: 5, n1: 2, n2: 7, n3: 7, a: 1, b: 1.2 }, note: 'b = 1.2 makes the halves differ. With odd m the pen needs two turns: watch it miss its start after the first.' },
    { label: 'Three pairs', params: { m: 6, n1: 2, n2: 7, n3: 7, a: 1, b: 1.2 }, note: 'The same uneven halves with m = 6. One turn closes it again, and the six arms come in three pairs.' },
    { label: 'Petals', params: { m: 6, n1: 2, n2: -2, n3: -2, a: 1, b: 1 }, note: 'Negative exponents. Where the cosine or sine is 0 the radius is 0, so every petal runs into the centre.' },
    { label: 'Seven and a half', params: { m: 7.5, n1: 2, n2: 7, n3: 7, a: 1, b: 1 }, note: 'm is not a whole number, so one turn does not close the outline. The second turn does, and the arms cross.' },
  ],

  readouts: [
    { id: 'turns', label: 'Closes after', primary: true },
    { id: 'range', label: 'Radius' },
    { id: 'symmetry', label: 'Symmetry' },
    { id: 'skipped', label: 'Points skipped' },
  ],
  readout(sim) {
    const s = sim.shape;
    const flat = s.max - s.min <= 1e-9 * s.max;
    return {
      turns: turnsText(s.turns),
      range: s.empty ? '–' : flat ? formatRadius(s.max) : `${formatRadius(s.min)}–${formatRadius(s.max)}`,
      symmetry: s.empty ? '–' : flat ? 'any turn' : symmetryText(symmetryOrder(sim.params)),
      skipped: s.skipped === 0 ? 'none' : String(s.skipped),
    };
  },

  describe: (p) => `m ${num(p.m)} · n ${num(p.n1)}, ${num(p.n2)}, ${num(p.n3)} · a ${num(p.a)} · b ${num(p.b)}`,

  createSim: ({ params }) => createSuperformula({ params }),
  createView,
  music: superformulaMusic,
  explore: superformulaExplore,
  lesson: { title: 'Circles, arms and the two turns of an odd m', render: renderLesson },
};
