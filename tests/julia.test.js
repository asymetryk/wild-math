// The Julia lab's mathematics: the same rule as the Mandelbrot lab with the roles swapped.
// The constant is fixed, the start varies, and the escape radius is max(2, |c|).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JULIA_HOME, juliaRadius, juliaRadius2, juliaEscapeStep, criticalEscapeStep, createJuliaSim, DEFAULT_START,
  orbitOf, smoothEscape, fillField, pixelToComplex, complexToPixel, cleanCamera, escapeStep,
} from '../site/js/labs/julia/model.js';
import { juliaLab } from '../site/js/labs/julia/lab.js';
import { mandelbrotLab } from '../site/js/labs/mandelbrot/lab.js';
import { collectNotes } from '../site/js/core/music.js';
import { normalizeParams } from '../site/js/core/session.js';
import { encodeLink, decodeLink } from '../site/js/core/explore.js';

const DT = 1 / 120;
const run = (sim, steps) => { const all = []; for (let i = 0; i < steps; i++) all.push(...sim.step(DT)); return all; };
const reals = (o) => Array.from(o.re.subarray(0, o.last + 1));

test('c = 0: a start at 0.5 shrinks to 0, a start at 1 stays, a start at 2 escapes', () => {
  assert.deepEqual(reals(orbitOf(0.5, 0, 0, 0, 3)), [0.5, 0.25, 0.0625, 0.00390625]);
  assert.equal(juliaEscapeStep(0.5, 0, 0, 0, 5000), -1);
  const shrinking = orbitOf(0.5, 0, 0, 0, 12);
  assert.equal(shrinking.re[12], 0.5 ** 4096, 'each step squares');
  assert.equal(orbitOf(0.5, 0, 0, 0, 40).re[40], 0, 'and the orbit reaches 0 itself once the numbers run out');

  assert.deepEqual(reals(orbitOf(1, 0, 0, 0, 5)), [1, 1, 1, 1, 1, 1]);
  assert.equal(juliaEscapeStep(1, 0, 0, 0, 5000), -1);

  // 2, 4, 16, 256: the start is at distance 2, which is not beyond it; 4 is
  assert.deepEqual(reals(orbitOf(2, 0, 0, 0, 3, Infinity)), [2, 4, 16, 256]);
  assert.equal(juliaEscapeStep(2, 0, 0, 0, 100), 1);
  assert.deepEqual(reals(orbitOf(2, 0, 0, 0, 100)), [2, 4]);
  assert.equal(juliaEscapeStep(2.5, 0, 0, 0, 100), 0, 'a start already beyond the radius has escaped at step 0');

  // i, −1, 1, 1: on the unit circle throughout
  const fromI = orbitOf(0, 1, 0, 0, 3);
  assert.deepEqual(reals(fromI), [0, -1, 1, 1]);
  assert.equal(juliaEscapeStep(0, 1, 0, 0, 5000), -1);
});

test('c = 0: the unit circle divides staying from leaving, and near it the limit decides what is seen', () => {
  // 1.01 has size 1.01^64 ≈ 1.89 after 6 steps and 1.01^128 ≈ 3.57 after 7
  assert.equal(juliaEscapeStep(1.01, 0, 0, 0, 6), -1);
  assert.equal(juliaEscapeStep(1.01, 0, 0, 0, 7), 7);
  assert.equal(juliaEscapeStep(1.01, 0, 0, 0, 200), 7);
  // 1.0001 needs 2^n · ln 1.0001 > ln 2, so n = 13
  assert.equal(juliaEscapeStep(1.0001, 0, 0, 0, 12), -1);
  assert.equal(juliaEscapeStep(1.0001, 0, 0, 0, 200), 13);
  assert.equal(smoothEscape(1.0001, 0, 0, 0, 12, 4), -1);
  assert.ok(smoothEscape(1.0001, 0, 0, 0, 200, 4) > 12);
  for (let k = 0; k < 24; k++) {
    const angle = (k / 24) * 2 * Math.PI;
    assert.equal(juliaEscapeStep(0.97 * Math.cos(angle), 0.97 * Math.sin(angle), 0, 0, 2000), -1, 'inside the circle');
    assert.ok(juliaEscapeStep(1.03 * Math.cos(angle), 1.03 * Math.sin(angle), 0, 0, 2000) > 0, 'outside the circle');
  }
});

test('the escape radius is the larger of 2 and the size of c', () => {
  assert.equal(juliaRadius(0, 0), 2);
  assert.equal(juliaRadius(-1, 0), 2);
  assert.equal(juliaRadius(0.5, 0), 2);
  assert.equal(juliaRadius(3, 0), 3);
  assert.equal(juliaRadius(3, 4), 5);
  assert.equal(juliaRadius2(3, 4), 25);
  assert.equal(juliaRadius2(1, 1), 4);
  // with c = 3 a start at distance 2.5 is not yet beyond R = 3; its next point, 9.25, is
  assert.equal(juliaEscapeStep(2.5, 0, 3, 0, 50), 1);
  assert.equal(juliaEscapeStep(3.01, 0, 3, 0, 50), 0);
  assert.equal(escapeStep(2.5, 0, 3, 0, 50), 0, 'the plain radius 2 would have said step 0');
});

test('a start and its opposite share the same fate, exactly', () => {
  for (const [cRe, cIm] of [[-0.123, 0.745], [-1, 0], [0.5, 0], [-0.8, 0.156], [0, 1]]) {
    const r2 = juliaRadius2(cRe, cIm);
    for (const [x, y] of [[0.3, 0.2], [-1.1, 0.4], [0.01, -0.9], [1.6, 1.2], [0, 0.5]]) {
      assert.equal(juliaEscapeStep(x, y, cRe, cIm, 500), juliaEscapeStep(-x, -y, cRe, cIm, 500));
      assert.equal(smoothEscape(x, y, cRe, cIm, 500, r2), smoothEscape(-x, -y, cRe, cIm, 500, r2));
    }
  }
});

test('one piece or dust: the orbit of 0 decides, for the constants the explorer uses', () => {
  assert.equal(criticalEscapeStep(0, 0, 5000), -1);
  assert.equal(criticalEscapeStep(-1, 0, 5000), -1);
  assert.equal(criticalEscapeStep(-0.12, 0.75, 5000), -1);
  assert.equal(criticalEscapeStep(0.5, 0, 5000), 5, '0.5 is outside the Mandelbrot set: dust');
  // the constant 0.5: the filled set has no solid part, so a coarse picture finds no inside pixel
  const edge = 48;
  const field = new Float32Array(edge * edge);
  fillField(field, edge, { julia: true, cRe: 0.5, cIm: 0, limit: 200, ...JULIA_HOME }, 1, 0, edge);
  assert.equal(field.filter((v) => v < 0).length, 0);
  // the constant 0: inside pixels are exactly those whose centre is within the unit circle
  fillField(field, edge, { julia: true, cRe: 0, cIm: 0, limit: 200, ...JULIA_HOME }, 1, 0, edge);
  let checked = 0;
  for (let py = 0; py < edge; py++) {
    for (let px = 0; px < edge; px++) {
      const [re, im] = pixelToComplex(JULIA_HOME, px + 0.5, py + 0.5, edge, JULIA_HOME.span);
      const size = Math.hypot(re, im);
      if (Math.abs(size - 1) < 1e-3) continue;
      assert.equal(field[py * edge + px] < 0, size < 1, `pixel ${px}, ${py} at distance ${size}`);
      checked++;
    }
  }
  assert.ok(checked > 2000);
});

test('the Julia camera maps both ways and is centred on 0', () => {
  const cam = cleanCamera({}, JULIA_HOME);
  assert.deepEqual(cam, { x: 0, y: 0, zoom: 1 });
  assert.deepEqual(pixelToComplex(cam, 320, 320, 640, JULIA_HOME.span), [0, 0]);
  const [re, im] = pixelToComplex(cam, 640, 0, 640, JULIA_HOME.span);
  assert.ok(Math.abs(re - 1.8) < 1e-12 && Math.abs(im - 1.8) < 1e-12);
  const [px, py] = complexToPixel(cam, -0.26, 0.47, 640, JULIA_HOME.span);
  const back = pixelToComplex(cam, px, py, 640, JULIA_HOME.span);
  assert.ok(Math.abs(back[0] + 0.26) < 1e-12 && Math.abs(back[1] - 0.47) < 1e-12);
});

test('the orbit walker in the Julia lab: the constant is fixed, the selected point is the start', () => {
  const sim = createJuliaSim({ params: { cRe: 0, cIm: 0, iterations: 200, speed: 4 }, selection: [0.5, 0] });
  assert.equal(sim.kind, 'julia');
  assert.deepEqual(sim.c, [0, 0]);
  assert.deepEqual(sim.selection, [0.5, 0]);
  assert.deepEqual(sim.point(0), [0.5, 0], 'the orbit starts at the selected point, not at 0');
  assert.equal(sim.escapedAt, -1);
  const events = run(sim, 90);
  assert.deepEqual(events.map((e) => e.re), [0.25, 0.0625, 0.00390625]);
  sim.select(2, 0);
  assert.equal(sim.escapedAt, 1);
  assert.deepEqual([sim.point(0)[0], sim.point(1)[0]], [2, 4]);
  // moving the constant keeps the start and begins its orbit again
  run(sim, 30);
  assert.equal(sim.n, 1);
  sim.setParams({ cRe: -1, cIm: 0, iterations: 200, speed: 4 });
  assert.equal(sim.n, 0);
  assert.deepEqual(sim.selection, [2, 0]);
  assert.deepEqual(sim.c, [-1, 0]);
  assert.deepEqual(sim.point(1), [3, 0], '2² − 1');
  assert.equal(sim.radius, 2);
  sim.setParams({ cRe: 2, cIm: 2, iterations: 200, speed: 4 });
  assert.ok(Math.abs(sim.radius - Math.sqrt(8)) < 1e-12);
  // a start beyond the radius: an orbit of one point, which still plays its escape note and replays
  sim.select(4, 4);
  assert.equal(sim.escapedAt, 0);
  assert.equal(sim.last, 0);
  const lone = run(sim, 1200);
  assert.ok(lone.length >= 2 && lone.every((e) => e.n === 0 && e.escaped));
});

test('a Julia snapshot resumes exactly and junk is refused', () => {
  const params = normalizeParams(juliaLab.params);
  const a = juliaLab.createSim({ seed: '1', params });
  assert.deepEqual(a.selection, [...DEFAULT_START]);
  a.select(0.31, -0.02);
  run(a, 431);
  const b = juliaLab.createSim({ seed: '1', params });
  assert.equal(b.restore(JSON.parse(JSON.stringify(a.snapshot()))), true);
  assert.deepEqual(b.selection, [0.31, -0.02]);
  assert.deepEqual(run(b, 600), run(a, 600));
  assert.deepEqual(b.snapshot(), a.snapshot());
  assert.equal(b.restore({ t: 0, sel: [0, 0] }), false);
  assert.equal(b.restore('junk'), false);
});

test('the lab: controls cover the explorer’s constants, presets are distinct, the music has a tune', () => {
  const params = normalizeParams(juliaLab.params);
  for (const [cRe, cIm] of [[0, 0], [-1, 0], [-0.12, 0.75], [0.5, 0]]) {
    const set = normalizeParams(juliaLab.params, { cRe, cIm, iterations: 200 });
    assert.deepEqual([set.cRe, set.cIm, set.iterations], [cRe, cIm, 200]);
  }
  const keys = juliaLab.presets.map((p) => JSON.stringify(normalizeParams(juliaLab.params, p.params)));
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(keys[0], JSON.stringify(params), 'the first preset is the opening picture');
  const notes = collectNotes({ sim: juliaLab.createSim({ seed: '1', params }), music: juliaLab.music, params, steps: 1800 });
  assert.ok(notes.length >= 40, `${notes.length} notes in 15 s`);
  assert.ok(new Set(notes.map((e) => e.degree)).size >= 3);
  for (const speed of [1, 4, 7, 30]) {
    assert.equal(Math.round(juliaLab.stepSeconds({ speed }) * 120) * speed >= 120, true);
  }
  assert.match(juliaLab.describe(params), /c = −0\.123 \+ 0\.745i/);
});

test('the two labs hand a constant to each other through settings links', () => {
  // Mandelbrot → Julia: the selected c, rounded to the Julia sliders' three decimal places
  const toJulia = decodeLink(`#${encodeLink({ params: { cRe: -0.744, cIm: 0.132 }, palette: 'ember' })}`, { specs: juliaLab.params });
  assert.equal(toJulia.params.cRe, -0.744);
  assert.equal(toJulia.params.cIm, 0.132);
  assert.equal(toJulia.params.iterations, 200, 'other settings take their defaults');
  assert.equal(toJulia.palette, 'ember');
  // out-of-range constants are clamped, not trusted
  assert.equal(decodeLink('#p.cRe=7&p.cIm=-1e9', { specs: juliaLab.params }).params.cRe, 2);
  // Julia → Mandelbrot: a view centred on c with c selected
  const toMandelbrot = decodeLink(`#${encodeLink({ palette: 'ocean', camera: { x: -0.123, y: 0.745, zoom: 4, sel: [-0.123, 0.745] } })}`, { specs: mandelbrotLab.params });
  assert.deepEqual(toMandelbrot.camera, { x: -0.123, y: 0.745, zoom: 4, sel: [-0.123, 0.745] });
  assert.equal(toMandelbrot.params, null);
});
