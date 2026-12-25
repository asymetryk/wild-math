import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bulbPower, orbit, escapeStep, estimateAt, distanceEstimate, march, marched, boundRadius, sectors, probe,
  makeScene, shadeRay, createMandelbulb,
  BAILOUT, FAR, DR_MAX, TINY, STEP, NEAR_MISS, AMBIENT, TRAP_LOW, TRAP_HIGH, QUALITY, PROBE_EVERY, PER_SECTOR, LAP_LATITUDES,
  MIN_POWER, MAX_POWER, MIN_ITERATIONS, MAX_ITERATIONS,
} from '../site/js/labs/mandelbulb/model.js';
import { FRAGMENT } from '../site/js/labs/mandelbulb/renderers.js';
import { mandelbulbLab, mandelbulbMusic, toScreen, seenFromEye, DEFAULT_CAMERA, CAMERA_LIMITS } from '../site/js/labs/mandelbulb/lab.js';
import { cleanOrbit, movedOrbit, orbitBasis, PITCH_LIMIT } from '../site/js/labs/mandelbulb/orbit-camera.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';
import { PALETTES } from '../site/js/core/palettes.js';

const DT = 1 / 120;
const near = (p, q, tolerance = 1e-9) => p.every((v, i) => Math.abs(v - q[i]) <= tolerance);
const length = (v) => Math.hypot(...v);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Unit vectors spread over the sphere, the same every run. */
const directions = (count) => Array.from({ length: count }, (_, a) => {
  const lat = Math.asin(Math.sin(a * 1.7) * 0.95);
  const lon = a * 2.399;
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
});
const scale = (v, k) => v.map((x) => x * k);

// ---------- the power convention

test('the power measures θ from the z axis: the values worked out by hand in the explorer', () => {
  // (1, 0, 0): r = 1, θ = π/2, φ = 0, so 8θ = 4π and the power is (0, 0, 1).
  assert.ok(near(bulbPower([1, 0, 0], 8), [0, 0, 1]));
  // (1, 0, 1): r = √2, θ = π/4, 8θ = 2π, r⁸ = 16.
  assert.ok(near(bulbPower([1, 0, 1], 8), [0, 0, 16], 1e-9));
  // A point on the z axis has θ = 0 and stays on it. With θ measured from the xy-plane
  // instead, (0, 0, 1) squared would be (−1, 0, 0) and (1, 0, 0) to the 8 would be (1, 0, 0).
  assert.ok(near(bulbPower([0, 0, 1], 2), [0, 0, 1]));
  assert.ok(near(bulbPower([0, 0, -1], 2), [0, 0, 1]));
  assert.ok(near(bulbPower([0, 0, -1], 3), [0, 0, -1]));
  assert.ok(near(bulbPower([0, 0, 0.5], 5), [0, 0, 0.5 ** 5]));
});

test('squaring agrees with the formula written in x, y and z', () => {
  // With ρ = √(x² + y²): v² = (2z(x² − y²)/ρ, 4xyz/ρ, z² − ρ²).
  for (const [x, y, z] of [[0.3, -0.5, 0.4], [-0.7, 0.2, -0.1], [0.05, 0.9, 1.1]]) {
    const rho = Math.hypot(x, y);
    assert.ok(near(bulbPower([x, y, z], 2), [(2 * z * (x * x - y * y)) / rho, (4 * x * y * z) / rho, z * z - rho * rho], 1e-12));
  }
});

test('the power raises the length to the n and turns with the point about the z axis', () => {
  const turn = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];
  for (let n = MIN_POWER; n <= MAX_POWER; n++) {
    for (const v of [[0.3, -0.5, 0.4], [1.2, 0.1, -0.6], [-0.2, -0.2, 0.9]]) {
      assert.ok(Math.abs(length(bulbPower(v, n)) - length(v) ** n) < 1e-9 * length(v) ** n);
      // turning v by t turns the power by n·t
      assert.ok(near(bulbPower(turn(v, 0.37), n), turn(bulbPower(v, n), n * 0.37), 1e-9));
    }
    assert.equal(sectors(n), n - 1);
  }
});

test('the centre and the z axis give numbers, never NaN', () => {
  for (let n = MIN_POWER; n <= MAX_POWER; n++) {
    assert.deepEqual(bulbPower([0, 0, 0], n), [0, 0, 0]);
    assert.deepEqual(bulbPower([0, 0, TINY / 10], n), [0, 0, 0]);
    for (const c of [[0, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [0, 0, 3], [1e-300, 0, 0], [0, -0, 1e-9]]) {
      const result = distanceEstimate(c, n, 8);
      assert.ok(Number.isFinite(result.distance) && result.distance >= 0, `n=${n} c=${c}`);
      assert.ok(bulbPower(c, n).every(Number.isFinite));
    }
    assert.equal(distanceEstimate([0, 0, 0], n, MAX_ITERATIONS).inside, true, 'the centre is always inside');
    assert.equal(estimateAt(0, 0, 0, n, MAX_ITERATIONS), 0);
  }
  // z/r can round to just over 1; the angle must still be a number
  const v = [1e-9, 1e-9, 0.1 + 0.2];
  assert.ok(bulbPower(v, 8).every(Number.isFinite));
});

// ---------- inside and outside

test('the explorer’s worked example: (1, 0, 0) with power 8 passes 2 at the third step', () => {
  const points = orbit([1, 0, 0], 8, 3);
  assert.ok(near(points[0], [1, 0, 0]) && near(points[1], [1, 0, 1]) && near(points[2], [1, 0, 16], 1e-9));
  assert.equal(escapeStep([1, 0, 0], 8, 8), 3);
  assert.equal(escapeStep([1, 0, 0], 8, 2), 0, 'with only 2 steps allowed it still counts as inside');
  const estimate = distanceEstimate([1, 0, 0], 8, 8);
  assert.equal(estimate.inside, false);
  assert.equal(estimate.escapedAt, 3);
  assert.equal(distanceEstimate([1, 0, 0], 8, 2).inside, true);
});

test('with power 2, points on the z axis follow the Mandelbrot rule for real numbers', () => {
  // On the axis the power is plain squaring of z, so c = (0, 0, t) is tested by x → x² + t.
  const realEscape = (t, N) => {
    let x = 0;
    for (let k = 1; k <= N; k++) {
      x = x * x + t;
      if (Math.abs(x) > 2) return k;
    }
    return 0;
  };
  for (let i = -44; i <= 12; i++) {
    const t = i / 20;
    assert.equal(escapeStep([0, 0, t], 2, 30), realEscape(t, 30), `t = ${t}`);
  }
  // the real Mandelbrot set is the interval from −2 to ¼
  for (const t of [-2, -1.75, -1, -0.5, 0, 0.2, 0.25]) assert.equal(escapeStep([0, 0, t], 2, 30), 0, `${t} is inside`);
  for (const t of [-2.05, 0.3, 0.5, 1]) assert.ok(escapeStep([0, 0, t], 2, 30) > 0, `${t} is outside`);
});

test('with power 3, the slice y = 0 is the set of w → w³ + c for the complex number w = z + i·x', () => {
  const complexEscape = (re, im, N) => {
    let a = 0;
    let b = 0;
    for (let k = 1; k <= N; k++) {
      [a, b] = [a * a * a - 3 * a * b * b + re, 3 * a * a * b - b * b * b + im];
      if (Math.hypot(a, b) > 2) return k;
    }
    return 0;
  };
  let inside = 0;
  let outside = 0;
  for (let i = -13; i <= 13; i++) {
    for (let j = -13; j <= 13; j++) {
      const x = i / 10 + 0.013;
      const z = j / 10 + 0.007;
      const expected = complexEscape(z, x, 20);
      assert.equal(escapeStep([x, 0, z], 3, 20), expected, `x=${x} z=${z}`);
      if (expected) outside++; else inside++;
    }
  }
  assert.ok(inside > 40 && outside > 40, `${inside} inside, ${outside} outside`);
});

test('with power 2, the slice y = 0 is NOT the Mandelbrot set: it follows w → (Re w + i·|Im w|)² + c', () => {
  const escape = (re, im, N, fold) => {
    let a = 0;
    let b = 0;
    for (let k = 1; k <= N; k++) {
      if (fold) b = Math.abs(b);
      [a, b] = [a * a - b * b + re, 2 * a * b + im];
      if (Math.hypot(a, b) > 2) return k;
    }
    return 0;
  };
  let differs = 0;
  for (let i = -12; i <= 12; i++) {
    for (let j = -21; j <= 8; j++) {
      const x = i / 10 + 0.013;
      const z = j / 10 + 0.007;
      assert.equal(escapeStep([x, 0, z], 2, 20), escape(z, x, 20, true), `x=${x} z=${z}`);
      if (escape(z, x, 20, true) !== escape(z, x, 20, false)) differs++;
    }
  }
  assert.ok(differs > 10, `the folded rule and the Mandelbrot rule disagree at ${differs} of the points`);
});

test('every point within ¼ of the centre is inside, and every point beyond 2^(1/(n−1)) escapes', () => {
  assert.equal(boundRadius(2), 2);
  assert.ok(Math.abs(boundRadius(3) - Math.SQRT2) < 1e-12);
  for (let n = MIN_POWER; n <= MAX_POWER; n++) {
    for (const u of directions(40)) {
      // |v| ≤ ½ gives |vⁿ + c| ≤ ½ⁿ + ¼ ≤ ½, so the orbit never leaves the ball of radius ½
      assert.equal(escapeStep(scale(u, 0.25), n, 60), 0);
      assert.equal(distanceEstimate(scale(u, 0.25), n, MAX_ITERATIONS).distance, 0);
      const out = scale(u, boundRadius(n) * 1.05);
      assert.ok(escapeStep(out, n, MAX_ITERATIONS) > 0, `n=${n}`);
      assert.ok(distanceEstimate(out, n, MAX_ITERATIONS).distance > 0);
    }
  }
});

test('the pattern repeats n − 1 times around the z axis, and not around the x axis', () => {
  const aboutZ = ([x, y, z], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z];
  const aboutX = ([x, y, z], t) => [x, y * Math.cos(t) - z * Math.sin(t), y * Math.sin(t) + z * Math.cos(t)];
  for (const n of [3, 5, 8]) {
    const t = (2 * Math.PI) / (n - 1);
    let broken = 0;
    for (const u of directions(60)) {
      for (const r of [0.6, 0.9, 1.05]) {
        const c = scale(u, r);
        assert.equal(escapeStep(aboutZ(c, t), n, 12), escapeStep(c, n, 12));
        if (escapeStep(aboutX(c, 0.9), n, 12) !== escapeStep(c, n, 12)) broken++;
      }
    }
    assert.ok(broken > 5, `power ${n}: turning about the x axis changes the answer at ${broken} sample points`);
  }
});

// ---------- the distance estimate and the march

test('the estimate is zero inside, positive outside, and never more than the known distance to the solid', () => {
  for (let n = MIN_POWER; n <= MAX_POWER; n++) {
    for (const N of [MIN_ITERATIONS, 3, 8, MAX_ITERATIONS]) {
      for (const u of directions(30)) {
        for (const r of [0.3, 0.6, 0.9, 1.1, 1.4, 2.2, 5]) {
          const c = scale(u, r);
          const { distance, inside } = distanceEstimate(c, n, N);
          assert.ok(Number.isFinite(distance), `n=${n} N=${N} r=${r}`);
          assert.equal(inside, escapeStep(c, n, N) === 0, 'inside means not past 2 within N steps');
          if (inside) assert.equal(distance, 0);
          else {
            assert.ok(distance > 0);
            // The ball of radius ¼ is inside the solid, so the true distance is at most r − ¼.
            assert.ok(distance <= r - 0.25, `n=${n} N=${N} r=${r}: ${distance}`);
          }
        }
      }
    }
  }
  // Beside the Mandelbrot set's real line (power 2, z axis): the solid reaches ¼ and −2.
  for (const t of [0.3, 0.4, 0.7, 1.5]) assert.ok(estimateAt(0, 0, t, 2, MAX_ITERATIONS) <= t - 0.25);
  for (const t of [-2.1, -2.5, -4]) assert.ok(estimateAt(0, 0, t, 2, MAX_ITERATIONS) <= -2 - t);
});

test('along sample rays a step of the march never passes the first inside point', () => {
  let rays = 0;
  let arrived = 0;
  for (const n of [2, 3, 5, 8, 12]) {
    for (const N of [2, 3, 8, 16]) {
      for (const u of directions(24)) {
        const start = boundRadius(n) + 0.25;
        const at = (t) => scale(u, start - t);
        // the first point of the ray that is inside, found by walking in steps of 0.0005
        let firstInside = start;
        for (let t = 0; t <= start; t += 5e-4) {
          if (escapeStep(at(t), n, N) === 0) { firstInside = t; break; }
        }
        for (let t = 0; t < firstInside - 1e-6; t += 0.01) {
          const step = STEP * distanceEstimate(at(t), n, N).distance;
          assert.ok(step > 0 && step <= firstInside - t + 1e-3, `n=${n} N=${N} t=${t}: step ${step} with ${firstInside - t} to go`);
        }
        // and the march itself stops at or before it, having found the estimate small
        const hit = march(...at(0), ...scale(u, -1), 0, start, n, N, 400, 0, 1e-4);
        assert.ok(marched().t <= firstInside + 1e-3, `n=${n} N=${N}: stopped at ${marched().t}, inside from ${firstInside}`);
        rays++;
        if (hit) {
          arrived++;
          assert.ok(marched().estimate < 1e-4 && marched().steps < 400);
        } else assert.equal(marched().steps, 400, 'a ray aimed at the centre only fails by running out of steps');
      }
    }
  }
  // Rays that creep along a thin spike can use up all their steps. Most arrive.
  assert.ok(arrived >= 0.9 * rays, `${arrived} of ${rays} rays arrived within 400 steps`);
});

test('a ray that misses the solid is reported as a miss, and one with too few steps is not called a hit from afar', () => {
  // far to the side of the shape, travelling parallel to the x axis
  assert.equal(march(-3, 0, 2.5, 1, 0, 0, 0, 6, 8, 8, 200, 0, 1e-4), false);
  // one step is not enough to reach the surface from far away
  assert.equal(march(3, 0, 0, -1, 0, 0, 0, 3, 8, 8, 1, 0, 1e-4), false);
  assert.equal(marched().steps, 1);
});

// ---------- the picture

const palette = PALETTES[0];
const sceneWith = (extra = {}) => makeScene({
  basis: orbitBasis(DEFAULT_CAMERA), zoom: 1, power: 8, iterations: 8, light: 40, shade: 0.6, quality: 'reduced', size: 64, palette, ...extra,
});

test('the ray through the middle of the picture meets the solid and the corner ray shows the background', () => {
  const scene = sceneWith();
  const out = [0, 0, 0];
  assert.equal(shadeRay(scene, 0, 0, out), true);
  assert.ok(out.every((c) => c >= 0 && c <= 1));
  assert.ok(Math.hypot(out[0] - scene.bg[0], out[1] - scene.bg[1], out[2] - scene.bg[2]) > 0.1, 'the surface stands out from the background');
  assert.equal(shadeRay(scene, 0.99, 0.99, out), false);
  assert.deepEqual(out, scene.bg);
  // the light direction is a unit vector, 35° above the line of sight
  assert.ok(Math.abs(length(scene.light) - 1) < 1e-12);
  assert.ok(Math.abs(dot(scene.light, scene.up) - Math.sin((35 * Math.PI) / 180)) < 1e-12);
  assert.ok(dot(scene.light, scene.right) > 0, 'a light angle of +40° comes from the right');
});

test('lighting does what the controls say', () => {
  const out = [0, 0, 0];
  const brightness = (extra) => {
    let sum = 0;
    for (let i = -6; i <= 6; i++) {
      for (let j = -6; j <= 6; j++) {
        if (shadeRay(sceneWith(extra), i / 10, j / 10, out)) sum += out[0] + out[1] + out[2];
      }
    }
    return sum;
  };
  assert.ok(brightness({ light: 0 }) > brightness({ light: 180 }) * 1.5, 'front light is brighter than back light');
  assert.ok(brightness({ shade: 0 }) > brightness({ shade: 1 }), 'crevice shading only darkens');
});

test('every setting at its extreme still gives colours between 0 and 1', () => {
  const out = [0, 0, 0];
  for (const power of [MIN_POWER, 8, MAX_POWER]) {
    for (const iterations of [MIN_ITERATIONS, MAX_ITERATIONS]) {
      for (const camera of [DEFAULT_CAMERA, { yaw: 3.142, pitch: PITCH_LIMIT, zoom: CAMERA_LIMITS.maxZoom }, { yaw: -3.142, pitch: -PITCH_LIMIT, zoom: CAMERA_LIMITS.minZoom }]) {
        for (const quality of ['reduced', 'full']) {
          const scene = sceneWith({ basis: orbitBasis(camera), zoom: camera.zoom, power, iterations, quality, light: -180, shade: 1, size: 16 });
          for (let i = 0; i < 16; i++) {
            for (let j = 0; j < 16; j++) {
              shadeRay(scene, ((i + 0.5) / 16) * 2 - 1, 1 - ((j + 0.5) / 16) * 2, out);
              assert.ok(out.every((c) => Number.isFinite(c) && c >= 0 && c <= 1), `power ${power}, ${iterations} iterations: ${out}`);
            }
          }
        }
      }
    }
  }
});

test('reduced quality takes fewer steps and draws fewer pixels than full', () => {
  assert.ok(QUALITY.reduced.steps < QUALITY.full.steps);
  assert.ok(QUALITY.reduced.glSize < QUALITY.full.glSize && QUALITY.reduced.cpuSize < QUALITY.full.cpuSize);
  assert.ok(QUALITY.reduced.detail > QUALITY.full.detail);
  assert.ok(QUALITY.reduced.cpuSize % 8 === 0 && QUALITY.full.cpuSize % 8 === 0, 'the CPU passes work in blocks of 8');
  assert.ok(sceneWith({ quality: 'reduced' }).pixel > sceneWith({ quality: 'full' }).pixel);
  // the default control value is fixed; which quality it means is decided when the page is open
  const quality = mandelbulbLab.params.find((p) => p.id === 'quality');
  assert.equal(quality.value, 'auto');
  assert.deepEqual(quality.options.map((o) => o.value), ['auto', 'reduced', 'full']);
  assert.equal(normalizeParams(mandelbulbLab.params).quality, 'auto');
});

test('the shader is given the same constants as the JavaScript', () => {
  const constant = (name, value) => {
    const text = Number.isInteger(value) && Math.abs(value) < 1e6 ? value.toFixed(1) : value.toExponential();
    assert.ok(FRAGMENT.includes(`const float ${name} = ${text};`), `${name} = ${text}`);
  };
  constant('BAILOUT', BAILOUT);
  constant('FAR', FAR);
  constant('DR_MAX', DR_MAX);
  constant('TINY', TINY);
  constant('STEP', STEP);
  constant('NEAR_MISS', NEAR_MISS);
  constant('AMBIENT', AMBIENT);
  constant('TRAP_LOW', TRAP_LOW);
  constant('TRAP_HIGH', TRAP_HIGH);
  assert.ok(FRAGMENT.includes(`i <= ${MAX_ITERATIONS}; i++`));
  assert.ok(FRAGMENT.includes(`i < ${QUALITY.full.steps}; i++`));
  assert.ok(FRAGMENT.includes('0.5 * r * log(r / BAILOUT) / dr'));
  assert.ok(FRAGMENT.includes('acos(clamp(v.z / r, -1.0, 1.0))'), 'θ from the z axis, guarded against rounding');
  // 32-bit arithmetic: the largest power and the largest stretching stay below 3.4e38
  assert.ok(FAR ** MAX_POWER < 1e30 && MAX_POWER * FAR ** (MAX_POWER - 1) * DR_MAX < 3e38);
});

// ---------- the camera

test('the camera round-trips exactly and stays in range', () => {
  for (const camera of [DEFAULT_CAMERA, { yaw: -3.142, pitch: 1.571, zoom: 40 }, { yaw: 1.234, pitch: -0.777, zoom: 0.5 }]) {
    assert.deepEqual(cleanOrbit(JSON.parse(JSON.stringify(camera)), DEFAULT_CAMERA, CAMERA_LIMITS), camera);
  }
  assert.deepEqual(cleanOrbit(null, DEFAULT_CAMERA, CAMERA_LIMITS), DEFAULT_CAMERA);
  assert.deepEqual(cleanOrbit({ yaw: 'x', pitch: NaN, zoom: Infinity }, DEFAULT_CAMERA, CAMERA_LIMITS), DEFAULT_CAMERA);
  assert.deepEqual(cleanOrbit({ yaw: 99, pitch: -99, zoom: 1e9 }, DEFAULT_CAMERA, CAMERA_LIMITS), { yaw: 3.142, pitch: -1.571, zoom: 40 });
  // turning wraps, tilting stops straight overhead, zooming in and out again returns exactly
  let camera = { ...DEFAULT_CAMERA };
  for (let i = 0; i < 50; i++) camera = movedOrbit(camera, { yaw: 0.15 }, DEFAULT_CAMERA, CAMERA_LIMITS);
  assert.ok(camera.yaw >= -3.142 && camera.yaw <= 3.142);
  for (let i = 0; i < 20; i++) camera = movedOrbit(camera, { pitch: 0.15 }, DEFAULT_CAMERA, CAMERA_LIMITS);
  assert.equal(camera.pitch, PITCH_LIMIT);
  const zoomed = movedOrbit(movedOrbit(DEFAULT_CAMERA, { zoom: 1.25 }, DEFAULT_CAMERA, CAMERA_LIMITS), { zoom: 0.8 }, DEFAULT_CAMERA, CAMERA_LIMITS);
  assert.deepEqual(zoomed, DEFAULT_CAMERA);
});

test('the camera’s three directions are at right angles, and from overhead it looks down the z axis', () => {
  for (const camera of [DEFAULT_CAMERA, { yaw: -2, pitch: -1.1 }, { yaw: 0.6, pitch: PITCH_LIMIT }]) {
    const { eye, right, up } = orbitBasis(camera);
    for (const v of [eye, right, up]) assert.ok(Math.abs(length(v) - 1) < 1e-12);
    assert.ok(Math.abs(dot(eye, right)) < 1e-12 && Math.abs(dot(eye, up)) < 1e-12 && Math.abs(dot(right, up)) < 1e-12);
    // right × up = eye: a right-handed picture, not a mirror image
    const cross = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
    assert.ok(near(cross, eye, 1e-12));
  }
  assert.ok(near(orbitBasis({ yaw: 0.6, pitch: PITCH_LIMIT }).eye, [0, 0, 1], 1e-3));
});

test('a point of space is placed where its ray goes, and hidden points are told from visible ones', () => {
  const scene = sceneWith();
  assert.ok(near(toScreen(scene, [0, 0, 0]), [0, 0]));
  // a point on the eye's side of the surface, put back through shadeRay's own ray
  const at = toScreen(scene, scale(scene.right, 0.5));
  assert.ok(at[0] > 0 && Math.abs(at[1]) < 1e-12);
  assert.equal(toScreen(scene, scale(scene.eye, scene.dist + 1)), null, 'behind the eye');
  const front = probeTowards(scene.eye);
  const back = probeTowards(scale(scene.eye, -1));
  assert.equal(seenFromEye(scene, front), true);
  assert.equal(seenFromEye(scene, back), false);
});

/** The point where a ray from outside, aimed at the centre along −direction, meets the surface. */
function probeTowards(direction) {
  const start = boundRadius(8) + 0.25;
  march(...scale(direction, start), ...scale(direction, -1), 0, start, 8, 8, 400, 0, 1e-4);
  return scale(direction, start - marched().t);
}

// ---------- the scan, the simulation and the music

test('the scanning rays go once round the z axis each lap, and their results repeat with the sectors', () => {
  for (const n of [2, 3, 5, 8]) {
    const perLap = PER_SECTOR * (n - 1);
    const first = probe(0, n, 8);
    assert.equal(first.perLap, perLap);
    assert.equal(first.latitude, LAP_LATITUDES[0]);
    assert.equal(first.longitude, 0);
    assert.equal(probe(perLap, n, 8).lap, 1);
    assert.equal(probe(perLap, n, 8).latitude, LAP_LATITUDES[1]);
    for (let k = 0; k < perLap; k++) {
      const ray = probe(k, n, 8);
      assert.ok(ray.radius > 0.25 && ray.radius <= boundRadius(n) + 1e-9, `n=${n} ray ${k}: ${ray.radius}`);
      assert.ok(Math.abs(length(ray.point) - ray.radius) < 1e-12);
      assert.equal(ray.sector, Math.floor(k / PER_SECTOR));
      // the same ray one sector on meets the surface at the same distance
      if (k + PER_SECTOR < perLap) assert.ok(Math.abs(probe(k + PER_SECTOR, n, 8).radius - ray.radius) < 1e-6);
    }
  }
  // on the equator of the power-2 shape the first ray runs along the x axis
  assert.ok(near(probe(0, 2, 8).point, [probe(0, 2, 8).radius, 0, 0], 1e-12));
});

test('the simulation sends a ray every quarter second and can be rewound and restored', () => {
  const sim = createMandelbulb({ power: 8, iterations: 8 });
  assert.equal(sim.probe().k, 0);
  const events = [];
  for (let i = 0; i < 120; i++) {
    const happened = sim.step(DT);
    if (happened) events.push(...happened);
  }
  assert.equal(events.length, 120 / PROBE_EVERY);
  assert.deepEqual(events.map((e) => e.k), [1, 2, 3, 4]);
  assert.ok(Math.abs(sim.time - 1) < 1e-9);
  assert.equal(sim.lapSoFar().length, 5);
  assert.deepEqual(sim.probe(), probe(4, 8, 8));
  // changing the power changes the ray's answer at once
  sim.setParams({ power: 3 });
  assert.deepEqual(sim.probe(), probe(4, 3, 8));
  sim.setParams({ power: 99, iterations: -4 });
  assert.equal(sim.power, MAX_POWER);
  assert.equal(sim.iterations, MIN_ITERATIONS);
  const copy = createMandelbulb({ power: MAX_POWER, iterations: MIN_ITERATIONS });
  assert.equal(copy.restore(JSON.parse(JSON.stringify(sim.snapshot()))), true);
  assert.deepEqual(copy.probe(), sim.probe());
  for (const bad of [null, 7, 'x', [], {}, { t: -1, n: 3 }, { t: 1, n: 2.5 }, { t: 1, n: -3 }, { t: NaN, n: 1 }]) assert.equal(copy.restore(bad), false);
  sim.reset();
  assert.equal(sim.time, 0);
  assert.equal(sim.probe().k, 0);
});

test('the music plays the scan: one note a ray, a beat for each sector, the same tune in every sector', () => {
  const params = normalizeParams(mandelbulbLab.params);
  const sim = createMandelbulb(params);
  const perRay = [];
  for (let i = 0; i < PROBE_EVERY * PER_SECTOR * 3; i++) {
    const notes = mandelbulbMusic.notes(sim.step(DT), sim, params);
    if (notes) perRay.push(notes);
  }
  assert.equal(perRay.length, PER_SECTOR * 3);
  // rays 8 and 16 start sectors 2 and 3, so they carry the extra low beat
  assert.equal(perRay[PER_SECTOR - 1].length, 2);
  assert.equal(perRay[2 * PER_SECTOR - 1].length, 2);
  assert.equal(perRay[0].length, 1);
  const tune = (from) => perRay.slice(from, from + PER_SECTOR).map((notes) => notes[0].degree);
  assert.deepEqual(tune(PER_SECTOR - 1), tune(2 * PER_SECTOR - 1), 'the pitches of one sector are those of the next');
  assert.ok(new Set(perRay.map((notes) => notes[0].degree)).size >= 2, 'the surface is not at one distance, so the tune moves');
  for (const notes of perRay) for (const note of notes) assert.ok(note.gain > 0 && note.gain <= 1 && note.timbre >= 0 && note.timbre <= 1 && Math.abs(note.pan) <= 1);
  assert.equal(mandelbulbMusic.notes(null, sim, params), null);
  const events = collectNotes({ sim: createMandelbulb(params), music: mandelbulbMusic, params, steps: 1800 });
  assert.ok(events.length >= 40, `${events.length} notes in 15 seconds`);
});

test('the lab describes itself and its readouts never show NaN', () => {
  for (const preset of mandelbulbLab.presets) {
    const params = normalizeParams(mandelbulbLab.params, preset.params);
    const sim = mandelbulbLab.createSim({ seed: '1', params });
    for (let i = 0; i < 200; i++) sim.step(DT);
    const values = mandelbulbLab.readout(sim, params);
    assert.ok(!/NaN|Infinity|undefined/.test(Object.values(values).join(' ')), JSON.stringify(values));
    assert.match(values.sector, new RegExp(`^\\d+ of ${params.power - 1}$`));
    if (preset.camera) assert.deepEqual(cleanOrbit(preset.camera, DEFAULT_CAMERA, CAMERA_LIMITS), preset.camera, `${preset.label}: the preset view is stored exactly`);
  }
  for (const spec of mandelbulbLab.params) {
    for (const value of spec.type === 'select' ? spec.options.map((o) => o.value) : [spec.min, spec.max]) {
      const params = normalizeParams(mandelbulbLab.params, { [spec.id]: value });
      assert.ok(spec.hint(params).length > 10 && !/NaN|undefined/.test(spec.hint(params)));
    }
  }
  assert.match(mandelbulbLab.params[0].hint({ power: 8 }), /θ measured from the z axis.*7 times/);
  assert.match(mandelbulbLab.params[0].hint({ power: 2 }), /repeats once/);
  assert.match(mandelbulbLab.viewHint, /White–Nylander/);
  assert.match(mandelbulbLab.viewHint, /estimate/);
  assert.match(mandelbulbLab.viewHint, /reduced quality/);
});
