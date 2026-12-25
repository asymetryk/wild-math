// Gray–Scott patterns on a phone-sized touch screen: painting by drag, the keyboard-reachable
// actions, the documented boundary condition and time step, Step, the presets' start patterns,
// exact save and reload, and nothing overflowing.

import { check, evaluate, tap, shot, device, labReady, sleep, send, reload, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/gray-scott.html');
await labReady();

const sim = (expression) => evaluate(`(() => { const s = window.wildMath.getSim(); return ${expression}; })()`);
const patches = () => sim('s.patches().count');
const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const pause = () => evaluate('window.wildMath.pause()');
const fingerprint = () => sim(`(() => { let a = 0, b = 0; for (let i = 0; i < s.v.length; i++) { a += s.v[i] * (i % 97 + 1); b += s.u[i] * (i % 89 + 1); } return [s.steps, a, b].join(); })()`);
const canvasBox = () => evaluate(`(() => { document.querySelector('.stage canvas').scrollIntoView({ block: 'center' }); const b = document.querySelector('.stage canvas').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
const tall = async (name) => { await device({ width: 390, height: 1700, mobile: true }); await sleep(400); await shot(name); await device({ width: 390, height: 844, mobile: true }); await sleep(300); };

section('the numerical scheme is on the page');
const scheme = await evaluate("document.querySelector('.gs-scheme').textContent");
check('the grid size, time step and wrapped edges are stated under the picture', /128 by 128/.test(scheme) && /time step 1/.test(scheme) && /edges wrap/.test(scheme), scheme);
const hints = await evaluate("document.querySelector('.lab').textContent");
check('the controls name forward Euler, the five-point Laplacian and the limit on diffusion', /forward Euler/.test(hints) && /five-point/.test(hints) && /0\.25/.test(hints));
check('the default start has grown from 14 dabs', (await patches()) >= 10, String(await patches()));

section('actions');
await pause();
await tap('[data-action="clear"]');
await sleep(250);
check('Clear leaves a blank grid', (await patches()) === 0 && (await sim('s.meanV()')) === 0 && (await readout(2)) === '0', await readout(2));
await tap('[data-action="centre"]');
await sleep(250);
check('“Drop a seed in the middle” adds one patch at the centre', (await patches()) === 1 && (await sim('s.v[64 * 128 + 64]')) > 0.2 && (await readout(2)) === '1', await readout(2));
await tap('[data-action="scatter"]');
await sleep(250);
const afterScatter = await patches();
check('“Scatter seeds” adds several more', afterScatter >= 6, String(afterScatter));
const focusable = await evaluate(`[...document.querySelectorAll('[data-action]')].every((b) => b.tagName === 'BUTTON' && b.tabIndex === 0 && b.getBoundingClientRect().height >= 44)`);
check('the three actions are ordinary buttons, reachable by keyboard and 44 px tall', focusable);
await evaluate(`document.querySelector('[data-action="clear"]').focus()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await sleep(250);
check('Enter on the focused Clear button clears the grid', (await patches()) === 0);

section('painting');
let box = await canvasBox();
const at = (fx, fy) => ({ x: box.x + box.w * fx, y: box.y + box.h * fy });
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0.25, 0.3)] });
for (let n = 1; n <= 8; n++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(0.25 + 0.05 * n, 0.3 + 0.02 * n)] });
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(300);
const stroke = await sim(`(() => { let n = 0, minX = 999, maxX = -1; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) if (s.v[y * 128 + x] > 0.1) { n++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); } return { n, minX, maxX, count: s.patches().count, u: Math.min(...s.u) }; })()`);
check('a finger drag paints one unbroken stroke of V where the finger went', stroke.count === 1 && stroke.minX >= 26 && stroke.minX <= 32 && stroke.maxX >= 80 && stroke.maxX <= 87, JSON.stringify(stroke));
check('painting does not move the page', (await evaluate('document.documentElement.scrollLeft')) === 0);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at(0.7, 0.75).x, y: at(0.7, 0.75).y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at(0.7, 0.75).x, y: at(0.7, 0.75).y, button: 'left', clickCount: 1 });
await sleep(250);
check('a single tap or click adds one dab', (await patches()) === 2 && (await sim('s.v[96 * 128 + 89]')) > 0.2, String(await patches()));
await shot('gray-scott-painted');

section('step and play');
const before = await sim('s.steps');
await tap('.transport .btn', 'Step');
await sleep(250);
const speed = await evaluate('window.wildMath.getParams().speed');
check('Step runs one stride of the playhead: 30 ticks of `speed` Euler steps', (await sim('s.steps')) - before === 30 * speed, `${(await sim('s.steps')) - before}`);
check('the steps readout agrees with the model', (await readout(0)).replace(/\D/g, '') === String(await sim('s.steps')), await readout(0));
await tap('.transport .btn', 'Play');
await sleep(1500);
await pause();
const grown = await sim('s.steps') - before;
check('Play advances at about 120 × speed steps a second', grown > 400 && grown < 4000, String(grown));
check('the painted stroke is still alive after running', (await patches()) >= 1 && (await sim('s.meanV()')) > 0.001, String(await patches()));

section('save and reload');
const saved = await fingerprint();
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await sleep(300);
check('a reload restores the painted grid exactly', (await fingerprint()) === saved, `${saved} / ${await fingerprint()}`);

section('presets');
const expected = { Mitosis: 14, Coral: 1, Maze: 4, Worms: null, Holes: 14, Solitons: 14 };
for (const [label, count] of Object.entries(expected)) {
  await tap('.chip', label);
  await pause();
  await tap('.transport .btn', 'Reset');
  await sleep(700);
  const n = await patches();
  check(`${label} starts from its own dabs`, count === null ? n > 20 : n === count, String(n));
}
await tap('.chip', 'Maze');
await evaluate(`(() => { window.wildMath.pause(); window.wildMath.getSim().advance(6000); window.wildMath.markChanged(); })()`);
await sleep(500);
const maze = await sim('s.patches()');
check('Maze run forward 6,000 steps is a connected labyrinth covering about two thirds', maze.cover > 0.5 && maze.cover < 0.75 && maze.largest > 0.3, JSON.stringify(maze));
check('no NaN, Infinity or undefined anywhere in the lab', !(await evaluate(`/NaN|Infinity|undefined/.test(document.querySelector('.lab').innerText)`)));
check('no sideways scrolling at 390 px', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await tall('gray-scott-maze');
await tap('.chip', 'Coral');
await evaluate(`(() => { window.wildMath.pause(); window.wildMath.getSim().advance(5000); window.wildMath.markChanged(); })()`);
await sleep(500);
await shot('gray-scott-coral');

finish();
