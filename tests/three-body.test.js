import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createThreeBody, accelerations, energy, angularMomentum, centreOfMass, integrate, advance, startOf, eulerRatio,
  middleBody, scaledArea, H, ETA, EIGHT_PERIOD, SCENES, SCENE_MASSES, COLLISION_HOLD, ESCAPE_HOLD,
} from '../site/js/labs/three-body/model.js';
import { threeBodyLab, threeBodyMusic, formatSmall, cleanCamera, wordText } from '../site/js/labs/three-body/lab.js';
import { collectNotes } from '../site/js/core/music.js';
import { normalizeParams } from '../site/js/core/session.js';

const DT = 1 / 120;
const SECOND = 120; // frame steps
const run = (sim, steps) => { const all = []; for (let i = 0; i < steps; i++) all.push(...sim.step(DT)); return all; };
const far = (p, q) => Math.sqrt(Array.from(p).reduce((sum, v, i) => sum + (v - q[i]) ** 2, 0));
const side = (y, i, j) => Math.hypot(y[2 * i] - y[2 * j], y[2 * i + 1] - y[2 * j + 1]);
const sides = (y) => [side(y, 0, 1), side(y, 0, 2), side(y, 1, 2)];
const preset = (label) => {
  const found = threeBodyLab.presets.find((p) => p.label === label);
  assert.ok(found, `preset ${label}`);
  return normalizeParams(threeBodyLab.params, found.params);
};
/** Run until an event of one of these types, or give up. Returns [event, frame steps taken]. */
function until(sim, types, limit) {
  for (let i = 1; i <= limit; i++) {
    const hit = sim.step(DT).find((e) => types.includes(e.type));
    if (hit) return [hit, i];
  }
  return [null, limit];
}
/** True if the line-ups repeat with period three and use all three bodies. */
const cyclic = (word) => word.length >= 6 && new Set(word.slice(0, 3)).size === 3 && word.every((b, i) => b === word[i % 3]);

test('accelerations match a case worked by hand, and the pulls cancel overall', () => {
  // Masses 1, 2, 3 at (0, 0), (1, 0), (0, 2). On body 1: 2·(1, 0)/1³ + 3·(0, 2)/2³ = (2, 0.75).
  // On body 2: 1·(−1, 0)/1³ + 3·(−1, 2)/√5³.
  const m = [1, 2, 3];
  const acc = new Float64Array(6);
  const tau2 = accelerations([0, 0, 1, 0, 0, 2], m, acc);
  const r5 = 5 * Math.sqrt(5);
  assert.ok(Math.abs(acc[0] - 2) < 1e-14 && Math.abs(acc[1] - 0.75) < 1e-14, `${acc[0]}, ${acc[1]}`);
  assert.ok(Math.abs(acc[2] - (-1 - 3 / r5)) < 1e-14 && Math.abs(acc[3] - 6 / r5) < 1e-14);
  for (const axis of [0, 1]) assert.ok(Math.abs(m[0] * acc[axis] + m[1] * acc[2 + axis] + m[2] * acc[4 + axis]) < 1e-14, 'no net force');
  assert.ok(Math.abs(tau2 - 1 / 3) < 1e-14, 'the tightest pair is 1 and 2: 1³ / (1 + 2)');
});

test('every starting arrangement has its centre of mass at rest at the origin', () => {
  for (const scene of SCENES) {
    for (const masses of [SCENE_MASSES[scene], [0.01, 5, 1.37], [2, 2, 0.5]]) {
      for (const options of [{}, { speed: 0.6, kicks: [0.3, -1, 0, 0.25, -0.7, 1] }]) {
        const y = startOf(scene, masses, options);
        const c = centreOfMass(y, masses);
        assert.ok(c.every((v) => Math.abs(v) < 1e-12), `${scene} ${masses}: ${c}`);
        assert.ok(y.every(Number.isFinite));
      }
    }
  }
  assert.deepEqual([...startOf('nonsense', [1, 1, 1])], [...startOf('eight', [1, 1, 1])], 'an unknown arrangement falls back to the figure-eight');
});

test('halving the time step cuts the error about sixteenfold (fourth order)', () => {
  const m = [1, 1, 1];
  const start = startOf('eight', m);
  const at = (n) => integrate(start, m, 1 / n, n);
  const reference = at(6400);
  const errors = [100, 200, 400].map((n) => far(at(n), reference));
  for (const ratio of [errors[0] / errors[1], errors[1] / errors[2]]) {
    const order = Math.log2(ratio);
    assert.ok(order > 3.7 && order < 4.3, `observed order ${order.toFixed(2)} from errors ${errors.join(', ')}`);
  }
});

test('the figure-eight returns to its start after one period, with the published energy and no turning', () => {
  const m = [1, 1, 1];
  const start = startOf('eight', m);
  assert.ok(Math.abs(energy(start, m) + 1.287142) < 2e-6, String(energy(start, m)));
  assert.equal(angularMomentum(start, m), 0);
  const end = integrate(start, m, EIGHT_PERIOD / 2530, 2530);
  // The start is given to eight digits, so the return can be no better than about 1e-7.
  assert.ok(far(end, start) < 1e-6, `return error ${far(end, start)}`);
  assert.ok(Math.abs(energy(end, m) - energy(start, m)) < 1e-12);
  // half a period on, the same picture with two bodies swapped is not the start
  assert.ok(far(integrate(start, m, EIGHT_PERIOD / 2530, 1265), start) > 1);
});

test('the figure-eight sings the same three bodies in the same order, for ten minutes, and its twin stays close', () => {
  const sim = createThreeBody({ ...preset('Figure-eight'), twin: true, gap: -6 });
  assert.ok(Math.abs(sim.twinGap() - 1e-6) < 1e-15);
  const events = run(sim, 15 * SECOND);
  const middles = events.filter((e) => e.type === 'eclipse').map((e) => e.middle);
  assert.ok(middles.length >= 12 && cyclic(middles), middles.join(''));
  let drift = 0;
  let gap = 0;
  for (let i = 0; i < 585; i++) {
    const more = run(sim, SECOND);
    assert.ok(!more.some((e) => ['escape', 'collision', 'relaunch'].includes(e.type)));
    drift = Math.max(drift, sim.energyDrift());
    gap = Math.max(gap, sim.twinGap());
  }
  assert.ok(Math.abs(sim.time - 600) < 1e-6 && Math.abs(sim.modelTime - 720) < 1e-6);
  assert.ok(drift < 1e-6, `energy drift ${drift}`);
  assert.ok(cyclic(sim.word), sim.word.join(''));
  assert.ok(gap < 1e-2 && gap > 1e-6, `twin gap after ten minutes ${gap}`);
  assert.ok(Math.abs(sim.angularMomentum()) < 1e-10);
});

test('Lagrange’s triangle keeps equal sides for a full turn, for equal and for very unequal masses', () => {
  for (const m of [[1, 1, 1], [1, 0.01, 0.01], [1, 2, 3]]) {
    const start = startOf('lagrange', m);
    assert.ok(sides(start).every((s) => Math.abs(s - Math.sqrt(3)) < 1e-12));
    const period = (2 * Math.PI) / Math.sqrt((m[0] + m[1] + m[2]) / 3 ** 1.5);
    const end = integrate(start, m, period / 4000, 4000);
    assert.ok(sides(end).every((s) => Math.abs(s - Math.sqrt(3)) < 1e-8), `${m}: ${sides(end)}`);
    assert.ok(far(end, start) < 1e-8, `${m}: back at the start, off by ${far(end, start)}`);
  }
});

test('Euler’s line balances for unequal masses and never counts as a line-up', () => {
  assert.ok(Math.abs(eulerRatio([1, 1, 1]) - 1) < 1e-12);
  for (const m of [[1, 1, 1], [1, 2, 3], [1, 0.01, 0.01], [0.3, 5, 0.02]]) {
    const y = startOf('euler', m);
    assert.ok(Math.abs(y[1]) + Math.abs(y[3]) + Math.abs(y[5]) === 0 && y[0] < y[2] && y[2] < y[4]);
    const acc = new Float64Array(6);
    accelerations(y, m, acc);
    // rigid turning: every body's acceleration is the same multiple of its position
    const rates = [0, 1, 2].filter((i) => Math.abs(y[2 * i]) > 1e-9).map((i) => -acc[2 * i] / y[2 * i]);
    for (const rate of rates) assert.ok(Math.abs(rate / rates[0] - 1) < 1e-10, `${m}: ${rates}`);
    // and the starting speeds are those of that turning
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(y[7 + 2 * i] - Math.sqrt(rates[0]) * y[2 * i]) < 1e-10);
  }
  const equalRate = -(() => { const acc = new Float64Array(6); const y = startOf('euler', [1, 1, 1]); accelerations(y, [1, 1, 1], acc); return acc[0] / y[0]; })();
  assert.ok(Math.abs(equalRate - 1.25) < 1e-12, 'equal masses at −1, 0, 1 turn at ω² = 5/4');
  const sim = createThreeBody({ scene: 'euler' });
  const events = run(sim, 10 * SECOND);
  assert.equal(events.filter((e) => e.type === 'eclipse').length, 0);
  assert.equal(sim.status, 'running');
});

test('the 3-4-5 problem: energy by hand, the famous close pass, and the same body thrown out at two accuracies', () => {
  const m = [3, 4, 5];
  const start = startOf('pythagoras', m);
  assert.deepEqual([...start], [1, 3, -2, -1, 1, -1, 0, 0, 0, 0, 0, 0]);
  assert.ok(Math.abs(energy(start, m) + 769 / 60) < 1e-12);
  const outcome = (eta) => {
    const y = Float64Array.from(start);
    const acc = new Float64Array(6);
    let closest = [9, 0, 0];
    let drift20 = 0;
    for (let i = 1; i <= 150 / H; i++) {
      assert.ok(advance(y, m, acc, eta), `followed through step ${i}`);
      if (i <= 20 / H) {
        for (const [p, [a, b]] of [[0, 1], [0, 2], [1, 2]].entries()) if (side(y, a, b) < closest[0]) closest = [side(y, a, b), i * H, p];
        if (i === 20 / H) drift20 = Math.abs(energy(y, m) / energy(start, m) - 1);
      }
    }
    return { closest, drift20, radii: [0, 1, 2].map((i) => Math.hypot(y[2 * i], y[2 * i + 1])) };
  };
  for (const eta of [ETA, ETA / 2]) {
    const { closest, drift20, radii } = outcome(eta);
    assert.ok(drift20 < 1e-5, `energy drift to t = 20 at eta ${eta}: ${drift20}`);
    // Szebehely and Peters report the closest approach of the early motion at t ≈ 15.83, between masses 4 and 5.
    assert.ok(closest[2] === 2 && Math.abs(closest[1] - 15.83) < 0.01 && closest[0] < 0.01, `closest ${closest}`);
    assert.ok(radii[0] > 10 && radii[0] > 2 * radii[1] && radii[0] > 2 * radii[2], `by t = 150 the lightest body is the far one at eta ${eta}: ${radii}`);
  }
  const sim = createThreeBody(preset('3-4-5 scramble'));
  const [event, steps] = until(sim, ['escape', 'collision'], 120 * SECOND);
  assert.deepEqual(event, { type: 'escape', body: 0 }, `after ${steps} steps`);
  assert.equal(sim.status, 'escaped');
});

test('the same millionth of a nudge parts the 3-4-5 twin in under a minute', () => {
  const sim = createThreeBody({ ...preset('3-4-5 scramble'), pace: 4 });
  let parted = 0;
  for (let i = 1; i <= 60 * SECOND && !parted; i++) { sim.step(DT); if (sim.twinGap() > 1) parted = i / SECOND; }
  assert.ok(parted > 20 && parted < 60, `twin gap passed 1 after ${parted} s`);
});

test('every pace follows the same path', () => {
  const at = (pace) => {
    const sim = createThreeBody({ ...preset('Thrown out'), pace });
    run(sim, 960 / pace);
    return sim;
  };
  const [slow, usual, fast] = [1, 4, 8].map(at);
  assert.equal(slow.steps, 960);
  assert.deepEqual([...slow.state], [...usual.state]);
  assert.deepEqual([...fast.state], [...usual.state]);
  assert.deepEqual([...fast.twinState], [...usual.twinState]);
  assert.deepEqual(fast.word, usual.word);
  assert.equal(fast.snapshot().trail, slow.snapshot().trail, 'the trail is sampled in model time, not frames');
});

test('starting at rest ends in a collision that is held, then launched again, with finite numbers throughout', () => {
  for (const scene of ['eight', 'lagrange']) {
    const sim = createThreeBody({ scene, speed: 0 });
    const [event, steps] = until(sim, ['collision', 'escape'], 10 * SECOND);
    assert.equal(event?.type, 'collision', `${scene} after ${steps} steps`);
    assert.equal(sim.status, 'collided');
    const frozen = [...sim.state];
    assert.ok(frozen.every(Number.isFinite));
    const held = run(sim, COLLISION_HOLD - 1);
    assert.deepEqual(held, [], 'nothing happens while the collision is held');
    assert.deepEqual([...sim.state], frozen);
    assert.deepEqual(sim.step(DT), [{ type: 'relaunch' }]);
    assert.ok(sim.fresh && sim.status === 'running' && sim.launches === 1);
    assert.deepEqual([...sim.state], [...sim.start()]);
    assert.ok(Math.abs(sim.time - (steps + COLLISION_HOLD) * DT) < 1e-9, 'screen time keeps counting through the relaunch');
    assert.ok(!/NaN|Infinity|null/.test(JSON.stringify(sim.snapshot())));
  }
});

test('changing a mass, the speed or a launch control starts again; view controls and the twin do not', () => {
  const sim = createThreeBody({});
  run(sim, 200);
  const settings = sim.settings;
  const moving = [...sim.state];
  for (const view of [{ pace: 8 }, { trail: 200 }, { edit: '2' }, { twin: true }, { gap: -3 }, {}]) {
    sim.setParams({ ...settings, ...view });
    assert.deepEqual([...sim.state], moving, JSON.stringify(view));
    assert.ok(!sim.fresh);
  }
  for (const launch of [{ m2: 1.5 }, { speed: 0.9 }, { ky3: 0.2 }, { scene: 'lagrange' }]) {
    run(sim, 50);
    const t = sim.time;
    sim.setParams({ ...settings, ...launch });
    assert.ok(sim.fresh, JSON.stringify(launch));
    assert.equal(sim.time, t, 'the clock is not reset');
    assert.deepEqual([...sim.state], [...startOf(launch.scene ?? 'eight', [1, launch.m2 ?? 1, 1], { speed: launch.speed ?? 1, kicks: [0, 0, 0, 0, 0, launch.ky3 ?? 0] })]);
    sim.setParams(settings);
  }
});

test('turning the twin on does not change the system, and the twin starts where it should', () => {
  const plain = createThreeBody(preset('Thrown out'));
  const alone = createThreeBody({ ...preset('Thrown out'), twin: false });
  run(plain, 1500);
  run(alone, 700);
  assert.equal(alone.twinGap(), 0);
  alone.setParams({ ...alone.settings, twin: true, gap: -4 });
  assert.ok(Math.abs(alone.twinGap() - 1e-4) < 1e-12);
  run(alone, 800);
  assert.deepEqual([...alone.state], [...plain.state]);
  assert.ok(alone.twinGap() > 0);
  alone.reseed();
  assert.ok(Math.abs(alone.twinGap() - 1e-4) < 1e-12, 'the button puts the twin back');
});

test('a snapshot taken in the middle of a close pass continues exactly; damaged ones are refused', () => {
  const params = preset('3-4-5 scramble');
  const original = createThreeBody(params);
  run(original, 791); // model time 15.82 at pace 8: inside the close pass at 15.83
  assert.ok(Math.min(...original.pairDistances()) < 0.2, String(original.pairDistances()));
  const saved = JSON.parse(JSON.stringify(original.snapshot()));
  const reopened = createThreeBody(params);
  assert.equal(reopened.restore(saved), true);
  run(original, 200);
  run(reopened, 200);
  assert.equal(JSON.stringify(reopened.snapshot()), JSON.stringify(original.snapshot()));
  const good = original.snapshot();
  for (const bad of [
    null, 7, 'x', [], {}, { ...good, a: good.a.slice(0, 11) }, { ...good, a: good.a.map(() => 'x') }, { ...good, b: [...good.b.slice(0, 11), 1e9] },
    { ...good, status: 'exploded' }, { ...good, t: -1 }, { ...good, t: 'soon' },
  ]) {
    const fresh = createThreeBody(params);
    assert.equal(fresh.restore(bad), false, JSON.stringify(bad)?.slice(0, 60));
    assert.doesNotThrow(() => fresh.step(DT));
  }
  const patched = createThreeBody(params);
  assert.equal(patched.restore({ ...good, trail: '!!!', word: 'abc', near: null }), true, 'a damaged trail is dropped, not fatal');
  assert.equal(patched.trailLength, 1);
  assert.deepEqual(patched.word, []);
});

test('helpers: the middle body, the scaled area, small numbers, cameras and line-up text', () => {
  assert.equal(middleBody([0, 0, 2, 0, 1, 0]), 2);
  assert.equal(middleBody([1, 1, 0, 0, 3, 3]), 0);
  assert.equal(scaledArea([0, 0, 1, 0, 2, 0]), 0);
  assert.ok(Math.abs(scaledArea(startOf('lagrange', [1, 1, 1])) + Math.sqrt(3) / 6) < 1e-12 || Math.abs(scaledArea(startOf('lagrange', [1, 1, 1])) - Math.sqrt(3) / 6) < 1e-12);
  assert.equal(formatSmall(0), '0');
  assert.equal(formatSmall(1e-6), '1.0×10⁻⁶');
  assert.equal(formatSmall(7.6e-11), '7.6×10⁻¹¹');
  assert.equal(formatSmall(0.25), '0.25');
  assert.equal(formatSmall(NaN), '–');
  assert.deepEqual(cleanCamera(null), { auto: true, x: 0, y: 0, span: 1.7 });
  assert.deepEqual(cleanCamera({ auto: false, x: 1e9, y: 'up', span: -3 }), { auto: false, x: 200, y: 0, span: 0.02 });
  assert.equal(wordText([]), 'none yet');
  assert.equal(wordText([2, 1, 0, 2]), '3 2 1 3');
});

test('the model uses only arithmetic and square roots, so every browser computes the same run', () => {
  const source = readFileSync(new URL('../site/js/labs/three-body/model.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/Math\.(hypot|cbrt|pow|exp|log|sin|cos|tan|atan)/.test(source));
  assert.deepEqual(source.match(/\w+ \*\* \w+/g), ['2 ** K_MAX'], 'no powers except the grid size');
  assert.equal(source.match(/\*\*/g).length, 1);
});

// ---------- what the preset notes and the lesson claim

test('“Heavier by a twentieth” skips a beat within twenty seconds, and two stars come too close after about two minutes', () => {
  const sim = createThreeBody(preset('Heavier by a twentieth'));
  const middles = [];
  let slipped = 0;
  let ended = null;
  for (let i = 1; i <= 180 * SECOND && !ended; i++) {
    for (const e of sim.step(DT)) {
      if (e.type === 'eclipse') { middles.push(e.middle); if (!slipped && middles.length >= 6 && !cyclic(middles)) slipped = i / SECOND; }
      if (e.type === 'collision' || e.type === 'escape') ended = [e.type, i / SECOND];
    }
  }
  assert.ok(slipped > 8 && slipped < 20, `rhythm slipped after ${slipped} s: ${middles.slice(0, 30).join('')}`);
  assert.equal(ended?.[0], 'collision');
  assert.ok(ended[1] > 90 && ended[1] < 150, `collision after ${ended[1]} s`);
});

test('“Spinning triangle”: the twin has left within half a minute, the triangle itself lasts longer and then breaks', () => {
  const sim = createThreeBody(preset('Spinning triangle'));
  let twinLeft = 0;
  let broke = 0;
  for (let i = 1; i <= 300 * SECOND && !broke; i++) {
    sim.step(DT);
    if (!twinLeft && sim.twinGap() > 1) twinLeft = i / SECOND;
    if (sim.launches > 0 || sides(sim.state).some((s) => Math.abs(s - Math.sqrt(3)) > 0.1)) broke = i / SECOND;
  }
  assert.ok(twinLeft > 5 && twinLeft < 30, `twin left after ${twinLeft} s`);
  assert.ok(broke > twinLeft + 15 && broke < 120, `triangle broke after ${broke} s, twin left after ${twinLeft} s`);
});

test('“Trojans” holds, and its twin stays beside it', () => {
  const sim = createThreeBody(preset('Trojans'));
  let gap = 0;
  let worst = 0;
  for (let i = 0; i < 300; i++) {
    assert.deepEqual(run(sim, SECOND).filter((e) => ['escape', 'collision', 'relaunch', 'eclipse'].includes(e.type)), []);
    gap = Math.max(gap, sim.twinGap());
    worst = Math.max(worst, ...sides(sim.state).map((s) => Math.abs(s - Math.sqrt(3))));
  }
  assert.ok(gap < 1e-3, `twin gap ${gap}`);
  assert.ok(worst < 1e-6, `sides off by ${worst}`);
  const m = [1, 0.01, 0.01];
  assert.ok((m[0] * m[1] + m[1] * m[2] + m[2] * m[0]) / 1.02 ** 2 < 1 / 27, 'Gascheau’s condition holds for these masses');
});

test('“Breathing triangle” stays equilateral while it shrinks and grows, and gives way in the end', () => {
  const sim = createThreeBody(preset('Breathing triangle'));
  let least = 9;
  let most = 0;
  for (let i = 0; i < 15 * SECOND; i++) {
    sim.step(DT);
    const s = sides(sim.state);
    assert.ok(Math.max(...s) - Math.min(...s) < 1e-6, `sides ${s} at step ${i}`);
    least = Math.min(least, s[0]);
    most = Math.max(most, s[0]);
  }
  assert.ok(most > 1.7 && least < 0.85 * most, `side ran from ${least} to ${most}`);
  const [event] = until(sim, ['collision', 'escape'], 285 * SECOND);
  assert.ok(event, 'it breaks within five minutes');
});

test('“Planet and moon” stays a calm hierarchy with the planet and moon taking turns in the middle', () => {
  const sim = createThreeBody(preset('Planet and moon'));
  for (let i = 0; i < 180; i++) {
    assert.deepEqual(run(sim, SECOND).filter((e) => ['escape', 'collision', 'relaunch'].includes(e.type)), []);
    const [, , moon] = sim.pairDistances();
    assert.ok(moon > 0.08 && moon < 0.16, `moon at ${moon} from the planet`);
  }
  const word = sim.word;
  assert.ok(word.length === 24 && word.every((b, i) => b !== 0 && b !== word[(i + 1) % 24] ) , word.join(''));
  assert.ok(sim.energyDrift() < 1e-8);
});

test('“Thrown out”: one of the original pair leaves and the visitor stays', () => {
  const sim = createThreeBody(preset('Thrown out'));
  const [event, steps] = until(sim, ['collision', 'escape'], 60 * SECOND);
  assert.equal(event?.type, 'escape');
  assert.ok(event.body === 0 || event.body === 1, `body ${event.body + 1} left`);
  assert.ok(steps / SECOND > 10 && steps / SECOND < 45, `after ${steps / SECOND} s`);
  // the run carries on for the hold, then starts again and plays out the same way
  const again = run(sim, ESCAPE_HOLD);
  assert.deepEqual(again.at(-1), { type: 'relaunch' });
  const [second, secondSteps] = until(sim, ['collision', 'escape'], 60 * SECOND);
  assert.deepEqual([second, secondSteps], [event, steps], 'the relaunch replays the same run');
});

test('music: line-ups pick their note by the middle body, and the default tune repeats in threes', () => {
  assert.equal(threeBodyMusic.notes([], null, {}), null);
  const one = (event) => threeBodyMusic.notes([event])[0];
  assert.deepEqual([0, 1, 2].map((middle) => one({ type: 'eclipse', middle, size: 2, x: 0 }).degree), [5, 7, 9]);
  assert.ok(one({ type: 'eclipse', middle: 0, size: 4, x: 0 }).length > one({ type: 'eclipse', middle: 0, size: 1, x: 0 }).length, 'wider line-ups sound longer');
  assert.ok(one({ type: 'approach', pair: 0, distance: 0.01, closeness: 0.95, x: 0 }).degree > one({ type: 'approach', pair: 0, distance: 0.4, closeness: 0.05, x: 0 }).degree);
  assert.ok(one({ type: 'approach', pair: 0, distance: 0.01, closeness: 0.95, x: 0 }).degree <= 4);
  assert.deepEqual([0, 1, 2].map((body) => one({ type: 'cross', body, side: 1, x: 9 }).degree), [10, 11, 12]);
  assert.equal(one({ type: 'cross', body: 0, side: 1, x: 9 }).pan, 0.8);
  assert.equal(threeBodyMusic.notes([{ type: 'escape', body: 1 }]).length, 3);
  const params = normalizeParams(threeBodyLab.params);
  const notes = collectNotes({ sim: threeBodyLab.createSim({ seed: '1', params }), music: threeBodyMusic, params, steps: 1800 });
  const tune = notes.filter((n) => [5, 7, 9].includes(n.degree)).map((n) => n.degree);
  assert.ok(tune.length >= 12 && cyclic(tune), tune.join(' '));
});
