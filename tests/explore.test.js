// The math and proof explorer: every lab's content is complete, every worked example is
// recomputed, every piece of mathematics has a spoken form, and settings links round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { LABS } from '../site/js/core/registry.js';
import {
  m, plainText, exploreProblems, runCheck, encodeLink, decodeLink, labLink, PROOF_KINDS, APPLICATION_KINDS,
} from '../site/js/core/explore.js';

const labIds = LABS.map((l) => l.id);
const dir = new URL('../site/js/explore/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'all.js').sort();

test('there are sixteen labs and each has an explorer file', () => {
  assert.equal(labIds.length, 16);
  assert.deepEqual(files.map((f) => f.replace(/\.js$/, '')), [...labIds].sort());
});

async function load(file) {
  const module = await import(new URL(file, dir));
  const exported = Object.values(module).filter((v) => v && typeof v === 'object' && typeof v.lab === 'string');
  assert.equal(exported.length, 1, `${file} exports exactly one explorer object`);
  return exported[0];
}

/** Every m() in a content object. */
function allMath(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => allMath(v, out));
  else if (value && typeof value === 'object') {
    if (typeof value.m === 'string') out.push(value);
    else Object.values(value).forEach((v) => allMath(v, out));
  }
  return out;
}

for (const file of files) {
  const id = file.replace(/\.js$/, '');

  test(`${id}: the content is complete`, async () => {
    const content = await load(file);
    assert.equal(content.lab, id, 'the file is named after its lab');
    assert.equal(content.title, LABS.find((l) => l.id === id)?.title, 'title matches the gallery');
    assert.deepEqual(exploreProblems(content, { labIds }), []);
  });

  test(`${id}: the worked example is recomputed and agrees`, async () => {
    const content = await load(file);
    const result = runCheck(content.example);
    assert.equal(result.ok, true, result.detail);
    assert.ok(result.detail.length > 5, 'the check reports the numbers it found');
    assert.deepEqual(runCheck(content.example), result, 'the check gives the same answer twice');
  });

  test(`${id}: hypotheses are stated, proof is told apart from simulation, sources are cited`, async () => {
    const content = await load(file);
    assert.ok(Object.hasOwn(PROOF_KINDS, content.proof.kind));
    assert.ok(content.proof.hypotheses.length >= 1);
    assert.ok(content.proved.length >= 1 && content.simulated.length >= 1);
    assert.ok(content.sources.length >= 2);
    assert.ok(Object.hasOwn(APPLICATION_KINDS, content.application.kind));
    if (content.application.kind === 'documented') assert.ok(content.sources[content.application.source - 1]);
    const titles = content.sources.map((s) => s.title);
    assert.equal(new Set(titles).size, titles.length, 'no source listed twice');
  });

  test(`${id}: every piece of mathematics can be read aloud`, async () => {
    const content = await load(file);
    const maths = allMath(content);
    assert.ok(maths.length >= 8, `at least a few formulas, found ${maths.length}`);
    for (const piece of maths) {
      assert.ok(piece.say.trim().length > 0, `"${piece.m}" has a spoken form`);
      assert.ok(!/[<>]/.test(piece.say));
    }
    assert.ok(plainText(content.proof.claim).length > 10);
  });
}

test('the recurrence explorer proves Binet’s formula and explains the √5', async () => {
  const content = await load('recurrences.js');
  assert.equal(content.proof.kind, 'proof');
  assert.match(content.proof.title, /Binet/);
  const text = content.proof.steps.map((s) => `${s.title} ${s.text.map?.((p) => p.m ?? p).join('') ?? s.text}`).join(' ');
  assert.match(text, /discriminant/);
  assert.match(text, /φ − ψ = √5/);
  assert.match(text, /induction/);
  // and the formula really does reproduce the sequence, independently of the content's own check
  const s5 = Math.sqrt(5);
  let [a, b] = [0, 1];
  for (let n = 0; n <= 40; n++) {
    assert.equal(Math.round((((1 + s5) / 2) ** n - ((1 - s5) / 2) ** n) / s5), a, `n = ${n}`);
    [a, b] = [b, a + b];
  }
});

test('the checker reports what is missing', () => {
  assert.deepEqual(exploreProblems(null), ['no content']);
  const problems = exploreProblems({ lab: 'x', title: 'X', question: 'Why?' });
  for (const word of ['challenge', 'equation', 'worked example', 'proof', 'sources', 'application', 'prerequisites', 'related']) {
    assert.ok(problems.some((p) => p.includes(word)), `mentions ${word}`);
  }
  const noSay = exploreProblems({ lab: 'x', title: 'X', question: ['Why ', m('x²', ''), '?'] });
  assert.ok(noSay.some((p) => p.includes('no spoken form')));
  const markup = exploreProblems({ lab: 'x', title: 'X', question: ['Why ', m('<img src=x onerror=1>', 'x'), '?'] });
  assert.ok(markup.some((p) => p.includes('markup')));
  const tagged = exploreProblems({ lab: 'x', title: 'X', question: 'Plain <b>text</b>' });
  assert.ok(tagged.some((p) => p.includes('must not contain markup')));
  assert.deepEqual(runCheck({ check() { throw new Error('boom'); } }), { ok: false, detail: 'the check itself failed: boom' });
  assert.deepEqual(runCheck({ check: () => true }), { ok: true, detail: '' });
  assert.equal(runCheck({}).ok, false);
});

const specs = [
  { id: 'gain', label: 'Gain', min: 0, max: 8, step: 0.05, value: 2 },
  { id: 'count', label: 'Count', min: 2, max: 300, step: 1, value: 40 },
  { id: 'rule', label: 'Rule', type: 'select', value: 'life', options: [{ value: 'life', label: 'Life' }, { value: 30, label: 'Rule 30' }] },
  { id: 'wrap', label: 'Wrap', type: 'toggle', value: true },
];

test('a settings link carries seed, settings, palette and view, and reads back the same', () => {
  const state = { seed: 'sea salt 7', params: { gain: 4.05, count: 120, rule: 30, wrap: false }, palette: 'ember', camera: { x: -0.743643887, y: 0.131825904, zoom: 1.5e6 } };
  const hash = encodeLink(state);
  assert.ok(!hash.includes('#') && hash.length < 400);
  assert.deepEqual(decodeLink(`#${hash}`, { specs }), state);
  assert.deepEqual(decodeLink(hash, { specs }), state, 'with or without the #');
  assert.equal(labLink('labs/x.html', state), `labs/x.html#${hash}`);
  assert.equal(labLink('labs/x.html', null), 'labs/x.html');
  // partial links fill the rest from the lab's defaults
  assert.deepEqual(decodeLink('#p.gain=1', { specs }), { seed: null, params: { gain: 1, count: 40, rule: 'life', wrap: true }, palette: null, camera: null });
  assert.deepEqual(decodeLink('#seed=42', { specs }), { seed: '42', params: null, palette: null, camera: null });
});

test('a hostile or unrelated hash is ignored or clamped, never trusted', () => {
  for (const hash of ['', '#', '#kuramoto', '#section-2', null, undefined, '#seed=', '#p.nope=3', '#pal=notapalette', '#cam=%7Bbroken', '#cam=[1,2]', `#seed=${'x'.repeat(5000)}`]) {
    assert.equal(decodeLink(hash, { specs }), null, String(hash).slice(0, 30));
  }
  const wild = decodeLink('#p.gain=1e99&p.count=-5&p.rule=evil&p.wrap=maybe&seed=%3Cscript%3E&p.__proto__=1', { specs });
  assert.deepEqual(wild.params, { gain: 8, count: 2, rule: 'life', wrap: true });
  assert.equal(wild.seed, '<script>', 'kept as text; the page only ever shows it as text');
  assert.equal(decodeLink('#p.gain=NaN&p.count=', { specs }), null);
  assert.deepEqual(decodeLink('#p.gain=3&cam=%7Bbroken', { specs }).params.gain, 3, 'a damaged view does not spoil the rest');
  assert.equal(decodeLink('#p.gain=3&cam=%7Bbroken', { specs }).camera, null);
  assert.equal(decodeLink('#p.gain=abc', { specs }), null);
  assert.equal(decodeLink(`#seed=${'s'.repeat(200)}`, { specs }).seed.length, 64);
});
