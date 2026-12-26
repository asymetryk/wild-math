// The proofs page: every lab's explorer content in one place, readable without running a lab.

import { LABS } from './core/registry.js';
import { EXPLORE } from './explore/all.js';
import { h } from './core/dom.js';
import { renderExplore, rich } from './core/explorer.js';

const list = document.getElementById('proofs');
const nav = document.getElementById('proofs-nav');
const sections = new Map();
let agreed = 0;

for (const lab of LABS) {
  const content = EXPLORE.find((c) => c.lab === lab.id);
  if (!content) continue;
  const live = lab.status === 'live' && lab.href;
  const body = h('div', { class: 'explore' });
  const section = h('details', { class: 'card explore-lab', id: lab.id },
    h('summary', {}, h('span', {}, lab.title), h('span', { class: live ? 'tag live' : 'tag' }, live ? 'Play now' : 'Lab planned')),
    live ? h('p', { class: 'explore-open' }, h('a', { class: 'btn small', href: lab.href }, 'Open the lab where you left it')) : null,
    body);
  const { checked } = renderExplore(body, content, { labs: LABS, root: '' });
  if (checked.ok) agreed += 1;
  section.dataset.check = checked.ok ? 'ok' : 'fail';
  sections.set(lab.id, section);
  list.append(section);
  nav.append(h('li', {}, h('a', { href: `#${lab.id}` }, lab.title)));
}

const summary = document.getElementById('check-summary');
summary.replaceChildren(...rich(agreed === sections.size
  ? `All ${sections.size} worked examples were recomputed in your browser just now, and all ${agreed} agree with the text.`
  : `${agreed} of ${sections.size} worked examples agree with the text. The ones that do not are marked.`));
summary.dataset.agreed = String(agreed);

/** Open the lab named in the address, and whatever holds a linked source or proof. */
function openFromHash() {
  let id;
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return; // a damaged link: show the page as usual
  }
  if (!id) return;
  const target = document.getElementById(id);
  if (!target) return;
  for (let el = target; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
  target.scrollIntoView();
}
addEventListener('hashchange', openFromHash);
openFromHash();
if (!list.querySelector('details[open]')) list.querySelector('details').open = true;
