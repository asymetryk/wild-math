// Superformula on a phone-sized touch screen: the acceptance criteria that need a browser.
// The circle preset is a circle on screen, odd m with unequal halves takes two turns, the
// singular settings show a message or a pinched outline and never NaN.

import { check, evaluate, tap, shot, device, labReady, sleep, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/superformula.html');
await labReady();

const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const params = () => evaluate('window.wildMath.getParams()');
const verdict = () => evaluate("document.querySelector('.sf-verdict').textContent");
const pauseAtStart = async () => { await evaluate('window.wildMath.pause()'); await tap('.transport .btn', 'Reset'); await sleep(250); };
const forward = async (seconds) => { await evaluate(`(() => { const s = window.wildMath.getSim(); for (let i = 0; i < ${seconds} * 120; i++) s.step(1 / 120); window.wildMath.markChanged(); })()`); await sleep(350); };
const preset = async (label) => { await tap('.chip', label); await sleep(200); await pauseAtStart(); };
const badText = () => evaluate(`(() => { const t = document.querySelector('.lab').innerText; const m = t.match(/.{0,30}(NaN|Infinity|undefined).{0,30}/); return m ? m[0] : ''; })()`);
const shape = () => evaluate(`(() => { const s = window.wildMath.getSim().shape; let worst = 0; for (const r of s.r) worst = Math.max(worst, Math.abs(r - 1)); return { worst, turns: s.turns, n: s.n, max: s.max, min: s.min, skipped: s.skipped, empty: s.empty }; })()`);
/**
 * Where the brightly drawn outline is on the stage: the smallest and largest distance from
 * the centre of any strongly coloured pixel, as fractions of the stage width.
 */
const ring = () => evaluate(`(() => {
  const c = document.querySelector('.stage canvas'); const g = c.getContext('2d'); const S = c.width;
  const d = g.getImageData(0, 0, S, S).data; const bg = [d[0], d[1], d[2]]; let lo = Infinity; let hi = 0; let n = 0;
  for (let y = Math.round(S * 0.12); y < Math.round(S * 0.9); y += 2) for (let x = 0; x < S; x += 2) {
    const i = 4 * (y * S + x);
    if (Math.abs(y - S / 2) < S * 0.03) continue; // the hand lies along this line after a whole turn
    if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 200) continue;
    if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 70) continue; // grey caption text
    const r = Math.hypot(x - S / 2, y - S / 2) / S; if (r < 0.05) continue;
    n++; if (r < lo) lo = r; if (r > hi) hi = r;
  }
  return { lo, hi, n };
})()`);

section('the circle');
await preset('Circle');
let p = await params();
check('the circle preset is n2 = n3 = 2 with a = b = 1', p.n2 === 2 && p.n3 === 2 && p.a === 1 && p.b === 1, JSON.stringify(p));
let s = await shape();
check('in the browser its radius is 1 at every computed angle, to 1e-12', s.worst < 1e-12 && s.n === 1440 && s.skipped === 0, JSON.stringify(s));
check('readouts: radius 1.000, closes in 1 turn, any rotation, nothing skipped', (await readout(0)) === '1 turn' && (await readout(1)) === '1.000' && (await readout(2)) === 'any turn' && (await readout(3)) === 'none', `${await readout(1)} ${await readout(2)}`);
await forward(4);
const drawn = await ring();
check('on screen the outline is a circle: every bright pixel is the same distance from the centre', drawn.n > 300 && drawn.hi - drawn.lo < 0.02 && Math.abs((drawn.lo + drawn.hi) / 2 - 0.42) < 0.015, JSON.stringify(drawn));
await shot('superformula-circle');
await setControl('m', 11.5);
await setControl('n1', 0.2);
await sleep(250);
s = await shape();
check('moving m and n1 changes nothing: still radius 1 everywhere', s.worst < 1e-12 && (await readout(1)) === '1.000', JSON.stringify(s));
check('the text under the picture calls it a circle', /in every direction: a circle/.test(await verdict()), await verdict());

section('arms, and the two turns of an odd m');
await preset('Five arms');
s = await shape();
check('five arms: radius from 1 to 2.378, closed in one turn, 5-fold', Math.abs(s.max - 2.3784) < 1e-4 && Math.abs(s.min - 1) < 1e-9 && (await readout(0)) === '1 turn' && (await readout(1)) === '1.000–2.378' && (await readout(2)) === '5-fold', `${await readout(1)} ${await readout(2)}`);
await tap('.transport .btn', 'Play');
await sleep(1600);
await evaluate('window.wildMath.pause()');
await sleep(200);
const phi = await evaluate('window.wildMath.getSim().phi');
check('Play sweeps the pen round, a quarter turn a second', phi > 1.5 && phi < 4, String(phi));
await shot('superformula-sweep');
await forward(4);
await shot('superformula-five');
await preset('Uneven five');
check('b = 1.2 with m = 5: the lab draws two turns', (await readout(0)) === '2 turns' && (await shape()).n === 2880 && /needs 2 turns/.test(await verdict()), await verdict());
const ends = await evaluate('(() => { const s = window.wildMath.getSim().shape; return [s.r[0], s.r[1440], s.r[2880]]; })()');
check('after one turn the radius is 1.89, not 1; after two it is back at 1', Math.abs(ends[0] - 1) < 1e-9 && Math.abs(ends[1] - 1.893) < 0.001 && Math.abs(ends[2] - 1) < 1e-9, JSON.stringify(ends));
await forward(4);
check('after one turn of play the outline is not yet complete', (await evaluate('window.wildMath.getSim().complete')) === false);
await shot('superformula-uneven-half');
await forward(4.1);
check('after two turns it is', (await evaluate('window.wildMath.getSim().complete')) === true);
await shot('superformula-uneven');
await preset('Three pairs');
check('m = 6 with the same uneven halves closes in one turn with 3-fold symmetry', (await readout(0)) === '1 turn' && (await readout(2)) === '3-fold', `${await readout(0)} ${await readout(2)}`);
await forward(4);
await shot('superformula-three-pairs');
for (const label of ['Square', 'Squircle', 'Seven and a half']) {
  await preset(label);
  await forward(8);
  await shot(`superformula-${label.toLowerCase().replace(/ /g, '-')}`);
}
check('m = 7.5 needs two turns and gives 15-fold symmetry', (await readout(0)) === '2 turns' && (await readout(2)) === '15-fold', `${await readout(0)} ${await readout(2)}`);

section('singularities');
await preset('Petals');
s = await shape();
check('negative exponents: the radius runs from 0 to 0.5 and nothing is skipped', s.min === 0 && Math.abs(s.max - 0.5) < 1e-9 && s.skipped === 0 && (await readout(1)) === '0–0.500', `${JSON.stringify(s)} ${await readout(1)}`);
check('the lab explains the pinch to the centre', /touches the centre/.test(await verdict()) && /touches the centre/.test(await evaluate("document.querySelector('#param-n2-hint').textContent")), await verdict());
check('nothing reads NaN or Infinity with negative exponents', (await badText()) === '', await badText());
await forward(4);
await shot('superformula-petals');
for (const id of ['m', 'n1', 'n2', 'n3', 'a', 'b']) await evaluate(`(() => { const el = document.querySelector('#param-${id}'); el.value = el.min; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(300);
s = await shape();
check('every slider at its lowest: no radius above 0, and the lab says there is nothing to draw', s.empty === true && /nothing to draw/.test(await verdict()) && (await readout(1)) === '–', await verdict());
check('nothing reads NaN or Infinity there', (await badText()) === '', await badText());
await shot('superformula-nothing');
for (const id of ['m', 'n1', 'n2', 'n3', 'a', 'b']) await evaluate(`(() => { const el = document.querySelector('#param-${id}'); el.value = el.max; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(300);
check('every slider at its highest: still finite, still drawn', (await shape()).empty === false && (await badText()) === '', await badText());
await setControl('n1', 0.2);
await setControl('a', 3);
await setControl('b', 3);
await setControl('m', 8);
await sleep(300);
s = await shape();
check('a huge radius is written with powers of ten, not as Infinity', s.max > 1e20 && /× 10/.test(await readout(1)) && (await badText()) === '', `${s.max} ${await readout(1)}`);
check('no sideways scrolling', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await shot('superformula-spikes');
check('the sliders stop short of the divisions by zero', (await evaluate("['n1', 'a', 'b'].every((id) => Number(document.querySelector('#param-' + id).min) > 0)")) === true);

section('the hands-on buttons');
await evaluate("document.querySelector('details.lesson').open = true");
await tap('.lesson-body .btn', 'Odd and uneven');
await sleep(300);
const said = await evaluate("document.querySelector('.lesson-result').textContent");
check('the lesson button reads the radius at 0, one and two turns from the formula', (await params()).b === 1.2 && /1\.000 at the start, 1\.893 after one turn and 1\.000 after two/.test(said), said);
await tap('.lesson-body .btn', 'Circle');
await sleep(300);
check('the lesson button for the circle reports the largest distance from 1', /never further from 1 than/.test(await evaluate("document.querySelector('.lesson-result').textContent")) && (await shape()).worst < 1e-12);
check('touching the stage does not block page scrolling', (await evaluate("getComputedStyle(document.querySelector('.stage canvas')).touchAction")) === 'auto');
check('there is no seed card: nothing here is random', (await evaluate("[...document.querySelectorAll('.card h2')].some((e) => e.textContent === 'Seed' && e.closest('.card').offsetParent)")) === false);

finish();
