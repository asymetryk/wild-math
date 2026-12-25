// Wild Math 10, Mandelbulb: what the generic lab checks cannot see. Which renderer and which
// quality are in use and that the page says so, the picture sharpening in passes, turning by
// touch, pinch and keyboard, the view from above, the scanning ray, the challenge and the
// extremes. The test pod has no graphics chip, so this suite exercises the processor
// renderer; mandelbulb-gl.mjs asks Chromium for software WebGL and exercises the shader.

import { check, evaluate, tap, press, shot, device, labReady, sleep, setControl, freshBrowser, waitFor, send, locate, paintedPixels, section, finish } from './harness.mjs';
import { bulbHelpers, difference, outlineDifference } from './bulb-helpers.mjs';

const { camera, text, readouts, sim, renderer, quality, busy, idle, grab } = bulbHelpers({ evaluate, waitFor });

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/mandelbulb.html');
await labReady();
await evaluate('window.wildMath.pause()');

section('renderer and quality');
await idle();
const kind = await renderer();
console.log(`# renderer in this run: ${kind}`);
const status = await text('#bulb-status');
check('the page says which renderer drew the picture', (kind === 'webgl' && /Drawn by WebGL/.test(status)) || (kind === 'cpu' && /Drawn by the slower processor renderer \(.{5,}\)/.test(status)), status);
check('on a phone the quality control stays on automatic and the picture is drawn at reduced quality', (await evaluate('window.wildMath.getParams().quality')) === 'auto' && (await quality()) === 'reduced' && /at reduced quality \(chosen automatically/.test(status), status);
check('the page says the surface is an estimate and how many steps a ray may take', /at most 72 steps along each ray\. The surface is an estimate\./.test(status), status);
const filled = await paintedPixels();
check('the solid fills a good part of the picture', filled > 12000 && filled < 60000, String(filled));
const first = await grab();
await shot('mandelbulb-power8');
const pageText = await evaluate('document.body.innerText');
check('the power convention is shown beside the control', /θ measured from the z axis/.test(pageText) && /White–Nylander/.test(pageText));
check('the page says when reduced quality is used and how to change it', /On phones, and wherever drawing is slow, the lab uses reduced quality unless you choose Full/.test(pageText) && /Automatic: reduced on phones, touch screens and slow devices/.test(pageText));

await setControl('quality', 'full');
await sleep(80);
check('choosing full quality starts a new picture', (await busy()) || (await quality()) === 'full');
await idle(60000);
const fullStatus = await text('#bulb-status');
check('full quality is the person’s choice and the page says so', (await quality()) === 'full' && /at full quality \(your choice\): at most 180 steps/.test(fullStatus), fullStatus);
const sharp = await grab();
check('the full picture shows the same solid as the reduced one, in more detail', outlineDifference(first, sharp) < 0.06 && difference(first, sharp) > 0.5, `outline ${outlineDifference(first, sharp).toFixed(3)}, shades ${difference(first, sharp).toFixed(2)}`);
await shot('mandelbulb-full');
await setControl('quality', 'reduced');
await idle();
check('reduced quality can be chosen by hand, with its limit stated', (await quality()) === 'reduced' && /your choice/.test(await text('#bulb-status')) && /Fine detail is less trustworthy/.test(await evaluate('document.body.innerText')));
await setControl('quality', 'auto');
await idle();

section('the picture sharpens in passes');
await setControl('power', 3);
const passes = await evaluate(`new Promise((resolve) => {
  const c = document.querySelector('.stage canvas');
  const seen = [];
  const started = performance.now();
  let longest = 0;
  let last = started;
  const look = () => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    seen.push(c.dataset.busy);
    if (c.dataset.busy === '0' && seen.includes('1') || now - started > 20000) resolve({ frames: seen.length, busyFrames: seen.filter((b) => b === '1').length, ms: now - started, longest });
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})`);
check('a new setting is drawn over several frames, not in one long block', passes.busyFrames >= 2 && passes.longest < 250, JSON.stringify(passes));
const three = await grab();
check('power 3 gives a different solid', difference(first, three) > 4, difference(first, three).toFixed(2));
check('the readout counts 2 matching sectors for power 3', /^\d of 2$/.test((await readouts())[2]), (await readouts()).join(' | '));
await shot('mandelbulb-power3');

section('light');
await setControl('light', 180);
await idle();
const backlit = await grab();
await setControl('light', 0);
await idle();
const frontlit = await grab();
const mean = (d) => d.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) / (d.length * 0.75);
check('light from the front is brighter than light from behind', mean(frontlit) > mean(backlit) * 1.15, `${mean(frontlit).toFixed(1)} vs ${mean(backlit).toFixed(1)}`);
await setControl('shade', 0);
await idle();
const flat = await grab();
await setControl('shade', 1);
await idle();
check('crevice shading darkens the picture', mean(flat) > mean(await grab()) + 1, `${mean(flat).toFixed(1)} vs ${mean(await grab()).toFixed(1)}`);

section('turning the picture');
await tap('.btn', 'Reset view');
const start = await camera();
check('the default view', JSON.stringify(start) === JSON.stringify({ yaw: 0.6, pitch: 0.4, zoom: 1 }), JSON.stringify(start));
await idle();
const stage = await locate('.stage canvas');
const scrollBefore = await evaluate('window.scrollY');
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x, y: stage.y }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 30, y: stage.y + 15 }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 60, y: stage.y + 30 }] });
await sleep(120);
check('while a finger is down the picture is still being worked on', await busy());
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(150);
let cam = await camera();
check('a one-finger drag turns and tilts the picture with the finger', Math.abs(cam.yaw - start.yaw + 0.6) < 0.06 && Math.abs(cam.pitch - start.pitch - 0.3) < 0.06 && cam.zoom === start.zoom, JSON.stringify(cam));
check('dragging on the canvas does not scroll the page', scrollBefore === (await evaluate('window.scrollY')));
await idle();
check('when the finger lifts the picture is finished', !(await busy()) && (await paintedPixels()) > 8000);
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x - 40, y: stage.y, id: 1 }, { x: stage.x + 40, y: stage.y, id: 2 }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x - 80, y: stage.y, id: 1 }, { x: stage.x + 80, y: stage.y, id: 2 }] });
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(150);
const pinched = await camera();
check('a two-finger pinch zooms without turning', Math.abs(pinched.zoom - 2) < 0.05 && pinched.yaw === cam.yaw && pinched.pitch === cam.pitch, JSON.stringify(pinched));
await idle();
await shot('mandelbulb-close');
await tap('.btn', 'Reset view');
check('Reset view returns to the default view', JSON.stringify(await camera()) === JSON.stringify(start), JSON.stringify(await camera()));

section('keyboard');
const keys = await evaluate("[...document.querySelectorAll('.orbit-keys button')].map((b) => ({ label: b.getAttribute('aria-label') ?? b.textContent, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width }))");
check('seven view buttons with names, each at least 44 px', keys.length === 7 && keys.every((k) => k.label.length > 5 && k.h >= 44 && k.w >= 44), JSON.stringify(keys));
await evaluate("document.querySelector('.orbit-keys button').focus()");
await press('Enter');
cam = await camera();
check('Enter on the focused button turns the view', Math.abs(cam.yaw - 0.75) < 1e-9, JSON.stringify(cam));
for (const [index, key, value] of [[1, 'yaw', 0.6], [2, 'pitch', 0.25], [3, 'pitch', 0.4], [4, 'zoom', 1.25], [5, 'zoom', 1]]) {
  await evaluate(`document.querySelectorAll('.orbit-keys button')[${index}].click()`);
  cam = await camera();
  check(`view button ${index + 1} sets ${key} to ${value}`, Math.abs(cam[key] - value) < 1e-9, JSON.stringify(cam));
}
await evaluate(`for (let i = 0; i < 60; i++) document.querySelectorAll('.orbit-keys button')[0].click()`);
cam = await camera();
check('turning wraps round and stays in range', cam.yaw >= -3.142 && cam.yaw <= 3.142, JSON.stringify(cam));
await setControl('power', 8);
await tap('#bulb-above');
cam = await camera();
check('one button looks straight down the z axis', cam.pitch === 1.571, JSON.stringify(cam));
await idle();
await shot('mandelbulb-above');
const above = await grab();
// seen from above, the picture of power 8 is the same after a turn of one seventh
const link = await evaluate('window.wildMath.link()');
await tap('.btn', 'Reset view');
await evaluate(`location.hash = ${JSON.stringify(link.slice(link.indexOf('#')))}`);
await sleep(500);
check('a link carries the view exactly', JSON.stringify(await camera()) === JSON.stringify(cam), `${JSON.stringify(await camera())} vs ${JSON.stringify(cam)}`);
await idle();
check('and the same picture comes back', difference(above, await grab()) < 1.5, difference(above, await grab()).toFixed(2));

section('the scanning ray');
await tap('.transport .btn', 'Reset');
await sleep(200);
check('the scan starts with the ray along the x axis', (await sim('sim.probe().k')) === 0 && /lat 0°, lon 0°/.test((await readouts())[1]), (await readouts()).join(' | '));
await tap('.transport .btn', 'Step');
check('one step sends one ray', (await sim('sim.probe().k')) === 1, String(await sim('sim.probe().k')));
await tap('.transport .btn', 'Play');
await waitFor('window.wildMath.getSim().probe().k >= 9', 15000);
await evaluate('window.wildMath.pause()');
await sleep(200);
const ray = await sim('sim.probe()');
const shown = await readouts();
check('readouts follow the ray and never show NaN', Number(shown[0]) === Number(ray.radius.toFixed(3)) && /^\d of 7$/.test(shown[2]) && !/NaN|Infinity|undefined/.test(shown.join(' ')), `${shown.join(' | ')} for ${JSON.stringify(ray)}`);
check('the scan plot is drawn and described', (await paintedPixels('.bulb-trace')) > 40 && /Ray \d+ of 56 met the surface \d\.\d{3} from the centre/.test(await text('.bulb-scan .bulb-note')), await text('.bulb-scan .bulb-note'));
check('the picture is not redrawn just because the ray moved', !(await busy()));

section('the challenge');
await tap('details.lesson > summary');
for (const [step, power, iterations, sectorsShown] of [[1, 8, 8, 7], [2, 3, 8, 2], [3, 5, 8, 4], [4, 8, 3, 7]]) {
  await tap(`.challenge-steps [data-step="${step}"]`);
  await evaluate('window.wildMath.pause()');
  await idle();
  const params = await evaluate('window.wildMath.getParams()');
  check(`challenge step ${step}: power ${power}, ${iterations} iterations, ${sectorsShown} sectors`, params.power === power && params.iterations === iterations && new RegExp(`of ${sectorsShown}$`).test((await readouts())[2]) && (await paintedPixels()) > 8000, `${JSON.stringify(params)} ${(await readouts()).join(' | ')}`);
}
await shot('mandelbulb-three-steps');

section('extremes');
for (const end of ['min', 'max']) {
  await evaluate(`(() => { const next = {}; for (const el of document.querySelectorAll('.card input[type=range][id^=param-]')) next[el.id.slice(6)] = Number(el.${end}); window.wildMath.setParams(next); })()`);
  await idle(60000);
  const params = await evaluate('JSON.stringify(window.wildMath.getParams())');
  check(`all sliders at ${end}: a picture is drawn and readouts are numbers`, (await paintedPixels()) > 3000 && !(await readouts()).join(' ').match(/NaN|Infinity|undefined/) && !/NaN|undefined/.test(await text('#bulb-status')), `${params} ${(await readouts()).join(' | ')} painted ${await paintedPixels()}`);
  await shot(`mandelbulb-${end}`);
}
check('nothing sticks out sideways on a phone', (await evaluate('document.documentElement.scrollWidth')) <= 390, String(await evaluate('document.documentElement.scrollWidth')));

section('switching renderer');
const before = await renderer();
await tap('#bulb-renderer');
await sleep(400);
const after = await renderer();
const toast = await text('.toast');
console.log(`# renderer after pressing the switch: ${after}${after === before ? ` (${toast})` : ''}`);
check('the switch either changes renderer or says why it cannot', after !== before || /WebGL cannot be used here: .{5,}/.test(toast), `${before} -> ${after}: ${toast}`);
await idle(60000);
check('a picture is on screen afterwards', (await paintedPixels()) > 3000);

section('desktop');
await device({ width: 1280, height: 800, mobile: false });
await freshBrowser('labs/mandelbulb.html');
await labReady();
await evaluate('window.wildMath.pause()');
await idle(60000);
const wide = await text('#bulb-status');
const desktopKind = await renderer();
check('on a desktop the reason for the quality is given', desktopKind === 'cpu' ? /reduced quality \(chosen automatically because the processor renderer is slow\)/.test(wide) : /at (full|reduced) quality \(chosen automatically/.test(wide), wide);
const centre = await locate('.stage canvas');
const zoomBefore = (await camera()).zoom;
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: centre.x, y: centre.y, deltaX: 0, deltaY: -200 });
await sleep(200);
check('the mouse wheel zooms in', (await camera()).zoom > zoomBefore, JSON.stringify(await camera()));
const yawBefore = (await camera()).yaw;
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: centre.x, y: centre.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: centre.x - 25, y: centre.y, button: 'left', buttons: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: centre.x - 50, y: centre.y, button: 'left', buttons: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: centre.x - 50, y: centre.y, button: 'left', clickCount: 1 });
await sleep(200);
check('a mouse drag turns the picture', Math.abs((await camera()).yaw - yawBefore - 0.5) < 0.06, JSON.stringify(await camera()));
await idle(60000);
await shot('mandelbulb-desktop');

finish();
