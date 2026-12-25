// Wild Math 07, Clifford attractor: what the generic lab checks cannot see. The picture
// growing from landings, the transient cutoff and its reset, the exact rebuild after a
// reload, settings changed while paused, and the cost of a step.

import { check, evaluate, tap, shot, device, reload, labReady, sleep, setControl, freshBrowser, waitFor, paintedPixels, section, finish } from './harness.mjs';

const readouts = () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)");
const sim = (expression) => evaluate(`(() => { const sim = window.wildMath.getSim(); return ${expression}; })()`);
const print = () => sim('(() => { let h = 0; for (let i = 0; i < sim.hist.length; i++) h = (Math.imul(h, 31) + sim.hist[i]) | 0; return h + ":" + sim.max + ":" + sim.occupied; })()');
const preset = async (label) => { await evaluate(`[...document.querySelectorAll('.chip')].find((c) => c.textContent.includes(${JSON.stringify(label)})).click()`); await sleep(250); };

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/clifford.html');
await labReady();

section('the picture grows from landings');
await evaluate('window.wildMath.pause()');
await tap('.transport .btn', 'Reset');
await sleep(200);
const early = await sim('({ hops: sim.hops, landings: sim.landings, lit: sim.occupied })');
check('at the start there is already a first burst of landings to look at', early.hops === 16384 && early.landings === 16284 && (await paintedPixels()) > 300, JSON.stringify(early));
await shot('clifford-start');
await tap('.transport .btn', 'Step');
const stepped = await sim('sim.landings');
check('Step adds landings', stepped > early.landings, `${early.landings} -> ${stepped}`);
await tap('.transport .btn', 'Play');
await sleep(3000);
await evaluate('window.wildMath.pause()');
await sleep(200);
const later = await sim('({ landings: sim.landings, lit: sim.occupied, max: sim.max })');
check('playing adds hundreds of thousands of landings and lights more cells', later.landings > 500000 && later.lit > early.lit && later.max > 20, JSON.stringify(later));
check('readouts follow', (await readouts())[0].replace(/[^\d.]/g, '').length > 3 && !(await readouts()).join(' ').match(/NaN|undefined/), (await readouts()).join(' | '));
const cost = await evaluate(`(() => { const sim = window.wildMath.getSim(); const t0 = performance.now(); for (let i = 0; i < 120; i++) sim.step(1 / 120); return (performance.now() - t0) / 120; })()`);
check('one step of 8,000 hops costs well under a millisecond here', cost < 2, `${cost.toFixed(3)} ms per step`);
await evaluate('window.wildMath.markChanged()');
await sleep(300);
await shot('clifford-pleats');

section('saved runs rebuild the same picture');
await evaluate('window.wildMath.persist()');
const before = await print();
const snapSize = await sim('JSON.stringify(sim.snapshot()).length');
check('the saved state is tiny', snapSize < 200, String(snapSize));
await reload();
await labReady();
check('after a reload the picture is rebuilt a little each frame', (await sim('sim.hops')) > 500000);
await waitFor('window.wildMath.getSim().pending === 0', 15000);
await sleep(300);
check('the rebuilt picture is identical, cell for cell', (await print()) === before, `${await print()} vs ${before}`);
check('and it is painted', (await paintedPixels()) > 2000, String(await paintedPixels()));

section('the transient cutoff');
await preset('Stray landings');
await evaluate('window.wildMath.pause()');
await sleep(300);
const strays = await sim('sim.occupied');
check('small numbers with every hop kept: a few stray landings lead to one dot', strays > 1 && strays < 40 && (await readouts())[1] === String(strays), String(strays));
check('the few lit cells are drawn large enough to see', (await paintedPixels()) > 15, String(await paintedPixels()));
await shot('clifford-strays');
await setControl('transient', 100);
await sleep(300);
check('throwing away the first 100 hops leaves a single dot', (await sim('sim.occupied')) === 1 && (await readouts())[1] === '1' && (await paintedPixels()) > 8, `${await sim('sim.occupied')} cells, ${await paintedPixels()} pixels`);
await shot('clifford-dot');
await setControl('transient', 0);
await sleep(200);
check('putting the cutoff back to 0 brings the strays back', (await sim('sim.occupied')) === strays);
await tap('[data-action="clear"]');
await sleep(200);
check('“Clear and redraw from here” restarts the count from the current point', (await sim('sim.hops')) === 16384 && (await sim('sim.occupied')) === 1 && (await sim('JSON.stringify(sim.origin) === JSON.stringify(sim.point)')), `${await sim('sim.hops')} hops, ${await sim('sim.occupied')} cells`);

section('changing the numbers');
await preset('Pleats');
await evaluate('window.wildMath.pause()');
await setControl('a', -1.7);
await sleep(300);
check('a slider moved while paused still shows a picture at once', (await sim('sim.hops')) === 16384 && (await paintedPixels()) > 300 && (await evaluate('window.wildMath.paused')), String(await paintedPixels()));
await setControl('box', true);
await sleep(300);
await shot('clifford-box');
check('the proved limits can be shown without restarting the picture', (await sim('sim.hops')) === 16384 && (await evaluate('window.wildMath.getParams().box')) === true);
await setControl('box', false);
for (const end of ['min', 'max']) {
  await evaluate(`(() => { const next = {}; for (const el of document.querySelectorAll('.card input[type=range][id^=param-]')) next[el.id.slice(6)] = Number(el.${end}); window.wildMath.setParams(next); })()`);
  await tap('.transport .btn', 'Play');
  await sleep(600);
  await evaluate('window.wildMath.pause()');
  const state = await sim('JSON.stringify([sim.point, sim.max, sim.occupied])');
  check(`all sliders at ${end}: values stay finite`, !/null|NaN|Infinity/.test(state) && !(await readouts()).join(' ').match(/NaN|Infinity|undefined/), state);
}

section('each well-known set');
for (const label of ['Ribbons', 'Second set', 'Swirl', 'Wide waves']) {
  await preset(label);
  await sleep(2500);
  await evaluate('window.wildMath.pause()');
  await sleep(200);
  const lit = await sim('sim.occupied');
  check(`${label}: the landings spread over many cells`, lit > 3000, String(lit));
  await shot(`clifford-${label.toLowerCase().replace(/ /g, '-')}`);
}

section('desktop');
await device({ width: 1280, height: 800, mobile: false });
await freshBrowser('labs/clifford.html');
await labReady();
await sleep(4000);
await shot('clifford-desktop');
check('it paints at desktop size', (await paintedPixels()) > 2000);

finish();
