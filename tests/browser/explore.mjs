// Wild Math 04: the math and proof explorer. Content is shown in the lab and on the proofs
// page, equations are wired to the lab's controls, worked examples are recomputed in the
// browser, the mathematics is readable by a screen reader, and links carry the lab's state.

import { pageErrors, check, evaluate, tap, press, shot, device, goto, reload, labReady, sleep, setControl, freshBrowser, waitFor, section, finish, BASE } from './harness.mjs';

const state = () => evaluate(`({ params: window.wildMath.getParams(), seed: window.wildMath.getSeed(), palette: window.wildMath.getPalette().id, time: window.wildMath.getSim().time, paused: window.wildMath.paused })`);
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/kuramoto.html');
await labReady();

// ---------------------------------------------------------------- content in the lab
section('explorer inside the lab');
await tap('details.lesson > summary');
const parts = await evaluate(`[...document.querySelectorAll('.lesson-body > h3')].map((e) => e.textContent)`);
check('the explorer has every part', ['Challenge', 'The picture', 'The equations', 'Worked example', 'Try it', 'Proof', 'Proved, or only simulated?', 'Before you start', 'Related labs', 'Where it is used', 'Sources'].every((p) => parts.includes(p)), parts.join(' | '));
check('the worked example was recomputed in this browser and agrees', (await evaluate("document.querySelector('.lesson-body .check').dataset.check")) === 'ok' && /R = 0\.333333, 1\.000000 and 0\.000000/.test(await text('.lesson-body .check')), await text('.lesson-body .check'));
const maths = await evaluate(`[...document.querySelectorAll('.lesson-body .math')].map((e) => ({ role: e.getAttribute('role'), label: e.getAttribute('aria-label') || '' }))`);
check('every formula is marked as mathematics with a spoken form', maths.length > 20 && maths.every((x) => x.role === 'math' && x.label.length > 0), `${maths.length} formulas`);
check('the variables are defined, three of them with live controls', (await evaluate("document.querySelectorAll('.variables .variable').length")) === 7 && (await evaluate("[...document.querySelectorAll('.variables [data-linked]')].map((e) => e.dataset.linked).join()")) === 'coupling,count,spread');
check('sources are cited and the application is labelled', (await evaluate("document.querySelectorAll('.sources li').length")) >= 3 && /Documented use/.test(await text('.lesson-body .badge.use-documented')));
check('proved and simulated are listed apart', (await evaluate("document.querySelectorAll('ul.proved li').length")) >= 1 && (await evaluate("document.querySelectorAll('ul.simulated li').length")) >= 1 && /Heun/.test(await text('ul.simulated')));

// ---------------------------------------------------------------- linked controls
section('equation controls are the lab controls');
await evaluate(`(() => { const el = document.querySelector('#eq-kuramoto-coupling'); el.value = '3.5'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
let s = await state();
check('moving the K slider beside the equation changes the lab', s.params.coupling === 3.5 && (await evaluate("document.querySelector('#param-coupling').value")) === '3.5' && (await text('[data-linked=coupling] output')) === '3.50', JSON.stringify(s.params));
await setControl('count', 77);
check('moving the lab slider updates the one beside the equation', (await evaluate("document.querySelector('#eq-kuramoto-count').value")) === '77' && (await text('[data-linked=count] output')) === '77');
await tap('.chip', 'Drift');
check('a preset updates the equation controls too', (await evaluate("document.querySelector('#eq-kuramoto-coupling').value")) === '0');

// ---------------------------------------------------------------- challenge
section('guided challenge');
await tap('.challenge-steps [data-step="3"]');
s = await state();
check('“Set this up” on step 3 applies that step and the ones before it', s.params.coupling === 2 && s.params.count === 120 && s.params.spread === 1, JSON.stringify(s.params));
await tap('.challenge-steps [data-step="1"]');
s = await state();
check('step 1 sets zero coupling', s.params.coupling === 0 && s.params.count === 120);

// ---------------------------------------------------------------- proof
section('expandable proof');
check('the proof starts folded and is labelled as a proof', (await evaluate("document.querySelector('details.proof').open")) === false && /^Proof/.test((await text('details.proof > summary')).trim()));
await tap('details.proof > summary');
check('opening it shows the claim, the assumptions, the steps and the conclusion', (await evaluate("document.querySelector('details.proof').open")) && (await evaluate("document.querySelectorAll('details.proof .proof-steps li').length")) === 4 && /What is assumed/.test(await text('details.proof')) && /every arrow points the same way/.test(await text('details.proof')));
await tap('.lesson-body .btn', 'Align all');
await sleep(200);
check('the hands-on part still works: Align all gives R = 1.000', /R = 1\.000/.test(await text('.lesson-result')));
check('no sideways scrolling with the explorer open', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0, String(await evaluate('document.documentElement.scrollWidth - window.innerWidth')));
const small = await evaluate(`[...document.querySelectorAll('.lesson-body button, .lesson-body a.btn, .lesson-body select, .lesson-body input, .lesson-body summary')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim().slice(0, 20))`);
check('explorer controls are at least 44 px tall', small.length === 0, small.join(', '));
await shot('phone-explorer');

// ---------------------------------------------------------------- state survives a trip to the proofs page
section('lab state is kept across the explorer pages');
await tap('.chip', 'Strong lock');
await setControl('spread', 0.6);
await tap('.swatch[data-palette="ember"]');
await sleep(600);
await evaluate('window.wildMath.pause()');
const before = await state();
await evaluate('window.wildMath.persist()');
await goto('proofs.html#kuramoto');
await waitFor("document.querySelectorAll('#proofs > details').length === 16");
check('the proofs page lists all sixteen labs', (await evaluate("document.querySelectorAll('#proofs-nav a').length")) === 16);
check('all sixteen worked examples recompute and agree', (await evaluate("document.querySelector('#check-summary').dataset.agreed")) === '16' && (await evaluate("document.querySelectorAll('#proofs > details[data-check=ok]').length")) === 16, await text('#check-summary'));
check('the lab named in the address is open', (await evaluate("document.querySelector('#kuramoto').open")) === true);
const pageMaths = await evaluate(`[...document.querySelectorAll('#proofs .math')].filter((e) => e.getAttribute('role') !== 'math' || !e.getAttribute('aria-label')).length`);
check('every formula on the page has a spoken form', pageMaths === 0 && (await evaluate("document.querySelectorAll('#proofs .math').length")) > 150);
const kinds = await evaluate(`[...document.querySelectorAll('#proofs details.proof > summary .badge')].map((e) => e.textContent)`);
check('each lab says whether it offers a proof, a derivation or evidence', kinds.length === 16 && kinds.every((k) => ['Proof', 'Derivation', 'Evidence, not a proof'].includes(k)), kinds.join(', '));
check('each lab cites at least two sources and labels its application', (await evaluate("[...document.querySelectorAll('#proofs > details')].every((d) => d.querySelectorAll('.sources li').length >= 2 && d.querySelector('[class*=use-]'))")) === true);
check('the recurrence lab carries the proof of Binet’s formula with the √5 explained', /Binet/.test(await text('#recurrences details.proof > summary')) && /discriminant/.test(await text('#recurrences details.proof')) && /φ − ψ = √5/.test(await text('#recurrences details.proof')));
const liveIds = await evaluate(`import('./js/core/registry.js').then((m) => m.LABS.filter((l) => l.status === 'live').map((l) => l.id))`);
const marks = await evaluate(`[...document.querySelectorAll('#proofs > details')].map((d) => ({ id: d.id, live: Boolean(d.querySelector('summary .tag.live')), links: d.querySelectorAll('a.btn').length }))`);
check('labs not built yet are marked as planned and offer no dead links', marks.every((x) => x.live === liveIds.includes(x.id) && (x.live ? x.links >= 1 : x.links === 0)), JSON.stringify(marks.filter((x) => x.live)));
check('no sideways scrolling on the proofs page', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0, String(await evaluate('document.documentElement.scrollWidth - window.innerWidth')));
await shot('phone-proofs');
await tap('#kuramoto .explore-open a');
await labReady();
let after = await state();
check('coming back from the proofs page starts the lab afresh and offers the earlier run', after.params.coupling !== before.params.coupling && (await evaluate("document.querySelectorAll('.guide-resume').length")) === 1, JSON.stringify(after.params));
await tap('.guide-resume');
await sleep(300);
after = await state();
check('“Continue where you left off” restores the lab exactly where it was', JSON.stringify(after.params) === JSON.stringify(before.params) && after.seed === before.seed && after.palette === 'ember' && Math.abs(after.time - before.time) < 1e-9 && after.paused, JSON.stringify({ before, after }));

// ---------------------------------------------------------------- deep links
section('links carry settings');
await goto('proofs.html#kuramoto');
await waitFor("document.querySelectorAll('#proofs > details').length === 16");
const href = await evaluate(`document.querySelector('#kuramoto .challenge-steps [data-step="4"]').getAttribute('href')`);
check('challenge steps on the proofs page link into the lab with their settings', /^labs\/kuramoto\.html#/.test(href) && href.includes('p.coupling=4') && href.includes('p.count=120'), href);
await tap('#kuramoto .challenge-steps [data-step="4"]');
await labReady();
s = await state();
check('following the link opens the lab with those settings from the demo seed', s.params.coupling === 4 && s.params.count === 120 && s.params.spread === 1 && s.seed === '1729' && s.time < 1.5, JSON.stringify(s));
check('the settings are taken out of the address so a reload continues the run', (await evaluate('location.hash')) === '');
await evaluate('window.wildMath.pause()');
await setControl('coupling', 2.75);
await tap('.swatch[data-palette="ocean"]');
await evaluate(`(() => { const i = document.querySelector('#seed-input'); i.value = 'sea salt 7'; i.form.requestSubmit(); })()`);
await tap('#copy-link');
await sleep(200);
const link = await evaluate("document.querySelector('#share-link').value");
check('Copy link shows a link holding the seed, settings and palette', link.startsWith(`${BASE}/labs/kuramoto`) && link.includes('seed=sea+salt+7') && link.includes('p.coupling=2.75') && link.includes('pal=ocean') && (await evaluate("document.querySelector('#share-link').hidden")) === false, link);
await freshBrowser('labs/kuramoto.html');
await labReady();
await goto(link.slice(BASE.length + 1));
await labReady();
s = await state();
check('the copied link reproduces the state in a browser with nothing stored', s.params.coupling === 2.75 && s.params.count === 120 && s.seed === 'sea salt 7' && s.palette === 'ocean', JSON.stringify(s));
const first = await evaluate('(() => { const sim = window.wildMath.getSim(); window.wildMath.pause(); sim.reset(); return Array.from(sim.theta.slice(0, 5)); })()');
await goto('index.html');
await goto(link.slice(BASE.length + 1));
await labReady();
const second = await evaluate('(() => { const sim = window.wildMath.getSim(); window.wildMath.pause(); sim.reset(); return Array.from(sim.theta.slice(0, 5)); })()');
check('the same link always starts the same run', JSON.stringify(first) === JSON.stringify(second), JSON.stringify(first));
await goto('labs/kuramoto.html#p.coupling=1e99&p.count=-4&p.nope=1&pal=nothing&cam=%7Bbroken&seed=%3Cimg%20src%3Dx%20onerror%3Dwindow.__pwned%3D1%3E');
await labReady();
s = await state();
check('a hostile link is clamped and shown as text only', s.params.coupling === 8 && s.params.count === 2 && s.palette !== 'nothing' && (await evaluate('window.__pwned')) === undefined && (await evaluate("document.querySelectorAll('img[src=x]').length")) === 0, JSON.stringify(s));

// ---------------------------------------------------------------- keyboard on desktop
section('keyboard');
await device({ width: 1280, height: 900, mobile: false });
await freshBrowser('labs/kuramoto.html');
await labReady();
check('the explorer starts folded, on a wide screen too', (await evaluate("document.querySelector('details.lesson').open")) === false);
await evaluate("document.querySelector('details.lesson > summary').focus()");
await press('Enter');
check('Enter on its heading opens it', (await evaluate("document.querySelector('details.lesson').open")) === true);
await evaluate("document.querySelector('details.proof > summary').focus()");
await press('Enter');
check('Enter on the proof heading opens it', (await evaluate("document.querySelector('details.proof').open")) === true);
await evaluate("document.querySelector('#eq-kuramoto-coupling').focus()");
const k0 = (await state()).params.coupling;
await press('ArrowRight');
s = await state();
check('arrow keys on an equation slider change the lab without stepping it', Math.abs(s.params.coupling - k0 - 0.05) < 1e-9, `${k0} -> ${s.params.coupling}`);
await evaluate(`document.querySelector('.challenge-steps [data-step="2"]').focus()`);
await press('Enter');
s = await state();
check('Enter on “Set this up” applies the step', s.params.coupling === 1 && s.params.count === 120);
await shot('desktop-explorer');
await goto('proofs.html#recurrences-ex');
await goto('proofs.html#ex-recurrences-proof');
await waitFor("document.querySelectorAll('#proofs > details').length === 16");
check('a link to a proof opens the lab section and the proof', (await evaluate("document.querySelector('#recurrences').open && document.querySelector('#ex-recurrences-proof').open")) === true);
await shot('desktop-proofs-binet');

// ---------------------------------------------------------------- damaged links and the content security policy
section('damaged links and the security policy');
await goto('labs/kuramoto.html');
await goto('proofs.html#%');
await waitFor("document.querySelectorAll('#proofs > details').length === 16");
check('a damaged link shows the page with its first section open', (await evaluate("document.querySelector('#proofs > details').open")) === true);
// Only the k3s preview server does not send site/_headers. Everywhere else the policy must be there.
const policy = (await fetch(`${BASE}/proofs.html`)).headers.get('content-security-policy');
if (policy || !new URL(BASE).hostname.startsWith('wild-math-preview.')) {
  const errorsBefore = pageErrors.length;
  const blocked = await evaluate(`(async () => {
    const seen = [];
    addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective));
    const s = document.createElement('script'); s.textContent = 'window.injected = true'; document.head.append(s);
    await fetch('css/site.css').catch(() => {});
    await new Promise((done) => setTimeout(done, 200));
    return { ran: Boolean(window.injected), seen };
  })()`);
  check('the policy blocks inline scripts and network calls', !blocked.ran && blocked.seen.includes('script-src-elem') && blocked.seen.includes('connect-src'), JSON.stringify(blocked));
  pageErrors.length = errorsBefore; // the two blocked attempts above are logged as errors on purpose
} else console.log('# skipped: this server sends no content security policy');

finish();
