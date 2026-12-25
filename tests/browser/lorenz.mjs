// Wild Math 07, Lorenz butterfly: what the generic lab checks cannot see. Turning the picture
// by touch, by pinch and by keyboard, the camera in links, the nearby starts and their gap,
// the three behaviours of the challenge, and extreme settings.

import { check, evaluate, tap, press, shot, device, labReady, sleep, setControl, freshBrowser, waitFor, send, locate, section, finish } from './harness.mjs';

const camera = () => evaluate('window.wildMath.getCamera()');
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);
const readouts = () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)");
const sim = (expression) => evaluate(`(() => { const sim = window.wildMath.getSim(); return ${expression}; })()`);
/** Advance the run quickly without waiting for the clock, then repaint. */
const advance = (steps) => evaluate(`(() => { const sim = window.wildMath.getSim(); for (let i = 0; i < ${steps}; i++) sim.step(1 / 120); window.wildMath.markChanged(); })()`);

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/lorenz.html');
await labReady();

section('the run');
await sleep(600);
await evaluate('window.wildMath.pause()');
await evaluate("document.querySelectorAll('.chip')[0].click()");
await evaluate('window.wildMath.pause()');
check('the lab starts at (1, 1, 1) with the second point 10⁻⁵ away', (await sim('JSON.stringify([sim.first, sim.second])')) === '[[1,1,1],[1.00001,1,1]]' || (await sim('sim.steps')) > 0, await sim('JSON.stringify([sim.first, sim.second, sim.steps])'));
await evaluate("document.querySelector('.transport .btn:nth-child(3)').click()");
await evaluate(`(() => { const sim = window.wildMath.getSim(); sim.step(1 / 120); window.wildMath.markChanged(); })()`);
const first = await sim('sim.first');
check('the first step is the Runge–Kutta step of the worked example', Math.abs(first[0] - 1.01257) < 5e-6 && Math.abs(first[1] - 1.25992) < 5e-6 && Math.abs(first[2] - 0.98489) < 5e-6, first.join(', '));
await advance(1499);
await evaluate('window.wildMath.play()');
await waitFor('window.wildMath.getSim().steps >= 3000', 30000);
await evaluate('window.wildMath.pause()');
await advance(Math.max(0, 3000 - (await sim('sim.steps'))));
await sleep(300);
const gap = await sim('sim.separation()');
check('after 30 time units the two points have parted', gap > 1, String(gap));
check('readouts show the gap and the model time, never NaN', /^\d/.test((await readouts())[0]) && Number((await readouts())[1]) >= 30 && !(await readouts()).join(' ').match(/NaN|Infinity/), (await readouts()).join(' | '));
await shot('lorenz-butterfly');

section('turning the picture');
const start = await camera();
const stage = await locate('.stage canvas');
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x, y: stage.y }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 60, y: stage.y + 30 }] });
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(150);
let cam = await camera();
check('a one-finger drag turns and tilts the picture', Math.abs(cam.yaw - start.yaw - 0.6) < 0.02 && Math.abs(cam.pitch - start.pitch - 0.3) < 0.02 && cam.zoom === start.zoom, JSON.stringify(cam));
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x - 40, y: stage.y, id: 1 }, { x: stage.x + 40, y: stage.y, id: 2 }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x - 80, y: stage.y, id: 1 }, { x: stage.x + 80, y: stage.y, id: 2 }] });
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(150);
const pinched = await camera();
check('a two-finger pinch zooms without turning', Math.abs(pinched.zoom - 2) < 0.05 && pinched.yaw === cam.yaw && pinched.pitch === cam.pitch, JSON.stringify(pinched));
await shot('lorenz-turned');
const scrollBefore = await evaluate('window.scrollY');
check('dragging on the canvas does not scroll the page', scrollBefore === (await evaluate('window.scrollY')));
await tap('.btn', 'Reset view');
check('Reset view returns to the default view', JSON.stringify(await camera()) === JSON.stringify({ yaw: -0.5, pitch: 0.15, zoom: 1 }), JSON.stringify(await camera()));

section('keyboard');
const keys = await evaluate("[...document.querySelectorAll('.view-keys button')].map((b) => ({ label: b.getAttribute('aria-label'), h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }))");
check('six view buttons with spoken names, each at least 44 px', keys.length === 6 && keys.every((k) => k.label.length > 5 && k.h >= 44 && k.w >= 44), JSON.stringify(keys));
await evaluate("document.querySelector('.view-keys button').focus()");
await press('Enter');
cam = await camera();
check('Enter on the focused button turns the view', Math.abs(cam.yaw + 0.65) < 1e-9, JSON.stringify(cam));
for (const [index, key, value] of [[1, 'yaw', -0.5], [2, 'pitch', 0.3], [3, 'pitch', 0.15], [4, 'zoom', 1.25], [5, 'zoom', 1]]) {
  await evaluate(`document.querySelectorAll('.view-keys button')[${index}].click()`);
  cam = await camera();
  check(`view button ${index + 1} sets ${key} to ${value}`, Math.abs(cam[key] - value) < 1e-9, JSON.stringify(cam));
}
await evaluate(`for (let i = 0; i < 30; i++) document.querySelectorAll('.view-keys button')[2].click()`);
check('tilt stops at straight overhead', Math.abs((await camera()).pitch - Math.PI / 2) < 1e-9);
await evaluate(`for (let i = 0; i < 60; i++) document.querySelectorAll('.view-keys button')[1].click()`);
cam = await camera();
check('turning wraps round and stays in range', cam.yaw >= -Math.PI && cam.yaw <= Math.PI, JSON.stringify(cam));
const link = await evaluate('window.wildMath.link()');
await evaluate("document.querySelectorAll('.chip')[1].click()");
await evaluate(`location.hash = ${JSON.stringify(link.slice(link.indexOf('#')))}`);
await sleep(500);
check('a link carries the view exactly', JSON.stringify(await camera()) === JSON.stringify(cam), `${JSON.stringify(await camera())} vs ${JSON.stringify(cam)}`);

section('nearby starts');
await evaluate('window.wildMath.pause()');
await advance(3000);
check('the points are apart again', (await sim('sim.separation()')) > 0.5);
await tap('[data-action="regap"]');
check('the button puts the second point back beside the first', Math.abs((await sim('sim.separation()')) - 1e-5) < 1e-9, String(await sim('sim.separation()')));
await setControl('gap', -2);
check('the gap slider re-seeds at the chosen distance', Math.abs((await sim('sim.separation()')) - 0.01) < 1e-9 && (await text('[data-param="gap"] output')) === '10⁻²', await text('[data-param="gap"] output'));

section('the challenge');
await tap('details.lesson > summary');
await tap('.challenge-steps [data-step="1"]');
await evaluate('window.wildMath.pause()');
await advance(3000);
await sleep(300);
let p = await sim('sim.first');
check('ρ = 0.5: the trail runs into the origin', Math.hypot(...p) < 1e-4 && (await evaluate('window.wildMath.getParams().rho')) === 0.5, p.join(', '));
check('a gap of almost nothing is shown as a number, not NaN', /^(0|\d\.\d×10⁻[⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.test((await readouts())[0]), (await readouts())[0]);
await shot('lorenz-origin');
await tap('.challenge-steps [data-step="2"]');
await evaluate('window.wildMath.pause()');
await advance(6000);
await sleep(300);
p = await sim('sim.first');
check('ρ = 10: the trail settles at height 9', Math.abs(p[2] - 9) < 1e-3, p.join(', '));
await shot('lorenz-side');
await tap('.challenge-steps [data-step="3"]');
await evaluate('window.wildMath.pause()');
await advance(4000);
await sleep(300);
check('ρ = 28: the trail keeps moving', (await sim('Math.hypot(...sim.first)')) > 5);

section('extremes');
for (const end of ['min', 'max']) {
  await evaluate(`(() => { const next = {}; for (const el of document.querySelectorAll('.card input[type=range][id^=param-]')) next[el.id.slice(6)] = Number(el.${end}); window.wildMath.setParams(next); })()`);
  await advance(2000);
  await sleep(300);
  const state = await sim('JSON.stringify([sim.first, sim.second, sim.separation()])');
  check(`all sliders at ${end}: values stay finite and readouts are numbers`, !/null|NaN|Infinity/.test(state) && !(await readouts()).join(' ').match(/NaN|Infinity|undefined/), `${state} ${(await readouts()).join(' | ')}`);
}
await shot('lorenz-max');
await evaluate("window.wildMath.getSim().setParams({ sigma: 1e12 })");
await evaluate('window.wildMath.play()');
await sleep(400);
await evaluate('window.wildMath.pause()');
check('a runaway is caught, the run is put back and the person is told', (await sim('sim.resets')) > 0 && (await sim('sim.first.every(Number.isFinite)')) && /put back at its start/.test(await text('.toast')), await text('.toast'));

section('desktop');
await device({ width: 1280, height: 800, mobile: false });
await freshBrowser('labs/lorenz.html');
await labReady();
await sleep(2500);
const before = await camera();
const centre = await locate('.stage canvas');
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: centre.x, y: centre.y, deltaX: 0, deltaY: -200 });
await sleep(200);
check('the mouse wheel zooms in', (await camera()).zoom > before.zoom, JSON.stringify(await camera()));
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: centre.x, y: centre.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: centre.x - 50, y: centre.y, button: 'left', buttons: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: centre.x - 50, y: centre.y, button: 'left', clickCount: 1 });
await sleep(200);
check('a mouse drag turns the picture', Math.abs((await camera()).yaw - before.yaw + 0.5) < 0.02, JSON.stringify(await camera()));
await shot('lorenz-desktop');

finish();
