// Three-body lab: the definition the lab frame mounts, the canvas view with its launch
// arrows and plots, and the music.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import { createThreeBody, integrate, SCENE_MASSES, TRAIL, H } from './model.js';
import { threeBodyExplore } from '../../explore/three-body.js';

const COLORS = { track: '#2a3557', text: '#9aa6c4', ink: 'rgba(232, 236, 248, 0.86)' };
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const PLOT_SPAN = 30; // model time units shown in the plots
const PLOT_LOW = -12; // powers of ten at the bottom and top of the twin plot
const PLOT_HIGH = 2;
const SAMPLE_EVERY = 4; // frame steps between plot samples
const ARROW = 0.5; // length of a launch arrow, in model units, for a speed of 1
const GRAB = 24; // pixels around an arrowhead that count as touching it
const PREVIEW_STEPS = 400;
const PREVIEW_H = 0.01;

const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const power = (n) => `10${String(n).split('').map((c) => SUPERSCRIPT[c] ?? c).join('')}`;

/** A small quantity as a mantissa and a power of ten, or a dash if it is not a usable number. */
export function formatSmall(value) {
  if (!Number.isFinite(value) || value < 0) return '–';
  if (value === 0) return '0';
  if (value >= 0.1 && value < 1000) return value.toFixed(value < 10 ? 2 : 1);
  let exponent = Math.floor(Math.log10(value));
  let mantissa = value / 10 ** exponent;
  if (mantissa >= 9.95) { mantissa = 1; exponent++; }
  return `${mantissa.toFixed(1)}×${power(exponent)}`;
}

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const round3 = (v) => Math.round(v * 1000) / 1000;
const round2 = (v) => Math.round(v * 100) / 100;
const PAIR_NAMES = ['1 and 2', '1 and 3', '2 and 3'];
const PAIR_SHORT = ['1–2', '1–3', '2–3'];

const DEFAULT_CAMERA = { auto: true, x: 0, y: 0, span: 1.7 };

/** A valid camera from whatever was stored: missing or odd fields fall back to the default. */
export function cleanCamera(camera) {
  const source = camera && typeof camera === 'object' ? camera : {};
  const pick = (key, low, high) => (typeof source[key] === 'number' && Number.isFinite(source[key]) ? clamp(source[key], low, high) : DEFAULT_CAMERA[key]);
  return { auto: source.auto !== false, x: pick('x', -200, 200), y: pick('y', -200, 200), span: pick('span', 0.02, 400) };
}

/** The line-ups as the digits people see: "3 2 1 3 2 1". */
export const wordText = (word, most = 12) => (word.length ? word.slice(-most).map((b) => b + 1).join(' ') : 'none yet');

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const plot = document.createElement('canvas');
  plot.className = 'plot';
  plot.setAttribute('role', 'img');
  const plotTitle = h('p', { class: 'plot-title' }, '');

  let camera = { ...DEFAULT_CAMERA };
  const fit = { x: 0, y: 0, span: DEFAULT_CAMERA.span, fresh: true };
  /** What is on screen now: the automatic fit, or the person's own view. */
  const shown = () => (camera.auto ? fit : camera);
  function moveCamera({ dx = 0, dy = 0, zoom = 1 }) {
    const from = shown();
    camera = cleanCamera({ auto: false, x: round3(from.x + dx * from.span), y: round3(from.y + dy * from.span), span: round3(from.span / zoom) });
    api.markChanged();
  }
  const key = (label, name, change) => h('button', {
    type: 'button', class: 'btn', 'aria-label': name, title: name, onclick: () => moveCamera(change),
  }, label);
  aux.append(
    plotTitle,
    plot,
    h('div', { class: 'view-keys', role: 'group', 'aria-label': 'Move and zoom the view' },
      key('←', 'Move the view left', { dx: -0.2 }),
      key('→', 'Move the view right', { dx: 0.2 }),
      key('↑', 'Move the view up', { dy: 0.2 }),
      key('↓', 'Move the view down', { dy: -0.2 }),
      key('+', 'Zoom in', { zoom: 1.25 }),
      key('−', 'Zoom out', { zoom: 0.8 })),
    h('p', { class: 'plot-title view-note' }, 'Computed in fixed steps of 0.0025 time units by a fourth-order rule; the step is halved, as often as needed, while two bodies pass close. Gravity is never softened: if two bodies come closer than the smallest step can follow, the run stops and is launched again. A body counts as escaped when it is far out, moving away and fast enough not to fall back. That is a practical test, not a theorem.'),
  );

  const g = canvas.getContext('2d');
  const pg = plot.getContext('2d');
  let dpr = 1;
  let size = 0;
  let palette = api.getPalette?.() ?? PALETTES[0];
  let history = []; // [model time, log10 of the twin gap, d12, d13, d23]
  let sinceSample = 0;
  let seenSteps = 0;
  let flash = null; // the last line-up, drawn for a moment
  let plotMode = '';
  let preview = { key: '', paths: [] };
  const trail = new Float32Array(TRAIL * 12);

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    plot.width = Math.round(plot.clientWidth * dpr);
    plot.height = Math.round(plot.clientHeight * dpr);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  const bodyColour = (i, alpha = 1) => colourAt(palette, [0.05, 0.5, 0.95][i], alpha);
  const scale = () => (size * 0.46) / shown().span;
  const toScreen = (x, y) => [size / 2 + (x - shown().x) * scale(), size / 2 - (y - shown().y) * scale()];
  const toWorld = (px, py) => [shown().x + (px - size / 2) / scale(), shown().y - (py - size / 2) / scale()];
  const radius = (mass) => clamp(size * 0.021 * Math.cbrt(mass), 3.5, size * 0.06);

  /** Ease the automatic view towards the bodies still held together and their recent trails. */
  function follow(sim, count, shownSamples) {
    const state = sim.state;
    const masses = sim.masses;
    const gone = sim.status === 'escaped' ? sim.who : -1;
    let cx = 0;
    let cy = 0;
    let total = 0;
    for (let i = 0; i < 3; i++) {
      if (i === gone) continue;
      cx += masses[i] * state[2 * i];
      cy += masses[i] * state[2 * i + 1];
      total += masses[i];
    }
    cx /= total;
    cy /= total;
    let reach = 0;
    for (let i = 0; i < 3; i++) {
      if (i === gone) continue;
      reach = Math.max(reach, Math.abs(state[2 * i] - cx), Math.abs(state[2 * i + 1] - cy));
      for (let s = Math.max(0, count - shownSamples); s < count; s += 3) {
        reach = Math.max(reach, Math.abs(trail[s * 12 + 2 * i] - cx), Math.abs(trail[s * 12 + 2 * i + 1] - cy));
      }
    }
    const span = clamp(reach * 1.18 + 0.25, 0.5, 60);
    if (fit.fresh || api.reducedMotion) {
      fit.x = cx;
      fit.y = cy;
      fit.span = span;
      fit.fresh = false;
      return;
    }
    fit.x += (cx - fit.x) * 0.08;
    fit.y += (cy - fit.y) * 0.08;
    fit.span += (span - fit.span) * (span > fit.span ? 0.12 : 0.01);
  }

  function strokeTrail(count, from, offset, style, width, strength) {
    const points = count - from;
    if (points < 2) return;
    const buckets = 14;
    g.strokeStyle = style;
    g.lineWidth = width;
    for (let k = 0; k < buckets; k++) {
      const a = from + Math.floor((k * (points - 1)) / buckets);
      const b = from + Math.floor(((k + 1) * (points - 1)) / buckets);
      if (b <= a) continue;
      g.globalAlpha = strength * (0.08 + 0.92 * ((k + 1) / buckets) ** 1.6);
      g.beginPath();
      for (let s = a; s <= b; s++) {
        const [px, py] = toScreen(trail[s * 12 + offset], trail[s * 12 + offset + 1]);
        if (s === a) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** The first moments of the path from the current launch, for the dotted preview. */
  function previewPaths(sim) {
    const settings = sim.settings;
    const id = JSON.stringify([settings.scene, settings.m1, settings.m2, settings.m3, settings.speed, settings.kx1, settings.ky1, settings.kx2, settings.ky2, settings.kx3, settings.ky3]);
    if (id === preview.key) return preview.paths;
    const paths = [[], [], []];
    let y = sim.start();
    const masses = sim.masses;
    for (let step = 0; step < PREVIEW_STEPS; step += 4) {
      y = integrate(y, masses, PREVIEW_H, 4);
      if (!y.every((v) => Number.isFinite(v) && Math.abs(v) < 50)) break;
      for (let i = 0; i < 3; i++) paths[i].push(y[2 * i], y[2 * i + 1]);
    }
    preview = { key: id, paths };
    return paths;
  }

  const arrowsShown = (sim) => sim.fresh && api.paused;
  /** Where each body's arrowhead is, in model units. */
  function arrowTips(sim) {
    const y = sim.start();
    return [0, 1, 2].map((i) => [y[2 * i] + ARROW * y[6 + 2 * i], y[2 * i + 1] + ARROW * y[7 + 2 * i]]);
  }

  function drawArrows(sim) {
    const y = sim.start();
    const tips = arrowTips(sim);
    const editing = Number(api.getParams().edit) - 1;
    const paths = previewPaths(sim);
    g.lineWidth = 1.5;
    g.setLineDash([2, 5]);
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = bodyColour(i, 0.7);
      g.beginPath();
      g.moveTo(...toScreen(y[2 * i], y[2 * i + 1]));
      for (let k = 0; k < paths[i].length; k += 2) g.lineTo(...toScreen(paths[i][k], paths[i][k + 1]));
      g.stroke();
    }
    g.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const [bx, by] = toScreen(y[2 * i], y[2 * i + 1]);
      const [tx, ty] = toScreen(tips[i][0], tips[i][1]);
      g.strokeStyle = COLORS.ink;
      g.fillStyle = COLORS.ink;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(tx, ty);
      g.stroke();
      const angle = Math.atan2(ty - by, tx - bx);
      if (Math.hypot(tx - bx, ty - by) > 6) {
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(tx - 9 * Math.cos(angle - 0.45), ty - 9 * Math.sin(angle - 0.45));
        g.lineTo(tx - 9 * Math.cos(angle + 0.45), ty - 9 * Math.sin(angle + 0.45));
        g.closePath();
        g.fill();
      }
      // the handle: a ring to drag, solid for the body the sliders are showing
      g.lineWidth = i === editing ? 2.2 : 1.2;
      g.strokeStyle = i === editing ? palette.accent : COLORS.text;
      if (i !== editing) g.setLineDash([3, 3]);
      g.beginPath();
      g.arc(tx, ty, 11, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
  }

  function draw(sim) {
    if (!size) return;
    if (sim.steps < seenSteps) { history = []; sinceSample = 0; flash = null; fit.fresh = true; sample(sim); }
    seenSteps = sim.steps;
    const params = api.getParams();
    const count = sim.trail(trail);
    const shownSamples = Math.min(count, Math.round(params.trail));
    follow(sim, count, shownSamples);
    const from = count - shownSamples;
    const state = sim.state;
    const twin = sim.twinState;
    const masses = sim.masses;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, size, size);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // the centre of mass and the horizontal line through it (crossing it makes a tick)
    const [ox, oy] = toScreen(0, 0);
    g.strokeStyle = COLORS.track;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, oy);
    g.lineTo(size, oy);
    g.moveTo(ox, oy - 5);
    g.lineTo(ox, oy + 5);
    g.stroke();

    if (sim.twinOn) for (let i = 0; i < 3; i++) strokeTrail(count, from, 6 + 2 * i, palette.accent, 1, 0.55);
    for (let i = 0; i < 3; i++) strokeTrail(count, from, 2 * i, bodyColour(i), 2.2, 1);

    if (flash && !api.reducedMotion && performance.now() < flash.until) {
      g.strokeStyle = palette.accent;
      g.globalAlpha = 0.8;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(...toScreen(flash.x1, flash.y1));
      g.lineTo(...toScreen(flash.x2, flash.y2));
      g.stroke();
      g.globalAlpha = 1;
    }

    if (arrowsShown(sim)) drawArrows(sim);

    if (sim.twinOn) {
      g.strokeStyle = palette.accent;
      g.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const [px, py] = toScreen(twin[2 * i], twin[2 * i + 1]);
        g.beginPath();
        g.arc(px, py, radius(masses[i]) + 3, 0, Math.PI * 2);
        g.stroke();
      }
    }
    const font = Math.max(11, size * 0.032);
    g.font = `700 ${font}px ${MONO}`;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    for (let i = 0; i < 3; i++) {
      const [px, py] = toScreen(state[2 * i], state[2 * i + 1]);
      const r = radius(masses[i]);
      g.fillStyle = bodyColour(i);
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = palette.bg;
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = COLORS.ink;
      g.fillText(String(i + 1), px + r + 4, py - r - 2);
    }

    // captions, readable while the stage is pinned above the controls
    const distances = sim.pairDistances();
    const nearest = distances.indexOf(Math.min(...distances));
    g.font = `600 ${font}px ${MONO}`;
    g.textBaseline = 'top';
    g.fillStyle = palette.accent;
    g.fillText(`closest ${distances[nearest].toFixed(3)} (${PAIR_SHORT[nearest]})`, size * 0.04, size * 0.04);
    if (sim.status !== 'running') {
      g.fillStyle = COLORS.ink;
      g.fillText(sim.status === 'collided'
        ? `${PAIR_SHORT[sim.who]} too close: relaunch in ${Math.ceil(sim.holdSeconds)} s`
        : `body ${sim.who + 1} escaped: relaunch in ${Math.ceil(sim.holdSeconds)} s`, size * 0.04, size * 0.04 + font * 1.5);
    } else if (arrowsShown(sim)) {
      g.fillStyle = COLORS.ink;
      g.fillText('drag a ring to set a launch', size * 0.04, size * 0.04 + font * 1.5);
    }
    g.textBaseline = 'bottom';
    g.fillStyle = COLORS.text;
    g.fillText(`line-ups ${wordText(sim.word, 10)}`, size * 0.04, size * 0.965);

    drawPlot(sim);
  }

  function drawPlot(sim) {
    const mode = sim.twinOn ? 'twin' : 'pairs';
    if (mode !== plotMode) {
      plotMode = mode;
      const title = mode === 'twin'
        ? 'Distance between the system and its twin, in powers of ten, over the last 30 time units'
        : 'Distances between the bodies over the last 30 time units: 1–2, 1–3 and 2–3';
      plotTitle.textContent = title;
      plot.setAttribute('aria-label', title);
    }
    const w = plot.width / dpr;
    const ht = plot.height / dpr;
    if (!w || !ht) return;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.clearRect(0, 0, w, ht);
    const left = 34;
    const top = 8;
    const bottom = ht - 8;
    pg.font = `11px ${MONO}`;
    pg.textBaseline = 'middle';
    pg.fillStyle = COLORS.text;
    pg.strokeStyle = COLORS.track;
    pg.lineWidth = 1;
    const now = sim.modelTime;
    const recent = history.filter((entry) => now - entry[0] <= PLOT_SPAN);
    let high = 1;
    if (mode === 'pairs') for (const entry of recent) high = Math.max(high, entry[2], entry[3], entry[4]);
    const y = mode === 'twin'
      ? (value) => bottom - ((clamp(value, PLOT_LOW, PLOT_HIGH) - PLOT_LOW) / (PLOT_HIGH - PLOT_LOW)) * (bottom - top)
      : (value) => bottom - (clamp(value, 0, high) / high) * (bottom - top);
    const ticks = mode === 'twin' ? [-12, -8, -4, 0].map((tick) => [tick, tick === 0 ? '1' : power(tick)]) : [[0, '0'], [high, high.toFixed(high < 10 ? 1 : 0)]];
    for (const [value, label] of ticks) {
      pg.fillText(label, 2, y(value));
      pg.beginPath();
      pg.moveTo(left, y(value));
      pg.lineTo(w, y(value));
      pg.stroke();
    }
    if (recent.length < 2) return;
    const x = (time) => left + (1 - (now - time) / PLOT_SPAN) * (w - left - 2);
    pg.lineJoin = 'round';
    const line = (column, colour, width) => {
      pg.beginPath();
      recent.forEach((entry, index) => {
        if (index === 0) pg.moveTo(x(entry[0]), y(entry[column])); else pg.lineTo(x(entry[0]), y(entry[column]));
      });
      pg.strokeStyle = colour;
      pg.lineWidth = width;
      pg.stroke();
    };
    if (mode === 'twin') line(1, palette.accent, 2);
    else [2, 3, 4].forEach((column, index) => line(column, colourAt(palette, [0.15, 0.55, 0.95][index]), 1.6));
  }

  function sample(sim) {
    const gap = sim.twinGap();
    const distances = sim.pairDistances();
    history.push([sim.modelTime, gap > 0 && Number.isFinite(gap) ? Math.log10(gap) : PLOT_LOW, ...distances]);
    const most = 1200;
    if (history.length > most) history.splice(0, history.length - most + 100);
  }

  // ---------- pointer: drag an arrowhead to set a launch, otherwise pan; two fingers or the wheel zoom
  const pointers = new Map();
  let pinch = 0;
  let dragging = -1;
  const local = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  const spread = () => {
    const [p, q] = [...pointers.values()];
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  function grabbed(sim, px, py) {
    if (!arrowsShown(sim)) return -1;
    const editing = Number(api.getParams().edit) - 1;
    const tips = arrowTips(sim).map(([x, y]) => toScreen(x, y));
    let best = -1;
    let least = GRAB;
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(tips[i][0] - px, tips[i][1] - py) - (i === editing ? 0.5 : 0);
      if (d < least) { least = d; best = i; }
    }
    return best;
  }
  /** Move body i's arrowhead to a point on screen by changing its two extra-speed controls. */
  function dragArrow(i, px, py) {
    const sim = api.getSim();
    const y = sim.start();
    const masses = sim.masses;
    const total = masses[0] + masses[1] + masses[2];
    const [wx, wy] = toWorld(px, py);
    // Removing the drift of the centre of mass takes back the share m_i / M of any extra speed.
    const share = 1 - masses[i] / total;
    const params = api.getParams();
    const ids = [`kx${i + 1}`, `ky${i + 1}`];
    const wanted = [(wx - y[2 * i]) / ARROW, (wy - y[2 * i + 1]) / ARROW];
    const next = { edit: String(i + 1) };
    ids.forEach((id, axis) => {
      next[id] = clamp(round2(params[id] + (wanted[axis] - y[6 + 2 * i + axis]) / share), -1, 1);
    });
    if (next[ids[0]] !== params[ids[0]] || next[ids[1]] !== params[ids[1]] || params.edit !== next.edit) api.setParams(next);
  }
  canvas.addEventListener('pointerdown', (e) => {
    const [px, py] = local(e);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 1) dragging = grabbed(api.getSim(), px, py);
    else dragging = -1;
    if (pointers.size === 2) pinch = spread();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && dragging >= 0) {
      dragArrow(dragging, ...local(e));
    } else if (pointers.size === 1) {
      if (dx || dy) moveCamera({ dx: -dx / (size * 0.46), dy: dy / (size * 0.46) });
    } else if (pointers.size === 2) {
      const next = spread();
      if (pinch > 0 && next > 0) moveCamera({ zoom: next / pinch });
      pinch = next;
    }
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
    if (dragging >= 0) {
      dragging = -1;
      const p = api.getParams();
      const i = Number(p.edit);
      if (i >= 1) api.announce(`Body ${i}: extra speed ${p[`kx${i}`].toFixed(2)} across, ${p[`ky${i}`].toFixed(2)} up.`, { quiet: true });
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    moveCamera({ zoom: Math.exp(-e.deltaY * 0.0015) });
  }, { passive: false });

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    getCamera: () => (camera.auto ? { auto: true } : { ...camera }),
    setCamera(next) {
      camera = cleanCamera(next);
      api.requestDraw();
    },
    resetCamera() {
      camera = { ...DEFAULT_CAMERA };
      fit.fresh = true;
      api.requestDraw();
    },
    afterStep(sim, events) {
      for (const event of events ?? []) {
        if (event.type === 'eclipse') {
          // a line through the two outer bodies, shown for a quarter of a second
          const state = sim.state;
          const outer = [0, 1, 2].filter((i) => i !== event.middle);
          flash = { x1: state[2 * outer[0]], y1: state[2 * outer[0] + 1], x2: state[2 * outer[1]], y2: state[2 * outer[1] + 1], until: performance.now() + 250 };
        } else if (event.type === 'collision') {
          api.announce(`Bodies ${PAIR_NAMES[event.pair]} came too close to follow. The run starts again in 3 seconds.`);
        } else if (event.type === 'escape') {
          api.announce(`Body ${event.body + 1} has escaped. The run starts again in 8 seconds.`);
        } else if (event.type === 'relaunch') {
          api.announce('Launched again from the start.', { quiet: true });
        }
      }
      if (++sinceSample >= SAMPLE_EVERY) {
        sinceSample = 0;
        sample(sim);
      }
    },
    simChanged(sim) {
      history = [];
      sinceSample = 0;
      seenSteps = sim.steps;
      flash = null;
      fit.fresh = true;
      sample(sim);
    },
  };
}

/**
 * Music: each line-up is a note chosen by the body in the middle, each close pass a low note,
 * each crossing of the centre line a quiet tick, and an escape or collision one long chord.
 */
export const threeBodyMusic = {
  hint: 'Each time the three line up, the middle body sings its own note. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'The three bodies line up', to: 'One note, chosen by the body in the middle. Wider line-ups sound longer' },
    { from: 'Two bodies make a close pass', to: 'A low note: the closer the pass, the higher and brighter' },
    { from: 'A body crosses the line through the centre of mass', to: 'A quiet high tick, one pitch for each body' },
    { from: 'Left or right of the centre', to: 'Position, left or right' },
    { from: 'A body escapes, or two come too close', to: 'One long low chord' },
  ],
  notes(events) {
    if (!events || events.length === 0) return null;
    const notes = [];
    const pan = (x) => clamp((Number.isFinite(x) ? x : 0) / 1.5, -0.8, 0.8);
    for (const event of events) {
      if (event.type === 'eclipse') {
        notes.push({ degree: 5 + 2 * event.middle, gain: 0.34, pan: pan(event.x), timbre: 0.35, length: clamp(0.2 + 0.2 * event.size, 0.2, 1.2) });
      } else if (event.type === 'approach') {
        const closeness = clamp(event.closeness, 0, 1);
        notes.push({ degree: unitToDegree(closeness, 5), gain: 0.3, pan: pan(event.x), timbre: 0.2 + 0.7 * closeness, length: 0.45 });
      } else if (event.type === 'cross') {
        notes.push({ degree: 10 + event.body, gain: 0.1, pan: pan(event.x), timbre: 0.15, length: 0.12 });
      } else if (event.type === 'escape' || event.type === 'collision') {
        for (const degree of [0, 2, 4]) notes.push({ degree, gain: 0.42, pan: 0, timbre: 0.5, length: 1.6 });
      }
    }
    return notes.length ? notes : null;
  },
};

const SCENE_OPTIONS = [
  { value: 'eight', label: 'Figure-eight' },
  { value: 'lagrange', label: 'Spinning triangle (Lagrange)' },
  { value: 'euler', label: 'Three in a row (Euler)' },
  { value: 'pythagoras', label: '3-4-5 triangle, at rest' },
  { value: 'moon', label: 'Star, planet and moon' },
  { value: 'scatter', label: 'A pair and a visitor' },
];
const SCENE_HINTS = {
  eight: 'Three bodies chase each other round one figure-eight. Found for equal masses.',
  lagrange: 'The corners of an equilateral triangle, turning about the centre of mass. An exact solution for any three masses.',
  euler: 'Three in a row, turning like a rod. Exact for any three masses, and never stable: with equal masses and exact symmetry it holds here only because nothing disturbs it.',
  pythagoras: 'Dropped from rest at the corners of a 3-4-5 triangle. Designed for masses 3, 4 and 5.',
  moon: 'A moon circling a planet circling a star. Designed for masses 5, 0.05 and 0.01.',
  scatter: 'Bodies 1 and 2 circle each other while body 3 falls in from above. Designed for equal masses.',
};
const ownMasses = (p) => SCENE_MASSES[p.scene].every((value, i) => value === p[`m${i + 1}`]);
const massSpec = (i) => ({
  id: `m${i}`, label: `Mass of body ${i}`, min: 0.01, max: 5, step: 0.01, value: 1,
  format: (v) => v.toFixed(2),
  hint: () => 'Changing a mass launches the run again from the start.',
});
const kickSpec = (i, axis) => ({
  id: `k${axis}${i}`, label: `Body ${i}: extra speed ${axis === 'x' ? 'across' : 'up'}`, min: -1, max: 1, step: 0.01, value: 0,
  format: (v) => v.toFixed(2),
  visible: (p) => p.edit === String(i),
  hint: () => (axis === 'x'
    ? 'Added to this body’s starting speed, to the right. The others shift a little so the centre of mass stays still.'
    : 'Added to this body’s starting speed, upwards. Dragging the ring on its arrow sets both.'),
});

const equal = { scene: 'eight', m1: 1, m2: 1, m3: 1, speed: 1 };

export const threeBodyLab = {
  id: 'three-body',
  title: 'Three-body problem',
  stageLabel: 'Three bodies, drawn as numbered discs with fading trails, moving under each other’s gravity around their centre of mass. When the twin is on, a second system is drawn as thin rings.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: 0.05,
  stepLabel: (sim) => `Stepped to ${sim.modelTime.toFixed(2)} time units. Line-ups so far: ${wordText(sim.word, 6)}.`,
  viewHint: 'The view follows the bodies by itself. Drag to move it, pinch or scroll to zoom; the arrow, plus and minus buttons under the plot do the same. Reset view hands it back.',

  params: [
    {
      id: 'scene', label: 'Starting arrangement', type: 'select', value: 'eight', options: SCENE_OPTIONS,
      hint: (p) => `${SCENE_HINTS[p.scene]}${ownMasses(p) ? '' : ' You have changed a mass, so this is no longer the arrangement as designed.'}`,
    },
    massSpec(1), massSpec(2), massSpec(3),
    {
      id: 'speed', label: 'Starting speed', min: 0, max: 1.5, step: 0.01, value: 1,
      format: (v) => `${v.toFixed(2)}×`,
      hint: (p) => (p.speed === 0 ? 'Everything starts at rest and falls together.' : 'Multiplies every starting velocity. Changing it launches the run again.'),
    },
    {
      id: 'edit', label: 'Fine-tune the launch of', type: 'select', value: 'none',
      options: [{ value: 'none', label: 'No body' }, { value: '1', label: 'Body 1' }, { value: '2', label: 'Body 2' }, { value: '3', label: 'Body 3' }],
      hint: () => 'Shows two sliders for that body’s extra starting speed. Press “Edit the launch” to see and drag the arrows.',
    },
    kickSpec(1, 'x'), kickSpec(1, 'y'), kickSpec(2, 'x'), kickSpec(2, 'y'), kickSpec(3, 'x'), kickSpec(3, 'y'),
    {
      id: 'pace', label: 'Playback pace', min: 1, max: 8, step: 1, value: 4,
      format: (v) => `${(v * H * 120).toFixed(1)} time units a second`,
      hint: () => 'How fast the run is played. The path itself is the same at every pace.',
    },
    {
      id: 'trail', label: 'Trail length', min: 50, max: 1500, step: 50, value: 600,
      format: (v) => `${(v * 0.01).toFixed(1)} time units`,
      hint: () => 'How much of each path stays on screen.',
    },
    { id: 'twin', label: 'Show the twin universe', type: 'toggle', value: false, hint: () => 'A second system that starts the same, except that body 1 is nudged to the right.' },
    {
      id: 'gap', label: 'Twin’s starting nudge', min: -10, max: -2, step: 1, value: -6,
      format: (v) => power(v),
      visible: (p) => p.twin,
      hint: () => 'How far body 1 of the twin starts from body 1. Moving this puts the twin back beside the system.',
    },
  ],
  basic: ['scene', 'speed', 'twin'],
  actions: [
    {
      id: 'edit-launch', label: 'Edit the launch',
      run: (api) => {
        api.pause();
        api.getSim().rewind();
        if (api.getParams().edit === 'none') api.setParams({ edit: '1' });
        api.announce('Back at the start and paused. Drag a ring or use the two sliders, then press Play.');
      },
    },
    {
      id: 'retwin', label: 'Put the twin back beside it',
      run: (api) => {
        api.getSim().reseed();
        api.announce(api.getParams().twin ? 'The twin is back beside the system.' : 'Turn on the twin universe first.', { quiet: true });
      },
    },
  ],

  presets: [
    { label: 'Figure-eight', params: { ...equal }, palette: 'aurora', note: 'Three equal stars chase each other round one curve. Each time they line up the middle one sings its note: listen for the same three notes, over and over.' },
    { label: 'Heavier by a twentieth', params: { ...equal, m3: 1.05 }, palette: 'candy', note: 'Body 3 is 5% heavier. The curve wobbles and slowly turns. Within twenty seconds the three-note rhythm skips a beat, and after about two minutes two stars come too close.' },
    { label: 'Spinning triangle', params: { ...equal, scene: 'lagrange', twin: true }, palette: 'ocean', note: 'An exact solution: see the proof. With equal masses it is unstable. The twin, started a millionth away, has left within half a minute; the triangle itself lasts until rounding errors have grown just as far.' },
    { label: 'Trojans', params: { ...equal, scene: 'lagrange', m2: 0.01, m3: 0.01, twin: true }, palette: 'forest', note: 'The same triangle with one heavy star and two light bodies. Now it holds, and the twin stays beside it. Jupiter’s Trojan asteroids sit near such points.' },
    { label: 'Breathing triangle', params: { ...equal, scene: 'lagrange', speed: 0.8 }, palette: 'ember', note: 'Started slower, each star follows its own ellipse and the triangle shrinks and grows while staying equilateral. With equal masses it too gives way in the end.' },
    { label: '3-4-5 scramble', params: { scene: 'pythagoras', m1: 3, m2: 4, m3: 5, speed: 1, twin: true, pace: 8 }, palette: 'mono', note: 'Burrau’s problem of 1913: masses 3, 4 and 5 dropped from rest at the corners of a 3-4-5 triangle. After a long scramble the lightest is thrown out. Watch how soon the twin tells a different story.' },
    { label: 'Planet and moon', params: { scene: 'moon', m1: 5, m2: 0.05, m3: 0.01, speed: 1 }, palette: 'aurora', note: 'A calm hierarchy: a moon circling a planet circling a star. The planet and the moon take turns in the middle of each line-up.' },
    { label: 'Thrown out', params: { ...equal, scene: 'scatter', twin: true }, palette: 'candy', note: 'A third star falls on a close pair. After a few passes one of the pair is thrown out and the visitor takes its place.' },
  ],

  readouts: [
    { id: 'eclipses', label: 'Line-ups (middle body)', primary: true },
    { id: 'closest', label: 'Closest pair now' },
    { id: 'drift', label: 'Energy drift' },
    { id: 'twin', label: 'Twin gap' },
  ],
  readout(sim) {
    const distances = sim.pairDistances();
    const nearest = distances.indexOf(Math.min(...distances));
    return {
      eclipses: wordText(sim.word, 8),
      closest: `${distances[nearest].toFixed(3)} (${PAIR_SHORT[nearest]})`,
      drift: formatSmall(sim.energyDrift()),
      twin: sim.twinOn ? formatSmall(sim.twinGap()) : '–',
    };
  },

  describe: (p) => `${SCENE_OPTIONS.find((o) => o.value === p.scene)?.label ?? p.scene} · masses ${p.m1}, ${p.m2}, ${p.m3} · speed ${p.speed}`,

  createSim: ({ params }) => createThreeBody(params),
  createView,
  music: threeBodyMusic,
  explore: threeBodyExplore,
};
