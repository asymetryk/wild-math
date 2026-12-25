// Fibonacci and friends: the definition the lab frame mounts, the canvas view and the lesson.
//
// The stage has three bands. The bars are the actual terms. The strip is their remainders,
// which are the notes. The squares and quarter circles at the bottom are decoration.

import { h } from '../../core/dom.js';
import { colourAt, rgbAt, PALETTES } from '../../core/palettes.js';
import { residueToDegree } from '../../core/music.js';
import {
  createRecurrence, dominantRoot, rootLowerBound, startingTerms, spiralSquares, spiralBounds,
  equationText, formatExact, formatShort, formatRatio, subscript,
  MIN_ORDER, MAX_ORDER, MAX_TERMS, CUSTOM_LIMIT, BEAT, PERIOD_LIMIT,
} from './model.js';
import { recurrencesExplore } from '../../explore/recurrences.js';

const INK = { text: 'rgba(232, 236, 248, 0.78)', faint: 'rgba(232, 236, 248, 0.38)', line: 'rgba(163, 174, 203, 0.28)', warn: '#ff9a8b' };
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const STRIP_CELLS = 24;
const HALF_PI = Math.PI / 2;

const smooth = (x) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v); };
const lerp = (a, b, p) => a + (b - a) * p;
const term = (n) => `a${subscript(n)}`;
const customOf = (p) => Array.from({ length: MAX_ORDER }, (_, i) => p[`c${i}`]);
const seedText = (p) => startingTerms(p.start, p.order, customOf(p)).map((v) => formatExact(v)).join(', ');
const residueColour = (palette, r, m, alpha = 1) => colourAt(palette, m > 1 ? r / (m - 1) : 0.5, alpha);

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const plot = document.createElement('canvas');
  plot.className = 'rec-plot';
  plot.setAttribute('role', 'img');
  const plotTitle = h('p', { class: 'plot-title' });
  const verdict = h('p', { class: 'hint rec-verdict' });
  const tableBody = h('tbody');
  const tableWrap = h('div', { class: 'rec-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Table of the terms shown, their ratios and remainders' },
    h('table', { class: 'rec-table' },
      h('thead', {}, h('tr', {},
        h('th', { scope: 'col' }, 'n'),
        h('th', { scope: 'col' }, 'Term aₙ'),
        h('th', { scope: 'col' }, 'aₙ ÷ aₙ₋₁'),
        h('th', { scope: 'col', class: 'rec-mod' }, 'mod'))),
      tableBody));
  aux.append(plotTitle, plot, verdict, tableWrap);

  const g = canvas.getContext('2d');
  const pg = plot.getContext('2d');
  let dpr = 1;
  let size = 0;
  let palette = api.getPalette?.() ?? PALETTES[0];
  let tableKey = '';
  let spiralCache = { list: null, offset: 0 };

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    plot.width = Math.round(plot.clientWidth * dpr);
    plot.height = Math.round(plot.clientHeight * dpr);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);
  new ResizeObserver(resize).observe(aux);

  /** How far the next term has grown in, 0 to 1. It rises over the second half of each wait. */
  function arriving(sim) {
    if (sim.shown >= sim.count || api.reducedMotion) return 0;
    return smooth((sim.phase - 0.5) / 0.5);
  }

  function draw(sim) {
    if (!size) return;
    const params = api.getParams();
    const S = size;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, S, S);
    const pad = S * 0.04;
    const font = Math.max(10.5, S * 0.031);
    const p = arriving(sim);
    drawBars(sim, params, { x: pad, y: pad, w: S - 2 * pad, h: S * 0.36 }, font, p);
    drawStrip(sim, { x: pad, y: S * 0.425, w: S - 2 * pad, h: S * 0.1 }, font);
    drawSpiral(sim, { x: pad, y: S * 0.555, w: S - 2 * pad, h: S * 0.445 - pad }, font, p);
    drawPlot(sim);
    updateTable(sim);
  }

  function caption(text, x, y, font, colour = INK.text, align = 'left') {
    g.font = `600 ${font}px ${SANS}`;
    g.textBaseline = 'top';
    g.textAlign = align;
    g.fillStyle = colour;
    g.fillText(text, x, y);
    g.textAlign = 'left';
  }

  // ---------- the terms themselves
  function drawBars(sim, params, box, font, p) {
    const { shown, count, values, residues, modulus } = sim;
    const log = params.scale === 'log';
    const f = log ? (v) => Math.sign(v) * Math.log2(1 + Math.abs(v)) : (v) => v;
    const extent = (n) => {
      let pos = 0;
      let neg = 0;
      for (let i = 0; i < n; i++) {
        const v = f(values[i]);
        if (v > pos) pos = v;
        if (-v > neg) neg = -v;
      }
      return [pos, neg];
    };
    const now = extent(shown);
    const next = shown < count ? extent(shown + 1) : now;
    const pos = lerp(now[0], next[0], p);
    const neg = lerp(now[1], next[1], p);
    const total = pos + neg;

    const newest = shown - 1;
    const label = `${term(newest)} = ${formatShort(sim.terms[newest], 12)}`;
    caption(label, box.x + box.w, box.y, font, palette.accent, 'right');
    const room = box.w - g.measureText(label).width - 8;
    let title = `Terms ${term(0)} to ${term(newest)}, ${log ? 'log scale' : 'to scale'}`;
    g.font = `600 ${font}px ${SANS}`;
    if (g.measureText(title).width > room) title = log ? 'Terms, log scale' : 'Terms, to scale';
    caption(title, box.x, box.y, font);

    const top = box.y + font * 1.7;
    const bottom = box.y + box.h - font * 1.25; // leaves a row for the term numbers
    const height = bottom - top;
    const baseline = total > 0 ? top + (height * pos) / total : bottom;
    const slot = box.w / count;
    const width = Math.max(1, slot * 0.74);

    // term numbers along the bottom, and a faint mark for each term still to come
    const every = count <= 12 ? 2 : count <= 30 ? 5 : 10;
    g.font = `${Math.max(9, font * 0.85)}px ${MONO}`;
    g.textBaseline = 'top';
    g.textAlign = 'center';
    g.fillStyle = INK.faint;
    for (let i = 0; i < count; i += every) g.fillText(String(i), box.x + slot * (i + 0.5), bottom + 3);
    g.textAlign = 'left';
    g.fillStyle = INK.line;
    g.fillRect(box.x, Math.round(baseline), box.w, 1);

    for (let i = 0; i < Math.min(count, shown + 1); i++) {
      const arrivingBar = i === shown;
      if (arrivingBar && p <= 0) break;
      const x = box.x + slot * i + (slot - width) / 2;
      const scaled = total > 0 ? (f(values[i]) * height) / total : 0;
      const alpha = arrivingBar ? 0.35 + 0.4 * p : 1;
      g.fillStyle = i === newest ? palette.accent : residueColour(palette, residues[i], modulus, alpha);
      if (values[i] === 0) {
        // a zero term has no height: mark where it stands
        g.fillRect(x, baseline - 1, width, 2);
        continue;
      }
      // bars thinner than a pixel are drawn one pixel tall so that small terms stay visible
      const hgt = Math.max(1, Math.abs(scaled) * (arrivingBar ? p : 1));
      if (scaled >= 0) g.fillRect(x, baseline - hgt, width, hgt);
      else g.fillRect(x, baseline, width, hgt);
    }
  }

  // ---------- remainders: the notes
  function drawStrip(sim, box, font) {
    const { tail, modulus, index } = sim;
    const n = Math.min(STRIP_CELLS, tail.length);
    const first = index - n + 1;
    caption(`Remainders mod ${modulus} of ${term(first)} to ${term(index)}: the notes`, box.x, box.y, font);
    const top = box.y + font * 1.6;
    const cell = box.w / STRIP_CELLS;
    const height = Math.max(12, box.h - font * 1.6);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.min(cell * 0.62, height * 0.62)}px ${MONO}`;
    for (let j = 0; j < n; j++) {
      const r = tail[tail.length - n + j];
      const x = box.x + cell * j;
      g.fillStyle = residueColour(palette, r, modulus, r === 0 ? 1 : 0.8);
      g.fillRect(x + 0.75, top, cell - 1.5, height);
      if (cell >= 11) {
        // dark digits on light cells and light digits on dark ones
        const [red, green, blue] = rgbAt(palette, modulus > 1 ? r / (modulus - 1) : 0.5);
        g.fillStyle = 0.299 * red + 0.587 * green + 0.114 * blue > 125 ? palette.bg : '#ffffff';
        g.fillText(String(r), x + cell / 2, top + height / 2 + 0.5);
      }
      if (j === n - 1) {
        g.strokeStyle = palette.accent;
        g.lineWidth = 2;
        g.strokeRect(x + 0.75, top - 1, cell - 1.5, height + 2);
      }
    }
    g.fillStyle = INK.line;
    for (let j = n; j < STRIP_CELLS; j++) g.fillRect(box.x + cell * j + 0.75, top + height - 2, cell - 1.5, 2);
    g.textAlign = 'left';
  }

  // ---------- decoration: squares and quarter circles
  function spiralOffset(sim) {
    if (spiralCache.list === sim.terms) return spiralCache.offset;
    // Choose the starting direction that makes the finished figure wider than tall.
    const all = spiralSquares(normalised(sim.values, sim.count), -sim.count * HALF_PI);
    const box = spiralBounds(all);
    const offset = box && box.maxY - box.minY > (box.maxX - box.minX) * 1.02 ? HALF_PI : 0;
    spiralCache = { list: sim.terms, offset };
    return offset;
  }

  function normalised(values, n) {
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(values[i]));
    return Array.from({ length: n }, (_, i) => (max > 0 ? values[i] / max : 0));
  }

  function drawSpiral(sim, box, font, p) {
    const { shown, count, values, residues, modulus, order } = sim;
    const fits = order === 2 ? '' : ' (they overlap)';
    caption(`Decoration, not a plot: squares with these sides${roomy(box) ? fits : ''}`, box.x, box.y, font);
    const area = { x: box.x, y: box.y + font * 1.8, w: box.w, h: box.h - font * 1.8 };
    const n = Math.min(count, shown + (p > 0 ? 1 : 0));
    // The whole figure turns a quarter turn back for each term, so the newest square always
    // arrives on the same side and the shape is seen to repeat.
    const squares = spiralSquares(normalised(values, n), spiralOffset(sim) - (shown + p) * HALF_PI);
    const a = spiralBounds(squares, shown);
    const b = spiralBounds(squares, n);
    const from = a ?? b;
    if (!from) {
      g.font = `${font}px ${SANS}`;
      g.fillStyle = INK.faint;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillText('Every term so far is 0, so there is nothing to draw.', area.x + area.w / 2, area.y + area.h / 2);
      g.textAlign = 'left';
      return;
    }
    const to = b ?? from;
    const minX = lerp(from.minX, to.minX, p);
    const maxX = lerp(from.maxX, to.maxX, p);
    const minY = lerp(from.minY, to.minY, p);
    const maxY = lerp(from.maxY, to.maxY, p);
    const scale = Math.min(area.w / (maxX - minX), area.h / (maxY - minY)) * 0.96;
    const ox = area.x + area.w / 2 - ((minX + maxX) / 2) * scale;
    const oy = area.y + area.h / 2 - ((minY + maxY) / 2) * scale;
    const X = (x) => ox + x * scale;
    const Y = (y) => oy + y * scale;

    g.save();
    g.beginPath();
    g.rect(box.x - 1, area.y - 1, box.w + 2, area.h + 2);
    g.clip();
    g.lineJoin = 'round';
    for (const sq of squares) {
      const side = sq.side * scale;
      if (side < 0.4) continue;
      const alpha = sq.index === shown ? p : 1;
      const r = residues[sq.index];
      g.beginPath();
      g.moveTo(X(sq.centre[0]), Y(sq.centre[1]));
      g.lineTo(X(sq.from[0]), Y(sq.from[1]));
      g.lineTo(X(sq.corner[0]), Y(sq.corner[1]));
      g.lineTo(X(sq.to[0]), Y(sq.to[1]));
      g.closePath();
      g.fillStyle = residueColour(palette, r, modulus, 0.2 * alpha);
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = residueColour(palette, r, modulus, 0.75 * alpha);
      g.stroke();
      if (side > 26 && alpha > 0.6) {
        const text = formatShort(sim.terms[sq.index], 7);
        g.font = `600 ${Math.max(9, Math.min(15, side * 0.22))}px ${MONO}`;
        if (g.measureText(text).width < side * 0.86) {
          g.fillStyle = residueColour(palette, r, modulus, 0.9 * alpha);
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(text, X((sq.centre[0] + sq.corner[0]) / 2), Y((sq.centre[1] + sq.corner[1]) / 2));
          g.textAlign = 'left';
        }
      }
    }
    // the quarter circles, drawn over the squares
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (const sq of squares) {
      const radius = sq.side * scale;
      if (radius < 0.4) continue;
      g.globalAlpha = sq.index === shown ? p : 1;
      g.strokeStyle = palette.accent;
      g.beginPath();
      g.arc(X(sq.centre[0]), Y(sq.centre[1]), radius, sq.startAngle, sq.endAngle, sq.turn < 0);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();
  }
  /** True when the stage is wide enough for the longer caption. */
  const roomy = (box) => box.w >= 300;

  // ---------- ratio of neighbours against the largest root
  function drawPlot(sim) {
    const w = plot.width / dpr;
    const ht = plot.height / dpr;
    const { shown, count, ratios, root, residues, modulus } = sim;
    const title = `Ratio of neighbours aₙ ÷ aₙ₋₁. Dashed line: the largest root, ${root.toFixed(4)}.`;
    if (plotTitle.textContent !== title) {
      plotTitle.textContent = title;
      plot.setAttribute('aria-label', `${title} Each point is one ratio of two neighbouring terms.`);
    }
    const latest = sim.latestRatio();
    let text;
    if (sim.allZero) text = 'Every term is 0, so there is no ratio to take. Nothing converges here.';
    else if (latest === null) text = `${term(shown - 2)} is 0, so ${term(shown - 1)} ÷ ${term(shown - 2)} has no value. It is shown as a dash, not as a number.`;
    else {
      const gap = Math.abs(latest - root);
      text = `The newest ratio is ${gap < 1e-6 ? 'less than 0.000001' : gap.toFixed(6)} away from the largest root. With whole-number starts that are not all 0 the gap always shrinks to nothing.`;
    }
    if (verdict.textContent !== text) verdict.textContent = text;
    if (!w || !ht) return;

    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.clearRect(0, 0, w, ht);
    const left = 40;
    const right = w - 6;
    const top = 10;
    const bottom = ht - 18;
    let lo = root - 0.75;
    let hi = root + 0.75;
    for (let i = 1; i < shown; i++) {
      const r = ratios[i];
      if (r === null) continue;
      lo = Math.min(lo, r);
      hi = Math.max(hi, r);
    }
    lo = Math.max(lo, root - 4);
    hi = Math.min(hi, root + 4);
    const y = (v) => bottom - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (bottom - top);
    const x = (i) => left + ((i - 0.5) / Math.max(1, count - 1)) * (right - left);

    pg.font = `11px ${MONO}`;
    pg.textBaseline = 'middle';
    pg.textAlign = 'right';
    pg.fillStyle = '#9aa6c4';
    pg.strokeStyle = '#2a3557';
    pg.lineWidth = 1;
    for (const tick of [lo, hi]) {
      pg.fillText(formatRatio(tick, 2), left - 6, y(tick));
      pg.beginPath();
      pg.moveTo(left, y(tick));
      pg.lineTo(right, y(tick));
      pg.stroke();
    }
    // term numbers under the axis
    pg.textAlign = 'center';
    pg.textBaseline = 'top';
    const every = count <= 12 ? 2 : count <= 30 ? 5 : 10;
    for (let i = every; i < count; i += every) pg.fillText(String(i), x(i), bottom + 4);

    // the largest root
    pg.setLineDash([5, 4]);
    pg.strokeStyle = palette.accent;
    pg.lineWidth = 1.5;
    pg.beginPath();
    pg.moveTo(left, y(root));
    pg.lineTo(right, y(root));
    pg.stroke();
    pg.setLineDash([]);
    pg.textAlign = 'right';
    pg.textBaseline = 'middle';
    pg.fillStyle = palette.accent;
    if (Math.abs(y(root) - y(lo)) > 9 && Math.abs(y(root) - y(hi)) > 9) pg.fillText(root.toFixed(2), left - 6, y(root));

    // the ratios: a line through neighbours that both exist, a point for each, a dash where there is none
    pg.strokeStyle = 'rgba(232, 236, 248, 0.45)';
    pg.lineWidth = 1.25;
    pg.beginPath();
    let pen = false;
    for (let i = 1; i < shown; i++) {
      const r = ratios[i];
      if (r === null) { pen = false; continue; }
      if (pen) pg.lineTo(x(i), y(r));
      else pg.moveTo(x(i), y(r));
      pen = true;
    }
    pg.stroke();
    const dot = count > 40 ? 2.2 : 3;
    for (let i = 1; i < shown; i++) {
      const r = ratios[i];
      if (r === null) {
        pg.fillStyle = INK.warn;
        pg.fillRect(x(i) - 4, bottom - 6, 8, 2);
        continue;
      }
      const clipped = r < lo || r > hi;
      pg.fillStyle = i === shown - 1 ? palette.accent : residueColour(palette, residues[i], modulus);
      pg.beginPath();
      if (clipped) {
        // off the chart: an arrowhead at the edge instead of a point
        const edge = r > hi ? top : bottom;
        const back = r > hi ? 7 : -7;
        pg.moveTo(x(i), edge);
        pg.lineTo(x(i) - 4, edge + back);
        pg.lineTo(x(i) + 4, edge + back);
      } else {
        pg.arc(x(i), y(r), dot, 0, Math.PI * 2);
      }
      pg.fill();
    }
    pg.textAlign = 'left';
  }

  // ---------- the same numbers as a table
  function updateTable(sim) {
    const key = `${sim.terms.length}|${sim.seeds.join(',')}|${sim.modulus}|${sim.shown}`;
    if (key === tableKey) return;
    const grew = key.slice(0, key.lastIndexOf('|')) === tableKey.slice(0, tableKey.lastIndexOf('|'));
    tableKey = key;
    const rows = [];
    for (let i = 0; i < sim.shown; i++) {
      const r = sim.ratios[i];
      const noValue = i > 0 && r === null;
      rows.push(h('tr', {},
        h('th', { scope: 'row' }, String(i)),
        h('td', {}, formatExact(sim.terms[i])),
        h('td', { class: noValue ? 'rec-none' : null, title: noValue ? 'No value: the term before is 0' : null },
          i === 0 ? '' : noValue ? '– (÷ 0)' : formatRatio(r)),
        h('td', { class: 'rec-mod' }, String(sim.residues[i]))));
    }
    tableBody.replaceChildren(...rows);
    if (grew) tableWrap.scrollTop = tableWrap.scrollHeight;
    else tableWrap.scrollTop = 0;
  }

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    simChanged() {
      tableKey = '';
      api.requestDraw();
    },
  };
}

/**
 * Music: each new term is one beat. Its remainder after dividing by the modulus picks the
 * note, a multiple of the modulus is an accent, and the tone is bright while the ratio is
 * still far from its limit and pure once it has settled.
 */
export const recurrencesMusic = {
  hint: 'Each new term plays one note, chosen by its remainder. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'Each new term of the sequence', to: `One beat, a term every ${BEAT} seconds` },
    { from: 'The term’s remainder after dividing by the modulus m', to: 'Which note of the scale: remainder 0 is the root, 1 the next note up, and so on' },
    { from: 'A term that is a multiple of m (remainder 0)', to: 'An accent: the root played with the note m steps above it' },
    { from: 'How far the term’s ratio to its neighbour is from the largest root', to: 'Timbre: bright while the ratio still wobbles, a pure tone once it has settled' },
  ],
  notes(events, sim) {
    if (!events || events.length === 0) return null;
    const m = sim.modulus;
    const notes = [];
    for (const event of events.slice(-2)) {
      const timbre = 0.08 + 0.8 * event.gap;
      if (event.residue === 0) {
        notes.push({ degree: 0, gain: 0.34, pan: 0, timbre: Math.max(0.3, timbre), length: 0.5 });
        notes.push({ degree: m, gain: 0.2, pan: 0, timbre: Math.max(0.3, timbre), length: 0.5 });
      } else {
        notes.push({
          degree: residueToDegree(event.residue, m),
          gain: 0.24,
          pan: m > 1 ? (event.residue / (m - 1)) * 1.2 - 0.6 : 0,
          timbre,
          length: 0.3,
        });
      }
    }
    return notes;
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to set up a start.');
  const zeros = Object.fromEntries(Array.from({ length: MAX_ORDER }, (_, i) => [`c${i}`, 0]));
  function setup(label, params, say) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        api.setParams(params);
        const sim = api.getSim();
        result.textContent = `${label}. ${say(sim)}`;
      },
    }, label);
  }
  const closing = (sim) => {
    const r = sim.ratios[sim.count - 1];
    return r === null ? 'The last ratio has no value.' : `By ${term(sim.count - 1)} the ratio is ${formatRatio(r)} and the largest root is ${sim.root.toFixed(6)}.`;
  };
  el.append(
    h('p', {}, 'Each button sets up one start for the rule. Compare the table under the picture with what the proof says. Press Reset to see the terms arrive one by one again.'),
    h('div', { class: 'row wrap' },
      setup('Fibonacci 0, 1', { order: 2, start: 'standard', terms: 20 }, (sim) => `The first terms are ${sim.terms.slice(0, 6).join(', ')}. ${closing(sim)}`),
      setup('Tribonacci 0, 0, 1', { order: 3, start: 'standard', terms: 20 }, (sim) => `The first terms are ${sim.terms.slice(0, 7).join(', ')}. ${closing(sim)}`),
      setup('Through zero: −3, 2', { ...zeros, order: 2, start: 'custom', c0: -3, c1: 2, terms: 20 }, (sim) => `Term ${term(4)} is exactly 0, so ${term(5)} ÷ ${term(4)} is shown as a dash. ${closing(sim)}`),
      setup('Backwards: 13, −8', { ...zeros, order: 2, start: 'custom', c0: 13, c1: -8, terms: 24, scale: 'log' }, (sim) => `The early ratios sit near −0.618, the other root ψ, while the terms shrink. Whole numbers cannot stay on that root, so growth takes over. ${closing(sim)}`),
      setup('All zeros', { ...zeros, order: 2, start: 'custom', terms: 20 }, () => 'Every term is 0 and every ratio is a dash. This is the only whole-number start whose ratio does not converge.')),
    result,
    h('h4', {}, 'When does the ratio converge?'),
    h('ul', {},
      h('li', {}, 'Every sequence obeying the rule is a mix of powers of the roots of the characteristic equation. One root is larger than 1. All the others are smaller than 1 in size, so their part fades.'),
      h('li', {}, 'If the largest root has any share in the mix, the ratio of neighbours tends to it. Early ratios can be negative, or missing where a term is 0.'),
      h('li', {}, 'A start with no share of the largest root, such as 1, ψ for Fibonacci, keeps the ratio away from it for ever. Such starts are never whole numbers apart from all zeros: the terms would shrink towards 0, and whole numbers cannot do that without being 0.'),
      h('li', {}, 'So with the whole-number starts this lab offers, the ratio always converges unless every term is 0.')),
  );
}

const customField = (i) => ({
  id: `c${i}`,
  label: `Start ${term(i)}`,
  min: -CUSTOM_LIMIT, max: CUSTOM_LIMIT, step: 1,
  value: [1, 3, 0, 0, 0, 0, 0, 0][i],
  format: (v) => formatExact(BigInt(v)),
  visible: (p) => p.start === 'custom' && i < p.order,
  hint: () => `Starting term ${term(i)}: any whole number from −${CUSTOM_LIMIT} to ${CUSTOM_LIMIT}. Negative numbers and 0 are fine.`,
});

export const recurrencesLab = {
  id: 'recurrences',
  title: 'Fibonacci and friends',
  stageLabel: 'Top: bars showing the terms of the sequence. Middle: a strip of their remainders, which are the notes. Bottom: a decorative spiral of squares whose sides are the terms.',
  defaultSeed: '1',
  usesSeed: false, // nothing here is random
  stepSeconds: BEAT,
  stepLabel: (sim) => (sim.index < sim.count
    ? `Term ${term(sim.index)} is ${formatExact(sim.terms[sim.index])}.`
    : `All ${sim.count} terms are shown. The remainders carry on: term ${sim.index} leaves ${sim.tail.at(-1)}.`),

  params: [
    {
      id: 'order', label: 'Terms added, k', min: MIN_ORDER, max: MAX_ORDER, step: 1, value: 2,
      format: (v) => String(v),
      hint: (p) => `Each term is the sum of the previous ${p.order}. Characteristic equation ${equationText(p.order)}. Its largest root is about ${dominantRoot(p.order).toFixed(6)}, between ${rootLowerBound(p.order)} and 2.`,
    },
    {
      id: 'start', label: 'Starting terms', type: 'select', value: 'standard',
      options: [
        { value: 'standard', label: 'Standard: 0, …, 0, 1' },
        { value: 'lucas', label: 'Lucas: 2, 1 (k, 1, 3, 7, … for larger k)' },
        { value: 'ones', label: 'All ones' },
        { value: 'custom', label: 'Custom: choose them below' },
      ],
      hint: (p) => (startingTerms(p.start, p.order, customOf(p)).every((v) => v === 0n)
        ? 'Starts 0 throughout. Every term is 0, no ratio exists, and nothing converges.'
        : `Starts ${seedText(p)}. The ratio of neighbours tends to the largest root. Where the lower term is 0 the ratio has no value and is shown as a dash.`),
    },
    ...Array.from({ length: MAX_ORDER }, (_, i) => customField(i)),
    {
      id: 'terms', label: 'Terms shown, n', min: 8, max: MAX_TERMS, step: 1, value: 20,
      format: (v) => String(v),
      hint: () => `How many terms the picture and the table show. Play adds one every ${BEAT} seconds and Step adds one. Terms are exact whole numbers, however large.`,
    },
    {
      id: 'modulus', label: 'Modulus for the music, m', min: 2, max: 12, step: 1, value: 5,
      format: (v) => String(v),
      hint: (p) => `Each term is divided by ${p.modulus} and the remainder picks the note and the colour. The remainders carry on after the picture is full, and always repeat.`,
    },
    {
      id: 'scale', label: 'Bar heights', type: 'select', value: 'linear',
      options: [
        { value: 'linear', label: 'To scale' },
        { value: 'log', label: 'Log scale' },
      ],
      hint: (p) => (p.scale === 'log'
        ? 'Bar height is the logarithm of 1 + the size of the term, below the line for negative terms. Steady growth by a fixed factor shows as a straight slope.'
        : 'Bar height is the term itself. Bars that would be thinner than a pixel are drawn one pixel tall, and a 0 is a flat mark on the line.'),
    },
  ],
  basic: ['order', 'terms', 'modulus'],

  presets: [
    { label: 'Fibonacci', params: { order: 2, start: 'standard', terms: 20 }, note: 'Each bar is the sum of the two before it. The ratio of neighbours closes in on 1.618 from alternate sides.' },
    { label: 'Lucas', params: { order: 2, start: 'lucas', terms: 20 }, note: 'The same rule from a different start, 2 then 1. The terms differ but the ratio heads for the same number.' },
    { label: 'Tribonacci', params: { order: 3, start: 'standard', terms: 20 }, note: 'Each term adds the previous three. The ratio settles near 1.839, and the decorative squares no longer fit together.' },
    { label: 'Six at a time', params: { order: 6, start: 'standard', terms: 24, scale: 'log' }, note: 'Six terms added each time. On the log scale the bars climb a straight slope, and the ratio is close to 2.' },
    { label: 'Through zero', params: { order: 2, start: 'custom', c0: -3, c1: 2, terms: 16 }, note: 'Starts −3, 2. The fifth term is exactly 0, so the next ratio has no value and is shown as a dash.' },
    { label: 'Backwards', params: { order: 2, start: 'custom', c0: 13, c1: -8, terms: 24, scale: 'log' }, note: 'Starts 13, −8. The signs alternate and the terms shrink to 0, then the usual growth takes over.' },
    { label: 'All zeros', params: { order: 2, start: 'custom', c0: 0, c1: 0, terms: 12 }, note: 'Every term is 0, so no ratio exists anywhere. This is the one start where nothing converges.' },
    { label: 'Clock of 7', params: { order: 2, start: 'standard', terms: 34, modulus: 7 }, note: 'Fibonacci with remainders after dividing by 7. Watch the strip: the pattern starts again every 16 terms.' },
  ],

  readouts: [
    { id: 'ratio', label: 'Ratio aₙ ÷ aₙ₋₁', primary: true },
    { id: 'root', label: 'Largest root' },
    { id: 'cycle', label: 'Remainder cycle' },
  ],
  readout(sim) {
    return {
      ratio: formatRatio(sim.latestRatio()),
      root: sim.root.toFixed(6),
      cycle: sim.period === null ? `${PERIOD_LIMIT / 1000}k+ terms` : sim.period === 1 ? '1 term' : `${sim.period} terms`,
    };
  },

  describe: (p) => `k ${p.order} · starts ${seedText(p)} · ${p.terms} terms · mod ${p.modulus}`,

  createSim: ({ params }) => createRecurrence({ params }),
  createView,
  music: recurrencesMusic,
  explore: recurrencesExplore,
  lesson: { title: 'Why the ratio settles, and when it does not', render: renderLesson },
};
