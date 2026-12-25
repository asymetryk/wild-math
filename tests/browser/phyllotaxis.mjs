// Phyllotaxis on a phone-sized touch screen: the acceptance criteria that need a browser.
// 90° beside the golden angle, spoke counts for fractions of a turn, growth seed by seed,
// the fine-angle buttons, and the extremes with nothing reading NaN.

import { check, evaluate, tap, shot, device, labReady, sleep, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/phyllotaxis.html');
await labReady();

const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const params = () => evaluate('window.wildMath.getParams()');
const verdict = () => evaluate("document.querySelector('.phy-verdict').textContent");
const pauseAtStart = async () => { await evaluate('window.wildMath.pause()'); await tap('.transport .btn', 'Reset'); await sleep(250); };
/** Run the simulation forward without waiting for the clock. */
const forward = async (seconds) => { await evaluate(`(() => { const s = window.wildMath.getSim(); for (let i = 0; i < ${seconds} * 120; i++) s.step(1 / 120); window.wildMath.markChanged(); })()`); await sleep(350); };
const preset = async (label) => { await tap('.chip', label); await sleep(200); await pauseAtStart(); };
const badText = () => evaluate(`(() => { const t = document.querySelector('.lab').innerText; const m = t.match(/.{0,30}(NaN|Infinity|undefined).{0,30}/); return m ? m[0] : ''; })()`);
/**
 * Seed-coloured pixels in a small box of the stage canvas. The box is centred `along` of the
 * way out from the head centre (cx, cy are fractions of the stage) in direction `degrees`.
 */
const inked = (cx, cy, degrees, along) => evaluate(`(() => {
  const c = document.querySelector('.stage canvas'); const g = c.getContext('2d'); const S = c.width;
  const a = ${degrees} * Math.PI / 180; const x = S * (${cx} + ${along} * Math.cos(a)); const y = S * (${cy} - ${along} * Math.sin(a));
  const half = Math.round(S * 0.022); const d = g.getImageData(Math.round(x) - half, Math.round(y) - half, 2 * half, 2 * half).data;
  const bg = g.getImageData(2, Math.round(S / 2), 1, 1).data; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) n++;
  return n;
})()`);

section('the golden angle');
await pauseAtStart();
check('the lab opens on the golden angle to three places, with 600 seeds', (await params()).angle === 137.508 && (await params()).count === 600, JSON.stringify(await params()));
check('at the start one seed is placed and the rest are shown dimmed', (await readout(2)) === '1/600', await readout(2));
await shot('phyllotaxis-start');
await forward(13);
check('after 12 seconds of play all 600 seeds are placed', (await readout(2)) === '600/600', await readout(2));
check('the golden angle has no spokes and a typical nearest seed about 1.7 c away', (await readout(0)) === 'no spokes' && Number((await readout(1)).split(' ')[0]) > 1.5, `${await readout(0)} ${await readout(1)}`);
check('the text under the picture gives the fraction of a turn and says no two seeds line up', /11,459\/30,000 of a turn/.test(await verdict()) && /no two of them line up/.test(await verdict()), await verdict());
await shot('phyllotaxis-golden');

section('90° beside the golden angle');
await preset('90° beside golden');
let p = await params();
check('the preset switches the comparison on: golden on the left, 90° on the right', p.compare === true && p.angle === 137.508 && p.angleB === 90, JSON.stringify(p));
check('the second angle slider appears only while comparing', (await evaluate("document.querySelector('.field[data-param=angleB]').hidden")) === false);
await forward(13);
check('readouts: no spokes for the golden angle, 4 spokes for the second', (await readout(0)) === 'no spokes' && (await readout(3)) === '4 spokes', `${await readout(0)} | ${await readout(3)}`);
check('the text compares the two: 4 straight spokes, and far closer neighbours', /Second angle: 90\.000° is 1\/4 of a turn, so the seeds queue on 4 straight spokes/.test(await verdict()), await verdict());
// Left head centre (0.25, 0.5), right head centre (0.75, 0.5); the heads are about 0.23 of the stage in radius.
const wedgeGolden = await inked(0.25, 0.5, 45, 0.15);
const wedgeQuarter = await inked(0.75, 0.5, 45, 0.15);
const spokeQuarter = await inked(0.75, 0.5, 90, 0.15);
check('picture: at 45° between two spokes the 90° head is empty and the golden head is not', wedgeQuarter === 0 && wedgeGolden > 20, `golden ${wedgeGolden}, quarter ${wedgeQuarter}`);
check('picture: the 90° head has seeds straight up from its centre', spokeQuarter > 20, String(spokeQuarter));
await shot('phyllotaxis-compare');
await setControl('compare', false);
await sleep(200);
check('switching the comparison off hides the second angle again', (await evaluate("document.querySelector('.field[data-param=angleB]').hidden")) === true && (await readout(3)) === '–');

section('fractions of a turn');
for (const [angle, spokes] of [[90, '4 spokes'], [120, '3 spokes'], [136, '45 spokes'], [137.5, '144 spokes'], [137.508, 'no spokes']]) {
  await setControl('angle', angle);
  await sleep(250);
  check(`${angle}° gives ${spokes}`, (await readout(0)) === spokes, await readout(0));
}
await setControl('angle', 90);
await forward(1);
check('at 90° the wedges are empty and the spokes are not', (await inked(0.5, 0.5, 45, 0.3)) === 0 && (await inked(0.5, 0.5, 0, 0.3)) > 20 && (await inked(0.5, 0.5, 180, 0.3)) > 20, `${await inked(0.5, 0.5, 45, 0.3)} ${await inked(0.5, 0.5, 0, 0.3)}`);
check('a typical nearest seed at 90° is far closer than at the golden angle', Number((await readout(1)).split(' ')[0]) < 0.2, await readout(1));
await shot('phyllotaxis-quarter');
await preset('136°');
await forward(13);
await shot('phyllotaxis-136');
await preset('137.5°');
await forward(13);
check('2,000 seeds at 137.5° show 144 spokes and still fit the picture', (await readout(0)) === '144 spokes' && (await readout(2)) === '2000/2000' && !/off the picture/.test(await evaluate("document.querySelector('#param-spacing-hint').textContent")), await readout(0));
await shot('phyllotaxis-144');
await preset('Just off golden');
await forward(13);
await shot('phyllotaxis-off-golden');

section('fine control of the angle');
await preset('Golden angle');
await tap('[data-action=up]');
await sleep(200);
check('the +0.1° button nudges the angle off golden', (await params()).angle === 137.608, String((await params()).angle));
await tap('[data-action=down-fine]');
await sleep(200);
check('the −0.001° button moves one thousandth', (await params()).angle === 137.607, String((await params()).angle));
await tap('[data-action=golden]');
await sleep(200);
check('the Golden angle button returns to 137.508°', (await params()).angle === 137.508 && /no two of them line up/.test(await evaluate("document.querySelector('#param-angle-hint').textContent")));

section('play grows the head seed by seed');
await pauseAtStart();
await tap('.transport .btn', 'Step');
await tap('.transport .btn', 'Step');
await sleep(200);
check('Step places one seed at a time at the start', (await readout(2)) === '3/600', await readout(2));
await tap('.transport .btn', 'Play');
await sleep(2200);
await evaluate('window.wildMath.pause()');
await sleep(200);
const placed = Number((await readout(2)).split('/')[0]);
check('Play adds seeds a few a second at first', placed >= 8 && placed <= 30, String(placed));
await shot('phyllotaxis-growing');

section('extremes, colours and the hands-on buttons');
await setControl('angle', 0);
await setControl('count', 2000);
await setControl('spacing', 12);
await forward(13);
check('no turn at all: one spoke, and the lab says the outer seeds are off the picture', (await readout(0)) === '1 spoke' && /off the picture/.test(await evaluate("document.querySelector('#param-spacing-hint').textContent")), await readout(0));
check('nothing on the page reads NaN or Infinity at the extremes', (await badText()) === '', await badText());
check('no sideways scrolling', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await setControl('count', 10);
await setControl('spacing', 1);
await setControl('angle', 360);
await sleep(300);
check('ten seeds, smallest spacing, a full turn: still finite', (await badText()) === '' && (await readout(0)) === '1 spoke', `${await readout(0)} ${await badText()}`);
await preset('Golden angle');
await setControl('colour', 'arms');
await forward(13);
await shot('phyllotaxis-arms');
await setControl('colour', 'direction');
await sleep(300);
await shot('phyllotaxis-direction');
await evaluate("document.querySelector('details.lesson').open = true");
await tap('.lesson-body .btn', '90° beside golden');
await sleep(300);
p = await params();
check('the lesson button sets up 90° beside the golden angle and reports both', p.compare === true && p.angleB === 90 && /4 spokes/.test(await evaluate("document.querySelector('.lesson-result').textContent")), await evaluate("document.querySelector('.lesson-result').textContent"));
await tap('.lesson-body .btn', '136°');
await sleep(300);
check('the lesson button for 136° reports 45 spokes', (await params()).angle === 136 && (await params()).compare === false && /45 straight spokes/.test(await evaluate("document.querySelector('.lesson-result').textContent")));
check('touching the stage does not block page scrolling', (await evaluate("getComputedStyle(document.querySelector('.stage canvas')).touchAction")) === 'auto');
check('there is no seed card: nothing here is random', (await evaluate("[...document.querySelectorAll('.card h2')].some((e) => e.textContent === 'Seed' && e.closest('.card').offsetParent)")) === false);

finish();
