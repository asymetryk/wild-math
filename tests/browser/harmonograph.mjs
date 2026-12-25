// Harmonograph on a phone-sized touch screen: the acceptance criteria that need a browser.
// The undamped 2 : 3 figure is closed and the lab says so, detuning and damping break it,
// zero frequencies show no NaN, and the notes default to the chromatic scale.

import { check, evaluate, tap, shot, device, labReady, sleep, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/harmonograph.html');
await labReady();

const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const params = () => evaluate('window.wildMath.getParams()');
const verdict = () => evaluate("document.querySelector('.hg-verdict').textContent");
const pauseAtStart = async () => { await evaluate('window.wildMath.pause()'); await tap('.transport .btn', 'Reset'); await sleep(250); };
const forward = async (seconds) => { await evaluate(`(() => { const s = window.wildMath.getSim(); for (let i = 0; i < ${seconds} * 120; i++) s.step(1 / 120); window.wildMath.markChanged(); })()`); await sleep(450); };
const preset = async (label) => { await tap('.chip', label); await sleep(200); await pauseAtStart(); };
const badText = () => evaluate(`(() => { const t = document.querySelector('.lab').innerText; const m = t.match(/.{0,30}(NaN|Infinity|undefined).{0,30}/); return m ? m[0] : ''; })()`);
/** In the page, with the lab's own model: the largest gap between the pen at t and at t + T. */
const gap = (T) => evaluate(`import('../js/labs/harmonograph/model.js').then((m) => { const p = window.wildMath.getSim().params; let worst = 0;
  for (let i = 0; i < 300; i++) { const a = m.pen(i * 0.071, p); const b = m.pen(i * 0.071 + ${T}, p); worst = Math.max(worst, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); } return worst; })`);
const painted = () => evaluate(`(() => {
  const c = document.querySelector('.stage canvas'); const g = c.getContext('2d'); const S = c.width;
  const d = g.getImageData(0, 0, S, S).data; let n = 0;
  for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 150) n++;
  return n;
})()`);

section('the closed, undamped figure');
check('the lab opens with frequencies 2 and 3 and a phase that is not 90°', (await params()).freqX === 2 && (await params()).freqY === 3 && (await params()).phase % 180 !== 90, JSON.stringify(await params()));
await preset('Fifth, 2 : 3');
let p = await params();
check('the preset has no damping and no detuning', p.damping === 0 && p.detune === 0 && p.freqX === 2 && p.freqY === 3, JSON.stringify(p));
check('the readout says "closed, period 6.283"', (await readout(0)) === 'closed, period 6.283', await readout(0));
check('in the browser the pen at t + 2π is where it was at t, to 1e-12', (await gap(2 * Math.PI)) < 1e-12, String(await gap(2 * Math.PI)));
check('and not after half that time', (await gap(Math.PI)) > 0.5);
check('the text gives the closing time as 2π', /closes exactly after t = 2π ≈ 6\.3/.test(await verdict()), await verdict());
const dim = await painted();
await shot('harmonograph-fifth-start');
await tap('.transport .btn', 'Play');
await sleep(1300);
await evaluate('window.wildMath.pause()');
await sleep(250);
const tau = await evaluate('window.wildMath.getSim().tau');
const partly = await painted();
check('Play moves the pen along the curve, four units of time a second', tau > 3.5 && tau < 8.5, String(tau));
check('the pen leaves a bright line behind it over the dimmed whole curve', partly > dim * 1.3, `${dim} -> ${partly}`);
await shot('harmonograph-fifth-drawing');
await forward(3);
const full = await painted();
await forward(5);
check('once the period is drawn, going round again adds nothing', Math.abs((await painted()) - full) < full * 0.03, `${full} -> ${await painted()}`);
await shot('harmonograph-fifth');
await setControl('phase', 200);
await sleep(250);
check('changing the phase changes the shape but it still closes at 2π', (await readout(0)) === 'closed, period 6.283' && (await gap(2 * Math.PI)) < 1e-12);
for (const [label, period] of [['Octave, 1 : 2', '6.283'], ['Third, 4 : 5', '6.283'], ['Unison', '6.283']]) {
  await preset(label);
  check(`${label} is closed with period ${period}`, (await readout(0)) === `closed, period ${period}`, await readout(0));
  await forward(2);
  await shot(`harmonograph-${label.split(',')[0].toLowerCase()}`);
}
await setControl('freqX', 4);
await setControl('freqY', 6);
await sleep(250);
check('frequencies 4 and 6 share the factor 2: period π', (await readout(0)) === 'closed, period 3.142' && (await gap(Math.PI)) < 1e-12, await readout(0));

section('detuning and damping');
await preset('Slow drift');
check('detuned by 0.01 the figure closes only after 100 circuits', (await readout(0)) === 'closed, period 628.3' && (await readout(1)) === '2 : 3.01' && /2π × 100/.test(await verdict()), `${await readout(0)} ${await verdict()}`);
check('it no longer closes after one circuit', (await gap(2 * Math.PI)) > 0.05 && (await gap(200 * Math.PI)) < 1e-9);
await forward(160);
await shot('harmonograph-drift');
await preset('Spiral in');
check('with damping 0.02 the curve never closes, and each circuit is 88.2% of the last', (await readout(0)) === 'never closes' && /88\.2%/.test(await verdict()) && /goes on towards the centre for ever/.test(await verdict()), await verdict());
await forward(20);
check('the swing size readout falls as the pen spirals in', Number((await readout(3)).replace('%', '')) < 25, await readout(3));
await forward(45);
await shot('harmonograph-spiral');
for (const label of ['Shell', 'Rosette']) {
  await preset(label);
  await forward(160);
  await shot(`harmonograph-${label.toLowerCase()}`);
}
check('the challenge values are on the sliders: damping 0.02 and detuning 0.01', await evaluate(`(() => { const set = (id, v) => { const el = document.querySelector('#param-' + id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('damping', 0.02); set('detune', 0.01); const p = window.wildMath.getParams(); return p.damping === 0.02 && p.detune === 0.01; })()`));

section('zero frequencies and other extremes');
await setControl('damping', 0);
await setControl('detune', 0);
await setControl('freqX', 0);
await setControl('freqY', 0);
await forward(2);
check('both frequencies 0: the lab says the pen does not move, with no period', (await readout(0)) === 'does not move' && /neither pendulum swings/.test(await verdict()), await verdict());
check('nothing reads NaN or Infinity', (await badText()) === '', await badText());
await shot('harmonograph-still');
await setControl('freqY', 5);
await sleep(250);
check('one pendulum still: a straight line, period 2π/5', (await readout(0)) === 'closed, period 1.257' && /straight line/.test(await verdict()), await readout(0));
for (const end of ['min', 'max']) {
  for (const id of ['freqX', 'freqY', 'phase', 'damping', 'detune']) await evaluate(`(() => { const el = document.querySelector('#param-${id}'); el.value = el.${end}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await forward(3);
  check(`every slider at its ${end}: nothing reads NaN or Infinity`, (await badText()) === '' && (await painted()) > 10, await badText());
}
check('no sideways scrolling', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);

section('music and the hands-on buttons');
check('the notes default to the chromatic scale, where 2 to 3 is a true fifth', (await evaluate("document.querySelector('#music-scale').value")) === 'chromatic');
await preset('Fifth, 2 : 3');
await tap('.transport .btn', 'Play');
await sleep(4000);
await evaluate('window.wildMath.pause()');
const degrees = await evaluate('[...new Set(window.wildMath.music.clip(15).events.map((e) => e.degree))].sort((a, b) => a - b)');
check('the two pendulums play notes seven semitones apart', JSON.stringify(degrees) === '[0,7]', JSON.stringify(degrees));
await evaluate("document.querySelector('details.lesson').open = true");
await tap('.lesson-body .btn', '4 and 6');
await sleep(300);
let said = await evaluate("document.querySelector('.lesson-result').textContent");
check('the lesson button for 4 and 6 checks the closing time by computing it', (await params()).freqX === 4 && /back within a billionth/.test(said), said);
await tap('.lesson-body .btn', 'Damped');
await sleep(300);
said = await evaluate("document.querySelector('.lesson-result').textContent");
check('the lesson button for damping shows the pen does not come back', (await params()).damping === 0.02 && /never closes/.test(said) && /away from where it was/.test(said), said);
check('touching the stage does not block page scrolling', (await evaluate("getComputedStyle(document.querySelector('.stage canvas')).touchAction")) === 'auto');
check('there is no seed card: nothing here is random', (await evaluate("[...document.querySelectorAll('.card h2')].some((e) => e.textContent === 'Seed' && e.closest('.card').offsetParent)")) === false);

finish();
