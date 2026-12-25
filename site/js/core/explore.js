// The math and proof explorer, part one: the shape of a lab's explorer content, a checker for
// it, and the links that carry a lab's settings from one page to another. No DOM in here, so
// the tests can read every lab's content in Node. The renderer is core/explorer.js.
//
// "Rich" text is a string, a piece of mathematics made with m(), or an array of both.

import { normalizeParams } from './session.js';
import { paletteById } from './palettes.js';

/**
 * A piece of mathematics: `html` is what sighted readers see (plain text with <sup>, <sub>,
 * <i>, <b> and <span class="frac"> only) and `say` is how it is read aloud. Both are needed.
 */
export const m = (html, say) => ({ m: String(html), say: String(say ?? '') });

export const PROOF_KINDS = {
  proof: 'Proof',
  derivation: 'Derivation',
  evidence: 'Evidence, not a proof',
};

export const APPLICATION_KINDS = {
  documented: 'Documented use',
  artistic: 'Artistic use',
  analogy: 'Analogy only',
};

/** Flatten rich text to plain text, reading the mathematics as it would be spoken. */
export function plainText(rich) {
  if (rich == null) return '';
  if (typeof rich === 'string') return rich;
  if (Array.isArray(rich)) return rich.map(plainText).join('');
  if (typeof rich === 'object' && typeof rich.m === 'string') return rich.say;
  return '';
}

const ALLOWED_TAGS = /<\/?(sup|sub|i|b)>|<span class="(frac|num|den|bar|vec)">|<\/span>/g;

function richProblems(rich, where, out) {
  if (typeof rich === 'string') {
    if (!rich.trim()) out.push(`${where}: empty text`);
    if (/[<>]/.test(rich)) out.push(`${where}: plain text must not contain markup; use m() for mathematics`);
    return;
  }
  if (Array.isArray(rich)) {
    if (rich.length === 0) out.push(`${where}: empty`);
    rich.forEach((part, i) => {
      if (Array.isArray(part)) out.push(`${where}[${i}]: nested arrays are not allowed`);
      else richProblems(part, `${where}[${i}]`, out);
    });
    return;
  }
  if (rich && typeof rich === 'object' && typeof rich.m === 'string') {
    if (!rich.m.trim()) out.push(`${where}: empty mathematics`);
    if (!rich.say || rich.say.trim().length < 1) out.push(`${where}: mathematics "${rich.m}" has no spoken form`);
    if (/[<>]/.test(rich.m.replace(ALLOWED_TAGS, ''))) out.push(`${where}: mathematics "${rich.m}" uses markup outside sup, sub, i, b and the frac spans`);
    if (/[<>&]/.test(rich.say)) out.push(`${where}: the spoken form must be plain words`);
    return;
  }
  out.push(`${where}: expected text or mathematics`);
}

const list = (value) => (Array.isArray(value) ? value : []);

/**
 * Everything wrong with a lab's explorer content, as a list of sentences; empty when it is
 * complete. `labIds` are the labs that exist, for checking the related-lab links.
 */
export function exploreProblems(content, { labIds = [] } = {}) {
  const out = [];
  if (!content || typeof content !== 'object') return ['no content'];
  const need = (ok, message) => { if (!ok) out.push(message); };

  need(typeof content.lab === 'string' && content.lab, 'lab id missing');
  need(typeof content.title === 'string' && content.title, 'title missing');
  richProblems(content.question, 'question', out);

  const c = content.challenge;
  if (!c) out.push('challenge missing');
  else {
    richProblems(c.goal, 'challenge.goal', out);
    need(list(c.steps).length >= 2, 'challenge needs at least two steps');
    list(c.steps).forEach((step, i) => {
      richProblems(step.do, `challenge.steps[${i}].do`, out);
      if (step.set !== undefined) need(step.set && typeof step.set === 'object' && Object.keys(step.set).length > 0, `challenge.steps[${i}].set must name at least one control`);
    });
    richProblems(c.success, 'challenge.success', out);
  }

  need(list(content.intuition).length >= 1, 'visual intuition missing');
  list(content.intuition).forEach((p, i) => richProblems(p, `intuition[${i}]`, out));

  need(list(content.equations).length >= 1, 'equation missing');
  list(content.equations).forEach((eq, i) => {
    need(eq.math && typeof eq.math.m === 'string', `equations[${i}].math must be made with m()`);
    richProblems(eq.math, `equations[${i}].math`, out);
    richProblems(eq.caption, `equations[${i}].caption`, out);
  });

  need(list(content.variables).length >= 2, 'at least two variables must be defined');
  list(content.variables).forEach((v, i) => {
    need(v.symbol && typeof v.symbol.m === 'string', `variables[${i}].symbol must be made with m()`);
    richProblems(v.symbol, `variables[${i}].symbol`, out);
    richProblems(v.meaning, `variables[${i}].meaning`, out);
    if (v.control !== undefined) need(/^[a-zA-Z][a-zA-Z0-9]*$/.test(v.control), `variables[${i}].control is not a control id`);
  });
  need(list(content.variables).some((v) => v.control), 'no variable is linked to a control');

  const ex = content.example;
  if (!ex) out.push('worked example missing');
  else {
    need(typeof ex.title === 'string' && ex.title, 'example.title missing');
    need(list(ex.steps).length >= 2, 'the worked example needs at least two steps');
    list(ex.steps).forEach((s, i) => richProblems(s, `example.steps[${i}]`, out));
    richProblems(ex.result, 'example.result', out);
    need(typeof ex.check === 'function', 'example.check() missing: every worked example is recomputed');
  }

  const p = content.proof;
  if (!p) out.push('proof or derivation missing');
  else {
    need(Object.hasOwn(PROOF_KINDS, p.kind), `proof.kind must be one of ${Object.keys(PROOF_KINDS).join(', ')}`);
    need(typeof p.title === 'string' && p.title, 'proof.title missing');
    richProblems(p.claim, 'proof.claim', out);
    need(list(p.hypotheses).length >= 1, 'proof.hypotheses missing: say what is assumed');
    list(p.hypotheses).forEach((hyp, i) => richProblems(hyp, `proof.hypotheses[${i}]`, out));
    need(list(p.steps).length >= 2, 'proof needs at least two steps');
    list(p.steps).forEach((s, i) => richProblems(s.text, `proof.steps[${i}].text`, out));
    richProblems(p.conclusion, 'proof.conclusion', out);
  }

  need(list(content.proved).length >= 1, 'say what is proved');
  list(content.proved).forEach((t, i) => richProblems(t, `proved[${i}]`, out));
  need(list(content.simulated).length >= 1, 'say what is only simulated');
  list(content.simulated).forEach((t, i) => richProblems(t, `simulated[${i}]`, out));

  need(list(content.prerequisites).length >= 1, 'prerequisites missing');
  list(content.prerequisites).forEach((t, i) => richProblems(t, `prerequisites[${i}]`, out));

  need(list(content.related).length >= 1, 'related labs missing');
  list(content.related).forEach((r, i) => {
    need(r.lab !== content.lab, `related[${i}] points at the lab itself`);
    if (labIds.length) need(labIds.includes(r.lab), `related[${i}]: no lab called ${r.lab}`);
    richProblems(r.why, `related[${i}].why`, out);
  });

  const sources = list(content.sources);
  need(sources.length >= 2, 'at least two sources');
  sources.forEach((s, i) => {
    need(typeof s.authors === 'string' && s.authors, `sources[${i}].authors missing`);
    need(Number.isInteger(s.year) && s.year > 1500 && s.year < 2100, `sources[${i}].year missing`);
    need(typeof s.title === 'string' && s.title, `sources[${i}].title missing`);
    need(typeof s.where === 'string' && s.where, `sources[${i}].where missing (journal, publisher or book)`);
    if (s.url !== undefined) need(/^https:\/\/[^\s]+$/.test(s.url), `sources[${i}].url must be an https link`);
  });

  const a = content.application;
  if (!a) out.push('application missing');
  else {
    need(Object.hasOwn(APPLICATION_KINDS, a.kind), `application.kind must be one of ${Object.keys(APPLICATION_KINDS).join(', ')}`);
    richProblems(a.text, 'application.text', out);
    if (a.kind === 'documented') need(Number.isInteger(a.source) && a.source >= 1 && a.source <= sources.length, 'a documented application must point at one of the sources (1-based)');
  }
  return out;
}

/** Run a worked example's check without letting it throw. Returns { ok, detail }. */
export function runCheck(example) {
  try {
    const result = example.check();
    if (result && typeof result === 'object') return { ok: result.ok === true, detail: String(result.detail ?? '') };
    return { ok: result === true, detail: '' };
  } catch (error) {
    return { ok: false, detail: `the check itself failed: ${error?.message ?? error}` };
  }
}

// ---------- links that carry a lab's settings

const MAX_LINK = 4000;

/**
 * The part after # for a link that opens a lab with these settings. Any of seed, params,
 * palette and camera may be left out. The moving state is not carried: the run starts from
 * the seed, which replays the same way everywhere.
 */
export function encodeLink({ seed, params, palette, camera } = {}) {
  const q = new URLSearchParams();
  if (seed !== undefined && seed !== null && String(seed) !== '') q.set('seed', String(seed));
  for (const [id, value] of Object.entries(params ?? {})) {
    if (typeof value === 'number' && Number.isFinite(value)) q.set(`p.${id}`, String(Number(value.toPrecision(12))));
    else if (typeof value === 'boolean' || typeof value === 'string') q.set(`p.${id}`, String(value));
  }
  if (palette) q.set('pal', String(palette));
  if (camera && typeof camera === 'object') {
    const text = JSON.stringify(camera);
    if (text.length < 1500) q.set('cam', text);
  }
  return q.toString();
}

function linkValue(spec, text) {
  if (spec.type === 'toggle') return text === 'true' ? true : text === 'false' ? false : undefined;
  if (spec.type === 'select') {
    const option = spec.options.find((o) => String(o.value) === text);
    return option ? option.value : undefined;
  }
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) ? n : undefined;
}

/**
 * Read a settings link. Returns null when the hash carries no settings, otherwise
 * { seed, params, palette, camera } with params clamped to the lab's controls and anything
 * unknown dropped. Never throws, whatever the hash holds.
 */
export function decodeLink(hash, { specs = [] } = {}) {
  try {
    const text = String(hash ?? '').replace(/^#/, '');
    if (!text || text.length > MAX_LINK || !/(^|&)(seed|pal|cam|p\.[^=&]+)=/.test(text)) return null;
    const q = new URLSearchParams(text);
    const out = { seed: null, params: null, palette: null, camera: null };
    const seed = q.get('seed');
    if (seed !== null && seed.trim() !== '') out.seed = seed.trim().slice(0, 64);
    const given = {};
    let any = false;
    for (const spec of specs) {
      const raw = q.get(`p.${spec.id}`);
      if (raw === null) continue;
      const value = linkValue(spec, raw);
      if (value !== undefined) { given[spec.id] = value; any = true; }
    }
    if (any) out.params = normalizeParams(specs, given);
    const pal = q.get('pal');
    if (pal !== null && paletteById(pal).id === pal) out.palette = pal;
    const cam = q.get('cam');
    if (cam !== null && cam.length < 1500) {
      try {
        const parsed = JSON.parse(cam);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) out.camera = parsed;
      } catch {
        // A damaged view is dropped; the rest of the link still applies.
      }
    }
    return out.seed === null && !out.params && !out.palette && !out.camera ? null : out;
  } catch {
    return null;
  }
}

/** A lab page address with settings attached. */
export const labLink = (href, state) => {
  const tail = state ? encodeLink(state) : '';
  return tail ? `${href}#${tail}` : href;
};
