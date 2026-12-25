// The picture shared by the Mandelbrot and Julia labs: an escape-time image of part of the
// complex plane, computed a slice at a time on the main thread (coarse blocks first, then
// finer), with the orbit of the selected point drawn over it. Tap selects a point, drag pans,
// pinch or wheel zooms, and the same moves are offered as buttons (see viewActions).
//
// The DOM is touched only inside the functions here, so the lab modules import in Node.

import { h } from '../../core/dom.js';
import { rgbAt, PALETTES } from '../../core/palettes.js';
import { labLink } from '../../core/explore.js';
import {
  MANDELBROT_HOME, JULIA_HOME, MAX_ZOOM, MIN_ZOOM,
  fillField, escapeStep, pixelToComplex, complexToPixel, zoomAbout, cleanCamera, cleanPoint,
  formatComplex, formatZoom, digitsForZoom,
} from './model.js';

const STRIDES = [8, 4, 2, 1];
const LUT_SIZE = 1024;
const LEAD_SIZE = 256;
const LEAD = 0.15; // the first part of the first colour cycle rises out of the background colour
const START = Math.SQRT2; // counts below 2 belong to the far field and keep the background colour
const THUMB_EDGE = 224;
const MAP_VIEW = Object.freeze({ x: -0.3, y: 0, zoom: 1, span: 4.2 });
const FAINT_LINES = 12; // how many of an orbit's first hops are drawn before it is played
const TAIL = 12; // how many of the latest hops stay lit while it plays
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/** The view mounted for a frame API, so buttons and lessons can reach its camera. */
const VIEWS = new WeakMap();
export const viewFor = (api) => VIEWS.get(api) ?? null;

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;

/**
 * Colour tables. Far from the set the picture keeps the palette's background; approaching
 * it the colour rises into the palette's ramp (`lead`), then runs up and down the ramp
 * without a seam as the escape count goes on rising (`cycle`). Inside is near black.
 */
function buildColours(palette) {
  const bg = hexToRgb(palette.bg);
  const first = rgbAt(palette, 0);
  const lead = new Uint32Array(LEAD_SIZE);
  for (let i = 0; i < LEAD_SIZE; i++) {
    const f = (i / (LEAD_SIZE - 1)) ** 2;
    lead[i] = pack(Math.round(bg[0] + (first[0] - bg[0]) * f), Math.round(bg[1] + (first[1] - bg[1]) * f), Math.round(bg[2] + (first[2] - bg[2]) * f));
  }
  const cycle = new Uint32Array(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) {
    const u = i / LUT_SIZE;
    const rgb = rgbAt(palette, u < 0.5 ? u * 2 : (1 - u) * 2);
    cycle[i] = pack(rgb[0], rgb[1], rgb[2]);
  }
  return { lead, cycle, inside: pack(Math.round(bg[0] * 0.3), Math.round(bg[1] * 0.3), Math.round(bg[2] * 0.3)) };
}

const sameSpec = (a, b) => Boolean(a && b) && a.julia === b.julia && a.cRe === b.cRe && a.cIm === b.cIm
  && a.limit === b.limit && a.x === b.x && a.y === b.y && a.zoom === b.zoom && a.span === b.span;

/**
 * Computes one square picture progressively into its own canvas. `request(spec)` asks for a
 * picture; `work(ms)` spends about that long on it. Until the first coarse pass of a new
 * picture is complete the canvas keeps the previous one, described by `shown`.
 */
export function createRenderer(edge) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = edge;
  const g = canvas.getContext('2d');
  const image = g.createImageData(edge, edge);
  const pixels = new Uint32Array(image.data.buffer);
  const field = new Float32Array(edge * edge);
  let job = null;
  let shown = null;
  let colours = null;
  let rate = 1 / 6;

  function colourRows(y0, y1) {
    const { lead, cycle, inside } = colours;
    for (let i = y0 * edge, end = y1 * edge; i < end; i++) {
      const v = field[i];
      if (v < 0) {
        pixels[i] = inside;
        continue;
      }
      const phase = (Math.sqrt(v) - START) * rate;
      if (phase < LEAD) {
        pixels[i] = phase > 0 ? lead[((phase / LEAD) * (LEAD_SIZE - 1)) | 0] : lead[0];
      } else {
        const q = phase - LEAD;
        pixels[i] = cycle[((q - Math.floor(q)) * LUT_SIZE) | 0];
      }
    }
    g.putImageData(image, 0, 0, 0, y0, edge, y1 - y0);
  }

  return {
    canvas,
    edge,
    get busy() { return job !== null; },
    /** The spec of the picture now on the canvas, or null if there is none yet. */
    get shown() { return shown; },
    request(spec) {
      if (sameSpec(spec, job ? job.spec : shown)) return;
      job = { spec: { ...spec }, pass: 0, y: 0 };
    },
    /** New colours: `bandRate` is colour cycles per unit of the square root of the escape count. */
    setColours(next, bandRate) {
      colours = next;
      rate = bandRate;
      // During the first pass the field is half old and half new, so recolouring waits for it.
      if (shown && !(job && job.pass === 0)) colourRows(0, edge);
    },
    /** Spend about `ms` milliseconds. Returns true if the canvas changed. */
    work(ms) {
      if (!job || !colours) return false;
      const end = performance.now() + ms;
      let changed = false;
      while (job) {
        const stride = STRIDES[job.pass];
        const from = job.y;
        let y = from;
        do {
          fillField(field, edge, job.spec, stride, y, y + stride, job.pass > 0);
          y += stride;
        } while (y < edge && performance.now() < end);
        job.y = y;
        if (job.pass > 0) {
          colourRows(from, Math.min(edge, y));
          changed = true;
        }
        if (y >= edge) {
          if (job.pass === 0) {
            shown = job.spec;
            colourRows(0, edge);
            changed = true;
          }
          job.pass++;
          job.y = 0;
          if (job.pass >= STRIDES.length) job = null;
        }
        if (performance.now() >= end) break;
      }
      return changed;
    },
  };
}

const bandRate = (bands) => (Number.isFinite(bands) && bands > 0 ? bands : 3) / 18;

/**
 * kind 'mandelbrot': every pixel is a constant c, the selected point is a constant, and the
 * side picture is that constant's Julia set.
 * kind 'julia': every pixel is a starting point, the constant comes from the sliders, and
 * the side picture is a small Mandelbrot map on which the constant can be chosen.
 */
export function createPlaneView({ stage, aux, api, kind }) {
  const julia = kind === 'julia';
  const home = julia ? JULIA_HOME : MANDELBROT_HOME;
  const span = home.span;
  const pointName = julia ? 'z₀' : 'c';

  const canvas = document.createElement('canvas');
  canvas.className = 'mj-canvas';
  canvas.dataset.busy = '1';
  stage.append(canvas);
  const g = canvas.getContext('2d');

  let palette = api.getPalette?.() ?? PALETTES[0];
  let colours = buildColours(palette);
  let rate = bandRate(api.getParams().bands);
  let dpr = 1;
  let size = 0; // canvas edge in CSS pixels
  let main = null;
  let cam = { x: home.x, y: home.y, zoom: home.zoom };
  let lastMove = 0;
  let pumping = false;

  // ----- the side picture
  const side = createRenderer(THUMB_EDGE);
  side.setColours(colours, rate);
  const thumb = h('canvas', {
    class: julia ? 'mj-thumb pick' : 'mj-thumb', role: 'img', width: THUMB_EDGE, height: THUMB_EDGE,
    'aria-label': julia
      ? 'Small map of the Mandelbrot set with the current constant c marked. Tap or drag on it to choose c, or use the two sliders.'
      : 'The Julia set of the selected constant c.',
  });
  const tg = thumb.getContext('2d');
  const pointLine = h('p', { class: 'mj-point' });
  const noteLine = h('p', { class: 'mj-note' });
  const link = h('a', { class: 'btn small', href: julia ? 'mandelbrot.html' : 'julia.html' },
    julia ? 'Open the Mandelbrot map' : 'Open this Julia set');
  aux.classList.add('mj-aux');
  aux.append(thumb, h('div', { class: 'mj-side' }, pointLine, noteLine, link));
  let auxKey = '';

  function resize() {
    dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    size = Math.max(120, Math.floor(stage.clientWidth));
    canvas.width = canvas.height = Math.round(size * dpr);
    // Cap the computed picture: about 640 pixels across on a phone, 800 on larger screens.
    const edge = Math.min(Math.round(size * dpr), size < 480 ? 640 : 800);
    if (!main || main.edge !== edge) {
      main = createRenderer(edge);
      main.setColours(colours, rate);
    }
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);

  // ----- progressive rendering
  function pump() {
    pumping = false;
    const hurried = performance.now() - lastMove < 250;
    let changed = false;
    if (main?.busy) changed = main.work(hurried ? 7 : 12) || changed;
    if (side.busy) changed = side.work(4) || changed;
    const busy = Boolean(main?.busy) || side.busy;
    canvas.dataset.busy = busy ? '1' : '0';
    if (changed || !busy) api.requestDraw();
    if (busy) schedule();
  }
  function schedule() {
    if (pumping) return;
    pumping = true;
    requestAnimationFrame(pump);
  }

  /** Ask for the pictures the current settings, view and selection call for. */
  function sync(sim) {
    const params = api.getParams();
    const nextRate = bandRate(params.bands);
    if (nextRate !== rate) {
      rate = nextRate;
      main?.setColours(colours, rate);
      side.setColours(colours, rate);
    }
    const [cRe, cIm] = sim.c;
    const limit = sim.limit;
    main?.request({ julia, cRe: julia ? cRe : 0, cIm: julia ? cIm : 0, limit, x: cam.x, y: cam.y, zoom: cam.zoom, span });
    if (julia) side.request({ julia: false, cRe: 0, cIm: 0, limit: 150, ...MAP_VIEW });
    else side.request({ julia: true, cRe, cIm, limit: Math.min(limit, 300), x: JULIA_HOME.x, y: JULIA_HOME.y, zoom: 1, span: JULIA_HOME.span });

    const key = `${cRe},${cIm},${limit},${palette.id},${cam.zoom}`;
    if (key !== auxKey) {
      auxKey = key;
      if (julia) {
        const step = escapeStep(0, 0, cRe, cIm, limit, 4);
        pointLine.textContent = `c = ${formatComplex(cRe, cIm, 3)}`;
        noteLine.textContent = step < 0
          ? `From 0 the orbit stays within 2 for all ${limit} steps. If it never leaves, this Julia set is one piece.`
          : `From 0 the orbit passes 2 at step ${step}, so this Julia set is a dust of separate points.`;
        link.href = labLink('mandelbrot.html', { palette: palette.id, camera: { x: cRe, y: cIm, zoom: 4, sel: [cRe, cIm] } });
      } else {
        const round = (v) => Number(Math.min(2, Math.max(-2, v)).toFixed(3));
        pointLine.textContent = `c = ${formatComplex(cRe, cIm, Math.min(12, digitsForZoom(cam.zoom)))}`;
        noteLine.textContent = 'The Julia set of this c. There c stays fixed and each pixel is a different start.';
        link.href = labLink('julia.html', { params: { cRe: round(cRe), cIm: round(cIm) }, palette: palette.id });
      }
    }
    if (main?.busy || side.busy) {
      canvas.dataset.busy = '1';
      schedule();
    }
  }

  // ----- painting
  const toPixel = (re, im) => {
    const [px, py] = complexToPixel(cam, re, im, size, span);
    return [Math.min(1e5, Math.max(-1e5, px)), Math.min(1e5, Math.max(-1e5, py))];
  };

  function label(text, x, y, { align = 'left', colour = '#f4f6ff', sizePx = 11.5 } = {}) {
    g.font = `600 ${sizePx}px ${MONO}`;
    g.textBaseline = 'top';
    const w = g.measureText(text).width;
    const left = align === 'right' ? x - w : x;
    g.fillStyle = 'rgba(4, 6, 14, 0.62)';
    g.fillRect(left - 4, y - 3, w + 8, sizePx + 7);
    g.fillStyle = colour;
    g.fillText(text, left, y);
  }

  function tracePath(re, im, from, to) {
    g.beginPath();
    for (let k = from; k <= to; k++) {
      const [px, py] = toPixel(re[k], im[k]);
      if (k === from) g.moveTo(px, py); else g.lineTo(px, py);
    }
  }

  function drawOrbit(sim) {
    const re = sim.orbitRe;
    const im = sim.orbitIm;
    const last = sim.last;
    const n = Math.min(sim.n, last);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // the escape circle
    const [ox, oy] = toPixel(0, 0);
    const radiusPx = (sim.radius / (span / cam.zoom)) * size;
    if (radiusPx < size * 6 && Math.hypot(ox - size / 2, oy - size / 2) < radiusPx + size) {
      g.setLineDash([5, 5]);
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      g.beginPath();
      g.arc(ox, oy, radiusPx, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }

    // The whole orbit, faint, so a still picture already shows where it goes: every point
    // as a dot, and lines for its first steps only (a long orbit drawn in full is a scribble).
    const dots = (from, to, radius) => {
      for (let k = from; k <= to; k++) {
        const [px, py] = toPixel(re[k], im[k]);
        if (px < -4 || py < -4 || px > size + 4 || py > size + 4) continue;
        g.fillRect(px - radius, py - radius, radius * 2, radius * 2);
      }
    };
    if (last > 0) {
      tracePath(re, im, 0, Math.min(last, FAINT_LINES));
      g.lineWidth = 2.4;
      g.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      g.stroke();
      g.fillStyle = 'rgba(0, 0, 0, 0.45)';
      dots(0, last, 1.7);
      g.fillStyle = 'rgba(255, 255, 255, 0.8)';
      dots(0, last, 1);
    }
    // The part played so far: its points in the accent colour, and the latest hops as a
    // line that fades toward the older end.
    if (n > 0) {
      g.fillStyle = palette.accent;
      dots(0, n, 1.6);
      g.strokeStyle = palette.accent;
      g.lineWidth = 2;
      const from = Math.max(0, n - TAIL);
      for (let k = from; k < n; k++) {
        const [ax, ay] = toPixel(re[k], im[k]);
        const [bx, by] = toPixel(re[k + 1], im[k + 1]);
        g.globalAlpha = 0.15 + 0.85 * ((k + 1 - from) / (n - from));
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    // where the orbit starts, and for the Mandelbrot picture the selected constant
    const mark = (zr, zi, text) => {
      const [px, py] = toPixel(zr, zi);
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      g.beginPath();
      g.arc(px, py, 7, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = '#ffffff';
      g.stroke();
      if (px > -20 && px < size + 20 && py > -20 && py < size + 20) {
        label(text, Math.min(size - 24, px + 11), Math.min(size - 20, Math.max(4, py - 18)), { sizePx: 12 });
      }
    };
    const [selRe, selIm] = sim.selection;
    if (julia) {
      mark(selRe, selIm, 'z₀');
    } else {
      const [zx, zy] = toPixel(0, 0);
      g.fillStyle = '#ffffff';
      g.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      g.lineWidth = 1;
      g.fillRect(zx - 3, zy - 3, 6, 6);
      g.strokeRect(zx - 3.5, zy - 3.5, 7, 7);
      mark(selRe, selIm, 'c');
    }

    // the newest point
    const [hx, hy] = toPixel(re[n], im[n]);
    g.fillStyle = palette.accent;
    g.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(hx, hy, 4.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  function paint(sim) {
    if (!size) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = palette.bg;
    g.fillRect(0, 0, size, size);
    const shown = main?.shown;
    if (shown) {
      // The picture on hand may be for an earlier view: place it where that view now lies.
      const scale = cam.zoom / shown.zoom;
      const [cx, cy] = complexToPixel(cam, shown.x, shown.y, size, span);
      const edge = size * scale;
      g.imageSmoothingEnabled = scale < 3;
      g.drawImage(main.canvas, cx - edge / 2, cy - edge / 2, edge, edge);
    }

    // a small cross at the centre, the point the buttons act on
    g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(size / 2 - 5, size / 2);
    g.lineTo(size / 2 + 5, size / 2);
    g.moveTo(size / 2, size / 2 - 5);
    g.lineTo(size / 2, size / 2 + 5);
    g.stroke();

    drawOrbit(sim);

    // text: the selected point and its verdict, the zoom, and what a pixel stands for
    const [selRe, selIm] = sim.selection;
    const digits = Math.min(digitsForZoom(cam.zoom) + 1, 16);
    const full = `${pointName} = ${formatComplex(selRe, selIm, digits)}`;
    let y = 8;
    g.font = `600 11.5px ${MONO}`;
    const parts = g.measureText(full).width > size - 78 ? full.match(/^(.*) ([+−] .*)$/) : null;
    if (parts) {
      // too long for one line at deep zoom: real part above, imaginary part below
      label(parts[1], 8, y);
      y += 17;
      label(parts[2], 8, y);
    } else {
      label(full, 8, y);
    }
    y += 17;
    label(sim.escapedAt >= 0 ? `passes ${Number(sim.radius.toFixed(3))} at step ${sim.escapedAt}` : `within ${Number(sim.radius.toFixed(3))} for all ${sim.limit} steps`, 8, y, { colour: palette.accent });
    label(formatZoom(cam.zoom), size - 8, 8, { align: 'right' });
    const [cRe, cIm] = sim.c;
    label(julia ? `pixel = start z₀ · fixed c = ${formatComplex(cRe, cIm, 3)}` : 'pixel = constant c · start fixed at 0', 8, size - 22, { sizePx: 11, colour: '#d5dbf0' });
    if (main?.busy) label('sharpening', size - 8, size - 44, { align: 'right', sizePx: 11, colour: '#d5dbf0' });

    // the side picture
    tg.fillStyle = palette.bg;
    tg.fillRect(0, 0, THUMB_EDGE, THUMB_EDGE);
    if (side.shown) tg.drawImage(side.canvas, 0, 0);
    if (julia) {
      const [mx, my] = complexToPixel(MAP_VIEW, cRe, cIm, THUMB_EDGE, MAP_VIEW.span);
      const px = Math.min(THUMB_EDGE - 8, Math.max(8, mx));
      const py = Math.min(THUMB_EDGE - 8, Math.max(8, my));
      tg.lineWidth = 6;
      tg.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      tg.beginPath();
      tg.arc(px, py, 11, 0, Math.PI * 2);
      tg.stroke();
      tg.lineWidth = 3.5;
      tg.strokeStyle = '#ffffff';
      tg.stroke();
    }
  }

  // ----- camera
  function setCam(next) {
    cam = cleanCamera(next, home);
    lastMove = performance.now();
    api.markChanged();
  }

  const describeSelection = (sim) => {
    const [re, im] = sim.selection;
    const where = `${pointName} = ${formatComplex(re, im, Math.min(8, digitsForZoom(cam.zoom)))}`;
    return sim.escapedAt >= 0
      ? `Selected ${where}. Its orbit passes the escape radius at step ${sim.escapedAt}.`
      : `Selected ${where}. Its orbit has not escaped in ${sim.limit} steps.`;
  };

  function select(re, im) {
    const sim = api.getSim();
    if (!sim.select(re, im)) return false;
    api.markChanged();
    api.announce(describeSelection(sim), { quiet: true });
    return true;
  }

  // ----- pointer: tap selects, drag pans, two fingers zoom
  const pointers = new Map();
  let gesture = null;
  const local = (e) => {
    const box = canvas.getBoundingClientRect();
    return [((e.clientX - box.left) * size) / (box.width || size), ((e.clientY - box.top) * size) / (box.height || size)];
  };
  function beginPinch() {
    const [a, b] = [...pointers.values()];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    gesture = { pinch: true, distance: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), zoom: cam.zoom, anchor: pixelToComplex(cam, mid[0], mid[1], size, span) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) gesture = { tap: true, start: local(e), cam: { ...cam }, slop: e.pointerType === 'mouse' ? 4 : 10 };
    else if (pointers.size === 2) beginPinch();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, local(e));
    if (gesture.pinch) {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (gesture.zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / gesture.distance));
      const scale = span / zoom;
      setCam({ x: gesture.anchor[0] - (mid[0] / size - 0.5) * scale, y: gesture.anchor[1] + (mid[1] / size - 0.5) * scale, zoom });
      return;
    }
    const [px, py] = pointers.get(e.pointerId);
    const dx = px - gesture.start[0];
    const dy = py - gesture.start[1];
    if (gesture.tap && Math.hypot(dx, dy) > gesture.slop) gesture.tap = false;
    if (!gesture.tap) {
      const scale = span / gesture.cam.zoom;
      setCam({ x: gesture.cam.x - (dx / size) * scale, y: gesture.cam.y + (dy / size) * scale, zoom: gesture.cam.zoom });
    }
  });
  function release(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      if (gesture?.tap && e.type === 'pointerup') {
        const [re, im] = pixelToComplex(cam, gesture.start[0], gesture.start[1], size, span);
        select(re, im);
      }
      gesture = null;
    } else if (pointers.size === 1) {
      // One finger of a pinch lifted: carry on as a pan, never as a tap.
      const [rest] = [...pointers.values()];
      gesture = { tap: false, start: rest, cam: { ...cam }, slop: 0 };
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [px, py] = local(e);
    const delta = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    setCam(zoomAbout(cam, Math.exp(-Math.max(-300, Math.min(300, delta)) * (e.ctrlKey ? 0.01 : 0.0022)), px, py, size, span));
  }, { passive: false });

  // ----- the small Mandelbrot map in the Julia lab: tap or drag on it to choose c
  if (julia) {
    let picking = false;
    const pick = (e) => {
      const box = thumb.getBoundingClientRect();
      const [re, im] = pixelToComplex(MAP_VIEW, e.clientX - box.left, e.clientY - box.top, box.width || 1, MAP_VIEW.span);
      api.setParams({ cRe: re, cIm: im });
    };
    thumb.addEventListener('pointerdown', (e) => {
      picking = true;
      try { thumb.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
      pick(e);
      e.preventDefault();
    });
    thumb.addEventListener('pointermove', (e) => { if (picking) pick(e); });
    const stop = () => { picking = false; };
    thumb.addEventListener('pointerup', stop);
    thumb.addEventListener('pointercancel', stop);
  }

  const view = {
    draw(sim) {
      if (!size) return;
      sync(sim);
      paint(sim);
    },
    simChanged() {
      auxKey = '';
      api.requestDraw();
    },
    paletteChanged(next) {
      palette = next;
      colours = buildColours(palette);
      main?.setColours(colours, rate);
      side.setColours(colours, rate);
      auxKey = '';
      api.requestDraw();
    },
    /** Centre, zoom and the selected point. The selection travels with the view in saves and links. */
    getCamera() {
      return { x: cam.x, y: cam.y, zoom: cam.zoom, sel: api.getSim().selection };
    },
    setCamera(camera) {
      cam = cleanCamera(camera, home);
      const point = cleanPoint(camera?.sel);
      if (point) api.getSim()?.select(point[0], point[1]);
      api.requestDraw();
    },
    resetCamera() {
      cam = { x: home.x, y: home.y, zoom: home.zoom };
      api.requestDraw();
    },
    /** For thumbnails and PNG export: give a picture still being sharpened a little longer first. */
    capture() {
      const sim = api.getSim();
      sync(sim);
      if (main?.busy) main.work(250);
      paint(sim);
      return canvas;
    },
    get busy() { return Boolean(main?.busy) || side.busy; },
    zoomBy(factor) { setCam(zoomAbout(cam, factor, size / 2, size / 2, size || 1, span)); },
    /** Pan by fractions of the picture's width: (1, 0) moves one whole picture to the right. */
    panBy(fx, fy) {
      const scale = span / cam.zoom;
      setCam({ x: cam.x + fx * scale, y: cam.y + fy * scale, zoom: cam.zoom });
    },
    selectCentre: () => select(cam.x, cam.y),
    centreOnSelection() {
      const [re, im] = api.getSim().selection;
      setCam({ x: re, y: im, zoom: cam.zoom });
    },
    goTo(camera) { setCam(camera); },
    describeSelection,
  };
  VIEWS.set(api, view);
  return view;
}

/** Buttons for the Controls card: every move the pointer can make, for keyboard and switch users. */
export function viewActions(kind) {
  const act = (id, text, hint, fn) => ({ id, label: text, hint, run: (api) => { const view = viewFor(api); if (view) fn(view, api); } });
  return [
    act('zoom-in', 'Zoom in', 'Twice as close, about the centre cross', (v) => v.zoomBy(2)),
    act('zoom-out', 'Zoom out', 'Half as close', (v) => v.zoomBy(0.5)),
    act('pan-left', 'Pan left', 'Move the view a fifth of its width to the left', (v) => v.panBy(-0.2, 0)),
    act('pan-right', 'Pan right', 'Move the view a fifth of its width to the right', (v) => v.panBy(0.2, 0)),
    act('pan-up', 'Pan up', 'Move the view up by a fifth of its height', (v) => v.panBy(0, 0.2)),
    act('pan-down', 'Pan down', 'Move the view down by a fifth of its height', (v) => v.panBy(0, -0.2)),
    act('select-centre', kind === 'julia' ? 'Start from the centre' : 'Select the centre as c',
      'Select the point under the small cross in the middle of the picture', (v) => v.selectCentre()),
    act('go-to-selection', 'Centre on the selected point', 'Move the view so the selected point is in the middle', (v) => v.centreOnSelection()),
  ];
}
