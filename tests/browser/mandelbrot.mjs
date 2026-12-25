// Wild Math 06, Mandelbrot lab: selecting c by tap without disturbing the view, pan and zoom
// by touch, wheel and keyboard, the orbits of c = 0 and c = 2, what the iteration limit can
// and cannot say, the zoom clamp, the hand-over to the Julia lab, and a saved view reopened
// from the gallery with exactly the same camera and picture.

import { check, evaluate, tap, shot, device, goto, reload, labReady, sleep, setControl, freshBrowser, waitFor, typeText, send, section, finish } from './harness.mjs';
import { cam, camText, orbit, readout, text, stageBox, idle, fingerprint, census, tapAt, dragTouch, pinch, pressButton, longestFrame } from './fractal-helpers.mjs';

const SPAN = 3.4;
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/mandelbrot.html');
await labReady();
await evaluate('window.wildMath.pause()');
await idle();

// ---------------------------------------------------------------- first picture
section('the picture and its labels');
let o = await orbit();
let c = await cam();
check('opens on the whole set with a bounded orbit selected', c.x === -0.6 && c.y === 0 && c.zoom === 1 && o.escapedAt === -1 && o.last === 300 && near(o.sel[0], -0.390541, 1e-12), JSON.stringify({ c, sel: o.sel }));
check('the orbit starts at 0 and its second point is the selected c', o.first[0][0] === 0 && o.first[0][1] === 0 && o.first[1][0] === o.sel[0] && o.first[1][1] === o.sel[1], JSON.stringify(o.first));
let picture = await census();
check('the picture has an inside region and many outside colours', picture.dark > 0.1 && picture.dark < 0.5 && picture.colours > 200, JSON.stringify(picture));
check('the side picture is the Julia set of the selected c', (await census('.mj-thumb')).colours > 50 && /^c = −0\.391 − 0\.587i$/.test(await text('.mj-point')), await text('.mj-point'));
check('labels say which is fixed and which varies', /c stays fixed and each pixel is a different start/.test(await text('.mj-note')) && /Each pixel is a constant c/.test(await evaluate("document.querySelector('.stage').getAttribute('aria-label')")) && /Each pixel is a different constant/.test(await text('.tagline')));
check('readouts report the verdict with its limit', (await readout())[0] === 'not by 300', (await readout()).join(' | '));
const hints = await evaluate("[...document.querySelectorAll('.lab .hint')].map((e) => e.textContent).join(' ')");
check('the hints state the limits honestly', /only not escaped in that many/.test(hints) && /Escape is decided at distance 2/.test(hints) && /about 16 digits/.test(hints) && /Zoom stops at ×1e13/.test(hints));
await shot('mandelbrot-phone');

// ---------------------------------------------------------------- tap selects, drag pans, pinch zooms
section('touch: tap selects, drag pans, pinch zooms');
let box = await stageBox();
const before = await camText();
await tapAt(box.x + box.w * 0.25, box.y + box.h * 0.4);
o = await orbit();
const expected = [-0.6 + (0.25 - 0.5) * SPAN, -(0.4 - 0.5) * SPAN];
check('a tap selects the constant under the finger', near(o.sel[0], expected[0], SPAN / box.w) && near(o.sel[1], expected[1], SPAN / box.w), JSON.stringify({ sel: o.sel, expected }));
c = await cam();
check('a tap does not move the view', c.x === -0.6 && c.y === 0 && c.zoom === 1 && before !== await camText(), JSON.stringify(c));
check('the tapped constant is outside and its orbit says so', o.escapedAt > 0 && o.escapedAt === o.last && /^\d+$/.test((await readout())[0]), JSON.stringify({ escapedAt: o.escapedAt, readout: await readout() }));
const selected = JSON.stringify(o.sel);
await dragTouch(box.x + box.w * 0.5, box.y + box.h * 0.5, box.x + box.w * 0.5 + 60, box.y + box.h * 0.5 - 30);
c = await cam();
check('a drag pans by the distance dragged', near(c.x, -0.6 - (60 / box.w) * SPAN, 0.01) && near(c.y, -(30 / box.h) * SPAN, 0.01) && c.zoom === 1, JSON.stringify(c));
check('a drag does not change the selected point', JSON.stringify((await orbit()).sel) === selected);
await pinch(box.x + box.w * 0.5, box.y + box.h * 0.5, 80, 240);
c = await cam();
check('a pinch zooms about the fingers', near(c.zoom, 3, 0.05) && near(c.x, -0.6 - (60 / box.w) * SPAN, 0.02), JSON.stringify(c));
check('a pinch does not change the selected point', JSON.stringify((await orbit()).sel) === selected);
await pinch(box.x + box.w * 0.5, box.y + box.h * 0.5, 240, 120);
check('pinching in zooms back out', near((await cam()).zoom, 1.5, 0.05), JSON.stringify(await cam()));
await idle();
check('the page did not scroll or overflow during the gestures', (await evaluate('window.scrollY')) === 0 && (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);

// ---------------------------------------------------------------- keyboard
section('keyboard: the same moves from buttons');
await tap('.btn', 'Reset view');
c = await cam();
check('Reset view returns to the whole set and keeps the selection', c.x === -0.6 && c.y === 0 && c.zoom === 1 && JSON.stringify(c.sel) === selected, JSON.stringify(c));
await pressButton('Zoom in');
await pressButton('Zoom in');
check('Zoom in, pressed twice with Enter, is four times closer about the centre', (await cam()).zoom === 4 && (await cam()).x === -0.6, JSON.stringify(await cam()));
await pressButton('Pan left');
await pressButton('Pan up');
c = await cam();
check('Pan left and Pan up move a fifth of the view', near(c.x, -0.6 - 0.2 * SPAN / 4, 1e-12) && near(c.y, 0.2 * SPAN / 4, 1e-12), JSON.stringify(c));
await pressButton('Pan right');
await pressButton('Pan down');
await pressButton('Zoom out');
c = await cam();
check('Pan right, Pan down and Zoom out undo them', near(c.x, -0.6, 1e-12) && near(c.y, 0, 1e-12) && c.zoom === 2, JSON.stringify(c));
await pressButton('Select the centre as c');
o = await orbit();
c = await cam();
check('Select the centre makes the centre the selected c, exactly', o.sel[0] === c.x && o.sel[1] === c.y && c.sel[0] === c.x, JSON.stringify({ sel: o.sel, c }));
await tapAt(box.x + box.w * 0.8, box.y + box.h * 0.2);
await pressButton('Centre on the selected point');
o = await orbit();
c = await cam();
check('Centre on the selected point moves the view to it', c.x === o.sel[0] && c.y === o.sel[1] && c.zoom === 2, JSON.stringify(c));
for (let i = 0; i < 46; i++) await pressButton('Zoom in');
c = await cam();
check('zoom is clamped at 1e13 and nothing on the page reads NaN or Infinity', c.zoom === 1e13 && !/NaN|Infinity/.test(await evaluate("document.querySelector('.lab').textContent")), String(c.zoom));
await idle();
await shot('mandelbrot-clamp');
for (let i = 0; i < 50; i++) await pressButton('Zoom out');
check('and at 0.25 on the way out', (await cam()).zoom === 0.25);
const tabbable = await evaluate("[...document.querySelectorAll('[data-action]')].map((b) => b.tabIndex >= 0 && !b.disabled && b.getBoundingClientRect().height >= 44).every(Boolean) && document.querySelectorAll('[data-action]').length");
check('all eight view buttons can be reached with Tab and are 44 px tall', tabbable === 8, String(tabbable));

// ---------------------------------------------------------------- acceptance: c = 0 and c = 2 from z = 0
section('acceptance: c = 0 and c = 2 from z = 0');
await tap('details.lesson > summary');
await tap('.lesson-body .btn', 'c = 0');
o = await orbit();
check('c = 0: the orbit is 0, 0, 0, … and has not escaped', JSON.stringify(o.sel) === '[0,0]' && o.escapedAt === -1 && o.first.every(([x, y]) => x === 0 && y === 0) && /orbit runs 0, 0, 0, 0, 0, …/.test(await text('.lesson-result')) && /drawn as inside/.test(await text('.lesson-result')), await text('.lesson-result'));
await tap('.lesson-body .btn', 'c = 2');
o = await orbit();
check('c = 2: the orbit is 0, 2, 6 and passes distance 2 at step 2', JSON.stringify(o.sel) === '[2,0]' && o.escapedAt === 2 && JSON.stringify(o.first.map(([x]) => x)) === '[0,2,6]' && /orbit runs 0, 2, 6\./.test(await text('.lesson-result')) && /passes distance 2 at step 2/.test(await text('.lesson-result')) && /then 38/.test(await text('.lesson-result')), await text('.lesson-result'));
check('the lesson paused the lab so the orbit can be stepped', o.paused === true && o.n === 0);
await tap('.transport .btn', 'Step');
let r = await readout();
check('Step shows the first point, 2, which is at distance 2 and not beyond it', (await orbit()).n === 1 && r[1] === '1' && r[2] === '2.000' && r[0] === '2', r.join(' | '));
await tap('.transport .btn', 'Step');
r = await readout();
check('Step again shows 6, the escape', (await orbit()).n === 2 && r[2] === '6.000', r.join(' | '));
await idle();
await shot('mandelbrot-c2');
await tap('.lesson-body .btn', 'c = −1');
o = await orbit();
check('c = −1: the orbit repeats 0, −1', JSON.stringify(o.first.map(([x]) => x)) === '[0,-1,0,-1]' && o.escapedAt === -1 && /0, −1, 0, −1, 0, …/.test(await text('.lesson-result')), await text('.lesson-result'));

// ---------------------------------------------------------------- acceptance: the iteration limit
section('acceptance: escape radius and finite iteration uncertainty');
await tap('.lesson-body .btn', 'c = −0.75 + 0.1i');
await setControl('iterations', 25);
await idle();
o = await orbit();
check('at a limit of 25 the point −0.75 + 0.1i is drawn as inside', o.escapedAt === -1 && o.limit === 25 && (await readout())[0] === 'not by 25', JSON.stringify({ escapedAt: o.escapedAt, readout: await readout() }));
await setControl('iterations', 100);
await idle();
o = await orbit();
check('at a limit of 100 the same point leaves at step 33', o.escapedAt === 33 && (await readout())[0] === '33', JSON.stringify({ escapedAt: o.escapedAt }));
check('the escape radius is 2 and the picture says so', o.radius === 2 && /Escape is decided at distance 2/.test(hints));
const insideAt = async (limit) => { await setControl('iterations', limit); await idle(); return (await census()).dark; };
const dark25 = await insideAt(25);
const dark500 = await insideAt(500);
check('the region drawn as inside shrinks when the limit rises', dark500 < dark25 && dark500 > 0, JSON.stringify({ dark25, dark500 }));

// ---------------------------------------------------------------- acceptance: restore the exact view from the gallery
section('acceptance: a saved view reopens from the gallery exactly');
await freshBrowser('labs/mandelbrot.html');
await labReady();
await evaluate('window.wildMath.pause()');
await tap('.chip', 'Deep spiral');
await evaluate('window.wildMath.pause()');
box = await stageBox();
// make the view an awkward one: no round numbers anywhere
await dragTouch(box.x + box.w * 0.5, box.y + box.h * 0.5, box.x + box.w * 0.5 - 37, box.y + box.h * 0.5 + 23);
await pinch(box.x + box.w * 0.45, box.y + box.h * 0.55, 90, 163);
await tapAt(box.x + box.w * 0.37, box.y + box.h * 0.61);
await tap('.swatch[data-palette="candy"]');
await setControl('iterations', 1200);
await setControl('bands', 4.5);
await tap('.transport .btn', 'Step');
await tap('.transport .btn', 'Step');
const frames = await longestFrame(1500);
await idle();
const saved = { camera: await camText(), orbit: await orbit(), picture: await fingerprint(), side: await fingerprint('.mj-thumb') };
c = JSON.parse(saved.camera);
check('the view to save is a zoomed, awkward one', c.zoom > 3000 && c.zoom < 4000 && !Number.isInteger(c.zoom) && String(c.x).length > 15 && saved.orbit.n === 2 && saved.orbit.params.iterations === 1200, saved.camera);
check('the page stays responsive while a deep picture sharpens', frames < 250, `longest frame ${frames} ms`);
await shot('mandelbrot-saved-view');
await tap('#save-name');
await typeText('Deep awkward view');
await tap('.card form .btn', 'Save');
await sleep(400);
// wander off, so the autosaved session is something else entirely
await tap('.chip', 'Whole set');
await tap('.swatch[data-palette="mono"]');
await evaluate('window.wildMath.pause()');
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
check('after a reload the lab is back on the session in progress, not the save', (await cam()).zoom === 1 && (await orbit()).palette === 'mono');
await goto('index.html');
await waitFor("document.querySelectorAll('a[href*=\"?open=\"]').length > 0");
const card = await evaluate("(() => { const a = document.querySelector('a[href*=\"?open=\"]'); const li = a.closest('li'); return { href: a.getAttribute('href'), text: li.textContent, thumb: (li.querySelector('img')?.getAttribute('src') || '').length }; })()");
check('the gallery lists the piece with a thumbnail', /Deep awkward view/.test(card.text) && card.href.startsWith('labs/mandelbrot.html?open=') && card.thumb > 800, JSON.stringify({ href: card.href, thumb: card.thumb }));
await shot('mandelbrot-gallery');
await tap('a[href*="?open="]');
await waitFor("location.pathname.endsWith('/labs/mandelbrot.html')");
await labReady();
const reopenedCamera = await camText();
check('reopened from the gallery: the camera is exactly the saved one', reopenedCamera === saved.camera, `${reopenedCamera}\n  # ${saved.camera}`);
o = await orbit();
check('reopened: settings, palette, selected point and orbit step are the saved ones, paused', JSON.stringify(o.params) === JSON.stringify(saved.orbit.params) && o.palette === 'candy' && JSON.stringify(o.sel) === JSON.stringify(saved.orbit.sel) && o.n === 2 && o.time === saved.orbit.time && o.paused === true, JSON.stringify({ now: o, saved: saved.orbit }));
await idle();
check('reopened: the picture is the same, pixel for pixel', (await fingerprint()) === saved.picture, `${await fingerprint()} vs ${saved.picture}`);
check('reopened: the Julia side picture is the same too', (await fingerprint('.mj-thumb')) === saved.side);
await shot('mandelbrot-reopened');
// and through a settings link, which carries the view but starts the orbit afresh
const link = await evaluate('window.wildMath.link()');
await freshBrowser('labs/mandelbrot.html');
await labReady();
await goto(link.slice(link.indexOf('labs/')));
await labReady();
await evaluate('window.wildMath.pause()');
check('a settings link restores the same camera and selected point', (await camText()) === saved.camera && JSON.stringify((await orbit()).params) === JSON.stringify(saved.orbit.params), await camText());

// ---------------------------------------------------------------- hand-over to the Julia lab
// This section comes after every touch gesture on purpose: in the test browser, once a page has been
// left by tapping a link, later touches reach pages only as clicks, so drags and pinches stop working.
section('open this Julia set');
await tap('.swatch[data-palette="ocean"]');
await tap('.chip', 'Seahorse valley');
await evaluate('window.wildMath.pause()');
await idle();
o = await orbit();
const href = await evaluate("document.querySelector('.mj-side a').getAttribute('href')");
check('the link carries the selected c to the Julia lab', href === 'julia.html#p.cRe=-0.745&p.cIm=0.113&pal=ocean' && near(o.sel[0], -0.7453, 1e-12), href);
await shot('mandelbrot-seahorse');
await tap('.mj-side a');
await waitFor("location.pathname.endsWith('/labs/julia.html')");
await labReady();
await evaluate('window.wildMath.pause()');
o = await orbit();
check('the Julia lab opens with that c fixed, the same palette and a clean address', o.params.cRe === -0.745 && o.params.cIm === 0.113 && o.c[0] === -0.745 && o.palette === 'ocean' && (await evaluate('location.hash')) === '' && /fixed c = −0\.745 \+ 0\.113i/.test(await evaluate("document.querySelector('.stage').getAttribute('aria-label') + ' fixed c = ' + document.querySelector('.mj-point').textContent.slice(4)")), JSON.stringify(o.params));
await idle();
await shot('julia-from-mandelbrot');

// ---------------------------------------------------------------- desktop: mouse and wheel
section('desktop: click selects, drag pans, wheel zooms about the cursor');
await device({ width: 1280, height: 900, mobile: false });
await freshBrowser('labs/mandelbrot.html');
await labReady();
await evaluate('window.wildMath.pause()');
await idle();
box = await stageBox();
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
const px = box.x + box.w * 0.7;
const py = box.y + box.h * 0.3;
await mouse('mousePressed', px, py);
await mouse('mouseReleased', px, py);
await sleep(150);
o = await orbit();
const under = [-0.6 + 0.2 * SPAN, 0.2 * SPAN];
check('a click selects the constant under the cursor', near(o.sel[0], under[0], SPAN / box.w) && near(o.sel[1], under[1], SPAN / box.w) && (await cam()).zoom === 1, JSON.stringify(o.sel));
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: px, y: py, deltaX: 0, deltaY: -400 });
await sleep(200);
c = await cam();
const stillUnder = [c.x + 0.2 * SPAN / c.zoom, c.y + 0.2 * SPAN / c.zoom];
const pixel = () => SPAN / c.zoom / box.w;
check('the wheel zooms in and keeps the point under the cursor in place, to the pixel', c.zoom > 1.5 && near(stillUnder[0], under[0], pixel()) && near(stillUnder[1], under[1], pixel()), JSON.stringify({ c, stillUnder, under }));
const zoomed = c;
await mouse('mousePressed', px, py);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px + 50, y: py + 20, button: 'left', buttons: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px + 100, y: py + 40, button: 'left', buttons: 1 });
await mouse('mouseReleased', px + 100, py + 40);
await sleep(150);
c = await cam();
check('a mouse drag pans and does not select', near(c.x, zoomed.x - (100 / box.w) * SPAN / zoomed.zoom, pixel()) && near(c.y, zoomed.y + (40 / box.h) * SPAN / zoomed.zoom, pixel()) && JSON.stringify(c.sel) === JSON.stringify(o.sel), JSON.stringify(c));
await idle();
check('the wide layout has no sideways scrolling', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await shot('mandelbrot-desktop');

finish();
