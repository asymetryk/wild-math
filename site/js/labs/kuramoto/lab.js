// Kuramoto lab: the definition the lab frame mounts, the canvas view and the lesson.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { unitToDegree } from '../../core/music.js';
import { createKuramoto, criticalCoupling, orderParameter, TAU, MAX_COUNT } from './model.js';
import { kuramotoExplore } from '../../explore/kuramoto.js';

export const DEMO_SEED = '1729';

const HISTORY_SECONDS = 30;
const SAMPLE_EVERY = 4; // steps between coherence samples (30 per second)
const COLORS = { ink: '#0b1020', track: '#2a3557', text: '#9aa6c4', accent: '#ffc857', line: '#5eead4' };

/** Pre-rendered glowing dots, one per colour bucket: far cheaper than a shadow per light. */
function makeSprites(size, palette, buckets = 16) {
  return Array.from({ length: buckets }, (_, b) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    const half = size / 2;
    const gradient = g.createRadialGradient(half, half, 0, half, half, half);
    const t = (b + 0.5) / buckets; // slow lights sit at the start of the palette, fast ones at the end
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.18, colourAt(palette, t, 0.95));
    gradient.addColorStop(0.5, colourAt(palette, t, 0.22));
    gradient.addColorStop(1, colourAt(palette, t, 0));
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return canvas;
  });
}

function createView({ stage, aux, api }) {
  const ring = document.createElement('canvas');
  ring.className = 'ring';
  stage.append(ring);
  const plot = document.createElement('canvas');
  plot.className = 'plot';
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', 'Coherence R over the last 30 seconds');
  aux.append(h('p', { class: 'plot-title' }, 'Coherence R over the last 30 seconds'), plot);

  const g = ring.getContext('2d');
  const pg = plot.getContext('2d');
  let dpr = 1;
  let size = 0; // ring canvas edge in CSS pixels
  let sprites = [];
  let palette = api.getPalette?.() ?? PALETTES[0];
  let history = []; // [time, R] pairs
  let sinceSample = 0;
  let flash = 0; // brightness of the beat gate, 1 right after a crossing
  let lastTime = 0;

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    ring.width = ring.height = Math.round(size * dpr);
    plot.width = Math.round(plot.clientWidth * dpr);
    plot.height = Math.round(plot.clientHeight * dpr);
    sprites = makeSprites(Math.round(Math.max(26, size * 0.085) * dpr), palette);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  // Phase 0 is at the top of the ring and phases increase clockwise.
  const geometry = () => ({ cx: size / 2, cy: size / 2, radius: size * 0.39 });

  function draw(sim) {
    if (!size) return;
    const { cx, cy, radius } = geometry();
    const n = sim.count;
    const { r, psi } = sim.order();
    flash *= Math.exp(-Math.max(0, sim.time - lastTime) * 9);
    lastTime = sim.time;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, size, size);

    // track and beat gate
    g.lineWidth = 1.5;
    g.strokeStyle = COLORS.track;
    g.beginPath();
    g.arc(cx, cy, radius, 0, TAU);
    g.stroke();
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.strokeStyle = `rgba(255, 200, 87, ${0.35 + 0.65 * flash})`;
    g.beginPath();
    g.moveTo(cx, cy - radius - size * 0.045);
    g.lineTo(cx, cy - radius + size * 0.045);
    g.stroke();

    // lights with a short tail behind each
    g.globalCompositeOperation = 'lighter';
    const spriteSize = sprites[0].width / dpr;
    const scale = n > 150 ? 0.7 : n > 60 ? 0.85 : 1;
    const drawn = spriteSize * scale;
    g.lineWidth = Math.max(1.5, drawn * 0.11);
    for (let i = 0; i < n; i++) {
      const angle = sim.theta[i] - Math.PI / 2;
      const rank = sim.rank(i);
      const tail = Math.min(0.5, Math.abs(sim.omega(i)) * 0.07);
      g.strokeStyle = colourAt(palette, rank, 0.3);
      g.beginPath();
      g.arc(cx, cy, radius, angle - tail, angle);
      g.stroke();
      const sprite = sprites[Math.min(sprites.length - 1, Math.floor(rank * sprites.length))];
      const x = cx + radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);
      const d = i === sim.pinned ? drawn * 1.6 : drawn;
      g.drawImage(sprite, x - d / 2, y - d / 2, d, d);
    }
    g.globalCompositeOperation = 'source-over';

    // the average arrow: its length is R, its direction the mean phase
    const ax = cx + radius * r * Math.cos(psi - Math.PI / 2);
    const ay = cy + radius * r * Math.sin(psi - Math.PI / 2);
    g.strokeStyle = palette.accent;
    g.fillStyle = palette.accent;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(ax, ay);
    g.stroke();
    g.beginPath();
    g.arc(ax, ay, 5, 0, TAU);
    g.fill();
    g.fillStyle = COLORS.track;
    g.beginPath();
    g.arc(cx, cy, 3, 0, TAU);
    g.fill();

    // R in the corner, so it can be read while the stage is pinned above the controls
    g.font = `600 ${Math.max(13, size * 0.042)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    g.textBaseline = 'top';
    g.fillStyle = palette.accent;
    g.fillText(`R ${r.toFixed(2)}`, size * 0.04, size * 0.04);

    drawPlot(sim);
  }

  function drawPlot(sim) {
    const w = plot.width / dpr;
    const ht = plot.height / dpr;
    if (!w || !ht) return;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.clearRect(0, 0, w, ht);
    const left = 26;
    const top = 8;
    const bottom = ht - 8;
    const y = (value) => bottom - value * (bottom - top);
    pg.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    pg.textBaseline = 'middle';
    pg.fillStyle = COLORS.text;
    pg.strokeStyle = COLORS.track;
    pg.lineWidth = 1;
    for (const tick of [0, 0.5, 1]) {
      pg.fillText(tick === 0.5 ? '0.5' : String(tick), 2, y(tick));
      pg.beginPath();
      pg.moveTo(left, y(tick));
      pg.lineTo(w, y(tick));
      pg.stroke();
    }
    if (history.length < 2) return;
    const now = sim.time;
    const x = (time) => left + (1 - (now - time) / HISTORY_SECONDS) * (w - left - 2);
    pg.beginPath();
    let started = false;
    for (const [time, value] of history) {
      if (now - time > HISTORY_SECONDS) continue;
      if (started) pg.lineTo(x(time), y(value));
      else { pg.moveTo(x(time), y(value)); started = true; }
    }
    pg.strokeStyle = COLORS.line;
    pg.lineWidth = 2;
    pg.lineJoin = 'round';
    pg.stroke();
  }

  function sample(sim) {
    history.push([sim.time, sim.order().r]);
    if (history.length > HISTORY_SECONDS * 30 + 30) history.splice(0, history.length - HISTORY_SECONDS * 30);
  }

  // Drag a light with a finger or the mouse: while held it ignores the others.
  let dragging = false;
  function pointerAngle(e) {
    const box = ring.getBoundingClientRect();
    const { cx, cy, radius } = geometry();
    const dx = e.clientX - box.left - cx;
    const dy = e.clientY - box.top - cy;
    return { angle: Math.atan2(dy, dx) + Math.PI / 2, offset: Math.abs(Math.hypot(dx, dy) - radius) };
  }
  ring.addEventListener('pointerdown', (e) => {
    const sim = api.getSim();
    const { angle, offset } = pointerAngle(e);
    if (offset > Math.max(30, size * 0.12)) return;
    const { index, distance } = sim.nearest(angle);
    if (index < 0 || distance > 0.35) return;
    dragging = true;
    ring.setPointerCapture(e.pointerId);
    sim.pin(index, angle);
    api.markChanged();
    e.preventDefault();
  });
  ring.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const sim = api.getSim();
    sim.pin(sim.pinned, pointerAngle(e).angle);
    api.markChanged();
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    api.getSim().unpin();
    api.markChanged();
  };
  ring.addEventListener('pointerup', release);
  ring.addEventListener('pointercancel', release);

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      if (size) sprites = makeSprites(Math.round(Math.max(26, size * 0.085) * dpr), palette);
      api.requestDraw();
    },
    afterStep(sim, crossings) {
      if (crossings.length) flash = 1;
      if (++sinceSample >= SAMPLE_EVERY) {
        sinceSample = 0;
        sample(sim);
      }
    },
    /** A new or rewound simulation: forget the old curve. */
    simChanged(sim) {
      history = [];
      sinceSample = 0;
      flash = 0;
      lastTime = sim.time;
      sample(sim);
    },
  };
}

/**
 * Music: each light that passes the top of the ring is a beat. Its natural speed picks the
 * pitch, and how tightly the lights are bunched (the coherence R) sets the timbre, so a
 * scattered crowd ticks softly and a locked one rings out bright and firm.
 */
export const kuramotoMusic = {
  hint: 'Each light ticks as it passes the mark at the top. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A light passes the mark at the top of the ring', to: 'One beat' },
    { from: 'The light’s natural speed, slow to fast', to: 'Pitch, low to high, and position, left to right' },
    { from: 'How tightly the lights are bunched (coherence R)', to: 'Timbre and loudness: scattered lights are soft pure tones, a locked crowd is bright and firm' },
  ],
  notes(crossings, sim) {
    if (!crossings || crossings.length === 0) return null;
    const density = sim.order().r;
    const picks = Math.min(4, crossings.length);
    const notes = [];
    for (let k = 0; k < picks; k++) {
      const rank = sim.rank(crossings[Math.floor((k * crossings.length) / picks)]);
      notes.push({
        degree: unitToDegree(rank, 10),
        gain: 0.12 + 0.25 * density,
        pan: rank * 1.4 - 0.7,
        timbre: 0.08 + 0.85 * density * density,
        length: 0.32,
      });
    }
    return notes;
  },
};

function renderLesson(el, api) {
  const result = h('p', { class: 'lesson-result', role: 'status' }, 'Press a button to place the lights.');
  function place(label, fn) {
    return h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        const sim = api.getSim();
        api.pause();
        sim.setPhases(fn);
        api.markChanged();
        const { r } = orderParameter(sim.theta, sim.count);
        result.textContent = `${label}: R = ${r.toFixed(3)}. Paused so you can read it. Press Play to see what the coupling does next.`;
      },
    }, label);
  }
  el.append(
    h('p', {}, 'Place the lights by hand and read the coherence. The first two are the cases proved below.'),
    h('div', { class: 'row wrap' },
      place('Align all', () => 0),
      place('Space equally', (i, n) => (i / n) * TAU),
      place('Two opposite groups', (i) => (i % 2) * Math.PI)),
    result,
    h('h4', {}, 'More to try'),
    h('ul', {},
      h('li', {}, 'Preset 2, Drift: coupling is zero, so every light keeps its own speed and R wanders near zero.'),
      h('li', {}, 'Turn the sound on. Scattered ticks pull together into one pulse as the lights lock.'),
      h('li', {}, 'Drag a light around the ring and see the locked group lean toward it.')),
  );
}

export const kuramotoLab = {
  id: 'kuramoto',
  title: 'Kuramoto fireflies',
  stageLabel: 'Lights orbiting a ring. Each light is one oscillator; the amber arrow from the centre shows the coherence R.',
  defaultSeed: DEMO_SEED,
  stepSeconds: 0.05,
  seedHint: 'The seed fixes the starting positions and natural speeds. The same seed and settings always replay the same run.',

  params: [
    {
      id: 'coupling', label: 'Coupling K', min: 0, max: 8, step: 0.05, value: 2.2,
      format: (v) => v.toFixed(2),
      hint: (p) => p.spread === 0
        ? 'How hard each light is pulled toward the others. With no spread, any coupling above zero locks them.'
        : `How hard each light is pulled toward the others. For a very large crowd, sync starts near K = ${criticalCoupling(p.spread).toFixed(2)}.`,
    },
    {
      id: 'count', label: 'Oscillators N', min: 2, max: MAX_COUNT, step: 1, value: 40,
      format: (v) => String(v),
      hint: () => 'How many lights share the ring.',
    },
    {
      id: 'spread', label: 'Frequency spread σ', min: 0, max: 2, step: 0.05, value: 1,
      format: (v) => `${v.toFixed(2)} rad/s`,
      hint: () => 'How different the natural speeds are. Zero makes every light identical.',
    },
  ],
  basic: ['coupling', 'count', 'spread'],

  presets: [
    { label: 'Fireflies', params: { coupling: 2.2, count: 40, spread: 1 }, note: 'The starting point: enough coupling for most lights to fall into step.' },
    { label: 'Drift', params: { coupling: 0, count: 24, spread: 1 }, note: 'Zero coupling. Every light keeps its own speed and R stays low.' },
    { label: 'Threshold', params: { coupling: 1.6, count: 120, spread: 1 }, note: 'Right at the predicted onset. R flickers as groups form and dissolve.' },
    { label: 'Strong lock', params: { coupling: 4, count: 60, spread: 1 }, note: 'Coupling well above the threshold. R climbs close to 1 within a few seconds.' },
    { label: 'Two metronomes', params: { coupling: 1.5, count: 2, spread: 0.6 }, note: 'The smallest case: two different clocks settle a fixed distance apart.' },
    { label: 'Crowd', params: { coupling: 2.4, count: 300, spread: 1 }, note: 'Three hundred lights. A locked core forms while the fastest and slowest drift.' },
    { label: 'Identical clocks', params: { coupling: 0.6, count: 12, spread: 0 }, note: 'No spread at all, so even weak coupling gathers every light into one.' },
  ],

  readouts: [
    { id: 'r', label: 'Coherence R', primary: true },
    { id: 'psi', label: 'Mean phase ψ' },
    { id: 't', label: 'Time' },
  ],
  readout(sim) {
    const { r, psi } = sim.order();
    const degrees = Math.round((((psi * 180) / Math.PI) + 360) % 360);
    return { r: r.toFixed(3), psi: `${degrees}°`, t: `${sim.time.toFixed(1)} s` };
  },

  describe: (p, seed) => `K ${p.coupling.toFixed(2)} · N ${p.count} · σ ${p.spread.toFixed(2)} · seed ${seed}`,

  createSim: ({ seed, params }) => createKuramoto({ seed, ...params }),
  createView,
  music: kuramotoMusic,
  explore: kuramotoExplore,
  lesson: { title: 'Why aligned phases give R = 1', render: renderLesson },
};
