// Checks that every lab must pass, whatever its mathematics: the definition is complete,
// the simulation is repeatable and restorable, presets are valid and the music is repeatable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LABS, labDefinition } from '../site/js/labs/all.js';
import { LABS, labById } from '../site/js/core/registry.js';
import { normalizeParams } from '../site/js/core/session.js';
import { collectNotes } from '../site/js/core/music.js';
import { paletteById } from '../site/js/core/palettes.js';
import { existsSync, readFileSync } from 'node:fs';
import { exploreFor } from '../site/js/explore/all.js';
import { exploreProblems } from '../site/js/core/explore.js';

const DT = 1 / 120;
const defaults = (lab) => normalizeParams(lab.params);
const run = (sim, steps) => { for (let i = 0; i < steps; i++) sim.step(DT); return sim; };
const snap = (sim) => JSON.stringify(sim.snapshot());

test('every live lab in the registry has a definition and a page, and the other way round', () => {
  const live = LABS.filter((l) => l.status === 'live');
  assert.deepEqual(live.map((l) => l.id).sort(), ALL_LABS.map((l) => l.id).sort());
  for (const entry of live) {
    const page = new URL(`../site/${entry.href}`, import.meta.url);
    assert.ok(existsSync(page), `${entry.href} exists`);
    const html = readFileSync(page, 'utf8');
    assert.ok(html.includes(`js/labs/${entry.id}/main.js`), `${entry.href} loads its lab`);
    assert.ok(html.includes('<noscript>') && html.includes('name="viewport"') && html.includes('noindex'));
    assert.equal(labDefinition(entry.id).title, entry.title, 'page title and gallery title agree');
  }
  assert.equal(labDefinition('missing'), null);
});

for (const lab of ALL_LABS) {
  test(`${lab.id}: the definition is complete`, () => {
    assert.match(lab.id, /^[a-z][a-z0-9-]*$/);
    assert.ok(lab.title && lab.stageLabel && lab.defaultSeed);
    assert.ok(labById(lab.id), 'listed in the registry');
    assert.ok(Array.isArray(lab.params) && lab.params.length >= 1);
    const ids = new Set();
    for (const spec of lab.params) {
      assert.ok(spec.id && spec.label, 'each control has an id and a label');
      assert.ok(!ids.has(spec.id), `control id ${spec.id} is unique`);
      ids.add(spec.id);
      if (spec.type === 'select') {
        assert.ok(spec.options.length >= 2 && spec.options.some((o) => o.value === spec.value));
      } else if (spec.type === 'toggle') {
        assert.equal(typeof spec.value, 'boolean');
      } else {
        assert.ok(spec.min < spec.max && spec.step > 0 && spec.value >= spec.min && spec.value <= spec.max, `${spec.id} range`);
        if (spec.format) assert.equal(typeof spec.format(spec.value, defaults(lab)), 'string');
      }
      if (spec.hint) assert.ok(spec.hint(defaults(lab)).length > 5);
    }
    assert.ok(lab.presets.length >= 3 && lab.presets.length <= 9, 'three to nine presets');
    for (const preset of lab.presets) {
      assert.ok(preset.label && preset.note, `preset ${preset.label} has a label and an annotation`);
      for (const [key, value] of Object.entries(preset.params)) {
        assert.ok(ids.has(key), `preset ${preset.label}: ${key} is a control`);
        assert.deepEqual(normalizeParams(lab.params, preset.params)[key], value, `preset ${preset.label}: ${key} = ${value} is in range and on the step`);
      }
      if (preset.palette) assert.equal(paletteById(preset.palette).id, preset.palette);
    }
    assert.ok(lab.readouts.length >= 1 && lab.readouts.length <= 4);
    assert.equal(typeof lab.describe(defaults(lab), lab.defaultSeed), 'string');
    assert.equal(typeof lab.createSim, 'function');
    assert.equal(typeof lab.createView, 'function');
  });

  test(`${lab.id}: the explorer content is wired to real controls`, () => {
    assert.equal(lab.explore, exploreFor(lab.id), 'the lab shows its own explorer content');
    assert.deepEqual(exploreProblems(lab.explore, { labIds: LABS.map((l) => l.id) }), []);
    const ids = new Set(lab.params.map((spec) => spec.id));
    for (const variable of lab.explore.variables) {
      if (variable.control) assert.ok(ids.has(variable.control), `variable control ${variable.control} is a control of the lab`);
    }
    let settings = {};
    for (const step of lab.explore.challenge.steps) {
      if (!step.set) continue;
      for (const [key, value] of Object.entries(step.set)) {
        assert.ok(ids.has(key), `challenge sets ${key}, which is a control`);
        assert.deepEqual(normalizeParams(lab.params, { [key]: value })[key], value, `challenge value ${key} = ${value} is in range and on the step`);
      }
      settings = { ...settings, ...step.set };
      const sim = run(lab.createSim({ seed: lab.defaultSeed, params: normalizeParams(lab.params, settings) }), 120);
      assert.ok(!/NaN|Infinity/.test(snap(sim).replace(/"[^"]*"/g, '""')), 'each challenge step runs');
    }
  });

  test(`${lab.id}: every preset runs, stays finite and reports readouts`, () => {
    for (const preset of [{ label: 'defaults', params: {} }, ...lab.presets]) {
      const params = normalizeParams(lab.params, preset.params);
      const sim = lab.createSim({ seed: preset.seed ?? lab.defaultSeed, params });
      run(sim, 360);
      assert.ok(Number.isFinite(sim.time) && sim.time > 0, `${preset.label}: time advances`);
      const text = snap(sim);
      assert.ok(!/NaN|Infinity|null/.test(text.replace(/"[^"]*"/g, '""')), `${preset.label}: state is finite`);
      assert.ok(text.length < 400000, `${preset.label}: snapshot is ${text.length} characters, small enough to store`);
      const values = lab.readout(sim, params);
      for (const r of lab.readouts) assert.equal(typeof values[r.id], 'string', `${preset.label}: readout ${r.id}`);
    }
  });

  test(`${lab.id}: the same seed and settings replay the same run`, () => {
    const params = defaults(lab);
    const a = run(lab.createSim({ seed: lab.defaultSeed, params }), 500);
    const b = run(lab.createSim({ seed: lab.defaultSeed, params }), 500);
    assert.equal(snap(a), snap(b));
    a.reset();
    assert.equal(a.time, 0);
    assert.equal(snap(run(a, 500)), snap(b), 'reset returns to the true start');
  });

  test(`${lab.id}: a snapshot restores the run, and damaged snapshots are refused`, () => {
    const params = defaults(lab);
    const original = run(lab.createSim({ seed: lab.defaultSeed, params }), 400);
    const saved = JSON.parse(snap(original));
    const reopened = lab.createSim({ seed: lab.defaultSeed, params });
    assert.equal(reopened.restore(saved), true);
    assert.equal(reopened.time, original.time);
    run(original, 300);
    run(reopened, 300);
    if (lab.exactRestore === false) {
      assert.ok(Math.abs(reopened.time - original.time) < 1e-9);
    } else {
      assert.equal(snap(reopened), snap(original), 'the reopened run continues exactly as the original');
    }
    const fresh = lab.createSim({ seed: lab.defaultSeed, params });
    for (const bad of [null, undefined, 42, 'text', [], {}, { t: 'x' }, { t: 1, state: 'junk' }]) {
      assert.doesNotThrow(() => fresh.restore(bad));
      assert.doesNotThrow(() => fresh.step(DT));
    }
    assert.equal(fresh.restore(null), false);
    assert.ok(Number.isFinite(fresh.time));
  });

  test(`${lab.id}: settings can change mid-run without breaking it`, () => {
    const sim = lab.createSim({ seed: lab.defaultSeed, params: defaults(lab) });
    for (const preset of lab.presets) {
      sim.setParams(normalizeParams(lab.params, preset.params));
      run(sim, 60);
      assert.ok(!/NaN|Infinity/.test(snap(sim).replace(/"[^"]*"/g, '""')), `after switching to ${preset.label}`);
    }
    // extremes of every slider
    for (const end of ['min', 'max']) {
      const params = defaults(lab);
      for (const spec of lab.params) if (!spec.type) params[spec.id] = spec[end];
      const extreme = run(lab.createSim({ seed: lab.defaultSeed, params }), 120);
      assert.ok(!/NaN|Infinity/.test(snap(extreme).replace(/"[^"]*"/g, '""')), `all sliders at ${end}`);
    }
  });

  test(`${lab.id}: the music mapping is shown and repeatable`, () => {
    assert.ok(lab.music, 'every lab makes sound from its own data');
    assert.ok(lab.music.mappings.length >= 2);
    for (const m of lab.music.mappings) assert.ok(m.from.length > 3 && m.to.length > 3);
    const params = defaults(lab);
    const notes = () => collectNotes({ sim: lab.createSim({ seed: lab.defaultSeed, params }), music: lab.music, params, steps: 1800 });
    const first = notes();
    assert.ok(first.length >= 5, `at least a few notes in 15 seconds, got ${first.length}`);
    assert.deepEqual(notes(), first);
    for (const e of first) assert.ok(e.frequency > 50 && e.frequency < 5000 && e.gain > 0 && e.gain <= 1);
  });
}
