import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hopfMap, along, project, basePoint, lift, fibreCircle, circlePoint, visibleArc, fade, torus, sampleLoop,
  gaussLinking, crossingCount, crossingsOfFlat, linkingOfFibres, defaultPair, createHopf,
  POLE_EPS, FADE_START, FADE_END, MIN_FIBRES, MAX_FIBRES, MAX_LATITUDE, PERIOD, LINK_POINTS_MAX,
} from '../site/js/labs/hopf/model.js';
import { hopfLab, hopfMusic, linkingText, longitudeTone, DEFAULT_CAMERA, CAMERA_LIMITS } from '../site/js/labs/hopf/lab.js';
import { cleanOrbit, orbitBasis } from '../site/js/labs/mandelbulb/orbit-camera.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';

const DT = 1 / 120;
const near = (p, q, tolerance = 1e-9) => p.length === q.length && p.every((v, i) => Math.abs(v - q[i]) <= tolerance);
const length = (v) => Math.hypot(...v);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const turns = (count) => Array.from({ length: count }, (_, i) => (2 * Math.PI * i) / count);
/** Back from space to the 3-sphere: the inverse of the projection. */
const unproject = (p) => {
  const s = dot(p, p);
  return [(2 * p[0]) / (s + 1), (2 * p[1]) / (s + 1), (2 * p[2]) / (s + 1), (s - 1) / (s + 1)];
};
/** The centre of the circle through three points of space. */
function circumcentre(a, b, c) {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const n = cross(ab, ac);
  const k = 1 / (2 * dot(n, n));
  const to = cross(n, ab).map((x, i) => (x * dot(ac, ac) + cross(ac, n)[i] * dot(ab, ab)) * k);
  return a.map((x, i) => x + to[i]);
}
/** Base points used as samples: [latitude in degrees, longitude in radians]. */
const SAMPLES = [[0, 0], [0, 2], [60, 1], [-60, 0.3], [40, 4], [80, 5.5], [-80, 3], [-25, 2.2], [89, 1], [-89, 6]];

// ---------- the map and the fibres

test('the Hopf map: the values worked out by hand in the explorer', () => {
  assert.deepEqual(hopfMap([1, 0, 0, 0]), [0, 0, 1]);
  assert.deepEqual(hopfMap([0, 0, 1, 0]), [0, 0, -1]);
  // z1 = 0.6, z2 = 0.48 + 0.64i: z1·conj(z2) = 0.288 − 0.384i and |z1|² − |z2|² = 0.36 − 0.64
  assert.ok(near(hopfMap([0.6, 0, 0.48, 0.64]), [0.576, -0.768, -0.28], 1e-12));
  // a quarter turn along the fibre multiplies both numbers by i
  assert.ok(near(along([0.6, 0, 0.48, 0.64], Math.PI / 2), [0, 0.6, -0.64, 0.48], 1e-12));
  assert.ok(near(project([0.6, 0, 0.48, 0.64]), [0.6 / 0.36, 0, 0.48 / 0.36], 1e-12));
});

test('the point chosen above each base point lies on the 3-sphere and maps back to it', () => {
  for (const [latitude, longitude] of [...SAMPLES, [90, 0], [-90, 0], [-90, 2]]) {
    const base = basePoint(latitude, longitude);
    assert.ok(Math.abs(length(base) - 1) < 1e-12);
    const p = lift(base);
    assert.ok(Math.abs(length(p) - 1) < 1e-12, `latitude ${latitude}`);
    assert.ok(near(hopfMap(p), base, 1e-9), `latitude ${latitude}: ${hopfMap(p)} vs ${base}`);
  }
  assert.ok(near(lift([0, 0, 1]), [1, 0, 0, 0], 0));
  assert.ok(near(lift([0, 0, -1]), [0, 0, 1, 0], 0));
});

test('sample fibres: every point of a fibre is on the 3-sphere and has the same base point', () => {
  for (const [latitude, longitude] of SAMPLES) {
    const base = basePoint(latitude, longitude);
    const p = lift(base);
    for (const t of turns(24)) {
      const q = along(p, t);
      assert.ok(Math.abs(length(q) - 1) < 1e-12);
      assert.ok(near(hopfMap(q), base, 1e-9));
    }
    // and a point of a different fibre does not
    assert.ok(!near(hopfMap(lift(basePoint(latitude, longitude + 0.5))), base, 1e-3));
  }
});

test('sample fibres project to true circles: one plane, one distance from a fitted centre', () => {
  for (const [latitude, longitude] of SAMPLES) {
    const p = lift(basePoint(latitude, longitude));
    const points = turns(24).map((t) => project(along(p, t)));
    assert.ok(points.every((q) => q && q.every(Number.isFinite)));
    // fit a circle through three of the points, then test the other twenty-one against it
    const centre = circumcentre(points[0], points[8], points[16]);
    const radius = length(sub(points[0], centre));
    const normal = cross(sub(points[8], points[0]), sub(points[16], points[0]));
    const flat = length(normal);
    for (const q of points) {
      assert.ok(Math.abs(length(sub(q, centre)) - radius) < 1e-7 * radius, `latitude ${latitude}: off the circle`);
      assert.ok(Math.abs(dot(sub(q, points[0]), normal)) / flat < 1e-7 * radius, `latitude ${latitude}: off the plane`);
    }
    // the circle the lab draws is that circle: same centre, same radius 1/|z1|, same plane, same direction
    const circle = fibreCircle(p);
    assert.equal(circle.line, false);
    assert.ok(near(circle.centre, centre, 1e-7 * radius));
    assert.ok(Math.abs(circle.radius - radius) < 1e-7 * radius);
    assert.ok(Math.abs(circle.radius - 1 / Math.hypot(p[0], p[1])) < 1e-9 * radius);
    assert.ok(Math.abs(length(circle.u) - 1) < 1e-9 && Math.abs(length(circle.v) - 1) < 1e-9 && Math.abs(dot(circle.u, circle.v)) < 1e-9);
    assert.ok(Math.abs(Math.abs(dot(cross(circle.u, circle.v), normal)) / flat - 1) < 1e-7, 'same plane');
    assert.ok(dot(cross(circle.u, circle.v), cross(sub(points[0], centre), sub(points[1], centre))) > 0, 'ψ goes the same way round as t');
    // and every point the lab draws belongs to the fibre: send it back to the 3-sphere and map it down
    for (const psi of turns(17)) {
      const q = unproject(circlePoint(circle, psi));
      assert.ok(near(hopfMap(q), basePoint(latitude, longitude), 1e-7));
    }
  }
});

test('fibres of one latitude lie on the torus of the explorer, each going once round the hole', () => {
  assert.ok(Math.abs(torus(0).centreLine - Math.SQRT2) < 1e-12 && Math.abs(torus(0).tube - 1) < 1e-12);
  assert.ok(Math.abs(torus(80).tube - Math.tan((10 * Math.PI) / 360)) < 1e-12, 'tube radius is tan of half the angle from the north pole');
  assert.equal(torus(-90), null);
  for (const latitude of [-80, -60, 0, 30, 80]) {
    const { centreLine, tube } = torus(latitude);
    for (const longitude of [0, 1, 4]) {
      const circle = fibreCircle(lift(basePoint(latitude, longitude)));
      assert.ok(Math.abs(circle.radius - centreLine) < 1e-9 * centreLine);
      let winding = 0;
      let last = null;
      for (const psi of turns(64)) {
        const [x, y, z] = circlePoint(circle, psi);
        assert.ok(Math.abs((Math.hypot(x, y) - centreLine) ** 2 + z * z - tube * tube) < 1e-7 * centreLine ** 2);
        const angle = Math.atan2(y, x);
        if (last !== null) winding += ((angle - last + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        last = angle;
      }
      assert.ok(Math.abs(Math.abs(winding) - 2 * Math.PI * (63 / 64)) < 0.5, `latitude ${latitude}: winds ${winding}`);
    }
  }
});

// ---------- the two special fibres and the projection limits

test('the fibre over the north pole is the unit circle in the xy-plane', () => {
  const p = lift(basePoint(90, 0));
  for (const t of turns(24)) assert.ok(near(project(along(p, t)), [Math.cos(t), Math.sin(t), 0], 1e-12));
  const circle = fibreCircle(p);
  assert.equal(circle.line, false);
  assert.ok(near(circle.centre, [0, 0, 0], 1e-12));
  assert.ok(Math.abs(circle.radius - 1) < 1e-12);
  for (const psi of turns(12)) assert.ok(near(circlePoint(circle, psi), [Math.cos(psi), Math.sin(psi), 0], 1e-9));
});

test('the fibre through the projection point is flagged as a line, and its bad point gives null, not Infinity', () => {
  const p = lift(basePoint(-90, 0));
  const fibre = fibreCircle(p);
  assert.equal(fibre.line, true);
  assert.deepEqual(fibre.direction, [0, 0, 1]);
  assert.deepEqual(fibre.point, [0, 0, 0]);
  // (0, e^{it}) is at the projection pole when t = π/2
  assert.ok(near(along(p, Math.PI / 2), [0, 0, 0, 1], 1e-12));
  assert.equal(project(along(p, Math.PI / 2)), null);
  assert.equal(project([0, 0, 0, 1]), null);
  assert.equal(project([0, 0, 0, 1 - POLE_EPS / 2]), null);
  // elsewhere it is on the z axis, at cos t / (1 − sin t)
  for (const t of [0, 1, 2, 3, 4, 5, 6]) {
    const q = project(along(p, t));
    assert.ok(near(q, [0, 0, Math.cos(t) / (1 - Math.sin(t))], 1e-9), `t = ${t}: ${q}`);
  }
  // any other point of that fibre gives the same answer
  assert.equal(fibreCircle(along(p, 1.234)).line, true);
  assert.equal(linkingOfFibres(p, lift(basePoint(0, 0))), null, 'the line has no linking integral');
});

test('fibres close to the line are huge but finite, and only the part inside the scene is kept', () => {
  for (const latitude of [-80, -85, -89, -89.9, -89.999]) {
    const circle = fibreCircle(lift(basePoint(latitude, 1)));
    assert.equal(circle.line, false);
    assert.ok(Number.isFinite(circle.radius) && circle.centre.every(Number.isFinite));
    const arc = visibleArc(circle, FADE_END);
    assert.ok(arc && !arc.whole && arc.from > 0 && arc.to < 2 * Math.PI && arc.from < Math.PI && arc.to > Math.PI);
    // the ends of the arc are exactly on the edge of the scene, the middle is the closest point
    const tolerance = 1e-6 * circle.radius;
    assert.ok(Math.abs(length(circlePoint(circle, arc.from)) - FADE_END) < tolerance, `latitude ${latitude}`);
    assert.ok(Math.abs(length(circlePoint(circle, arc.to)) - FADE_END) < tolerance);
    assert.ok(length(circlePoint(circle, Math.PI)) < 1 + tolerance);
    for (let i = 0; i <= 40; i++) {
      const q = circlePoint(circle, arc.from + ((arc.to - arc.from) * i) / 40);
      assert.ok(q.every(Number.isFinite) && length(q) <= FADE_END + tolerance);
    }
    assert.ok(length(circlePoint(circle, arc.from / 2)) > FADE_END, 'outside the arc is outside the scene');
  }
  // closer than that and the circle is too big for the arithmetic: it is treated as the line
  assert.equal(fibreCircle(lift(basePoint(-89.99999, 1))).line, true);
  assert.ok(Math.abs(fibreCircle(lift(basePoint(-80, 0))).radius - 1 / Math.sin((5 * Math.PI) / 180)) < 1e-9, 'radius 11.47 at the end of the slider');
  // small circles are kept whole, and a circle wholly outside is dropped
  assert.deepEqual(visibleArc(fibreCircle(lift(basePoint(90, 0))), FADE_END), { from: 0, to: 2 * Math.PI, whole: true });
  assert.equal(visibleArc({ centre: [20, 0, 0], radius: 1, u: [1, 0, 0], v: [0, 1, 0] }, FADE_END), null);
  assert.equal(visibleArc({ centre: [0, 0, 0], radius: 9, u: [1, 0, 0], v: [0, 1, 0] }, FADE_END), null);
});

test('the fade is 1 near the centre, 0 at the edge and beyond, and never NaN', () => {
  assert.equal(fade(0), 1);
  assert.equal(fade(FADE_START), 1);
  assert.equal(fade(FADE_END), 0);
  assert.equal(fade(1e9), 0);
  assert.equal(fade(Infinity), 0);
  assert.equal(fade(NaN), 0);
  let last = 1;
  for (let d = FADE_START; d <= FADE_END; d += 0.05) {
    assert.ok(fade(d) <= last + 1e-12 && fade(d) >= 0);
    last = fade(d);
  }
});

// ---------- linking

const loopOf = (latitude, longitude, count = 256) => {
  const p = lift(basePoint(latitude, longitude));
  return sampleLoop((t) => project(along(p, t)), count);
};

test('the Gauss integral: 0 for circles apart, ±1 for a simple link, and the sign follows the direction', () => {
  const ring = (centre, a, b, count = 200) => sampleLoop((t) => centre.map((c, i) => c + Math.cos(t) * a[i] + Math.sin(t) * b[i]), count);
  const flatRing = ring([0, 0, 0], [1, 0, 0], [0, 1, 0]);
  // side by side in one plane: not linked
  assert.ok(Math.abs(gaussLinking(flatRing, ring([3, 0, 0], [1, 0, 0], [0, 1, 0]))) < 1e-9);
  // one above the other: not linked
  assert.ok(Math.abs(gaussLinking(flatRing, ring([0, 0, 2], [1, 0, 0], [0, 1, 0]))) < 1e-9);
  // a ring through the first, standing in the xz-plane: linked once
  const through = ring([1, 0, 0], [1, 0, 0], [0, 0, 1]);
  const linked = gaussLinking(flatRing, through);
  assert.ok(Math.abs(Math.abs(linked) - 1) < 2e-3, String(linked));
  // run one ring the other way and the sign flips; swap the two and it stays
  assert.ok(Math.abs(gaussLinking(flatRing, [...through].reverse()) + linked) < 1e-9);
  assert.ok(Math.abs(gaussLinking(through, flatRing) - linked) < 1e-9);
  // a ring passing twice through the first is linked twice
  const twice = sampleLoop((t) => [Math.cos(t) * (1 + 0.4 * Math.cos(2 * t)), Math.sin(t) * (1 + 0.4 * Math.cos(2 * t)), 0.4 * Math.sin(2 * t)], 600);
  assert.ok(Math.abs(Math.abs(gaussLinking(flatRing, twice)) - 2) < 5e-3, String(gaussLinking(flatRing, twice)));
});

test('sample pairs of fibres are each linked exactly once, all with the same sign', () => {
  const pairs = [
    [[0, 0], [0, 2]], [[60, 1], [0, 0]], [[-60, 0.3], [40, 4]], [[80, 0], [-80, 3]], [[90, 0], [0, 1]],
    [[30, 0], [30, (2 * Math.PI) / 96]], [[-80, 0], [-80, Math.PI]], [[-25, 2.2], [89, 1]], [[0, 0], [0, Math.PI]],
  ];
  for (const [a, b] of pairs) {
    const result = linkingOfFibres(lift(basePoint(...a)), lift(basePoint(...b)));
    assert.equal(result.method, 'integral');
    assert.ok(Math.abs(result.value - 1) < 5e-3, `${JSON.stringify([a, b])}: ${result.value} with ${result.points} points`);
    assert.equal(result.rounded, 1);
    assert.equal(linkingText(result), '+1');
    // the same number counted from crossings, from three directions
    for (const camera of [DEFAULT_CAMERA, { yaw: 2, pitch: -0.7 }, { yaw: -1.1, pitch: 1.2 }]) {
      const { crossings, total } = crossingCount(loopOf(...a), loopOf(...b), orbitBasis(camera));
      assert.equal(total, 2, `${JSON.stringify([a, b])} from ${JSON.stringify(camera)}: ${crossings} crossings`);
      assert.ok(crossings >= 2 && crossings % 2 === 0);
    }
  }
  // a fibre run backwards is linked −1 with the others
  const backwards = [...loopOf(0, 0)].reverse();
  assert.ok(Math.abs(gaussLinking(backwards, loopOf(0, 2)) + 1) < 5e-3);
  assert.equal(crossingCount(backwards, loopOf(0, 2), orbitBasis(DEFAULT_CAMERA)).total, -2);
});

test('fibres too close for the integral fall back to counting crossings, and still give 1', () => {
  // 96 fibres at latitude −80°: neighbours are about a third of a degree apart on the 3-sphere
  const result = linkingOfFibres(lift(basePoint(-80, 0)), lift(basePoint(-80, (2 * Math.PI) / 96)));
  assert.equal(result.method, 'crossings');
  assert.equal(result.value, null);
  assert.equal(result.rounded, 1);
  assert.equal(linkingText(result), '+1');
  assert.ok(result.points <= LINK_POINTS_MAX);
  assert.equal(linkingText(null), '–');
  assert.equal(linkingText({ method: 'integral', value: 0.93, rounded: 1, points: 192 }), '≈ 0.93');
  assert.equal(linkingText({ method: 'integral', value: -1.001, rounded: -1, points: 192 }), '−1');
  assert.equal(linkingText({ method: 'crossings', value: null, rounded: 0.5, points: 720 }), '–');
});

test('crossings are scored by handedness: two cancel for loops that only overlap, two add for a link', () => {
  const b = [[0, -1, 0], [0, 1, 0], [9, 1, 0], [9, -1, 0]];
  // a flat loop held above another: it passes over twice, once each way
  assert.deepEqual(crossingsOfFlat([[-1, 0, 1], [1, 0, 1], [1, 5, 1], [-1, 5, 1]], b), { crossings: 2, total: 0 });
  // dip it under at the second crossing and the two are linked: both crossings have the same hand
  const hooked = [[-1, 0, 1], [1, 0, 1], [1, 0.5, -1], [1, 5, -1], [-1, 5, -1], [-1, 0.5, -1]];
  assert.deepEqual(crossingsOfFlat(hooked, b), { crossings: 2, total: 2 });
  assert.ok(Math.abs(gaussLinking(densify(hooked), densify(b)) - 1) < 0.02, 'the integral agrees');
  // the mirror image is linked the other way
  assert.deepEqual(crossingsOfFlat(hooked.map(([x, y, z]) => [x, y, -z]), b), { crossings: 2, total: -2 });
});

/** A polygon with 40 points on each side. */
function densify(polygon) {
  return polygon.flatMap((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    return Array.from({ length: 40 }, (_, k) => p.map((x, c) => x + ((q[c] - x) * k) / 40));
  });
}

// ---------- the simulation

test('the simulation spreads its fibres round one latitude and picks a default pair', () => {
  const sim = createHopf({ fibres: 24, latitude: 0 });
  assert.equal(sim.count, 24);
  assert.deepEqual(sim.pair, [0, 8]);
  const fibres = sim.fibres();
  assert.equal(fibres.length, 24);
  fibres.forEach((fibre, j) => {
    assert.ok(near(fibre.base, [Math.cos((Math.PI * j) / 12), Math.sin((Math.PI * j) / 12), 0], 1e-12));
    assert.ok(near(hopfMap(fibre.start), fibre.base, 1e-12));
    assert.ok(Math.abs(fibre.circle.radius - Math.SQRT2) < 1e-12);
  });
  assert.equal(sim.linking().rounded, 1);
  assert.deepEqual(defaultPair(2), [0, 1]);
  assert.deepEqual(defaultPair(3), [0, 1]);
  assert.deepEqual(defaultPair(96), [0, 32]);
  // out-of-range settings are clamped
  sim.setParams({ fibres: 1000, latitude: -200 });
  assert.equal(sim.count, MAX_FIBRES);
  assert.equal(sim.latitude, -MAX_LATITUDE);
  sim.setParams({ fibres: 0, latitude: 'x' });
  assert.equal(sim.count, MIN_FIBRES);
  assert.equal(sim.latitude, -MAX_LATITUDE);
  assert.deepEqual(sim.pair, [0, 1]);
});

test('picking a pair wraps round, keeps the two different and survives a save', () => {
  const sim = createHopf({ fibres: 12, latitude: 30 });
  sim.setPair(13, -1);
  assert.deepEqual(sim.pair, [1, 11]);
  sim.setPair(5, 5);
  assert.deepEqual(sim.pair, [5, 6]);
  for (let i = 0; i < 100; i++) sim.step(DT);
  const copy = createHopf({ fibres: 12, latitude: 30 });
  assert.equal(copy.restore(JSON.parse(JSON.stringify(sim.snapshot()))), true);
  assert.deepEqual(copy.pair, [5, 6]);
  assert.equal(copy.phase, sim.phase);
  // a pair that does not fit is replaced by the default, and junk is refused
  assert.equal(copy.restore({ t: 1, n: 120, pair: [5, 99] }), true);
  assert.deepEqual(copy.pair, defaultPair(12));
  assert.equal(copy.restore({ t: 1, n: 120, pair: [3, 3] }), true);
  assert.deepEqual(copy.pair, defaultPair(12));
  for (const bad of [null, 7, 'x', [], {}, { t: -1, n: 3 }, { t: 1, n: 2.5 }, { t: NaN, n: 1 }]) assert.equal(copy.restore(bad), false);
  sim.setParams({ fibres: 7 });
  assert.deepEqual(sim.pair, defaultPair(7), 'a new number of fibres starts from the default pair');
});

test('each bead stays on its own fibre and goes round once in the period', () => {
  const sim = createHopf({ fibres: 8, latitude: -40 });
  const fibres = sim.fibres();
  for (let i = 0; i < 300; i++) sim.step(DT);
  assert.ok(Math.abs(sim.phase - (2 * Math.PI * 300) / (PERIOD * 120)) < 1e-12);
  fibres.forEach((fibre, j) => {
    const bead = sim.bead(j);
    assert.ok(near(bead, project(along(fibre.start, sim.phase)), 1e-12));
    assert.ok(Math.abs(length(sub(bead, fibre.circle.centre)) - fibre.circle.radius) < 1e-9 * fibre.circle.radius);
    assert.ok(near(hopfMap(unproject(bead)), fibre.base, 1e-9));
  });
  for (let i = 300; i < PERIOD * 120; i++) sim.step(DT);
  fibres.forEach((fibre, j) => assert.ok(near(sim.bead(j), project(fibre.start), 1e-9), 'back at the start after one period'));
});

test('a crossing is reported exactly when a bead passes through the plane z = 0', () => {
  const sim = createHopf({ fibres: 24, latitude: 0 });
  // start between crossings, so that none falls on the first or last step of the count
  for (let i = 0; i < 7; i++) sim.step(DT);
  let heights = Array.from({ length: 24 }, (_, j) => sim.bead(j)[2]);
  let reported = 0;
  const perBead = new Array(24).fill(0);
  for (let i = 0; i < PERIOD * 120; i++) {
    const events = sim.step(DT) ?? [];
    const now = Array.from({ length: 24 }, (_, j) => sim.bead(j)[2]);
    // A bead that lands on the plane to within rounding may be counted this step or the next.
    for (let j = 0; j < 24; j++) {
      if (Math.abs(now[j]) < 1e-9 || Math.abs(heights[j]) < 1e-9) continue;
      assert.equal(events.some((e) => e.j === j), (now[j] > 0) !== (heights[j] > 0), `step ${i}, bead ${j}`);
    }
    for (const e of events) {
      assert.equal(e.type, 'cross');
      if (Math.abs(now[e.j]) > 1e-9) assert.equal(e.up, now[e.j] > 0);
      assert.ok(Math.abs(e.longitude - (2 * Math.PI * e.j) / 24) < 1e-12);
      perBead[e.j]++;
    }
    reported += events.length;
    heights = now;
  }
  assert.equal(reported, 48, 'each of the 24 beads goes up through the plane once and down once');
  assert.ok(perBead.every((n) => n === 2));
});

test('the music is one note for each crossing, pitched by longitude', () => {
  const params = normalizeParams(hopfLab.params);
  const sim = createHopf(params);
  const notes = hopfMusic.notes([
    { type: 'cross', j: 0, longitude: 0, up: true },
    { type: 'cross', j: 12, longitude: Math.PI, up: true },
    { type: 'cross', j: 12, longitude: Math.PI, up: false },
    { type: 'cross', j: 5, longitude: (2 * Math.PI * 5) / 24, up: false },
  ], sim, params);
  assert.equal(notes.length, 4);
  assert.equal(notes[0].degree, 5);
  assert.equal(notes[1].degree, 10, 'half way round the base circle, an octave up for rising');
  assert.equal(notes[2].degree, 5);
  assert.ok(notes[0].gain > notes[3].gain, 'fibre 1 is in the highlighted pair, so it is louder');
  assert.ok(notes[0].pan > 0 && notes[1].pan < 0);
  assert.equal(hopfMusic.notes(null, sim, params), null);
  // more fibres, brighter
  const dense = createHopf({ ...params, fibres: 96 });
  assert.ok(hopfMusic.notes([{ type: 'cross', j: 0, longitude: 0, up: true }], dense, params)[0].timbre > notes[0].timbre);
  const events = collectNotes({ sim: createHopf(params), music: hopfMusic, params, steps: 1800 });
  assert.ok(events.length >= 60, `${events.length} notes in 15 seconds`);
});

test('the lab’s readouts, hints and presets show numbers at every setting, never NaN', () => {
  assert.equal(longitudeTone(0), 0);
  assert.ok(Math.abs(longitudeTone(Math.PI) - 1) < 1e-12);
  assert.ok(Math.abs(longitudeTone(Math.PI / 2) - longitudeTone((3 * Math.PI) / 2)) < 1e-12);
  for (const preset of [{ label: 'defaults', params: {} }, ...hopfLab.presets]) {
    const params = normalizeParams(hopfLab.params, preset.params);
    const sim = hopfLab.createSim({ seed: '1', params });
    for (let i = 0; i < 200; i++) sim.step(DT);
    const values = hopfLab.readout(sim, params);
    assert.equal(values.link, '+1', preset.label);
    assert.ok(!/NaN|Infinity|undefined/.test(Object.values(values).join(' ')), JSON.stringify(values));
    if (preset.camera) assert.deepEqual(cleanOrbit(preset.camera, DEFAULT_CAMERA, CAMERA_LIMITS), preset.camera, `${preset.label}: the preset view is stored exactly`);
  }
  assert.deepEqual(hopfLab.readout(createHopf({ fibres: 24, latitude: 0 })), { link: '+1', radius: '1.414', tube: '1.000' });
  for (const fibres of [MIN_FIBRES, MAX_FIBRES]) {
    for (const latitude of [-MAX_LATITUDE, MAX_LATITUDE]) {
      const params = normalizeParams(hopfLab.params, { fibres, latitude });
      const sim = createHopf(params);
      for (const fibre of sim.fibres()) {
        assert.equal(fibre.circle.line, false);
        const arc = visibleArc(fibre.circle, FADE_END);
        assert.ok(arc, 'part of every fibre in range is inside the scene');
        for (let i = 0; i <= 30; i++) assert.ok(circlePoint(fibre.circle, arc.from + ((arc.to - arc.from) * i) / 30).every(Number.isFinite));
      }
      for (const spec of hopfLab.params) assert.ok(spec.hint(params).length > 10 && !/NaN|undefined|Infinity/.test(spec.hint(params)));
      // every pair of neighbours and the default pair
      sim.setPair(0, 1);
      assert.equal(linkingText(sim.linking()), '+1', `${fibres} fibres at ${latitude}°`);
    }
  }
  assert.match(hopfLab.viewHint, /cut off/);
  assert.match(hopfLab.params.find((p) => p.id === 'poles').hint(), /straight line/);
});
