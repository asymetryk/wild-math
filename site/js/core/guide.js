// The "Start here" card: a lab's challenge (core/explore.js) told one step at a time. Each
// step that names settings sets the lab up when you arrive at it. The card can be skipped,
// remembers that it was finished, and offers to pick up the last visit's run.

import { h } from './dom.js';
import { rich } from './explorer.js';

const KEY = (labId) => `wildmath:guide:${labId}`;

/**
 * @param {object} options
 *   labId, content   the lab's id and explorer content (question, challenge)
 *   api              the frame API: setParams, announce
 *   storage          where "finished" is remembered
 *   previous         null, or { resume() } when an earlier run can be continued
 *   arrival          'fresh' (opened from the gallery), 'reload', or 'opened' (a link or a saved piece)
 *   onLevel          told which level is on show, or null when nothing is held back
 *
 * A challenge marked `levels: true` is a ladder: the page opens on level 1 with the lab set
 * up for it, each level shows only the controls it names (`basic`), and a level can say when
 * it has been won (`done(sim)`, `won`). The level reached is remembered.
 */
export function createGuide({ labId, content, api, storage, previous = null, arrival = 'fresh', onLevel = () => {} }) {
  const steps = content.challenge.steps;
  const levelled = Boolean(content.challenge.levels);
  const noun = levelled ? 'Level' : 'Step';
  // What each step sets, on top of every step before it.
  const upTo = [];
  let settings = {};
  for (const step of steps) {
    if (step.set) settings = { ...settings, ...step.set };
    upTo.push(step.set ? { ...settings } : null);
  }
  const recall = () => { try { return storage.getItem(KEY(labId)); } catch { return null; } };
  const remember = (value) => { try { storage.setItem(KEY(labId), value); } catch { /* not kept */ } };

  // -1 folded away, 0 the opening question, 1..n the steps, n + 1 what you should have found
  const kept = recall();
  let at = kept === 'done' ? -1 : 0;
  if (levelled && kept !== 'done') {
    // A link or a saved piece shows everything; otherwise carry on at the level last reached.
    at = arrival === 'opened' ? -1 : Math.min(steps.length, Math.max(1, Number(/^at:(\d+)$/.exec(kept ?? '')?.[1] ?? 1)));
  }
  let watching = 0;
  let resume = previous;

  const card = h('section', { class: 'card guide', 'aria-label': 'Start here' });
  const button = (label, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, onclick }, label);

  function setUp(index, { say = true } = {}) {
    if (!upTo[index]) return;
    api.setParams(upTo[index]);
    if (say) api.announce(`${noun} ${index + 1} set up.`, { quiet: true });
  }

  function go(next) {
    at = next;
    if (at >= 1 && at <= steps.length) setUp(at - 1);
    if (at === -1) remember('done');
    else if (levelled && at >= 1 && at <= steps.length) remember(`at:${at}`);
    render();
    // Keep the keyboard where the reader is: on the card's main button.
    card.querySelector('.btn.primary, .btn')?.focus({ preventScroll: true });
  }

  const resumeButton = () => (resume
    ? button('Continue where you left off', () => { const r = resume; resume = null; r.resume(); render(); }, 'btn guide-resume')
    : null);

  function render() {
    card.dataset.step = String(at);
    clearInterval(watching);
    const level = levelled && at >= 1 && at <= steps.length;
    onLevel(level ? { index: at, last: at === steps.length, basic: steps[at - 1].basic ?? null } : null);
    if (at === -1) {
      card.replaceChildren(h('div', { class: 'row wrap guide-folded' },
        button('Show the walkthrough', () => go(0)), resumeButton()));
      return;
    }
    if (at === 0) {
      card.replaceChildren(
        h('h2', {}, 'Start here'),
        h('p', { class: 'lead' }, rich(content.question)),
        h('p', {}, rich(content.challenge.goal)),
        h('div', { class: 'row wrap' },
          button(levelled ? 'Start at level 1' : `Show me (${steps.length} steps)`, () => go(1), 'btn primary'),
          resumeButton(),
          button('Skip', () => go(-1), 'btn quiet')));
      return;
    }
    if (at > steps.length) {
      card.replaceChildren(
        h('h2', {}, 'What you should have found'),
        h('p', { class: 'found' }, rich(content.challenge.success)),
        h('p', { class: 'hint' }, 'Now it is yours: move any control, or try the presets. Everything else on this page is optional.'),
        h('div', { class: 'row wrap' },
          button('Done', () => go(-1), 'btn primary'),
          button('Back', () => go(steps.length)),
          button('Start again', () => go(1), 'btn quiet')));
      return;
    }
    const index = at - 1;
    card.replaceChildren(
      h('h2', {}, `${noun} ${at} of ${steps.length}${steps[index].title ? `: ${steps[index].title}` : ''}`),
      h('p', { class: 'guide-text' }, rich(steps[index].do)),
      steps[index].done ? h('p', { class: 'guide-won', role: 'status', hidden: true }) : null,
      upTo[index] ? h('p', { class: 'hint' }, `The lab has been set up for this ${noun.toLowerCase()}.`) : null,
      h('div', { class: 'row wrap' },
        button(at === steps.length ? 'What should I have found?' : 'Next', () => go(at + 1), 'btn primary'),
        upTo[index] ? button('Set it up again', () => setUp(index), 'btn guide-set') : null,
        button('Back', () => go(at - 1)),
        button(levelled ? 'Skip the levels' : 'Skip', () => go(-1), 'btn quiet')));
    if (steps[index].done) {
      // Say so when the level has been won.
      const line = card.querySelector('.guide-won');
      const look = () => {
        if (!steps[index].done(api.getSim())) return;
        clearInterval(watching);
        line.textContent = steps[index].won ?? 'Done. Press Next.';
        line.hidden = false;
      };
      watching = setInterval(look, 400);
    }
  }
  render();

  return {
    node: card,
    get step() { return at; },
    /** The settings the page should open with: the level's, when a fresh visit starts on one. */
    opening: levelled && arrival === 'fresh' && at >= 1 ? upTo[at - 1] : null,
    /** Put the current step's settings back (the page was reset under the card). */
    reapply() { if (at >= 1 && at <= steps.length) setUp(at - 1, { say: false }); },
    /** A new earlier run to offer (the page came back from the browser's history). */
    offer(next) { resume = next; render(); },
  };
}
