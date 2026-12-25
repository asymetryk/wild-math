// The way in: the Start here walkthrough, the short default page, and a fresh start each
// time a lab is opened from the gallery (with the earlier run on offer).

import { check, evaluate, tap, device, goto, reload, labReady, sleep, freshBrowser, section, shot, finish, newcomer } from './harness.mjs';

// A true first visit: nothing stored, and the lab opened from the gallery rather than reloaded.
const firstVisit = async (path) => { await goto(path); await evaluate('localStorage.clear()'); await goto('index.html'); await goto(path); };
const params = () => evaluate('window.wildMath.getParams()');
const guideStep = () => evaluate("document.querySelector('.card.guide').dataset.step");
const visible = (selector) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => e.checkVisibility()).length`);

section('first visit, desktop');
await device({ width: 1366, height: 700, mobile: false });
await freshBrowser('labs/lorenz.html');
await labReady({ unfold: false });
await sleep(400);
check('the walkthrough card is the first thing in the settings column', await evaluate("document.querySelector('.lab-panel').firstElementChild.classList.contains('guide')") && (await guideStep()) === '0');
check('the optional cards start folded', (await evaluate("[...document.querySelectorAll('details.card')].filter((d) => d.open).length")) === 0, String(await evaluate("document.querySelectorAll('details.card').length")));
check('only the main controls are on show', (await visible('.lab-panel .field')) === 3, String(await visible('.lab-panel .field')));
const pageHeight = await evaluate('document.documentElement.scrollHeight');
check('the page opens short: under three windows tall', pageHeight < 3 * 700, `${pageHeight} px`);
await shot('start-here-desktop');

section('the walkthrough');
await tap('.card.guide .btn', 'Show me');
let p = await params();
check('step 1 sets the lab up: gentle heating', (await guideStep()) === '1' && p.rho === 0.5, JSON.stringify(p));
await tap('.card.guide .btn.primary');
p = await params();
check('Next moves to step 2 and sets it up', (await guideStep()) === '2' && p.rho === 10, JSON.stringify(p));
await evaluate('window.wildMath.setParams({ rho: 30 })');
await tap('.card.guide .guide-set');
check('“Set it up again” puts the step back', (await params()).rho === 10);
await tap('.card.guide .btn', 'Back');
check('Back returns to step 1 and its settings', (await guideStep()) === '1' && (await params()).rho === 0.5);
for (let i = 0; i < 3; i++) await tap('.card.guide .btn.primary');
check('after the last step the card says what you should have found', (await guideStep()) === '4' && (await visible('.card.guide .found')) === 1);
await tap('.card.guide .btn.primary');
check('Done folds the card to one line', (await guideStep()) === '-1' && (await visible('.card.guide .btn')) >= 1);
await evaluate('window.wildMath.persist()');
await reload();
await labReady({ unfold: false });
check('a finished walkthrough stays folded after a reload', (await guideStep()) === '-1');
await tap('.card.guide .btn', 'Show the walkthrough');
check('and can be opened again', (await guideStep()) === '0');

section('a fresh start from the gallery');
await evaluate('window.wildMath.setParams({ rho: 40 })');
await sleep(200);
await evaluate('window.wildMath.persist()');
await reload();
await labReady({ unfold: false });
check('a reload keeps the run in progress', (await params()).rho === 40);
await goto('index.html');
await goto('labs/lorenz.html');
await labReady({ unfold: false });
await sleep(2600);
check('opened again from the gallery, the lab starts from the beginning', (await params()).rho === 28, JSON.stringify(await params()));
check('and offers the earlier run', (await visible('.guide-resume')) === 1);
await goto('index.html');
await goto('labs/lorenz.html');
await labReady({ unfold: false });
check('just watching the fresh run did not write over the earlier one', (await visible('.guide-resume')) === 1);
await tap('.guide-resume');
await sleep(300);
check('“Continue where you left off” brings it back', (await params()).rho === 40 && (await visible('.guide-resume')) === 0, JSON.stringify(await params()));

section('levels: the cipher labs open on a gentle first level');
await newcomer();
await device({ width: 1366, height: 700, mobile: false });
await firstVisit('labs/crack-the-key.html');
await labReady({ unfold: false });
await sleep(400);
const level = () => evaluate("document.querySelector('.lab').dataset.level");
p = await params();
check('Crack the key opens on level 1: a 26-key lock with the machine off', (await level()) === '1' && (await guideStep()) === '1' && p.cipher === 'caesar' && p.cracker === false, JSON.stringify(p));
check('level 1 holds back the controls, the presets and the advanced folds', (await visible('.lab-panel .field')) === 0 && (await visible('.presets-card, .lab-panel details.card, .ck-trip, .ck-scale')) === 0, `${await visible('.lab-panel .field')} fields`);
check('the picture and the Try button are on show', (await visible('.stage canvas')) === 1 && (await visible('#ck-try')) === 1);
const levelHeight = await evaluate('document.documentElement.scrollHeight');
check('level 1 fits in about one window', levelHeight < 1.5 * 700, `${levelHeight} px`);
await shot('levels-crack-1');
await evaluate(`(() => { const sim = window.wildMath.getSim(); sim.tryKey(sim.puzzle.secret); window.wildMath.requestDraw?.(); })()`);
await sleep(900);
check('finding the key by hand says the level is won', (await visible('.guide-won')) === 1, await evaluate("document.querySelector('.guide-won')?.textContent ?? ''"));
await tap('.card.guide .btn.primary');
p = await params();
check('level 2 switches the machine on and shows two controls', (await level()) === '2' && p.cracker === true && p.cipher === 'caesar' && (await visible('.lab-panel .field')) === 2, JSON.stringify(p));
await tap('.card.guide .btn.primary');
p = await params();
check('level 3 is the 16-key lock with three controls', (await level()) === '3' && p.cipher === 'saes' && p.bits === 4 && (await visible('.lab-panel .field')) === 3, JSON.stringify(p));
await evaluate('window.wildMath.persist()');
await goto('index.html');
await goto('labs/crack-the-key.html');
await labReady({ unfold: false });
p = await params();
check('coming back later carries on at the level reached', (await level()) === '3' && p.bits === 4 && p.cipher === 'saes', JSON.stringify(p));
for (let i = 0; i < 3; i++) await tap('.card.guide .btn.primary');
check('the last level brings the real-size meter back', (await level()) === '6' && (await visible('.ck-scale')) === 1 && (await visible('.ck-trip')) === 0);
await tap('.card.guide .btn.primary');
await tap('.card.guide .btn.primary');
check('after the levels everything is on show', (await level()) === 'all' && (await guideStep()) === '-1' && (await visible('.presets-card')) === 1 && (await visible('.ck-trip')) === 1 && (await visible('.lab-panel .field')) >= 3);
await firstVisit('labs/crack-the-key.html');
await labReady({ unfold: false });
await tap('.card.guide .btn', 'Skip the levels');
check('“Skip the levels” shows everything at once', (await level()) === 'all' && (await visible('.presets-card')) === 1);
await firstVisit('labs/crack-the-key.html');
await goto('index.html');
await goto('labs/crack-the-key.html#p.bits=10');
await labReady({ unfold: false });
p = await params();
check('a settings link opens the whole lab, not a level', (await level()) === 'all' && p.bits === 10, JSON.stringify(p));

await firstVisit('labs/tiny-rsa.html');
await labReady({ unfold: false });
await sleep(400);
p = await params();
check('RSA opens on level 1: a small N, no eavesdropper, no map', (await level()) === '1' && p.size === 6 && p.cracker === false && p.map === false && (await visible('.lab-panel .field')) === 0 && (await visible('.rsa-letters, .rsa-secrets, .rsa-scale')) === 0, JSON.stringify(p));
check('the guess box is on show', (await visible('#rsa-guess')) === 1);
await sleep(2500);
await evaluate(`(() => { const sim = window.wildMath.getSim(); sim.guess(sim.key.p); })()`);
await sleep(900);
check('splitting N by hand says the level is won', (await visible('.guide-won')) === 1);
await shot('levels-rsa-1');
await device({ width: 390, height: 844, mobile: true });
await firstVisit('labs/crack-the-key.html');
await labReady({ unfold: false });
await sleep(400);
check('phone: level 1 has no sideways scroll and the Try button is on show', (await level()) === '1' && (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0 && (await visible('#ck-try')) === 1);
await shot('levels-crack-phone');

section('a tab left alone');
await device({ width: 1366, height: 700, mobile: false });
await freshBrowser('labs/lorenz.html');
await labReady({ unfold: false });
await evaluate('window.wildMath.setParams({ rho: 40 })');
await evaluate('window.wildMathAwayMs = 0');
await evaluate(`(() => { for (const state of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value: state, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); } })()`);
await sleep(300);
check('back after a long time away, the lab has started again and offers the old run', (await params()).rho === 28 && (await visible('.guide-resume')) === 1, JSON.stringify(await params()));
await tap('.guide-resume');
await sleep(300);
check('and the old run comes back on request', (await params()).rho === 40);
await evaluate('delete window.wildMathAwayMs');
await evaluate('window.wildMath.setParams({ rho: 35 })');
await evaluate(`(() => { for (const state of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value: state, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); } })()`);
await sleep(300);
check('a short look at another tab changes nothing', (await params()).rho === 35);

section('first visit, phone');
await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/kuramoto.html');
await labReady({ unfold: false });
await sleep(400);
check('phone: walkthrough first, optional cards folded, no sideways scroll', (await guideStep()) === '0' && (await evaluate("[...document.querySelectorAll('details.card')].filter((d) => d.open).length")) === 0 && (await evaluate('document.documentElement.scrollWidth - innerWidth')) <= 0);
await tap('details.card.music > summary');
check('a folded card opens on a tap', await evaluate("document.querySelector('details.card.music').open") && (await visible('#music-tempo')) === 1);
const small = await evaluate("[...document.querySelectorAll('.card.guide .btn, details.card > summary, .more-controls > summary')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length");
check('every new button and fold is at least 44 px tall', small === 0, String(small));
await shot('start-here-phone');

section('the gallery');
await device({ width: 1366, height: 800, mobile: false });
await goto('index.html');
await evaluate("new Promise((r) => { const t = setInterval(() => { if (document.querySelectorAll('#gallery li').length) { clearInterval(t); r(); } }, 50); })");
const g = await evaluate(`({
  starters: [...document.querySelectorAll('#starters a.lab-card')].map((a) => a.getAttribute('href')),
  startersFirst: document.querySelector('#starters').compareDocumentPosition(document.querySelector('#gallery')) & Node.DOCUMENT_POSITION_FOLLOWING,
  tags: [...document.querySelectorAll('#gallery .tag.level')].map((t) => t.textContent),
  cards: document.querySelectorAll('#gallery li').length,
  overflow: document.documentElement.scrollWidth - window.innerWidth,
})`);
check('“Start with these” comes first and names three easy labs', g.starters.length === 3 && g.starters[0] === 'labs/kuramoto.html' && g.startersFirst > 0, JSON.stringify(g.starters));
check('every card says how hard it is', g.cards === 16 && g.tags.length === 16 && g.tags.every((t) => ['Easy', 'Medium', 'Harder'].includes(t)), g.tags.join(', '));
const inked = (selector) => evaluate(`[...document.querySelectorAll('${selector} .card-art canvas')].map((c) => { const k = document.createElement('canvas'); k.width = 80; k.height = 45; const x = k.getContext('2d'); x.drawImage(c, 0, 0, 80, 45); return [...x.getImageData(0, 0, 80, 45).data].filter((v, i) => i % 4 === 3 && v > 40).length; })`);
const first = await inked('#gallery');
await sleep(700);
const second = await inked('#gallery');
check('every card has a picture, and none of them moves', first.length === 16 && first.every((n) => n > 5) && JSON.stringify(first) === JSON.stringify(second), JSON.stringify(first));
await shot('gallery-desktop');
await device({ width: 390, height: 844, mobile: true });
await goto('index.html');
await sleep(500);
check('phone: the gallery has no sideways scroll', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await shot('gallery-phone');

finish();
