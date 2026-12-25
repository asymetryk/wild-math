// Gallery page: one card per lab from the registry, plus the pieces saved in this browser.

import { LABS, LEVELS, STARTERS, labById } from './core/registry.js';
import { createStore, browserStorage } from './core/store.js';
import { h } from './core/dom.js';
import { createPiecesPanel } from './core/pieces-ui.js';
import { createKuramoto, TAU } from './labs/kuramoto/model.js';

/** A still of the Kuramoto ring, part-way to falling into step. Every card is a still picture. */
function kuramotoThumb(canvas) {
  const sim = createKuramoto({ seed: '1729', count: 28, coupling: 1.5, spread: 1 });
  const g = canvas.getContext('2d');
  for (let i = 0; i < 240; i++) sim.step(1 / 60); // start part-way to sync so a still frame looks good
  function draw() {
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const ht = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(ht * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, ht);
    const radius = Math.min(w, ht) * 0.36;
    g.strokeStyle = '#2a3557';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(w / 2, ht / 2, radius, 0, TAU);
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sim.count; i++) {
      const a = sim.theta[i] - Math.PI / 2;
      g.fillStyle = `hsla(${170 + sim.rank(i) * 190}, 95%, 68%, 0.9)`;
      g.beginPath();
      g.arc(w / 2 + radius * Math.cos(a), ht / 2 + radius * Math.sin(a), 4, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  new ResizeObserver(draw).observe(canvas);
  draw();
}

const thumbs = { kuramoto: kuramotoThumb };

// A line sketch for each lab: a hint of what it is, drawn once.
// Each function draws inside a 160 x 90 box.
const sketches = {
  recurrences(g) {
    // Quarter circles whose radii follow the Fibonacci rule; each centre slides so the arcs join.
    let [x, y, radius, previous] = [88, 48, 1.5, 1.5];
    for (let i = 0; i < 7; i++) {
      const end = ((i + 1) * Math.PI) / 2;
      g.beginPath();
      g.arc(x, y, radius, end - Math.PI / 2, end);
      g.stroke();
      x -= previous * Math.cos(end);
      y -= previous * Math.sin(end);
      [radius, previous] = [radius + previous, radius];
    }
  },
  mandelbrot(g) {
    // The main cardioid and the period-2 disc, which are exact pieces of the set's outline.
    g.beginPath();
    for (let t = 0; t <= TAU + 0.01; t += 0.05) {
      const r = 22 * (1 - Math.cos(t));
      g.lineTo(98 - r * Math.cos(t) * 0.9 - 6, 45 + r * Math.sin(t) * 0.9);
    }
    g.stroke();
    g.beginPath();
    g.arc(42, 45, 10, 0, TAU);
    g.stroke();
  },
  julia(g) {
    // A few levels of the inverse map z -> ±sqrt(z - c): points that land on a Julia set.
    const [cr, ci] = [-0.8, 0.156];
    let [x, y] = [0.3, 0.2];
    for (let i = 0; i < 700; i++) {
      const [dx, dy] = [x - cr, y - ci];
      const r = Math.sqrt(Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx) / 2;
      const sign = (i * 7 + ((i * i) % 5)) % 2 ? 1 : -1;
      [x, y] = [sign * r * Math.cos(a), sign * r * Math.sin(a)];
      if (i > 20) g.fillRect(80 + x * 38, 45 + y * 38, 1, 1);
    }
  },
  lorenz(g) {
    g.beginPath();
    for (let t = 0; t <= TAU * 3; t += 0.04) {
      const k = 1 + 0.12 * Math.sin(t / 3);
      g.lineTo(80 + 48 * k * Math.sin(t) / (1 + 0.3 * Math.cos(t) ** 2), 45 + 26 * k * Math.sin(t) * Math.cos(t));
    }
    g.stroke();
  },
  clifford(g) {
    const [a, b, c, d] = [-1.4, 1.6, 1.0, 0.7];
    let [x, y] = [0.1, 0.1];
    for (let i = 0; i < 1400; i++) {
      [x, y] = [Math.sin(a * y) + c * Math.cos(a * x), Math.sin(b * x) + d * Math.cos(b * y)];
      g.fillRect(80 + x * 26, 45 + y * 22, 0.8, 0.8);
    }
  },
  phyllotaxis(g) {
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 1; i < 90; i++) {
      const r = 4 * Math.sqrt(i);
      g.beginPath();
      g.arc(80 + r * Math.cos(i * golden), 45 + r * Math.sin(i * golden), 1.4, 0, TAU);
      g.fill();
    }
  },
  superformula(g) {
    g.beginPath();
    for (let t = 0; t <= TAU + 0.01; t += 0.02) {
      const r = (Math.abs(Math.cos((5 * t) / 4)) ** 1.7 + Math.abs(Math.sin((5 * t) / 4)) ** 1.7) ** (-1 / 0.3);
      g.lineTo(80 + 34 * r * Math.cos(t), 45 + 34 * r * Math.sin(t));
    }
    g.stroke();
  },
  harmonograph(g) {
    g.beginPath();
    for (let t = 0; t <= 60; t += 0.03) {
      const fade = Math.exp(-0.02 * t);
      g.lineTo(80 + 52 * fade * Math.sin(2 * t + 0.4), 45 + 34 * fade * Math.sin(3 * t));
    }
    g.stroke();
  },
  'gray-scott'(g) {
    for (let i = 0; i < 24; i++) {
      const x = 30 + ((i * 37) % 100);
      const y = 16 + ((i * 23) % 58);
      g.beginPath();
      g.ellipse(x, y, 3 + (i % 4), 2.5 + (i % 3), i, 0, TAU);
      g.stroke();
    }
  },
  automata(g) {
    // Rule 30 from a single cell.
    let row = new Uint8Array(41);
    row[20] = 1;
    for (let y = 0; y < 20; y++) {
      const next = new Uint8Array(41);
      for (let x = 0; x < 41; x++) {
        if (row[x]) g.fillRect(80 - 20.5 * 3.4 + x * 3.4, 11 + y * 3.4, 2.9, 2.9);
        const pattern = ((row[x - 1] ?? 0) << 2) | (row[x] << 1) | (row[x + 1] ?? 0);
        next[x] = (30 >> pattern) & 1;
      }
      row = next;
    }
  },
  'crack-the-key'(g) {
    // A board of keys, eight by four: the ones tried so far are filled, and one is ringed.
    for (let i = 0; i < 32; i++) {
      const [x, y] = [34 + (i % 8) * 12, 23 + Math.floor(i / 8) * 12];
      if (i < 19) g.fillRect(x, y, 9, 9); else g.strokeRect(x, y, 9, 9);
    }
    g.beginPath();
    g.arc(34 + 5 * 12 + 4.5, 23 + 2 * 12 + 4.5, 9, 0, TAU);
    g.stroke();
  },
  'tiny-rsa'(g) {
    // A ring of numbers with a few jumps across it: each chord joins m to m cubed, modulo 33.
    g.beginPath();
    g.arc(80, 45, 31, 0, TAU);
    g.stroke();
    const at = (v) => [80 + 31 * Math.sin((TAU * v) / 33), 45 - 31 * Math.cos((TAU * v) / 33)];
    for (let v = 0; v < 33; v++) g.fillRect(at(v)[0] - 1.2, at(v)[1] - 1.2, 2.4, 2.4);
    for (const m of [2, 4, 5, 7, 13, 20]) {
      g.beginPath();
      g.moveTo(...at(m));
      g.lineTo(...at((m * m * m) % 33));
      g.stroke();
    }
  },
  'three-body'(g) {
    // The figure-eight orbit that three equal stars can share, with the stars a third of the way apart.
    const at = (t) => [80 + 46 * Math.sin(t), 45 + 22 * Math.sin(t) * Math.cos(t)];
    g.beginPath();
    for (let t = 0; t <= TAU + 0.01; t += 0.04) g.lineTo(...at(t));
    g.stroke();
    for (const t of [0.5, 0.5 + TAU / 3, 0.5 + (2 * TAU) / 3]) {
      g.beginPath();
      g.arc(...at(t), 3.2, 0, TAU);
      g.fill();
    }
  },
  mandelbulb(g) {
    g.beginPath();
    for (let t = 0; t <= TAU + 0.01; t += 0.01) {
      const r = 30 + 3.2 * Math.sin(8 * t) + 1.6 * Math.sin(24 * t) + 0.8 * Math.sin(72 * t);
      g.lineTo(80 + r * Math.cos(t), 45 + r * Math.sin(t));
    }
    g.stroke();
    g.beginPath();
    g.ellipse(80, 45, 30, 9, 0, 0, Math.PI);
    g.stroke();
  },
  hopf(g) {
    for (const [cx, tilt] of [[66, 0.5], [94, -0.5]]) {
      g.beginPath();
      g.ellipse(cx, 45, 28, 14, tilt, 0, TAU);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(80, 45, 12, 30, 0, 0, TAU);
    g.stroke();
  },
};

function sketch(labId, live) {
  const canvas = h('canvas', { width: 320, height: 180 });
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  // Each live lab gets its own colour around the wheel; planned ones stay dim.
  const index = LABS.findIndex((lab) => lab.id === labId);
  g.strokeStyle = g.fillStyle = live ? `hsl(${(170 + index * 47) % 360}, 85%, 72%)` : '#4a5a8c';
  g.lineWidth = 1.2;
  g.lineJoin = g.lineCap = 'round';
  sketches[labId]?.(g);
  return canvas;
}

function card(lab) {
  const live = lab.status === 'live';
  const art = h('div', { class: 'card-art', 'aria-hidden': 'true' });
  if (live && thumbs[lab.id]) {
    const canvas = h('canvas');
    art.append(canvas);
    queueMicrotask(() => thumbs[lab.id](canvas));
  } else {
    art.append(sketch(lab.id, live));
  }
  const body = [
    art,
    h('div', { class: 'card-body' },
      h('h3', {}, lab.title),
      h('p', {}, lab.summary),
      h('p', { class: 'tags' },
        h('span', { class: live ? `tag level level-${lab.level}` : 'tag' }, live ? LEVELS[lab.level] : 'Planned'),
        lab.tags.map((t) => h('span', { class: 'tag quiet' }, t)))),
  ];
  return h('li', {}, live
    ? h('a', { class: 'lab-card', href: lab.href }, body)
    : h('div', { class: 'lab-card planned' }, body));
}

document.getElementById('starters').replaceChildren(...STARTERS.map((id) => card(labById(id))));
document.getElementById('gallery').replaceChildren(...LABS.map(card));

// ---------- saved pieces: thumbnails, open, remix, export, import, delete
const { storage, persistent } = browserStorage();
const store = createStore(storage);
const status = document.getElementById('saved-status');
let statusTimer = 0;
function announce(message) {
  status.textContent = '';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = message; }, 30);
}
const pieces = createPiecesPanel({
  store, persistent, announce,
  openHref: (entry) => `${labById(entry.lab).href}?open=${encodeURIComponent(entry.id)}`,
  remixHref: (entry) => `${labById(entry.lab).href}?remix=${encodeURIComponent(entry.id)}`,
  emptyText: 'Nothing saved yet. Open a lab, find a moment you like and press Save. Or import a piece file.',
});
pieces.list.classList.add('saved');
pieces.list.id = 'saved';
document.getElementById('saved-panel').replaceChildren(pieces.list, pieces.tools, pieces.about);
// Coming back with the browser's Back button can show a cached page: refresh the list.
globalThis.addEventListener('pageshow', () => pieces.render());
// The browser tests use this to import without a file picker.
globalThis.wildMathGallery = { importText: (text) => { const m = pieces.importText(text); announce(m); return m; } };
