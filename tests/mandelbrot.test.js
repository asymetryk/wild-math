// The Mandelbrot lab's mathematics: known orbits, the escape radius, what the iteration
// limit can and cannot decide, smooth colouring, the camera, and the orbit walker.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCAPE_RADIUS, MAX_ZOOM, MIN_ZOOM, MANDELBROT_HOME, REST_BEATS,
  escapeStep, orbitOf, smoothEscape, inMainBody, fillField,
  pixelToComplex, complexToPixel, zoomAbout, cleanCamera, cleanPoint,
  formatComplex, formatReal, formatZoom, digitsForZoom,
  createOrbitSim, orbitNotes,
} from '../site/js/labs/mandelbrot/model.js';
import { mandelbrotLab, DEFAULT_C } from '../site/js/labs/mandelbrot/lab.js';
import { collectNotes } from '../site/js/core/music.js';
import { normalizeParams } from '../site/js/core/session.js';
import { encodeLink, decodeLink } from '../site/js/core/explore.js';

const DT = 1 / 120;
const mandel = (cRe, cIm, limit) => escapeStep(0, 0, cRe, cIm, limit);
const reals = (o) => Array.from(o.re.subarray(0, o.last + 1));
const run = (sim, steps) => { const all = []; for (let i = 0; i < steps; i++) all.push(...sim.step(DT)); return all; };

test('c = 0 from z = 0: the orbit never moves and never escapes', () => {
  const o = orbitOf(0, 0, 0, 0, 50);
  assert.equal(o.escapedAt, -1);
  assert.equal(o.last, 50);
  assert.ok(reals(o).every((x) => x === 0) && Array.from(o.im).every((y) => y === 0));
  assert.equal(mandel(0, 0, 5000), -1);
  assert.equal(smoothEscape(0, 0, 0, 0, 5000), -1);
});

test('c = 2 from z = 0: the orbit is 0, 2, 6, 38 and has escaped at step 2', () => {
  // with no radius to stop it, the first four points
  assert.deepEqual(reals(orbitOf(0, 0, 2, 0, 3, Infinity)), [0, 2, 6, 38]);
  // z1 = 2 is at distance 2, which is not beyond it; z2 = 6 is the first point beyond
  assert.equal(mandel(2, 0, 100), 2);
  const o = orbitOf(0, 0, 2, 0, 100);
  assert.equal(o.escapedAt, 2);
  assert.equal(o.last, 2, 'the orbit is not followed past its escape');
  assert.deepEqual(reals(o), [0, 2, 6]);
  // and the limit decides whether that step is reached at all
  assert.equal(mandel(2, 0, 1), -1);
  assert.equal(mandel(2, 0, 2), 2);
});

test('c = −1 has period 2, c = i is bounded, c = −2 sits exactly on the radius', () => {
  assert.deepEqual(reals(orbitOf(0, 0, -1, 0, 6)), [0, -1, 0, -1, 0, -1, 0]);
  assert.equal(mandel(-1, 0, 5000), -1);
  const i = orbitOf(0, 0, 0, 1, 7);
  assert.deepEqual(reals(i), [0, 0, -1, 0, -1, 0, -1, 0]);
  assert.deepEqual(Array.from(i.im), [0, 1, 1, -1, 1, -1, 1, -1]);
  assert.equal(mandel(0, 1, 5000), -1);
  assert.deepEqual(reals(orbitOf(0, 0, -2, 0, 5)), [0, -2, 2, 2, 2, 2]);
  assert.equal(mandel(-2, 0, 5000), -1, 'distance exactly 2 is not an escape');
});

test('the escape radius is 2, and the test is strictly greater than', () => {
  assert.equal(ESCAPE_RADIUS, 2);
  // start on the circle of radius 2 with c = 0: z0 is not beyond, z1 = 4 is
  assert.equal(escapeStep(2, 0, 0, 0, 10), 1);
  assert.equal(escapeStep(0, 2, 0, 0, 10), 1);
  assert.equal(escapeStep(2.000001, 0, 0, 0, 10), 0);
  assert.equal(escapeStep(1.999999, 0, 0, 0, 0), -1);
  // a larger radius delays the verdict, a smaller one hastens it: the argument is used
  assert.equal(escapeStep(0, 0, 2, 0, 10, 36), 3);
  assert.equal(escapeStep(0, 0, 2, 0, 10, 1), 1);
  // every constant beyond distance 2 has left by step 1 or 2
  for (const [re, im] of [[2.0001, 0], [-2.0001, 0], [0, 2.0001], [1.5, 1.5], [-3, 2]]) {
    assert.ok([1, 2].includes(mandel(re, im, 50)), `${re}, ${im}`);
  }
});

test('the iteration limit: a slow escaper is inside at a low limit and outside at a higher one', () => {
  // −0.75 + 0.1i needs 33 steps (the explorer's challenge)
  assert.equal(mandel(-0.75, 0.1, 25), -1);
  assert.equal(mandel(-0.75, 0.1, 32), -1);
  assert.equal(mandel(-0.75, 0.1, 33), 33);
  assert.equal(mandel(-0.75, 0.1, 100), 33);
  assert.equal(smoothEscape(0, 0, -0.75, 0.1, 25), -1);
  assert.ok(smoothEscape(0, 0, -0.75, 0.1, 100) > 30);
  // −0.75 + 0.01i needs more than 100 and fewer than 500
  assert.equal(mandel(-0.75, 0.01, 100), -1);
  const slow = mandel(-0.75, 0.01, 500);
  assert.ok(slow > 100 && slow <= 500, String(slow));
  // raising the limit never turns outside into inside
  for (const c of [[-0.75, 0.1], [0.26, 0], [-0.75, 0.01], [0.5, 0.5]]) {
    let seen = -1;
    for (const limit of [5, 25, 100, 500, 2000]) {
      const step = mandel(c[0], c[1], limit);
      if (seen >= 0) assert.equal(step, seen, 'once outside, the step stays the same');
      if (step >= 0) { assert.ok(step <= limit); seen = step; }
    }
    assert.ok(seen >= 0, `${c} escapes eventually`);
  }
});

test('smooth colouring: same verdict as the escape test, and no jumps between step counts', () => {
  for (const [re, im] of [[2, 0], [0.5, 0.5], [-0.75, 0.1], [0.26, 0], [1, 1], [-1.9, 0.1]]) {
    const step = mandel(re, im, 400);
    const smooth = smoothEscape(0, 0, re, im, 400);
    assert.ok(step >= 0 && smooth >= 0, `${re}, ${im} escapes`);
    // the smooth count is measured at distance 256, a few steps after distance 2
    assert.ok(smooth > step - 1 && smooth < step + 12, `${re}, ${im}: step ${step}, smooth ${smooth}`);
  }
  // along a line outside the set the whole-number step count jumps, the smooth count does not
  let previous = smoothEscape(0, 0, 0.7, 0.4, 400);
  let previousStep = mandel(0.7, 0.4, 400);
  let stepJumps = 0;
  for (let k = 1; k <= 4000; k++) {
    const re = 0.7 + k * 0.0004;
    const value = smoothEscape(0, 0, re, 0.4, 400);
    const step = mandel(re, 0.4, 400);
    assert.ok(Math.abs(value - previous) < 0.05, `jump of ${value - previous} at ${re}`);
    if (step !== previousStep) stepJumps++;
    previous = value;
    previousStep = step;
  }
  assert.ok(stepJumps >= 2, `the line really does cross several step counts (${stepJumps})`);
  assert.ok(Number.isFinite(smoothEscape(0, 0, 4, 4, 5)) && smoothEscape(0, 0, 4, 4, 5) >= 0);
});

test('the closed-form heart and disc agree with iterating', () => {
  assert.ok(inMainBody(0, 0) && inMainBody(-1, 0) && inMainBody(0.25, 0) && inMainBody(-0.75, 0) && inMainBody(-1.25, 0));
  assert.ok(!inMainBody(0.26, 0) && !inMainBody(-1.26, 0) && !inMainBody(0.3, 0) && !inMainBody(-0.75, 0.01) && !inMainBody(-2, 0) && !inMainBody(0, 1));
  let inside = 0;
  for (let re = -2; re <= 0.6; re += 0.037) {
    for (let im = -1.2; im <= 1.2; im += 0.041) {
      if (!inMainBody(re, im)) continue;
      inside++;
      assert.equal(mandel(re, im, 3000), -1, `${re}, ${im} is in the heart or the disc, so it must not escape`);
    }
  }
  assert.ok(inside > 500);
});

test('the picture: coarse passes followed by refinement give exactly the one-pass picture', () => {
  const edge = 37; // deliberately not a multiple of 8
  const spec = { julia: false, cRe: 0, cIm: 0, limit: 80, x: MANDELBROT_HOME.x, y: 0, zoom: 1, span: MANDELBROT_HOME.span };
  const direct = new Float32Array(edge * edge).fill(NaN);
  fillField(direct, edge, spec, 1, 0, edge);
  const staged = new Float32Array(edge * edge).fill(NaN);
  fillField(staged, edge, spec, 8, 0, edge);
  assert.ok(staged.every((v) => !Number.isNaN(v)), 'the first coarse pass already covers every pixel');
  for (const stride of [4, 2, 1]) {
    // in slices, as the browser does it
    for (let y = 0; y < edge; y += stride * 3) fillField(staged, edge, spec, stride, y, y + stride * 3, true);
  }
  assert.deepEqual(Array.from(staged), Array.from(direct));
  // each value is the smooth escape count of the constant at that pixel's centre
  for (const [px, py] of [[0, 0], [18, 18], [30, 5], [36, 36], [12, 20]]) {
    const [re, im] = pixelToComplex(spec, px + 0.5, py + 0.5, edge, spec.span);
    const expected = inMainBody(re, im) ? -1 : smoothEscape(0, 0, re, im, 80);
    assert.equal(direct[py * edge + px], Math.fround(expected));
  }
  assert.equal(direct[18 * edge + 18], -1, 'the middle of the default view is inside');
  assert.ok(direct[0] > 0, 'the corner is outside');
  assert.ok(direct.every((v) => Number.isFinite(v) && v >= -1));
});

test('camera: pixels and complex numbers map both ways', () => {
  const size = 640;
  const span = MANDELBROT_HOME.span;
  const cam = { x: -0.6, y: 0, zoom: 1 };
  assert.deepEqual(pixelToComplex(cam, size / 2, size / 2, size, span), [-0.6, 0]);
  // the real axis runs right and the imaginary axis runs up
  const [left, top] = pixelToComplex(cam, 0, 0, size, span);
  assert.ok(Math.abs(left - (-0.6 - 1.7)) < 1e-12 && Math.abs(top - 1.7) < 1e-12);
  const [right, bottom] = pixelToComplex(cam, size, size, size, span);
  assert.ok(Math.abs(right - 1.1) < 1e-12 && Math.abs(bottom + 1.7) < 1e-12);
  for (const c of [cam, { x: -0.743643887037151, y: 0.13182590420533, zoom: 2000 }, { x: 0.3, y: -0.2, zoom: 3.7e8 }, { x: 1, y: 1, zoom: MIN_ZOOM }]) {
    for (const [px, py] of [[0, 0], [17.25, 601.5], [320, 320], [640, 0], [123.456, 7.89]]) {
      const [re, im] = pixelToComplex(c, px, py, size, span);
      const [bx, by] = complexToPixel(c, re, im, size, span);
      // a pixel is span / zoom / size wide, so the rounding of a 64-bit number is a larger share of it the deeper the zoom
      const tolerance = 1e-9 + c.zoom * 2e-14;
      assert.ok(Math.abs(bx - px) < tolerance && Math.abs(by - py) < tolerance, `zoom ${c.zoom}: (${px}, ${py}) came back as (${bx}, ${by})`);
    }
    const [px, py] = complexToPixel(c, c.x, c.y, size, span);
    assert.ok(Math.abs(px - 320) < 1e-9 && Math.abs(py - 320) < 1e-9);
  }
  // zooming about a pixel keeps the number under that pixel
  const before = pixelToComplex(cam, 100, 500, size, span);
  const zoomed = zoomAbout(cam, 8, 100, 500, size, span);
  assert.equal(zoomed.zoom, 8);
  const after = pixelToComplex(zoomed, 100, 500, size, span);
  assert.ok(Math.abs(after[0] - before[0]) < 1e-12 && Math.abs(after[1] - before[1]) < 1e-12);
  assert.equal(zoomAbout({ x: 0, y: 0, zoom: 1e12 }, 1e6, 320, 320, size, span).zoom, MAX_ZOOM);
  assert.equal(zoomAbout(cam, 1e-9, 320, 320, size, span).zoom, MIN_ZOOM);
});

test('camera: odd input is tolerated, zoom is clamped where double precision runs out, and a view survives JSON exactly', () => {
  const home = MANDELBROT_HOME;
  const plain = { x: home.x, y: home.y, zoom: home.zoom };
  for (const bad of [null, undefined, 7, 'x', [], {}, { x: 'a', y: null, zoom: NaN }, { x: Infinity, zoom: -1 }]) {
    const c = cleanCamera(bad, home);
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && c.zoom >= MIN_ZOOM && c.zoom <= MAX_ZOOM, JSON.stringify(bad));
  }
  assert.deepEqual(cleanCamera({}, home), plain);
  assert.deepEqual(cleanCamera({ x: 99, y: -99, zoom: 1e30 }, home), { x: 4, y: -4, zoom: MAX_ZOOM });
  assert.equal(MAX_ZOOM, 1e13);
  // at the clamp a pixel of a 640-pixel picture is a few units in the last place: the honest limit
  const deep = { x: -0.743643887037151, y: 0.13182590420533, zoom: MAX_ZOOM };
  const a = pixelToComplex(deep, 100, 100, 640, home.span)[0];
  const b = pixelToComplex(deep, 101, 100, 640, home.span)[0];
  assert.ok(b > a && b - a < 16 * Number.EPSILON, `one pixel is ${(b - a) / Number.EPSILON} epsilons`);
  // exact round trip through a save (JSON) and through a settings link
  const view = { x: -0.7436438870371513, y: 0.13182590420533021, zoom: 123456.78901234567, sel: [-0.7436438870371999, 0.1318259042053001] };
  const viaJson = JSON.parse(JSON.stringify(view));
  assert.deepEqual(cleanCamera(viaJson, home), { x: view.x, y: view.y, zoom: view.zoom });
  assert.deepEqual(cleanPoint(viaJson.sel), view.sel);
  const viaLink = decodeLink(`#${encodeLink({ params: { iterations: 500 }, camera: view })}`, { specs: mandelbrotLab.params });
  assert.deepEqual(viaLink.camera, view);
  assert.equal(viaLink.params.iterations, 500);
  assert.equal(cleanPoint([1, NaN]), null);
  assert.equal(cleanPoint('1,2'), null);
  assert.deepEqual(cleanPoint([9, -9]), [4, -4]);
});

test('the orbit walker: one point per beat, escape, rest and replay', () => {
  const sim = createOrbitSim({ kind: 'mandelbrot', params: { iterations: 100, speed: 4 }, selection: [2, 0] });
  assert.deepEqual(sim.selection, [2, 0]);
  assert.deepEqual(sim.c, [2, 0]);
  assert.equal(sim.escapedAt, 2);
  assert.equal(sim.last, 2);
  assert.equal(sim.n, 0);
  assert.deepEqual(run(sim, 29), []);
  let events = run(sim, 1); // 30 steps of 1/120 s at 4 points a second is one beat
  assert.equal(events.length, 1);
  assert.deepEqual({ n: events[0].n, re: events[0].re, size: events[0].size, escaped: events[0].escaped }, { n: 1, re: 2, size: 2, escaped: false });
  events = run(sim, 30);
  assert.deepEqual({ n: events[0].n, re: events[0].re, escaped: events[0].escaped }, { n: 2, re: 6, escaped: true });
  assert.equal(sim.n, 2);
  assert.ok(sim.resting);
  // rests, then starts again from z0 = 0
  events = run(sim, 30 * REST_BEATS);
  assert.equal(events.length, 1);
  assert.deepEqual({ n: events[0].n, re: events[0].re, escaped: events[0].escaped }, { n: 0, re: 0, escaped: false });
  assert.equal(sim.n, 0);
  assert.ok(Math.abs(sim.time - (60 + 30 * REST_BEATS) / 120) < 1e-9);
});

test('the orbit walker: selecting, limits, speed and reset', () => {
  const sim = createOrbitSim({ kind: 'mandelbrot', params: { iterations: 25, speed: 30 }, selection: [-0.75, 0.1] });
  assert.equal(sim.escapedAt, -1, 'inside at a limit of 25');
  assert.equal(sim.last, 25);
  run(sim, 40);
  assert.equal(sim.n, 10, '30 points a second');
  sim.setParams({ iterations: 100, speed: 30 });
  assert.equal(sim.escapedAt, 33, 'outside at a limit of 100');
  assert.equal(sim.n, 10, 'raising the limit does not restart the orbit');
  sim.setParams({ iterations: 5, speed: 30 });
  assert.equal(sim.n, 5, 'a lower limit shortens the orbit on show');
  assert.equal(sim.select(-0.75, 0.1), false, 'the same point again changes nothing');
  assert.equal(sim.select(NaN, 0), false);
  assert.equal(sim.select(0, 0), true);
  assert.equal(sim.n, 0);
  assert.deepEqual(sim.selection, [0, 0]);
  assert.equal(sim.select(50, -50), true);
  assert.deepEqual(sim.selection, [4, -4], 'kept within reach');
  const time = sim.time;
  sim.reset();
  assert.equal(sim.time, 0);
  assert.ok(time > 0);
  assert.deepEqual(sim.selection, [4, -4], 'reset replays the orbit; it does not forget the selected point');
  // nothing non-finite at the extremes
  for (const iterations of [1, 5, 5000, 1e9, -3, NaN]) {
    const s = createOrbitSim({ kind: 'mandelbrot', params: { iterations, speed: 1e9 }, selection: [4, 4] });
    run(s, 300);
    assert.ok(!/NaN|Infinity|null/.test(JSON.stringify(s.snapshot())));
    assert.ok(s.limit >= 1 && s.limit <= 5000);
  }
});

test('the orbit walker: a snapshot carries the selected point and resumes exactly', () => {
  const params = { iterations: 300, speed: 7 };
  const a = createOrbitSim({ kind: 'mandelbrot', params, selection: DEFAULT_C });
  a.select(-0.7436438870371513, 0.13182590420533021);
  run(a, 777);
  const saved = JSON.parse(JSON.stringify(a.snapshot()));
  const b = createOrbitSim({ kind: 'mandelbrot', params, selection: DEFAULT_C });
  assert.equal(b.restore(saved), true);
  assert.deepEqual(b.selection, [-0.7436438870371513, 0.13182590420533021]);
  assert.equal(b.n, a.n);
  assert.deepEqual(run(b, 500), run(a, 500));
  assert.deepEqual(b.snapshot(), a.snapshot());
  for (const bad of [null, 3, 'x', [], {}, { t: 1 }, { t: 1, sel: [0, 'a'], n: 0, rest: 0, acc: 0 }, { t: -1, sel: [0, 0], n: 0, rest: 0, acc: 0 }, { t: 1, sel: [0, 0], n: 0, rest: 99, acc: 0 }, { t: 1, sel: [0, 0], n: 0, rest: 0, acc: 1e9 }]) {
    const before = JSON.stringify(b.snapshot());
    assert.equal(b.restore(bad), false, JSON.stringify(bad));
    assert.equal(JSON.stringify(b.snapshot()), before, 'a refused snapshot changes nothing');
  }
  // an orbit index beyond the orbit is pulled back, not trusted
  assert.equal(b.restore({ t: 1, sel: [2, 0], n: 4000, rest: 0, acc: 0 }), true);
  assert.equal(b.n, 2);
});

test('music: the default orbit plays a varied tune, and an escape rings the high note', () => {
  const params = normalizeParams(mandelbrotLab.params);
  const sim = mandelbrotLab.createSim({ seed: '1', params });
  assert.deepEqual(sim.selection, [...DEFAULT_C]);
  assert.equal(sim.escapedAt, -1, 'the default orbit is bounded for the default limit');
  const notes = collectNotes({ sim, music: mandelbrotLab.music, params, steps: 1800 });
  assert.ok(notes.length >= 50, `${notes.length} notes in 15 s`);
  assert.ok(new Set(notes.map((e) => e.degree)).size >= 4, 'more than a drone');
  // c = 2 over two seconds: the point 2 (on the radius, the top ordinary note), the escape at 6
  // (the high note), a rest, then the start 0 (the lowest note) and round again
  const escaping = createOrbitSim({ kind: 'mandelbrot', params, selection: [2, 0] });
  const tune = collectNotes({ sim: escaping, music: mandelbrotLab.music, params, steps: 240 });
  assert.deepEqual(tune.map((e) => e.degree), [13, 14, 0, 13, 14]);
  assert.deepEqual(tune.map((e) => e.t), [0.25, 0.5, 1.5, 1.75, 2]);
  assert.ok(tune[1].timbre > tune[0].timbre && tune[1].gain > tune[0].gain, 'the escape is the bright, loud one');
  assert.equal(orbitNotes([], escaping), null);
  assert.equal(orbitNotes(null, escaping), null);
  // c = 0 is one low note over and over
  const still = createOrbitSim({ kind: 'mandelbrot', params, selection: [0, 0] });
  assert.deepEqual([...new Set(collectNotes({ sim: still, music: mandelbrotLab.music, params, steps: 600 }).map((e) => e.degree))], [0]);
});

test('the lab: controls cover the explorer’s settings, presets are distinct views, text never shows NaN', () => {
  const iterations = mandelbrotLab.params.find((p) => p.id === 'iterations');
  for (const value of [25, 100, 500]) assert.equal(normalizeParams(mandelbrotLab.params, { iterations: value }).iterations, value);
  assert.ok(iterations.min <= 25 && iterations.max >= 500);
  // the frame tells presets apart by their settings, so no two may share them
  const keys = mandelbrotLab.presets.map((p) => JSON.stringify(normalizeParams(mandelbrotLab.params, p.params)));
  assert.equal(new Set(keys).size, keys.length);
  for (const preset of mandelbrotLab.presets) {
    const cam = cleanCamera(preset.camera, MANDELBROT_HOME);
    assert.deepEqual(cam, { x: preset.camera.x, y: preset.camera.y, zoom: preset.camera.zoom }, `${preset.label}: view is within the clamps`);
    assert.deepEqual(cleanPoint(preset.camera.sel), preset.camera.sel);
  }
  assert.equal(formatComplex(-0.75, 0.1, 3), '−0.750 + 0.100i');
  assert.equal(formatComplex(0, -1, 1), '0.0 − 1.0i');
  assert.equal(formatComplex(-0.0000001, -0.0000001, 3), '0.000 + 0.000i');
  assert.equal(formatComplex(NaN, 1), '–');
  assert.equal(formatReal(Infinity), '–');
  assert.equal(formatZoom(1), '×1');
  assert.equal(formatZoom(2000), '×2000');
  assert.equal(formatZoom(3.2e6), '×3.2e6');
  assert.equal(formatZoom(NaN), '–');
  assert.equal(digitsForZoom(1), 3);
  assert.equal(digitsForZoom(1e13), 16);
  assert.equal(digitsForZoom(NaN), 3);
  assert.equal(typeof mandelbrotLab.stepLabel(mandelbrotLab.createSim({ params: normalizeParams(mandelbrotLab.params) })), 'string');
  for (const speed of [1, 4, 7, 30]) {
    const steps = Math.round(mandelbrotLab.stepSeconds({ speed }) * 120);
    const sim = createOrbitSim({ kind: 'mandelbrot', params: { iterations: 50, speed }, selection: [-1, 0] });
    for (let press = 1; press <= 5; press++) {
      run(sim, steps);
      assert.equal(sim.n, press, `speed ${speed}: each press of Step adds exactly one orbit point`);
    }
  }
});
