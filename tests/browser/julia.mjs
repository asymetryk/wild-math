// Wild Math 06, Julia lab: the constant is fixed and the start varies. Sliders and the small
// Mandelbrot map set c, a tap chooses the start, c = 0 behaves as the worked example says,
// the link leads back to the Mandelbrot lab centred on c, and a saved view reopens exactly.

import { check, evaluate, tap, shot, device, goto, reload, labReady, sleep, setControl, freshBrowser, waitFor, typeText, section, finish } from './harness.mjs';
import { cam, camText, orbit, readout, text, stageBox, idle, fingerprint, census, tapAt, dragTouch, pinch, pressButton } from './fractal-helpers.mjs';

const SPAN = 3.6;
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/julia.html');
await labReady();
await evaluate('window.wildMath.pause()');
await idle();

section('the picture and its labels');
let o = await orbit();
let c = await cam();
check('opens on the rabbit with a start selected near where its lobes meet', o.params.cRe === -0.123 && o.params.cIm === 0.745 && JSON.stringify(o.sel) === '[-0.26,0.47]' && c.x === 0 && c.y === 0 && c.zoom === 1, JSON.stringify({ o: o.params, c }));
check('the orbit starts at the selected point, with c the same throughout', o.first[0][0] === -0.26 && o.first[0][1] === 0.47 && near(o.first[1][0], 0.26 * 0.26 - 0.47 * 0.47 - 0.123, 1e-12) && o.c[0] === -0.123);
let picture = await census();
check('the picture has an inside region and many outside colours', picture.dark > 0.05 && picture.dark < 0.4 && picture.colours > 200, JSON.stringify(picture));
check('labels say which is fixed and which varies', /c is fixed|fixed constant c/.test(await evaluate("document.querySelector('.stage').getAttribute('aria-label')")) && /same for every pixel\. Only the starting point changes/.test(await text('#param-cRe-hint')) && /one constant for the whole picture\. Each pixel is a different starting point/.test(await text('.tagline')), await text('#param-cRe-hint'));
check('the side note ties c to the Mandelbrot test', /From 0 the orbit stays within 2 for all 200 steps\. If it never leaves, this Julia set is one piece\./.test(await text('.mj-note')) && (await text('.mj-point')) === 'c = −0.123 + 0.745i', await text('.mj-note'));
const hints = await evaluate("[...document.querySelectorAll('.lab .hint')].map((e) => e.textContent).join(' ')");
check('the hints state the escape radius and the limits', /R = 2\.000 from 0 never returns\. R is the larger of 2 and the size of c/.test(hints) && /only not escaped in that many/.test(hints) && /about 16 digits/.test(hints), hints.slice(0, 300));
await shot('julia-phone');

section('touch: tap chooses the start, drag pans, pinch zooms');
let box = await stageBox();
await tapAt(box.x + box.w * 0.3, box.y + box.h * 0.7);
o = await orbit();
const expected = [(0.3 - 0.5) * SPAN, -(0.7 - 0.5) * SPAN];
check('a tap starts an orbit under the finger and leaves c alone', near(o.sel[0], expected[0], SPAN / box.w) && near(o.sel[1], expected[1], SPAN / box.w) && o.first[0][0] === o.sel[0] && o.params.cRe === -0.123 && (await cam()).zoom === 1, JSON.stringify(o.sel));
const start = JSON.stringify(o.sel);
await dragTouch(box.x + box.w * 0.5, box.y + box.h * 0.5, box.x + box.w * 0.5 - 50, box.y + box.h * 0.5 + 40);
c = await cam();
check('a drag pans and keeps the start', near(c.x, (50 / box.w) * SPAN, 0.01) && near(c.y, (40 / box.h) * SPAN, 0.01) && JSON.stringify((await orbit()).sel) === start, JSON.stringify(c));
await pinch(box.x + box.w * 0.5, box.y + box.h * 0.5, 70, 280);
check('a pinch zooms and keeps the start', near((await cam()).zoom, 4, 0.08) && JSON.stringify((await orbit()).sel) === start, JSON.stringify(await cam()));
await pressButton('Zoom out');
await pressButton('Start from the centre');
o = await orbit();
c = await cam();
check('from the keyboard: Zoom out, then Start from the centre', near(c.zoom, 2, 0.04) && o.sel[0] === c.x && o.sel[1] === c.y, JSON.stringify(c));
await tap('.btn', 'Reset view');

section('the constant: sliders, the explorer’s challenge and the map');
await setControl('cRe', -1);
await setControl('cIm', 0);
await idle();
o = await orbit();
check('the sliders set c = −1 and the orbit restarts with the same start', o.c[0] === -1 && o.c[1] === 0 && o.n === 0 && JSON.stringify(o.sel) === JSON.stringify(c.sel) && /stays within 2 for all 200 steps/.test(await text('.mj-note')));
await setControl('cRe', 0.5);
await idle();
picture = await census();
check('c = 0.5 is dust: the orbit of 0 leaves at step 5 and almost nothing is drawn as inside', /passes 2 at step 5, so this Julia set is a dust/.test(await text('.mj-note')) && picture.dark < 0.002, JSON.stringify({ note: await text('.mj-note'), picture }));
await shot('julia-dust');
await setControl('cRe', 2);
await setControl('cIm', 2);
await idle();
o = await orbit();
check('at the corner c = 2 + 2i the escape radius is the size of c and nothing reads NaN', near(o.radius, Math.sqrt(8), 1e-12) && /R = 2\.828/.test(await text('#param-cIm-hint')) && !/NaN|Infinity/.test(await evaluate("document.querySelector('.lab').textContent")), String(o.radius));
await evaluate("document.querySelector('.mj-thumb').scrollIntoView({ block: 'center' })");
await sleep(150);
const map = await evaluate("(() => { const b = document.querySelector('.mj-thumb').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()");
await tapAt(map.x + map.w * 0.5, map.y + map.h * 0.5);
o = await orbit();
check('a tap on the small Mandelbrot map sets c to the point tapped', near(o.params.cRe, -0.3, 0.05) && near(o.params.cIm, 0, 0.05), JSON.stringify(o.params));
await dragTouch(map.x + map.w * 0.5, map.y + map.h * 0.5, map.x + map.w * 0.3, map.y + map.h * 0.35);
o = await orbit();
check('dragging on the map moves c with the finger', near(o.params.cRe, -0.3 - 0.2 * 4.2, 0.06) && near(o.params.cIm, 0.15 * 4.2, 0.06), JSON.stringify(o.params));

section('worked example: c = 0');
await tap('details.lesson > summary');
await tap('.lesson-body .btn', 'Start at 0.5');
o = await orbit();
check('c = 0, start 0.5: 0.5, 0.25, 0.0625, … stays', o.params.cRe === 0 && o.params.cIm === 0 && JSON.stringify(o.first.map(([x]) => x)) === '[0.5,0.25,0.0625,0.00390625]' && o.escapedAt === -1 && /orbit runs 0\.5, 0\.25, 0\.0625, 0\.00390625, /.test(await text('.lesson-result')) && /drawn as staying/.test(await text('.lesson-result')), await text('.lesson-result'));
await idle();
// the dark label backdrops add a little to the disc's share
picture = await census();
const side = SPAN / (await cam()).zoom;
check('for c = 0 the inside is the unit disc: π out of the area in view', picture.dark > Math.PI / (side * side) - 0.005 && picture.dark < Math.PI / (side * side) + 0.03, JSON.stringify({ picture, side, disc: Math.PI / (side * side) }));
await tap('.lesson-body .btn', 'Start at 1');
o = await orbit();
check('c = 0, start 1: stays at 1', JSON.stringify(o.first.map(([x]) => x)) === '[1,1,1,1]' && o.escapedAt === -1 && /orbit runs 1, 1, 1, 1, 1, …/.test(await text('.lesson-result')), await text('.lesson-result'));
await tap('.lesson-body .btn', 'Start at 2');
o = await orbit();
check('c = 0, start 2: 2, 4 and it has escaped at step 1', JSON.stringify(o.first.map(([x]) => x)) === '[2,4]' && o.escapedAt === 1 && /orbit runs 2, 4\./.test(await text('.lesson-result')) && /passes distance 2 at step 1/.test(await text('.lesson-result')), await text('.lesson-result'));
await tap('.transport .btn', 'Step');
check('Step shows the escape and the readouts follow', (await readout()).join('|') === '1|1|4.000', (await readout()).join('|'));
await shot('julia-circle');

section('acceptance: a saved Julia view reopens from the gallery exactly');
await freshBrowser('labs/julia.html');
await labReady();
await evaluate('window.wildMath.pause()');
await tap('.chip', 'Spiral dust');
await evaluate('window.wildMath.pause()');
box = await stageBox();
await pinch(box.x + box.w * 0.6, box.y + box.h * 0.4, 60, 247);
await dragTouch(box.x + box.w * 0.5, box.y + box.h * 0.5, box.x + box.w * 0.5 + 41, box.y + box.h * 0.5 - 19);
await tapAt(box.x + box.w * 0.44, box.y + box.h * 0.52);
await setControl('iterations', 400);
await tap('.transport .btn', 'Step');
await idle();
const saved = { camera: await camText(), orbit: await orbit(), picture: await fingerprint() };
await shot('julia-saved-view');
await tap('#save-name');
await typeText('Dust close up');
await tap('.card form .btn', 'Save');
await sleep(400);
await tap('.chip', 'Circle');
await evaluate('window.wildMath.pause()');
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await goto('index.html');
await waitFor("document.querySelectorAll('a[href*=\"?open=\"]').length > 0");
await tap('a[href*="?open="]');
await waitFor("location.pathname.endsWith('/labs/julia.html')");
await labReady();
o = await orbit();
check('reopened from the gallery: camera, constant, start and orbit step are exactly the saved ones', (await camText()) === saved.camera && JSON.stringify(o.params) === JSON.stringify(saved.orbit.params) && JSON.stringify(o.sel) === JSON.stringify(saved.orbit.sel) && o.n === saved.orbit.n && o.time === saved.orbit.time && o.paused, `${await camText()} vs ${saved.camera}`);
check('the saved view was a zoomed one', JSON.parse(saved.camera).zoom > 3.5 && o.params.cRe === -0.8 && o.params.iterations === 400, saved.camera);
await idle();
check('reopened: the picture is the same, pixel for pixel', (await fingerprint()) === saved.picture);

// This section comes after every touch gesture on purpose: in the test browser, once a page has been
// left by tapping a link, later touches reach pages only as clicks, so drags and pinches stop working.
section('back to the Mandelbrot lab');
await tap('.chip', 'Basilica');
await evaluate('window.wildMath.pause()');
await tap('.swatch[data-palette="forest"]');
await idle();
const href = await evaluate("document.querySelector('.mj-side a').getAttribute('href')");
check('the link back carries a view centred on c with c selected', href.startsWith('mandelbrot.html#') && decodeURIComponent(href).includes('cam={"x":-1,"y":0,"zoom":4,"sel":[-1,0]}') && href.includes('pal=forest'), href);
await evaluate("document.querySelector('.mj-side a').scrollIntoView({ block: 'center' })");
await tap('.mj-side a');
await waitFor("location.pathname.endsWith('/labs/mandelbrot.html')");
await labReady();
await evaluate('window.wildMath.pause()');
o = await orbit();
check('the Mandelbrot lab opens centred on c = −1 with it selected', (await camText()) === '{"x":-1,"y":0,"zoom":4,"sel":[-1,0]}' && JSON.stringify(o.sel) === '[-1,0]' && o.palette === 'forest' && JSON.stringify(o.first.map(([x]) => x)) === '[0,-1,0,-1]', await camText());
await idle();
await shot('mandelbrot-from-julia');

finish();
