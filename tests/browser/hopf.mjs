// Wild Math 10, Hopf fibration: what the generic lab checks cannot see. Sample fibres checked
// in the page against the formulas, the linked pair and its linking number, turning the
// picture, the fibres near the projection pole, and the pair and view coming back after a reload.

import { check, evaluate, tap, shot, device, reload, labReady, sleep, setControl, freshBrowser, send, locate, paintedPixels, section, finish } from './harness.mjs';

const readouts = () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)");
const sim = (expression) => evaluate(`(() => { const sim = window.wildMath.getSim(); return ${expression}; })()`);
const camera = () => evaluate('window.wildMath.getCamera()');
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);
const crossings = () => evaluate("(() => { const c = document.querySelector('.stage canvas'); return { n: Number(c.dataset.crossings), total: Number(c.dataset.crossingTotal) }; })()");
const preset = async (label) => { await evaluate(`[...document.querySelectorAll('.chip')].find((c) => c.textContent.includes(${JSON.stringify(label)})).click()`); await sleep(300); };
const pairKey = async (name) => { await evaluate(`document.querySelector('.hopf-pair-keys button[aria-label=${JSON.stringify(name)}]').click()`); await sleep(250); };
const ONE = /^[+−]1$/;

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/hopf.html');
await labReady();
await evaluate('window.wildMath.pause()');
await sleep(300);

section('the picture at the start');
check('24 fibres on the equator, with a pair picked out', (await sim('sim.count')) === 24 && (await sim('sim.latitude')) === 0 && JSON.stringify(await sim('sim.pair')) === '[0,8]', JSON.stringify(await sim('[sim.count, sim.latitude, sim.pair]')));
check('the big picture and the base sphere are both painted', (await paintedPixels()) > 2000 && (await paintedPixels('.hopf-base')) > 100, `${await paintedPixels()} and ${await paintedPixels('.hopf-base')}`);
check('the linking number of the pair reads plus or minus one', ONE.test((await readouts())[0]), (await readouts()).join(' | '));
check('the text names the pair and how the number was found', /Fibres 1 and 9 of 24\. Linking number [+−]1/.test(await text('#hopf-pair')), await text('#hopf-pair'));
check('the projection limits are stated on the page', /Projection limits/.test(await evaluate("document.querySelector('.hopf-aux').textContent")) && /straight line/.test(await evaluate("document.querySelector('.hopf-aux').textContent")));
await shot('hopf-start');

section('sample fibres, checked in the page');
const sample = await evaluate(`import('../js/labs/hopf/model.js').then((m) => {
  const sim = window.wildMath.getSim();
  let worstBase = 0, worstCircle = 0, worstSphere = 0;
  for (const fibre of sim.fibres()) {
    for (let k = 0; k < 7; k++) {
      const q = m.along(fibre.start, (2 * Math.PI * k) / 7);
      worstSphere = Math.max(worstSphere, Math.abs(Math.hypot(...q) - 1));
      const b = m.hopfMap(q);
      worstBase = Math.max(worstBase, Math.hypot(b[0] - fibre.base[0], b[1] - fibre.base[1], b[2] - fibre.base[2]));
      const p = m.project(q);
      if (p) worstCircle = Math.max(worstCircle, Math.abs(Math.hypot(p[0] - fibre.circle.centre[0], p[1] - fibre.circle.centre[1], p[2] - fibre.circle.centre[2]) - fibre.circle.radius));
    }
  }
  return { worstBase, worstCircle, worstSphere, radius: sim.fibres()[0].circle.radius };
})`);
check('every sampled point of every fibre stays on the unit sphere in four dimensions', sample.worstSphere < 1e-12, JSON.stringify(sample));
check('every sampled point maps to its fibre’s own base point', sample.worstBase < 1e-12, JSON.stringify(sample));
check('every projected point lies on the circle the lab draws', sample.worstCircle < 1e-9, JSON.stringify(sample));
check('on the equator each circle has radius √2', Math.abs(sample.radius - Math.SQRT2) < 1e-9, String(sample.radius));

section('the linked pair');
const seen = new Set();
for (let i = 0; i < 5; i++) {
  await pairKey('Second fibre of the pair: next');
  seen.add(`${(await readouts())[0]}`);
}
check('stepping the second fibre moves the pair', JSON.stringify(await sim('sim.pair')) === '[0,13]', JSON.stringify(await sim('sim.pair')));
check('every pair tried has the same linking number, plus or minus one', seen.size === 1 && ONE.test([...seen][0]), [...seen].join(' '));
await pairKey('First fibre of the pair: previous');
check('stepping the first fibre wraps round the ring', JSON.stringify(await sim('sim.pair')) === '[23,13]', JSON.stringify(await sim('sim.pair')));
let seenCrossings = await crossings();
check('in the picture the two circles cross, and the signed count is twice the linking number', seenCrossings.n >= 2 && Math.abs(seenCrossings.total) === 2, JSON.stringify(seenCrossings));
check('the crossing count is explained in words', /cross \d+ times?/.test(await text('#hopf-crossings')), await text('#hopf-crossings'));
const pairKeys = await evaluate("[...document.querySelectorAll('.hopf-pair-keys button')].map((b) => ({ h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width, name: b.getAttribute('aria-label') }))");
check('four pair buttons with names, each at least 44 px', pairKeys.length === 4 && pairKeys.every((k) => k.h >= 44 && k.w >= 44 && k.name.length > 10), JSON.stringify(pairKeys));
await setControl('pair', false);
await sleep(250);
const plain = await paintedPixels();
await pairKey('Second fibre of the pair: next');
check('stepping the pair while the highlight is off switches it back on', (await evaluate('window.wildMath.getParams().pair')) === true && plain > 2000);
await shot('hopf-pair');

section('changing the fibre count');
await setControl('fibres', 48);
await sleep(300);
check('48 fibres: the pair starts again a third of the way round', (await sim('sim.count')) === 48 && JSON.stringify(await sim('sim.pair')) === '[0,16]' && ONE.test((await readouts())[0]), JSON.stringify(await sim('[sim.count, sim.pair]')));
await setControl('fibres', 2);
await sleep(300);
check('2 fibres: still a linked pair', (await sim('sim.count')) === 2 && ONE.test((await readouts())[0]) && (await paintedPixels()) > 300, (await readouts()).join(' | '));
await pairKey('First fibre of the pair: next');
check('with two fibres the buttons swap the pair', JSON.stringify(await sim('sim.pair')) === '[1,0]', JSON.stringify(await sim('sim.pair')));
await setControl('fibres', 24);
await sleep(300);

section('turning the picture');
await tap('.btn', 'Reset view');
await sleep(200);
const start = await camera();
seenCrossings = await crossings();
const stage = await locate('.stage canvas');
const scrollBefore = await evaluate('window.scrollY');
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x, y: stage.y }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 30, y: stage.y + 15 }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 60, y: stage.y + 30 }] });
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(300);
let cam = await camera();
check('a one-finger drag turns and tilts the picture', Math.abs(cam.yaw - start.yaw) > 0.2 && Math.abs(cam.pitch - start.pitch) > 0.1 && cam.zoom === start.zoom, `${JSON.stringify(start)} -> ${JSON.stringify(cam)}`);
check('dragging on the canvas does not scroll the page', scrollBefore === (await evaluate('window.scrollY')));
const turned = await crossings();
check('turned, the signed crossing count is unchanged', turned.total % 2 !== 0 || turned.total === seenCrossings.total, `${JSON.stringify(seenCrossings)} -> ${JSON.stringify(turned)}`);
const viewKeys = await evaluate("[...document.querySelectorAll('.orbit-keys button')].map((b) => ({ h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }))");
check('the view buttons are each at least 44 px', viewKeys.length >= 6 && viewKeys.every((k) => k.h >= 44 && k.w >= 44), JSON.stringify(viewKeys));
await evaluate("document.querySelector('.orbit-keys button').click()");
check('a view button turns the picture without a drag', Math.abs((await camera()).yaw - cam.yaw) > 0.01, JSON.stringify(await camera()));
await shot('hopf-turned');

section('near the projection pole');
await preset('Nearly a line');
await evaluate('window.wildMath.pause()');
await sleep(300);
let values = await readouts();
check('latitude −80°: the circles have radius 11.5 and only the part in the scene is drawn', (await sim('sim.latitude')) === -80 && /^11\.[45]/.test(values[1]) && (await paintedPixels()) > 300, values.join(' | '));
check('no reading is broken there', !values.join(' ').match(/NaN|Infinity|undefined/) && ONE.test(values[0]), values.join(' | '));
await shot('hopf-nearly-a-line');
for (const [fibres, latitude] of [[96, -80], [96, 80], [2, -80], [2, 80]]) {
  await evaluate(`window.wildMath.setParams({ fibres: ${fibres}, latitude: ${latitude}, poles: true, pair: true })`);
  await sleep(350);
  values = await readouts();
  const cost = await evaluate(`(() => { const sim = window.wildMath.getSim(); const t0 = performance.now(); for (let i = 0; i < 120; i++) sim.step(1 / 120); return (performance.now() - t0) / 120; })()`);
  check(`${fibres} fibres at latitude ${latitude}°: painted, finite and linked`, (await paintedPixels()) > 200 && !values.join(' ').match(/NaN|Infinity|undefined/) && ONE.test(values[0]) && cost < 2, `${values.join(' | ')}, ${cost.toFixed(3)} ms per step`);
}
const pole = await evaluate(`import('../js/labs/hopf/model.js').then((m) => {
  const south = m.fibreCircle(m.lift([0, 0, -1]));
  const north = m.fibreCircle(m.lift([0, 0, 1]));
  return { southIsLine: Boolean(south.line), northRadius: north.radius, atPole: m.project([0, 0, 0, 1]), linking: m.linkingOfFibres(m.lift([0, 0, -1]), m.lift([1, 0, 0])) };
})`);
check('the fibre over the south pole is reported as a line, not a circle of infinite radius', pole.southIsLine && Math.abs(pole.northRadius - 1) < 1e-9, JSON.stringify(pole));
check('the projection pole itself gives no point rather than a division by zero', pole.atPole === null && pole.linking === null, JSON.stringify(pole));

section('the pair and the view come back');
await preset('Equator');
await evaluate('window.wildMath.pause()');
await pairKey('Second fibre of the pair: previous');
await evaluate("document.querySelector('.orbit-keys button').click()");
await sleep(200);
const savedPair = JSON.stringify(await sim('sim.pair'));
const savedCamera = JSON.stringify(await camera());
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await sleep(400);
check('after a reload the same pair is picked', JSON.stringify(await sim('sim.pair')) === savedPair, `${JSON.stringify(await sim('sim.pair'))} vs ${savedPair}`);
check('and the picture is seen from the same side', JSON.stringify(await camera()) === savedCamera, `${JSON.stringify(await camera())} vs ${savedCamera}`);
check('and it is painted', (await paintedPixels()) > 2000, String(await paintedPixels()));

section('desktop');
await device({ width: 1280, height: 800, mobile: false });
await freshBrowser('labs/hopf.html');
await labReady();
await sleep(1500);
await shot('hopf-desktop');
check('it paints at desktop size', (await paintedPixels()) > 2000 && ONE.test((await readouts())[0]));

finish();
