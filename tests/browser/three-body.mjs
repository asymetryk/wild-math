// Wild Math 12, three-body problem: what the generic lab checks cannot see. The figure-eight's
// three-note rhythm, moving and zooming the view by touch, keys and wheel, the camera in links,
// editing the launch by dragging an arrow, the twin universe and its gap, a collision that is
// held and launched again, and extreme settings.

import { check, evaluate, tap, press, shot, device, labReady, sleep, setControl, freshBrowser, waitFor, send, locate, section, finish } from './harness.mjs';

const camera = () => evaluate('window.wildMath.getCamera()');
const params = () => evaluate('window.wildMath.getParams()');
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);
const readouts = () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)");
const sim = (expression) => evaluate(`(() => { const sim = window.wildMath.getSim(); return ${expression}; })()`);
/** Advance the run quickly without waiting for the clock, then repaint. */
const advance = (steps) => evaluate(`(() => { const sim = window.wildMath.getSim(); for (let i = 0; i < ${steps}; i++) sim.step(1 / 120); window.wildMath.markChanged(); })()`);
const touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points });
/** Take the view over from the automatic one without changing what is shown: zoom in, then back out. */
const ownView = async () => {
  await evaluate("document.querySelectorAll('.view-keys button')[4].click(); document.querySelectorAll('.view-keys button')[5].click()");
  return camera();
};

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/three-body.html');
await labReady();
await evaluate("window.fieldHidden = (id) => document.getElementById('param-' + id).closest('.field').hidden");

section('the run');
await sleep(600);
await evaluate('window.wildMath.pause()');
await evaluate("document.querySelectorAll('.chip')[0].click()");
await evaluate('window.wildMath.pause()');
await advance(1800);
await sleep(300);
const word = await sim('sim.word');
check('the figure-eight lines up with bodies 3, 2, 1 in the middle, over and over', word.length >= 12 && word.every((b, i) => b === word[i % 3]) && new Set(word.slice(0, 3)).size === 3, word.join(''));
let shown = await readouts();
check('readouts show line-ups, closest pass and energy drift, never NaN', /^[123]( [123])+$/.test(shown[0]) && /^\d/.test(shown[1]) && !shown.join(' ').match(/NaN|Infinity|undefined/), shown.join(' | '));
check('energy is kept to better than a millionth', (await sim('sim.energyDrift()')) < 1e-6, String(await sim('sim.energyDrift()')));
check('the plot says what it shows', (await evaluate("document.querySelector('canvas.plot').getAttribute('aria-label') || ''")).length > 20);
await shot('three-body-eight');

section('moving the view');
check('the view follows the bodies by itself to begin with', JSON.stringify(await camera()) === '{"auto":true}', JSON.stringify(await camera()));
const stage = await locate('.stage canvas');
const scrollBefore = await evaluate('window.scrollY');
await touch('touchStart', [{ x: stage.x, y: stage.y + 60 }]);
await touch('touchMove', [{ x: stage.x + 50, y: stage.y + 90 }]);
await touch('touchEnd', []);
await sleep(150);
let cam = await camera();
check('a one-finger drag moves the view with the finger', cam.auto === false && cam.x < -0.05 && cam.y > 0.03 && Number.isFinite(cam.span), JSON.stringify(cam));
check('dragging on the canvas does not scroll the page', scrollBefore === (await evaluate('window.scrollY')));
const spanBefore = cam.span;
await touch('touchStart', [{ x: stage.x - 40, y: stage.y, id: 1 }, { x: stage.x + 40, y: stage.y, id: 2 }]);
await touch('touchMove', [{ x: stage.x - 80, y: stage.y, id: 1 }, { x: stage.x + 80, y: stage.y, id: 2 }]);
await touch('touchEnd', []);
await sleep(150);
cam = await camera();
check('a two-finger pinch zooms in', Math.abs(cam.span / spanBefore - 0.5) < 0.05, `${spanBefore} -> ${cam.span}`);
await shot('three-body-zoomed');
await tap('.btn', 'Reset view');
check('Reset view hands the view back', JSON.stringify(await camera()) === '{"auto":true}', JSON.stringify(await camera()));

section('keyboard');
const keys = await evaluate("[...document.querySelectorAll('.view-keys button')].map((b) => ({ label: b.getAttribute('aria-label'), h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }))");
check('six view buttons with spoken names, each at least 44 px', keys.length === 6 && keys.every((k) => k.label.length > 5 && k.h >= 44 && k.w >= 44), JSON.stringify(keys));
const own = await ownView();
check('pressing a view button takes the view over from the automatic one', own.auto === false && [own.x, own.y, own.span].every(Number.isFinite) && own.span > 0.5, JSON.stringify(own));
await evaluate("document.querySelector('.view-keys button').focus()");
await press('Enter');
cam = await camera();
check('Enter on the focused button moves the view left by a fifth of its width', Math.abs(cam.x - (own.x - 0.2 * own.span)) < 2e-3 && cam.y === own.y && cam.span === own.span, JSON.stringify(cam));
for (const [index, key, value] of [[1, 'x', own.x], [2, 'y', own.y + 0.2 * own.span], [3, 'y', own.y], [4, 'span', own.span / 1.25], [5, 'span', own.span]]) {
  await evaluate(`document.querySelectorAll('.view-keys button')[${index}].click()`);
  cam = await camera();
  check(`view button ${index + 1} sets ${key} to ${value.toFixed(3)}`, Math.abs(cam[key] - value) < 3e-3, JSON.stringify(cam));
}
await evaluate(`for (let i = 0; i < 60; i++) document.querySelectorAll('.view-keys button')[4].click()`);
check('zooming in stops at a limit', (await camera()).span === 0.02, JSON.stringify(await camera()));
await evaluate(`for (let i = 0; i < 80; i++) document.querySelectorAll('.view-keys button')[5].click()`);
cam = await camera();
check('zooming out stops at a limit', cam.span === 400, JSON.stringify(cam));
await evaluate(`for (let i = 0; i < 20; i++) document.querySelectorAll('.view-keys button')[4].click(); document.querySelectorAll('.view-keys button')[2].click()`);
cam = await camera();
const link = await evaluate('window.wildMath.link()');
await evaluate("document.querySelectorAll('.chip')[1].click()");
await evaluate(`location.hash = ${JSON.stringify(link.slice(link.indexOf('#')))}`);
await sleep(500);
check('a link carries the view exactly', JSON.stringify(await camera()) === JSON.stringify(cam), `${JSON.stringify(await camera())} vs ${JSON.stringify(cam)}`);

section('editing the launch');
await evaluate("document.querySelectorAll('.chip')[0].click()");
await evaluate('window.wildMath.play()');
await sleep(500);
await tap('[data-action="edit-launch"]');
await sleep(200);
let p = await params();
check('Edit the launch goes back to the start, pauses and picks body 1', (await sim('sim.fresh')) && (await evaluate('window.wildMath.paused')) !== false && p.edit === '1' && /Back at the start/.test(await text('.toast')), `${JSON.stringify(p.edit)} ${await text('.toast')}`);
check('the two extra-speed sliders of body 1 are shown, and only those', await evaluate("['kx1', 'ky1'].every((id) => !fieldHidden(id)) && ['kx2', 'ky2', 'kx3', 'ky3'].every(fieldHidden)"));
await sleep(600);
const held = await ownView();
const box = await evaluate("(() => { const b = document.querySelector('.stage canvas').getBoundingClientRect(); return { left: b.left, top: b.top, size: b.width }; })()");
const start = await sim('[...sim.start()]');
const scale = (box.size * 0.46) / held.span;
const tip = { x: box.left + box.size / 2 + (start[0] + 0.5 * start[6] - held.x) * scale, y: box.top + box.size / 2 - (start[1] + 0.5 * start[7] - held.y) * scale };
await touch('touchStart', [{ x: tip.x, y: tip.y }]);
await touch('touchMove', [{ x: tip.x, y: tip.y - 30 }]);
await touch('touchEnd', []);
await sleep(250);
p = await params();
check('dragging the arrowhead of body 1 upward gives it extra upward speed, and the view stays put', p.ky1 > 0.2 && Math.abs(p.kx1) <= 0.05 && JSON.stringify(await camera()) === JSON.stringify(held), JSON.stringify({ kx1: p.kx1, ky1: p.ky1, tip, camera: await camera() }));
check('the new launch is announced and the system still has no overall drift', /Body 1: extra speed/.test(await text('.lab [role=status], [role=status]')) && (await sim('Math.abs(sim.start()[6] + sim.start()[8] + sim.start()[10]) + Math.abs(sim.start()[7] + sim.start()[9] + sim.start()[11])')) < 1e-12, await text('.lab [role=status], [role=status]'));
await shot('three-body-launch');
await setControl('ky1', 0);
await setControl('edit', 'none');
await tap('.btn', 'Reset view');

section('a change launches the run again');
await evaluate('window.wildMath.pause()');
await advance(600);
const clock = await sim('sim.time');
await setControl('m3', 1.05);
check('changing a mass starts the run again without resetting the clock', (await sim('sim.fresh')) && (await sim('sim.masses[2]')) === 1.05 && Math.abs((await sim('sim.time')) - clock) < 0.5, `${await sim('sim.time')} vs ${clock}`);
await advance(100);
await setControl('speed', 0.95);
check('changing the speed starts the run again', await sim('sim.fresh'));
await advance(100);
const moving = await sim('JSON.stringify([...sim.state])');
await setControl('trail', 200);
await setControl('pace', 8);
check('trail length and pace do not', (await sim('JSON.stringify([...sim.state])')) === moving && !(await sim('sim.fresh')));

section('the twin universe');
await evaluate("document.querySelectorAll('.chip')[0].click()");
await evaluate('window.wildMath.pause()');
check('the nudge slider is hidden until the twin is on', await evaluate("fieldHidden('gap')"));
await setControl('twin', true);
check('the twin starts a millionth away', Math.abs((await sim('sim.twinGap()')) - 1e-6) < 1e-12 && (await text('[data-param="gap"] output')) === '10⁻⁶', `${await sim('sim.twinGap()')} ${await text('[data-param="gap"] output')}`);
await advance(3600);
await sleep(300);
const grown = await sim('sim.twinGap()');
shown = await readouts();
check('after half a minute the gap has grown but is still small, and is shown as a number', grown > 2e-6 && grown < 1e-2 && /×10⁻/.test(shown[3]), `${grown} ${shown.join(' | ')}`);
await tap('[data-action="retwin"]');
check('the button puts the twin back beside the system', Math.abs((await sim('sim.twinGap()')) - 1e-6) < 1e-12, String(await sim('sim.twinGap()')));
await setControl('gap', -3);
check('the nudge slider re-seeds at the chosen distance', Math.abs((await sim('sim.twinGap()')) - 1e-3) < 1e-12 && (await text('[data-param="gap"] output')) === '10⁻³', await text('[data-param="gap"] output'));
await evaluate("document.querySelectorAll('.chip')[5].click()");
await evaluate('window.wildMath.pause()');
await advance(3000);
await sleep(300);
check('in the 3-4-5 scramble the same millionth has grown to the size of the picture', (await sim('sim.twinGap()')) > 1 && (await params()).twin === true, String(await sim('sim.twinGap()')));
await shot('three-body-345');

section('the challenge');
await tap('details.lesson > summary');
await tap('.challenge-steps [data-step="1"]');
p = await params();
check('step 1 sets the figure-eight with its twin', p.scene === 'eight' && p.twin === true && p.gap === -6, JSON.stringify(p));
await tap('.challenge-steps [data-step="2"]');
check('step 2 makes body 3 a twentieth heavier', (await params()).m3 === 1.05);
await tap('.challenge-steps [data-step="3"]');
p = await params();
check('step 3 restores the mass and lowers the speed', p.m3 === 1 && p.speed === 0.95, JSON.stringify(p));
await tap('.challenge-steps [data-step="4"]');
p = await params();
check('step 4 sets the 3-4-5 problem', p.scene === 'pythagoras' && p.m1 === 3 && p.m2 === 4 && p.m3 === 5, JSON.stringify(p));

section('too close to follow');
await evaluate("document.querySelectorAll('.chip')[0].click()");
await setControl('speed', 0);
await evaluate('window.wildMath.play()');
await waitFor("window.wildMath.getSim().status === 'collided'", 15000);
await sleep(200);
check('a collision stops the run and says so', /came too close to follow/.test(await text('.toast')) && (await sim('[...sim.state].every(Number.isFinite)')), await text('.toast'));
await shot('three-body-collision');
await waitFor('window.wildMath.getSim().launches >= 1', 15000);
check('three seconds later the run is launched again from the start', (await sim('sim.status')) === 'running' && (await sim('[...sim.state].every(Number.isFinite)')));
await evaluate('window.wildMath.pause()');

section('extremes');
for (const end of ['min', 'max']) {
  await evaluate(`(() => { const next = {}; for (const el of document.querySelectorAll('.card input[type=range][id^=param-]')) next[el.id.slice(6)] = Number(el.${end}); window.wildMath.setParams(next); })()`);
  await advance(2000);
  await sleep(300);
  const state = await sim('JSON.stringify([[...sim.state], [...sim.twinState], sim.twinGap(), sim.energyDrift()])');
  check(`all sliders at ${end}: values stay finite and readouts are numbers`, !/null|NaN|Infinity/.test(state) && !(await readouts()).join(' ').match(/NaN|Infinity|undefined/), `${state.slice(0, 200)} ${(await readouts()).join(' | ')}`);
}
await shot('three-body-max');

section('desktop');
await device({ width: 1280, height: 800, mobile: false });
await freshBrowser('labs/three-body.html');
await labReady();
await sleep(1500);
const wide = await ownView();
const centre = await locate('.stage canvas');
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: centre.x, y: centre.y, deltaX: 0, deltaY: -200 });
await sleep(200);
check('the mouse wheel zooms in', (await camera()).span < wide.span, JSON.stringify(await camera()));
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: centre.x, y: centre.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: centre.x - 50, y: centre.y, button: 'left', buttons: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: centre.x - 50, y: centre.y, button: 'left', clickCount: 1 });
await sleep(200);
check('a mouse drag moves the view', (await camera()).x > wide.x + 0.05, JSON.stringify(await camera()));
await tap('.btn', 'Reset view');
await sleep(1500);
await shot('three-body-desktop');

finish();
