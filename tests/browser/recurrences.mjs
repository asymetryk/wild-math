// Fibonacci and friends on a phone-sized touch screen: the acceptance criteria that need a
// browser. Standard starts give the right terms, Step adds one term, a zero denominator shows
// a dash and never NaN, the decoration is labelled as decoration, and nothing overflows.

import { check, evaluate, tap, shot, device, labReady, sleep, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/recurrences.html');
await labReady();

const column = (n) => evaluate(`[...document.querySelectorAll('.rec-table tbody tr')].map((tr) => tr.children[${n}].textContent)`);
const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const params = () => evaluate('window.wildMath.getParams()');
const pauseAtStart = async () => { await evaluate('window.wildMath.pause()'); await tap('.transport .btn', 'Reset'); await sleep(250); };
/** Run the simulation forward by whole terms without waiting for the clock. */
const forward = async (terms) => { await evaluate(`(() => { const s = window.wildMath.getSim(); for (let i = 0; i < ${terms} * 48; i++) s.step(1 / 120); window.wildMath.markChanged(); })()`); await sleep(350); };
const preset = async (label) => { await tap('.chip', label); await sleep(200); await pauseAtStart(); };
const badText = () => evaluate(`(() => { const t = document.querySelector('.lab').innerText; const m = t.match(/.{0,30}(NaN|Infinity|undefined).{0,30}/); return m ? m[0] : ''; })()`);
const tall = async (name) => { await device({ width: 390, height: 1500, mobile: true }); await sleep(400); await shot(name); await device({ width: 390, height: 844, mobile: true }); await sleep(300); };

section('standard starts');
await pauseAtStart();
check('at the start only the two starting terms are shown, and 1 ÷ 0 is a dash', (await column(1)).join() === '0,1' && (await column(2)).join() === ',– (÷ 0)' && (await readout(0)) === '–', JSON.stringify([await column(1), await column(2), await readout(0)]));
for (let i = 0; i < 4; i++) await tap('.transport .btn', 'Step');
await sleep(250);
check('Step adds one term each time: Fibonacci starts 0, 1, 1, 2, 3, 5', (await column(1)).join() === '0,1,1,2,3,5', (await column(1)).join());
check('the ratios in the table are 1, 2, 1.5, 1.666667', (await column(2)).slice(2).join() === '1.000000,2.000000,1.500000,1.666667' && (await readout(0)) === '1.666667', (await column(2)).join());
check('the largest root is shown as the golden ratio', (await readout(1)) === '1.618034');
await setControl('order', 3);
await pauseAtStart();
for (let i = 0; i < 4; i++) await tap('.transport .btn', 'Step');
await sleep(250);
check('k = 3 gives Tribonacci 0, 0, 1, 1, 2, 4, 7', (await column(1)).join() === '0,0,1,1,2,4,7', (await column(1)).join());
check('both zero denominators at the start of Tribonacci are dashes', (await column(2)).slice(0, 4).join('|') === '|– (÷ 0)|– (÷ 0)|1.000000', (await column(2)).join('|'));
check('the largest root is the Tribonacci constant', (await readout(1)) === '1.839287');
await forward(20);
check('with all 20 terms shown the ratio has settled near 1.8393', /^1\.839/.test(await readout(0)) && (await column(1)).length === 20, await readout(0));
await tall('recurrences-tribonacci');

section('play reveals terms in rhythm');
await preset('Fibonacci');
const before = (await column(1)).length;
await tap('.transport .btn', 'Play');
await sleep(2300);
await evaluate('window.wildMath.pause()');
await sleep(200);
const after = (await column(1)).length;
check('Play adds a term about every 0.4 seconds', before === 2 && after >= 6 && after <= 9, `${before} -> ${after}`);
await forward(20);
check('after 20 terms the Fibonacci ratio is within 0.000001 of φ', Math.abs(Number(await readout(0)) - 1.6180339887) < 1e-6 && (await column(1)).at(-1) === '4,181', `${await readout(0)} ${(await column(1)).at(-1)}`);
check('the verdict under the plot says how far the ratio is from the root', /away from the largest root/.test(await evaluate("document.querySelector('.rec-verdict').textContent")));
await shot('recurrences-fibonacci');

section('zero denominators, negative starts and the zero sequence');
await preset('Through zero');
await forward(20);
const through = await column(2);
check('starting −3, 2 the term a₄ is 0 and a₅ ÷ a₄ is a dash', (await column(1)).slice(0, 7).join(' ') === '−3 2 −1 1 0 1 1' && through[5] === '– (÷ 0)' && through[4] === '0.000000' && through[1] === '−0.666667', through.slice(0, 7).join(' '));
check('the dash is marked as “no value” for people and screen readers', (await evaluate("document.querySelectorAll('.rec-table td.rec-none').length")) === 1 && /term before is 0/.test(await evaluate("document.querySelector('.rec-table td.rec-none').title")));
check('the ratio still converges after passing through zero', /^1\.61/.test(await readout(0)), await readout(0));
check('nothing on the page reads NaN or Infinity', (await badText()) === '', await badText());
await tall('recurrences-through-zero');
await preset('Backwards');
await forward(30);
check('starting 13, −8 the early ratios follow the other root near −0.618', (await column(2)).slice(1, 4).every((r) => /^−0\.6/.test(r)) && /^1\.618/.test(await readout(0)), (await column(2)).slice(1, 9).join(' '));
check('nothing reads NaN or Infinity with negative terms on a log scale', (await badText()) === '', await badText());
await tall('recurrences-backwards');
await preset('All zeros');
await forward(15);
const zeros = await column(2);
check('all zeros: every ratio is a dash and the readout is a dash', zeros.slice(1).every((r) => r === '– (÷ 0)') && zeros.length === 12 && (await readout(0)) === '–', zeros.join(' '));
check('all zeros: the page says nothing converges and shows no NaN', /Nothing converges/.test(await evaluate("document.querySelector('.rec-verdict').textContent")) && (await badText()) === '', await badText());
await tall('recurrences-zeros');

section('decoration is labelled, remainders repeat');
check('the stage description tells the bars (the terms) from the decorative spiral', /bars showing the terms/.test(await evaluate("document.querySelector('.stage').getAttribute('aria-label')")) && /decorative spiral/.test(await evaluate("document.querySelector('.stage').getAttribute('aria-label')")));
check('the explorer text calls the spiral decoration', /decoration/.test(await evaluate("document.querySelector('.lesson-body').textContent")));
check('touching the stage does not block page scrolling', (await evaluate("getComputedStyle(document.querySelector('.stage canvas')).touchAction")) === 'auto');
await preset('Clock of 7');
await forward(40);
check('Fibonacci remainders mod 7 repeat every 16 terms', (await readout(2)) === '16 terms' && (await column(3)).slice(0, 16).join() === (await column(3)).slice(16, 32).join(), (await column(3)).join());
check('there is no seed card: nothing here is random', (await evaluate("[...document.querySelectorAll('.card h2')].some((e) => e.textContent === 'Seed' && e.closest('.card').offsetParent)")) === false);
await tall('recurrences-clock');

section('extremes and the hands-on buttons');
await preset('Six at a time');
await forward(30);
check('six terms at a time: the ratio is close to 2 and below it', Number(await readout(0)) > 1.98 && Number(await readout(0)) < 2 && (await readout(1)) === '1.983583', await readout(0));
await tall('recurrences-six');
await setControl('start', 'custom');
await setControl('order', 8);
await setControl('terms', 60);
for (let i = 0; i < 8; i++) await setControl(`c${i}`, i % 2 ? -21 : 21);
await forward(70);
check('custom starting terms appear only for custom, one per k', (await evaluate("[...document.querySelectorAll('.field[data-param^=c]')].filter((e) => !e.hidden).length")) === 8);
check('eight terms at a time, 60 terms, largest starts: no overflow, no NaN, exact big terms', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0 && (await badText()) === '' && (await column(1)).length === 60 && /^[−0-9,]+$/.test((await column(1)).at(-1)), `${(await column(1)).at(-1)} ${await badText()}`);
await tall('recurrences-extreme');
await setControl('start', 'standard');
check('the custom controls hide again for a standard start', (await evaluate("[...document.querySelectorAll('.field[data-param^=c]')].filter((e) => !e.hidden).length")) === 0);
await evaluate("document.querySelector('details.lesson').open = true");
await tap('.lesson-body .btn', 'Through zero');
await sleep(300);
let p = await params();
check('the lesson button sets up −3, 2 and explains the dash', p.start === 'custom' && p.c0 === -3 && p.c1 === 2 && p.order === 2 && /shown as a dash/.test(await evaluate("document.querySelector('.lesson-result').textContent")), JSON.stringify(p));
await tap('.lesson-body .btn', 'Tribonacci');
await sleep(300);
p = await params();
check('the lesson button for Tribonacci reports 0, 0, 1, 1, 2, 4, 7', p.order === 3 && p.start === 'standard' && /0, 0, 1, 1, 2, 4, 7/.test(await evaluate("document.querySelector('.lesson-result').textContent")));

finish();
