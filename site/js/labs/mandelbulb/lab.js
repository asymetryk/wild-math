// Mandelbulb lab: the definition the lab frame mounts, the ray-marched view and the music.

import { h } from '../../core/dom.js';
import { PALETTES } from '../../core/palettes.js';
import { unitToDegree, residueToDegree } from '../../core/music.js';
import { createMandelbulb, makeScene, march, marched, boundRadius, sectors, QUALITY, MIN_POWER, MAX_POWER, MIN_ITERATIONS, MAX_ITERATIONS } from './model.js';
import { createGlRenderer, createCpuRenderer } from './renderers.js';
import { createOrbitControl, orbitBasis, orbitKeys, PITCH_LIMIT } from './orbit-camera.js';
import { mandelbulbExplore } from '../../explore/mandelbulb.js';

const COLORS = { text: '#9aa6c4', line: '#2a3557', pale: '#cbd5f5' };
export const DEFAULT_CAMERA = { yaw: 0.6, pitch: 0.4, zoom: 1 };
export const CAMERA_LIMITS = { minZoom: 0.5, maxZoom: 40 };
const SETTLE_MS = 200; // how long after the last change before the picture is sharpened
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Where a point of space lands in the picture, as fractions from −1 to 1 (v upwards), or null if it is behind the eye. */
export function toScreen(scene, point) {
  const forward = scene.dist - dot(point, scene.eye);
  if (!(forward > 1e-6)) return null;
  return [dot(point, scene.right) / (forward * scene.tan), dot(point, scene.up) / (forward * scene.tan)];
}

/** True if nothing lies between the eye and the point: one ray, marched like any other. */
export function seenFromEye(scene, point) {
  const o = scene.eye.map((e) => e * scene.dist);
  const d = [point[0] - o[0], point[1] - o[1], point[2] - o[2]];
  const length = Math.hypot(...d);
  if (!(length > 1e-9)) return true;
  const hit = march(o[0], o[1], o[2], d[0] / length, d[1] / length, d[2] / length, Math.max(0, length - 2 * scene.bound - 0.5), length, scene.n, scene.N, 200, 0, 2e-3);
  return !hit || marched().t > length - 0.03;
}

function createView({ stage, aux, api }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bulb-canvas';
  canvas.dataset.busy = '1';
  stage.append(canvas);
  const g = canvas.getContext('2d');
  // The finished picture is kept here; the labels and the scanning dot are drawn over a copy.
  const picture = document.createElement('canvas');
  const pg = picture.getContext('2d');

  const trace = h('canvas', { class: 'bulb-trace', role: 'img', 'aria-label': 'The points where the scanning rays of this lap met the surface, seen from above' });
  const tg = trace.getContext('2d');
  const traceText = h('p', { class: 'bulb-note' });
  const status = h('p', { class: 'bulb-note', id: 'bulb-status' });
  const switchButton = h('button', { type: 'button', class: 'btn', id: 'bulb-renderer', onclick: () => switchRenderer() });

  const control = createOrbitControl({ canvas, defaults: DEFAULT_CAMERA, limits: CAMERA_LIMITS, onChange: () => api.markChanged() });
  aux.classList.add('bulb-aux');
  aux.append(
    h('div', { class: 'bulb-scan' }, trace, h('div', { class: 'bulb-side' },
      h('p', { class: 'plot-title' }, 'The scan: where each ray of this lap met the surface, seen from above'), traceText)),
    orbitKeys(control, h('button', {
      type: 'button', class: 'btn wide', id: 'bulb-above',
      onclick: () => control.set({ ...control.get(), pitch: PITCH_LIMIT }),
    }, 'Look down the z axis')),
    status,
    switchButton,
  );

  // ---------- which renderer
  const cpu = createCpuRenderer();
  let gl = null;
  let kind = 'cpu';
  let why = '';
  function adoptGl(strict) {
    const made = createGlRenderer({ strict });
    if (made.error) { why = made.error; return false; }
    gl = made;
    kind = 'webgl';
    gl.onLost(() => glLost());
    return true;
  }
  function glLost() {
    if (kind !== 'webgl') return;
    kind = 'cpu';
    why = 'the graphics chip dropped the picture';
    gl = null;
    lastKey = '';
    api.announce('WebGL stopped, so the picture is now drawn by the slower processor renderer.');
    api.requestDraw();
  }
  function switchRenderer() {
    if (kind === 'webgl') {
      kind = 'cpu';
      why = 'you chose it';
    } else if (gl && !gl.lost) {
      kind = 'webgl';
    } else if (!adoptGl(false)) {
      api.announce(`WebGL cannot be used here: ${why}.`);
    }
    lastKey = '';
    api.requestDraw();
  }
  adoptGl(true);
  // For the browser tests: lose the WebGL context as a phone short of memory would, and let
  // the processor renderer draw as many pixels as WebGL does so the two can be compared.
  let sameSize = false;
  canvas.addEventListener('wild-lose-context', () => gl?.lose());
  canvas.addEventListener('wild-same-size', () => { sameSize = true; lastKey = ''; api.requestDraw(); });

  // ---------- which quality
  const media = (query) => globalThis.matchMedia?.(query).matches ?? false;
  let slow = false; // the graphics chip took too long over small pictures
  function chooseQuality(asked) {
    if (asked === 'reduced' || asked === 'full') return { level: asked, reason: 'your choice' };
    if (kind === 'cpu') return { level: 'reduced', reason: 'chosen automatically because the processor renderer is slow' };
    if (media('(pointer: coarse)') || Math.min(globalThis.innerWidth, globalThis.innerHeight) < 600) return { level: 'reduced', reason: 'chosen automatically for a phone or touch screen' };
    if (slow) return { level: 'reduced', reason: 'chosen automatically because drawing was slow' };
    return { level: 'full', reason: 'chosen automatically' };
  }

  let dpr = 1;
  let size = 0; // CSS pixels
  let backing = 0; // canvas pixels
  let palette = api.getPalette?.() ?? PALETTES[0];
  let lastKey = '';
  let lastChange = 0;
  let phase = 'fresh'; // fresh → fast → refine → done (WebGL), fresh → cpu → done (CPU)
  let cursor = 0;
  let rowsPer = 32;
  let fastScale = 0.5;
  let slowFrames = 0;
  let scene = null; // the scene of the picture being shown, for placing the overlay
  let pending = null; // the scene of the picture being worked on
  let busy = true;
  let quality = { level: 'reduced', reason: '' };
  let seen = { key: '', visible: true };

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    backing = Math.round(size * dpr);
    canvas.width = canvas.height = backing;
    picture.width = picture.height = backing;
    pg.fillStyle = palette.bg;
    pg.fillRect(0, 0, backing, backing);
    trace.width = Math.round(trace.clientWidth * dpr);
    trace.height = Math.round(trace.clientHeight * dpr);
    lastKey = '';
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  const sceneFor = (params, pixels) => makeScene({
    basis: orbitBasis(control.get()), zoom: control.get().zoom,
    power: params.power, iterations: params.iterations, light: params.light, shade: params.shade,
    quality: quality.level, size: pixels, palette,
  });

  function show(source) {
    pg.imageSmoothingEnabled = true;
    pg.drawImage(source, 0, 0, backing, backing);
  }

  /** Spend up to `budget` milliseconds on the picture. */
  function render(params, budget, settling) {
    const q = QUALITY[quality.level];
    if (kind === 'webgl') {
      if (gl.lost) { glLost(); return; }
      if (phase === 'fresh') {
        const full = Math.min(backing, q.glSize);
        const next = sceneFor(params, Math.max(96, Math.round(full * fastScale)));
        gl.begin(next);
        const ms = gl.rows(0, next.size);
        if (gl?.lost ?? true) { glLost(); return; }
        show(gl.canvas);
        scene = next;
        // Keep the moving picture near 60 frames a second by changing its size.
        if (ms > 24) fastScale = Math.max(0.2, fastScale * 0.8);
        else if (ms < 8) fastScale = Math.min(0.6, fastScale * 1.1);
        slowFrames = ms > 80 && fastScale <= 0.2 ? slowFrames + 1 : 0;
        if (slowFrames >= 3 && !slow) { slow = true; lastKey = ''; }
        phase = 'fast';
      } else if (phase === 'fast' && !settling) {
        const next = sceneFor(params, Math.min(backing, q.glSize));
        gl.begin(next);
        pending = next;
        cursor = 0;
        phase = 'refine';
      }
      if (phase === 'refine') {
        const end = performance.now() + budget;
        do {
          const to = Math.min(pending.size, cursor + rowsPer);
          const ms = gl.rows(cursor, to);
          if (gl?.lost ?? true) { glLost(); return; }
          cursor = to;
          rowsPer = clamp(Math.round((rowsPer * 9) / Math.max(ms, 0.5)), 4, pending.size);
        } while (cursor < pending.size && performance.now() < end);
        if (cursor >= pending.size) {
          show(gl.canvas);
          scene = pending;
          phase = 'done';
        }
      }
    } else {
      if (phase === 'fresh') {
        pending = sceneFor(params, sameSize ? Math.min(backing, q.glSize) : q.cpuSize);
        cpu.begin(pending);
        phase = 'cpu';
      }
      if (phase === 'cpu') {
        if (cpu.work(budget)) {
          show(cpu.canvas);
          scene = pending;
        }
        if (!cpu.busy) phase = 'done';
      }
    }
    busy = phase !== 'done';
  }

  function label(text, x, y, { align = 'left', colour = '#f4f6ff', sizePx = 12 } = {}) {
    g.font = `600 ${sizePx}px ${MONO}`;
    g.textAlign = align;
    g.textBaseline = 'top';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(6, 8, 16, 0.8)';
    g.strokeText(text, x, y);
    g.fillStyle = colour;
    g.fillText(text, x, y);
  }

  function paint(sim) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(picture, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineJoin = 'round';
    const half = size / 2;
    const basis = orbitBasis(control.get());

    // where the scanning ray last met the surface
    const ray = sim.probe();
    let dotState = 'out of view';
    if (scene) {
      const at = toScreen(scene, ray.point);
      if (at && Math.abs(at[0]) <= 1 && Math.abs(at[1]) <= 1) {
        const key = `${lastKey}|${ray.k}`;
        if (seen.key !== key) seen = { key, visible: seenFromEye(scene, ray.point) };
        const x = half * (1 + at[0]);
        const y = half * (1 - at[1]);
        g.beginPath();
        g.arc(x, y, 5, 0, Math.PI * 2);
        g.lineWidth = 2;
        g.strokeStyle = 'rgba(6, 8, 16, 0.85)';
        g.stroke();
        dotState = seen.visible ? '' : 'hidden';
        if (seen.visible) {
          g.fillStyle = palette.accent;
          g.fill();
        } else {
          g.lineWidth = 1.5;
          g.strokeStyle = palette.accent;
          g.stroke();
        }
      }
    }

    // which way the three axes point in this view
    const origin = [size * 0.1, size * 0.9];
    const reach = Math.max(14, size * 0.055);
    g.lineWidth = 1.25;
    for (const [name, axis] of [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]]) {
      const dx = dot(axis, basis.right) * reach;
      const dy = -dot(axis, basis.up) * reach;
      g.strokeStyle = COLORS.pale;
      g.beginPath();
      g.moveTo(origin[0], origin[1]);
      g.lineTo(origin[0] + dx, origin[1] + dy);
      g.stroke();
      if (Math.hypot(dx, dy) > 5) label(name, origin[0] + dx * 1.45, origin[1] + dy * 1.45 - 6, { align: 'center', colour: COLORS.pale, sizePx: 11 });
    }

    label(`n = ${sim.power} · ${sim.iterations} iterations`, 8, 8, { colour: palette.accent });
    label(dotState ? `○ scanning ray, ${dotState}` : '● scanning ray', size - 8, 8, { align: 'right', colour: palette.accent, sizePx: 11 });
    if (busy) label('sharpening', size - 8, size - 22, { align: 'right', sizePx: 11, colour: '#d5dbf0' });
    paintTrace(sim, ray);
  }

  function paintTrace(sim, ray) {
    const w = trace.width / dpr;
    const ht = trace.height / dpr;
    if (!w || !ht) return;
    tg.setTransform(dpr, 0, 0, dpr, 0, 0);
    tg.clearRect(0, 0, w, ht);
    const cx = w / 2;
    const cy = ht / 2;
    const bound = boundRadius(sim.power);
    const scale = (Math.min(w, ht) / 2 - 4) / bound;
    tg.strokeStyle = COLORS.line;
    tg.lineWidth = 1;
    for (let s = 0; s < sectors(sim.power); s++) {
      const a = (2 * Math.PI * s) / sectors(sim.power);
      tg.beginPath();
      tg.moveTo(cx, cy);
      tg.lineTo(cx + Math.cos(a) * bound * scale, cy - Math.sin(a) * bound * scale);
      tg.stroke();
    }
    tg.beginPath();
    tg.arc(cx, cy, bound * scale, 0, Math.PI * 2);
    tg.stroke();
    const rays = sim.lapSoFar();
    tg.strokeStyle = palette.stops[2];
    tg.lineWidth = 1.5;
    tg.lineJoin = 'round';
    tg.beginPath();
    rays.forEach((r, i) => {
      const x = cx + r.point[0] * scale;
      const y = cy - r.point[1] * scale;
      if (i) tg.lineTo(x, y); else tg.moveTo(x, y);
    });
    tg.stroke();
    tg.fillStyle = palette.stops[3];
    for (const r of rays) {
      tg.beginPath();
      tg.arc(cx + r.point[0] * scale, cy - r.point[1] * scale, 1.6, 0, Math.PI * 2);
      tg.fill();
    }
    tg.fillStyle = palette.accent;
    tg.beginPath();
    tg.arc(cx + ray.point[0] * scale, cy - ray.point[1] * scale, 3.5, 0, Math.PI * 2);
    tg.fill();
    const text = `Lap at latitude ${ray.latitude}°. Ray ${ray.j + 1} of ${ray.perLap} met the surface ${ray.radius.toFixed(3)} from the centre. The spokes mark the ${sectors(sim.power)} matching sector${sectors(sim.power) === 1 ? '' : 's'}; the circle is the ball of radius ${bound.toFixed(3)} that holds the whole shape.`;
    if (traceText.textContent !== text) traceText.textContent = text;
  }

  function describeRenderer() {
    const how = kind === 'webgl'
      ? 'Drawn by WebGL on the graphics chip'
      : `Drawn by the slower processor renderer (${why || 'WebGL is not in use'})`;
    const q = QUALITY[quality.level];
    const text = `${how}, at ${quality.level} quality (${quality.reason}): at most ${q.steps} steps along each ray. The surface is an estimate.`;
    if (status.textContent !== text) status.textContent = text;
    const next = kind === 'webgl' ? 'Use the processor renderer' : 'Try WebGL';
    if (switchButton.textContent !== next) switchButton.textContent = next;
    canvas.dataset.renderer = kind;
    canvas.dataset.quality = quality.level;
  }

  function draw(sim, budget = null) {
    if (!size) return;
    const now = performance.now();
    const params = api.getParams();
    quality = chooseQuality(params.quality);
    const cam = control.get();
    const key = [kind, quality.level, backing, cam.yaw, cam.pitch, cam.zoom, params.power, params.iterations, params.light, params.shade, palette.id].join('|');
    if (key !== lastKey) {
      lastKey = key;
      lastChange = now;
      phase = 'fresh';
    }
    const settling = budget === null && (now - lastChange < SETTLE_MS || control.held);
    if (phase !== 'done') render(params, budget ?? (settling ? 8 : 13), settling);
    busy = phase !== 'done';
    paint(sim);
    describeRenderer();
    canvas.dataset.busy = busy ? '1' : '0';
    if (busy) api.requestDraw();
  }

  return {
    draw,
    paletteChanged(next) {
      palette = next;
      api.requestDraw();
    },
    getCamera: () => control.get(),
    setCamera: (next) => control.set(next),
    resetCamera: () => control.reset(),
    /** For thumbnails and PNG export: give the picture up to a quarter of a second to finish. */
    capture() {
      const sim = api.getSim();
      const end = performance.now() + 250;
      while (busy && performance.now() < end) draw(sim, 30);
      return canvas;
    },
    get busy() { return busy; },
    get renderer() { return kind; },
  };
}

/**
 * Music: every scanning ray is a note. Its pitch is how far from the centre the ray met the
 * surface, its brightness how many steps the ray needed, and each new sector starts with a
 * low beat. Because the shape repeats n − 1 times around the z axis, so does the tune.
 */
export const mandelbulbMusic = {
  hint: 'Each scanning ray plays one note: the further out it meets the surface, the higher. The tune repeats once for every matching sector. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A scanning ray meets the surface', to: 'One note. The further from the centre, the higher the pitch' },
    { from: 'The scan enters the next matching sector', to: 'A low beat. Its note is the number of the sector, counted in fives' },
    { from: 'How many steps the ray needed', to: 'Timbre: pure for a clean approach, bright where the ray had to creep' },
    { from: 'Which side of the shape the ray came from', to: 'Position, left or right' },
  ],
  notes(events, sim) {
    if (!events) return null;
    const bound = boundRadius(sim.power);
    const notes = [];
    for (const event of events) {
      if (event.type !== 'probe') continue;
      const height = clamp((event.radius - 0.45 * bound) / (0.6 * bound), 0, 1);
      notes.push({
        degree: 3 + unitToDegree(height, 11), gain: 0.28,
        pan: 0.7 * Math.sin((event.longitude * Math.PI) / 180),
        timbre: clamp(event.steps / 90, 0.05, 0.95), length: 0.3,
      });
      if (event.inSector === 0) notes.push({ degree: residueToDegree(event.sector, 5), gain: 0.42, pan: 0, timbre: 0.2, length: 0.5 });
    }
    return notes.length ? notes : null;
  },
};

const repeats = (n) => (n - 1 === 1 ? 'once' : `${n - 1} times`);

export const mandelbulbLab = {
  id: 'mandelbulb',
  title: 'Mandelbulb',
  stageLabel: 'The Mandelbulb, a knobbly fractal solid in three dimensions, lit from one side. It is drawn by sending a ray through every pixel. A dot marks where the scanning ray last met the surface.',
  defaultSeed: '1',
  usesSeed: false,
  stepSeconds: 0.25,
  stepLabel: (sim) => `Scanning ray ${sim.probe().j + 1} of ${sim.probe().perLap}.`,
  viewHint: 'Drag the picture to turn and tilt it. Pinch or scroll to zoom. The arrow, plus and minus buttons under the picture do the same. '
    + 'The power follows the White–Nylander convention: the angle θ is measured from the z axis, shown by the small axes in the corner. '
    + 'The surface is an estimate found by stepping along rays, and a point counts as inside when its orbit has not passed distance 2 within the chosen iterations. '
    + 'While the picture moves it is drawn coarsely, then sharpened. On phones, and wherever drawing is slow, the lab uses reduced quality unless you choose Full.',

  params: [
    {
      id: 'power', label: 'Power n', min: MIN_POWER, max: MAX_POWER, step: 1, value: 8,
      format: (v) => String(v),
      hint: (p) => `v → vⁿ + c, with both angles of v multiplied by ${p.power} and θ measured from the z axis. The shape repeats ${repeats(p.power)} around the z axis.`,
    },
    {
      id: 'iterations', label: 'Iterations N', min: MIN_ITERATIONS, max: MAX_ITERATIONS, step: 1, value: 8,
      format: (v) => String(v),
      hint: (p) => `A point is drawn as inside if its orbit has not passed distance 2 within ${p.iterations} steps. More steps trim the solid and add detail.`,
    },
    {
      id: 'quality', label: 'Picture quality', type: 'select', value: 'auto',
      options: [
        { value: 'auto', label: 'Automatic' },
        { value: 'reduced', label: 'Reduced (for phones)' },
        { value: 'full', label: 'Full' },
      ],
      hint: (p) => (p.quality === 'full'
        ? `Full: up to ${QUALITY.full.steps} steps along each ray and every pixel drawn. It can be slow on a phone.`
        : p.quality === 'reduced'
          ? `Reduced: at most ${QUALITY.reduced.steps} steps along each ray and fewer pixels. Fine detail is less trustworthy.`
          : 'Automatic: reduced on phones, touch screens and slow devices, full elsewhere. The line under the picture says which is in use.'),
    },
    {
      id: 'light', label: 'Light direction', min: -180, max: 180, step: 5, value: 40,
      format: (v) => `${v}°`,
      hint: (p) => (Math.abs(p.light) < 20 ? 'The light is behind you, so the shape looks flat.'
        : Math.abs(p.light) > 140 ? 'The light is behind the shape. Only its edges catch it.'
          : `The light comes from your ${p.light > 0 ? 'right' : 'left'} and a little above.`),
    },
    {
      id: 'shade', label: 'Crevice shading', min: 0, max: 1, step: 0.05, value: 0.6,
      format: (v) => v.toFixed(2),
      hint: () => 'Darkens places with other surface close by. It is a cheap stand-in for real shadows, which the lab does not compute.',
    },
  ],
  basic: ['power', 'iterations'],

  presets: [
    { label: 'Power 8', params: { power: 8, iterations: 8 }, palette: 'aurora', note: 'The best-known Mandelbulb. Drag it round: the same lumps come back 7 times around the z axis.' },
    { label: 'From above', params: { power: 8, iterations: 8, light: 60 }, camera: { yaw: 0.6, pitch: 1.571, zoom: 1 }, palette: 'ember', note: 'Looking straight down the z axis. Count the matching sectors around the centre: there are 7, one fewer than the power.' },
    { label: 'Power 3', params: { power: 3, iterations: 10 }, camera: { yaw: 0.6, pitch: 1.571, zoom: 1 }, palette: 'ocean', note: 'Power 3 seen from above. The pattern now repeats only twice around the axis.' },
    { label: 'Power 5', params: { power: 5, iterations: 8 }, palette: 'candy', note: 'Power 5 has 4 matching sectors. Tilt it to look down the z axis and check.' },
    { label: 'Power 2', params: { power: 2, iterations: 12 }, camera: { yaw: 1.2, pitch: 0.25, zoom: 1.4 }, palette: 'forest', note: 'Squaring gives a lopsided shape with no repeat around the axis. Points on the z axis follow the ordinary Mandelbrot rule for real numbers.' },
    { label: 'Three steps', params: { power: 8, iterations: 3 }, palette: 'mono', note: 'Only 3 iterations. The large bulbs are already there, and the fine detail has not been cut out yet.' },
    { label: 'Backlit', params: { power: 8, iterations: 8, light: 150, shade: 0.9 }, palette: 'ember', note: 'The light sits behind the shape and the crevices are shaded strongly. Move the light slider to bring it round.' },
    { label: 'Close up', params: { power: 8, iterations: 12, light: 55 }, camera: { yaw: 0.35, pitch: 0.55, zoom: 5 }, palette: 'aurora', note: 'Five times closer, with 12 iterations. Lower the iterations and the small knobs melt back into large ones.' },
  ],

  readouts: [
    { id: 'radius', label: 'Surface radius', primary: true },
    { id: 'ray', label: 'Ray direction' },
    { id: 'sector', label: 'Sector round z' },
  ],
  readout(sim) {
    const ray = sim.probe();
    return {
      radius: Number.isFinite(ray.radius) ? ray.radius.toFixed(3) : '–',
      ray: `lat ${ray.latitude}°, lon ${Math.round(ray.longitude)}°`,
      sector: `${ray.sector + 1} of ${sectors(sim.power)}`,
    };
  },

  describe: (p) => `Mandelbulb · power ${p.power} · ${p.iterations} iterations`,

  createSim: ({ params }) => createMandelbulb(params),
  createView,
  music: mandelbulbMusic,
  explore: mandelbulbExplore,
};
