// Wild Math 10, Mandelbulb on WebGL. The ordinary test browser runs with the graphics chip
// switched off, so the lab falls back to its processor renderer there. This suite starts
// Chromium with its software WebGL (SwiftShader) instead, so that the fragment shader is
// compiled and run, compared with the processor renderer, and then made to lose its context.
// Software WebGL is not a phone's graphics chip: speed and driver quirks are not tested here.

import { chmodSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = readdirSync('/ms-playwright').find((d) => /^chromium-\d+$/.test(d));
const wrapper = '/tmp/chrome-software-gl.sh';
writeFileSync(wrapper, `#!/bin/sh
# The harness passes --disable-gpu; leave it out and ask for SwiftShader.
for a in "$@"; do
  shift
  [ "$a" = "--disable-gpu" ] || set -- "$@" "$a"
done
exec ${join('/ms-playwright', dir, 'chrome-linux', 'chrome')} --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist "$@"
`);
chmodSync(wrapper, 0o755);
process.env.CHROME = wrapper;

const { check, evaluate, tap, shot, device, labReady, sleep, setControl, freshBrowser, waitFor, send, locate, paintedPixels, section, finish } = await import('./harness.mjs');
const { bulbHelpers, difference } = await import('./bulb-helpers.mjs');
const { camera, text, renderer, quality, busy, idle, grab } = bulbHelpers({ evaluate, waitFor });

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/mandelbulb.html');
await labReady();
await evaluate('window.wildMath.pause()');

section('is there WebGL at all');
const probe = await evaluate(`(() => {
  const strict = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
  const gl = document.createElement('canvas').getContext('webgl');
  if (!gl) return { any: false };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const high = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  return { any: true, strict: Boolean(strict), name: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), highp: high ? high.precision : 0 };
})()`);
console.log(`# WebGL in this browser: ${JSON.stringify(probe)}`);
if (!probe.any) {
  console.log('# No WebGL could be had in this pod, so the shader was NOT exercised by this run.');
  check('without WebGL the lab uses the processor renderer and says so', (await renderer()) === 'cpu' && /processor renderer/.test(await text('#bulb-status')));
  finish();
}

section('choosing the renderer');
await idle(60000);
const initial = await renderer();
console.log(`# renderer chosen automatically: ${initial}`);
check('software WebGL is not chosen automatically; a real graphics chip is', initial === (probe.strict ? 'webgl' : 'cpu'), `${initial} with ${JSON.stringify(probe)}`);
await setControl('quality', 'reduced');
await evaluate("document.querySelector('.stage canvas').dispatchEvent(new Event('wild-same-size'))");
await idle(60000);
if ((await renderer()) === 'webgl') { await tap('#bulb-renderer'); await idle(60000); }
check('the processor renderer is in use for the reference picture', (await renderer()) === 'cpu');
const cpuPicture = await grab();
await shot('mandelbulb-gl-reference-cpu');
await tap('#bulb-renderer');
await sleep(300);
check('pressing Try WebGL switches to the shader', (await renderer()) === 'webgl' && /Drawn by WebGL on the graphics chip, at reduced quality \(your choice\)/.test(await text('#bulb-status')), `${await renderer()}: ${await text('#bulb-status')} ${await text('.toast')}`);
check('the button now offers the way back', (await text('#bulb-renderer')) === 'Use the processor renderer');

section('the shader draws the same solid as the JavaScript');
await idle(120000);
const glPicture = await grab();
await shot('mandelbulb-gl-power8');
check('the WebGL picture is not blank', (await paintedPixels()) > 12000, String(await paintedPixels()));
const gap = difference(cpuPicture, glPicture);
check('at power 8 the two renderers agree to within a few shades', gap < 4, `mean difference ${gap.toFixed(2)} of 255`);
for (const [power, iterations, clicks] of [[2, 12, []], [3, 6, [[0, 9], [3, 5], [4, 2]]], [12, 16, [[1, 12], [2, 9]]], [5, 2, [[6, 1], [5, 2]]]]) {
  // view buttons: 0 and 1 turn, 2 and 3 tilt, 4 and 5 zoom, 6 looks down the z axis
  await evaluate(`(() => {
    window.wildMath.setParams({ power: ${power}, iterations: ${iterations} });
    const keys = document.querySelectorAll('.orbit-keys button');
    for (const [index, times] of ${JSON.stringify(clicks)}) for (let i = 0; i < times; i++) keys[index].click();
  })()`);
  await idle(120000);
  const byGl = await grab();
  const glPainted = await paintedPixels();
  await tap('#bulb-renderer');
  await idle(120000);
  const byCpu = await grab();
  check(`power ${power}, ${iterations} iterations: the renderers agree`, (await renderer()) === 'cpu' && glPainted > 2000 && difference(byGl, byCpu) < 4, `mean difference ${difference(byGl, byCpu).toFixed(2)}, painted ${glPainted}`);
  await tap('#bulb-renderer');
  await sleep(200);
}
check('back on WebGL', (await renderer()) === 'webgl');

section('moving on WebGL');
await evaluate('window.wildMath.setParams({ power: 8, iterations: 8 })');
await idle(120000);
const stage = await locate('.stage canvas');
const yaw = (await camera()).yaw;
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x, y: stage.y }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 30, y: stage.y }] });
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + 60, y: stage.y }] });
await sleep(200);
check('while a finger is down a quick picture is shown and the sharp one waits', (await busy()) && (await paintedPixels()) > 8000);
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await idle(120000);
check('after the finger lifts the sharp picture arrives', !(await busy()) && Math.abs((await camera()).yaw - yaw) > 0.3 && (await paintedPixels()) > 8000);
await setControl('quality', 'full');
await idle(180000);
check('full quality on WebGL finishes and says 180 steps', (await quality()) === 'full' && /at most 180 steps/.test(await text('#bulb-status')) && (await paintedPixels()) > 12000, await text('#bulb-status'));
await shot('mandelbulb-gl-full');
const png = await evaluate("(() => { const c = document.querySelector('.stage canvas'); return c.toDataURL('image/png').length; })()");
check('the picture can be exported as a PNG while WebGL is in use', png > 20000, String(png));
await setControl('quality', 'reduced');
await idle(120000);

section('losing the WebGL context');
const beforeLoss = await grab();
await evaluate("document.querySelector('.stage canvas').dispatchEvent(new Event('wild-lose-context'))");
await waitFor("document.querySelector('.stage canvas').dataset.renderer === 'cpu'", 10000);
check('the lab notices and falls back to the processor renderer', (await renderer()) === 'cpu' && /graphics chip dropped the picture/.test(await text('#bulb-status')), await text('#bulb-status'));
check('the person is told', /WebGL stopped, so the picture is now drawn by the slower processor renderer/.test(await text('.toast')), await text('.toast'));
await idle(60000);
check('the same solid is drawn again by the processor', difference(beforeLoss, await grab()) < 4 && (await paintedPixels()) > 12000, difference(beforeLoss, await grab()).toFixed(2));
await setControl('power', 3);
await idle(60000);
check('settings still work after the loss', (await paintedPixels()) > 8000 && difference(beforeLoss, await grab()) > 4);
await shot('mandelbulb-gl-after-loss');
await tap('#bulb-renderer');
await sleep(500);
await idle(120000);
console.log(`# after asking for WebGL again: ${await renderer()} (${await text('.toast')})`);
check('asking for WebGL again gives a picture either way', (await paintedPixels()) > 8000);

finish();
