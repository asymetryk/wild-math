// The math and proof explorer, part two: turns a lab's explorer content (core/explore.js)
// into the page. Used inside every lab, where equations are wired to the live controls, and
// on the proofs page, where the same content is read without a lab running.

import { h } from './dom.js';
import { PROOF_KINDS, APPLICATION_KINDS, runCheck, labLink, plainText } from './explore.js';

/** Rich text to DOM nodes. Mathematics is shown as written and read aloud from its spoken form. */
export function rich(value) {
  if (value == null) return [];
  if (typeof value === 'string') return [document.createTextNode(value)];
  if (Array.isArray(value)) return value.flatMap(rich);
  if (typeof value.m === 'string') {
    // The markup comes from files in this repo and is limited to sup, sub, i and b by the tests.
    return [h('span', { class: 'math', role: 'math', 'aria-label': value.say, html: value.m })];
  }
  return [];
}

const para = (value, attrs = {}) => h('p', attrs, rich(value));
const items = (tag, values, attrs = {}) => h(tag, attrs, values.map((v) => h('li', {}, rich(v))));

/** A copy of one of the lab's controls, placed beside the equation it belongs to. */
function linkedControl(spec, api, labId) {
  const id = `eq-${labId}-${spec.id}`;
  const output = h('output', { for: id });
  let input;
  if (spec.type === 'select') {
    input = h('select', { id, onchange: () => api.setParams({ [spec.id]: input.value }) },
      spec.options.map((o) => h('option', { value: String(o.value) }, o.label)));
  } else if (spec.type === 'toggle') {
    input = h('input', { type: 'checkbox', id, onchange: () => api.setParams({ [spec.id]: input.checked }) });
  } else {
    input = h('input', { type: 'range', id, min: spec.min, max: spec.max, step: spec.step, oninput: () => api.setParams({ [spec.id]: input.value }) });
  }
  const sync = (params) => {
    const value = params[spec.id];
    if (spec.type === 'toggle') { input.checked = value; output.textContent = value ? 'on' : 'off'; return; }
    input.value = String(value);
    if (spec.type === 'select') return;
    const text = spec.format ? spec.format(value, params) : String(value);
    output.textContent = text;
    input.setAttribute('aria-valuetext', text);
  };
  const node = h('div', { class: 'linked', 'data-linked': spec.id },
    h('div', { class: 'field-head' }, h('label', { for: id }, spec.label), spec.type === 'select' ? null : output), input);
  return { node, sync };
}

/**
 * Render one lab's explorer content into `el`.
 *
 * @param {HTMLElement} el
 * @param {object} content   the lab's explorer content
 * @param {object} options
 *   api, specs   inside a lab: the frame API and the lab's params, so equations get live controls
 *   labs         the registry, for links to related labs
 *   root         path from this page to the site root ('' or '../')
 *   experiment   optional (el) => void that fills a hands-on section placed before the proof
 */
export function renderExplore(el, content, { api = null, specs = [], labs = [], root = '', experiment = null } = {}) {
  const inLab = Boolean(api);
  const entry = (id) => labs.find((l) => l.id === id) ?? null;
  const self = entry(content.lab);
  const live = (lab) => lab?.status === 'live' && lab.href;
  const key = `ex-${content.lab}`;
  const syncers = [];

  // ----- challenge
  const stepNodes = [];
  let settings = {};
  content.challenge.steps.forEach((step, index) => {
    if (step.set) settings = { ...settings, ...step.set };
    const upTo = { ...settings };
    let action = null;
    if (step.set && inLab) {
      action = h('button', {
        type: 'button', class: 'btn small', 'data-step': String(index + 1),
        onclick: () => {
          api.setParams(upTo);
          api.announce(`Step ${index + 1} set up.`, { quiet: true });
        },
      }, 'Set this up');
    } else if (step.set && live(self)) {
      action = h('a', { class: 'btn small', 'data-step': String(index + 1), href: labLink(root + self.href, { params: upTo }) }, 'Open the lab like this');
    }
    stepNodes.push(h('li', {}, h('span', {}, rich(step.do)), action ? h('span', { class: 'step-action' }, action) : null));
  });

  // ----- variables, with a live control where the lab has one
  const variableRows = content.variables.map((variable) => {
    const spec = variable.control ? specs.find((s) => s.id === variable.control) : null;
    let extra = null;
    if (spec && inLab) {
      const control = linkedControl(spec, api, content.lab);
      syncers.push(control.sync);
      extra = control.node;
    } else if (variable.control) {
      extra = h('p', { class: 'hint' }, 'A control in the lab.');
    }
    return h('div', { class: variable.control ? 'variable has-control' : 'variable' },
      h('dt', {}, rich(variable.symbol)), h('dd', {}, h('span', {}, rich(variable.meaning)), extra));
  });

  // ----- worked example, recomputed here and now
  const outcome = runCheck(content.example);
  const checkLine = h('p', { class: outcome.ok ? 'check ok' : 'check bad', 'data-check': outcome.ok ? 'ok' : 'fail' },
    h('strong', {}, outcome.ok ? 'Checked. ' : 'This example failed its own check. '),
    outcome.ok ? 'Your browser recomputed these numbers just now' : 'Please treat the numbers above with suspicion',
    outcome.detail ? `: ${outcome.detail}.` : '.');

  // ----- proof
  const proof = content.proof;
  const kindLabel = PROOF_KINDS[proof.kind];
  const proofNode = h('details', { class: `proof kind-${proof.kind}`, id: `${key}-proof` },
    h('summary', {}, h('span', { class: `badge kind-${proof.kind}` }, kindLabel), ' ', proof.title),
    h('h4', {}, 'Claim'), para(proof.claim),
    h('h4', {}, 'What is assumed'), items('ul', proof.hypotheses),
    h('h4', {}, proof.kind === 'proof' ? 'Proof' : proof.kind === 'derivation' ? 'Derivation' : 'The evidence'),
    h('ol', { class: 'proof-steps' }, proof.steps.map((step) =>
      h('li', {}, step.title ? h('strong', {}, `${step.title}. `) : null, rich(step.text)))),
    h('h4', {}, 'So'), para(proof.conclusion));

  // ----- related labs
  const related = content.related.map((r) => {
    const lab = entry(r.lab);
    const name = lab?.title ?? r.lab;
    const link = live(lab)
      ? h('a', { href: root + lab.href }, name)
      : h('span', {}, name, h('span', { class: 'tag quiet' }, 'planned'));
    return h('li', {}, link, ': ', rich(r.why));
  });

  // ----- application and sources
  const app = content.application;
  const sourceRef = app.kind === 'documented' && app.source ? h('a', { href: `#${key}-source-${app.source}`, class: 'cite' }, ` [${app.source}]`) : null;
  const sources = content.sources.map((s, i) =>
    h('li', { id: `${key}-source-${i + 1}` },
      `${s.authors} (${s.year}). `, h('cite', {}, s.title), `. ${s.where}.`,
      s.url ? [' ', h('a', { href: s.url, rel: 'noopener noreferrer external' }, 'Link')] : null));

  const experimentSlot = experiment ? h('div', { class: 'experiment' }) : null;

  const parts = [
    para(content.question, { class: 'lead' }),

    h('h3', {}, 'Challenge'),
    para(content.challenge.goal),
    h('ol', { class: 'challenge-steps' }, stepNodes),
    h('p', { class: 'found' }, h('strong', {}, 'What you should find. '), rich(content.challenge.success)),

    h('h3', {}, 'The picture'),
    content.intuition.map((p) => para(p)),

    h('h3', {}, content.equations.length > 1 ? 'The equations' : 'The equation'),
    content.equations.map((eq) => h('figure', { class: 'equation' },
      h('p', { class: 'formula' }, rich(eq.math)), h('figcaption', {}, rich(eq.caption)))),
    h('h4', {}, 'What the letters mean'),
    inLab && syncers.length ? h('p', { class: 'hint' }, 'The sliders here are the lab’s own controls: move one and the picture follows.') : null,
    h('dl', { class: 'variables' }, variableRows),

    h('h3', {}, 'Worked example'),
    h('p', { class: 'example-title' }, content.example.title),
    items('ol', content.example.steps, { class: 'example-steps' }),
    para(content.example.result, { class: 'example-result' }),
    checkLine,

    experimentSlot ? [h('h3', {}, 'Try it'), experimentSlot] : null,

    h('h3', {}, proof.kind === 'proof' ? 'Proof' : proof.kind === 'derivation' ? 'Derivation' : 'Evidence'),
    proofNode,

    h('h3', {}, 'Proved, or only simulated?'),
    h('h4', {}, 'Proved'), items('ul', content.proved, { class: 'proved' }),
    h('h4', {}, 'Simulated or approximate'), items('ul', content.simulated, { class: 'simulated' }),

    h('h3', {}, 'Before you start'),
    items('ul', content.prerequisites),

    h('h3', {}, 'Related labs'),
    h('ul', { class: 'related' }, related),
    inLab ? h('p', {}, h('a', { href: `${root}proofs.html#${content.lab}` }, 'Every lab’s maths on one page')) : null,

    h('h3', {}, 'Where it is used'),
    h('p', {}, h('span', { class: `badge use-${app.kind}` }, APPLICATION_KINDS[app.kind]), ' ', rich(app.text), sourceRef),

    h('h3', {}, 'Sources'),
    h('ol', { class: 'sources' }, sources),
  ];
  el.append(...parts.flat(Infinity).filter(Boolean));

  if (experimentSlot) experiment(experimentSlot);
  if (inLab) {
    const sync = () => { const params = api.getParams(); syncers.forEach((fn) => fn(params)); };
    api.onChange?.(sync);
    sync();
  }
  return { checked: outcome, summary: plainText(content.question) };
}
