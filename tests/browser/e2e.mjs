// Kuramoto lab and gallery: touch (phone emulation), keyboard (desktop), restore after
// reload, sound only after a tap, and reopening a save from the gallery.

import { BASE, check, send, evaluate, waitFor, loaded, tap, click, press, shot, device, goto, reload, labReady, sleep, finish } from './harness.mjs';

const state = () => evaluate(`(() => {
  const sim = window.wildMath.getSim();
  return {
    params: window.wildMath.getParams(), seed: window.wildMath.getSeed(), paused: window.wildMath.paused,
    time: sim.time, r: sim.order().r, count: sim.count, pinned: sim.pinned,
    theta: Array.from(sim.theta.subarray(0, sim.count)),
    play: document.querySelector('.transport .primary').textContent,
    readoutR: document.querySelector('.readouts dd.primary').textContent,
    readoutT: document.querySelectorAll('.readouts dd')[2].textContent,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    pressed: [...document.querySelectorAll('.chip')].findIndex((c) => c.getAttribute('aria-pressed') === 'true'),
    saves: [...document.querySelectorAll('.saves .save-name')].map((e) => e.textContent),
    sound: document.querySelector('.btn.sound').getAttribute('aria-pressed'),
  };
})()`);

// ====================================================================================
// 1. Phone: touch
// ====================================================================================
console.log('# phone (390 x 844, touch)');
await device({ width: 390, height: 844, mobile: true });
await goto('labs/kuramoto.html');
await evaluate('localStorage.clear()');
await reload();
await labReady();
await sleep(1500);

let s = await state();
check('lab loads and runs on a phone-sized screen', s.play === 'Pause' && s.time > 0.5, JSON.stringify({ play: s.play, time: s.time }));
check('no sideways scrolling at 390 px', s.overflow <= 0, `overflow ${s.overflow}px`);
check('coherence readout shows a number', /^[01]\.\d{3}$/.test(s.readoutR), s.readoutR);
check('first visit starts on the Fireflies preset with the demo seed', s.pressed === 0 && s.seed === '1729');
const painted = await evaluate(`(() => {
  const c = document.querySelector('canvas.ring');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let bright = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) bright++;
  return bright;
})()`);
check('the ring canvas has lights drawn on it', painted > 200, `${painted} bright pixels`);
const smallTargets = await evaluate(`[...document.querySelectorAll('button, input[type=range], input[type=text], a.back')]
  .filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 44)).map((e) => e.textContent.trim() || e.id)`);
check('every visible control is at least 44 px tall', smallTargets.length === 0, smallTargets.join(', '));
check('nothing sounds before a tap on Sound: no notes, and any audio engine is asleep', (await evaluate('window.__audio.notes')) === 0 && (await evaluate('window.__audio.state()')) !== 'running', await evaluate('JSON.stringify({ notes: window.__audio.notes, state: window.__audio.state() })'));
await shot('phone-lab');

const pinnedRing = await evaluate(`(() => {
  document.querySelector('#param-spread').scrollIntoView({ block: 'center' });
  const ring = document.querySelector('canvas.ring').getBoundingClientRect();
  const slider = document.querySelector('#param-spread').getBoundingClientRect();
  return { ringTop: ring.top, ringBottom: ring.bottom, sliderTop: slider.top, sliderBottom: slider.bottom, h: window.innerHeight };
})()`);
check('phone: the ring stays on screen while a slider is in reach below it',
  pinnedRing.ringTop >= 0 && pinnedRing.ringBottom <= pinnedRing.sliderTop && pinnedRing.sliderBottom <= pinnedRing.h, JSON.stringify(pinnedRing));
const oneLine = await evaluate("[...document.querySelectorAll('.transport .btn')].every((b) => b.getBoundingClientRect().height < 50)");
check('phone: transport button labels fit on one line', oneLine);

await tap('.transport .btn', 'Pause');
s = await state();
check('touch: tapping Pause pauses', s.paused === true && s.play === 'Play');
const before = s.time;
await tap('.transport .btn', 'Step');
s = await state();
check('touch: tapping Step advances 0.05 s', Math.abs(s.time - before - 0.05) < 1e-9, `${before} -> ${s.time}`);
await tap('.transport .btn', 'Reset');
s = await state();
check('touch: tapping Reset returns to time 0', s.time === 0);

await tap('.chip', 'Strong lock');
await sleep(9000);
s = await state();
check('touch: Strong lock preset (fixed demo seed) raises coherence above 0.9', s.r > 0.9 && s.params.coupling === 4 && s.seed === '1729', `R=${s.r}`);
const strongR = s.r;
await tap('.chip', 'Drift');
await sleep(7000);
s = await state();
check('touch: Drift preset (zero coupling) leaves coherence low', s.params.coupling === 0 && s.r < 0.6 && s.r < strongR - 0.3, `R=${s.r}`);

// drag a light with a finger
await tap('.transport .btn', 'Pause');
const ring = await evaluate(`(() => {
  const c = document.querySelector('canvas.ring');
  c.scrollIntoView({ block: 'center' });
  const b = c.getBoundingClientRect();
  const sim = window.wildMath.getSim();
  const a = sim.theta[0] - Math.PI / 2;
  const radius = b.width * 0.39;
  return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, radius, x: b.left + b.width / 2 + radius * Math.cos(a), y: b.top + b.height / 2 + radius * Math.sin(a) };
})()`);
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ring.x, y: ring.y }] });
await sleep(100);
const held = (await state()).pinned;
await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ring.cx, y: ring.cy + ring.radius }] });
await sleep(100);
const moved = await evaluate('(() => { const s = window.wildMath.getSim(); return s.pinned >= 0 ? s.theta[s.pinned] : -1; })()');
await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await sleep(100);
s = await state();
check('touch: a finger on a light grabs it', held >= 0, `pinned=${held}`);
check('touch: dragging moves the held light to the finger (bottom of the ring = π)', Math.abs(moved - Math.PI) < 0.05, `phase=${moved}`);
check('touch: lifting the finger lets go', s.pinned === -1);

// lesson
await tap('details.lesson > summary');
await tap('.lesson-body .btn', 'Align all');
s = await state();
check('lesson: Align all gives R = 1.000', s.readoutR === '1.000' && Math.abs(s.r - 1) < 1e-12 && s.paused, s.readoutR);
await tap('.lesson-body .btn', 'Space equally');
await sleep(150);
s = await state();
check('lesson: Space equally gives R = 0.000', s.readoutR === '0.000' && s.r < 1e-12, s.readoutR);
const lessonText = await evaluate("document.querySelector('.lesson-body').textContent");
check('lesson explains why aligned phases give R = 1', lessonText.includes('Why aligned phases give R = 1') && lessonText.includes('every arrow points the same way'));
await shot('phone-lesson');

// sound only after a tap
const soundLook = () => evaluate(`(() => {
  const b = document.querySelector('.btn.sound');
  const icon = b.querySelector('.sound-icon');
  const paths = [...icon.querySelectorAll('svg path')].map((p) => p.getAttribute('d'));
  const box = icon.getBoundingClientRect();
  return { text: b.textContent.trim(), title: b.title, state: b.dataset.sound, hidden: icon.getAttribute('aria-hidden'), paths: paths.length,
    crossed: paths.some((d) => d.includes('l5.6 5.6')), waves: paths.some((d) => / a /i.test(d.replace(/([a-z])/gi, ' $1 '))), w: box.width, h: box.height,
    iconColor: getComputedStyle(icon).color, textColor: getComputedStyle(b).color, fits: b.scrollWidth <= b.clientWidth + 1,
    oneRow: new Set([...document.querySelectorAll('.transport .btn')].map((e) => Math.round(e.getBoundingClientRect().top))).size === 1 };
})()`);
let look = await soundLook();
check('sound off: a crossed-out speaker beside the words “Sound off”, picture hidden from screen readers', look.text === 'Sound off' && look.state === 'off' && look.crossed && !look.waves && look.hidden === 'true' && look.w >= 18 && look.h >= 18 && /turn it on/.test(look.title), JSON.stringify(look));
check('the picture and words fit inside the button, and the four buttons stay on one row on a phone', look.fits && look.oneRow, JSON.stringify(look));
await shot('phone-sound-off');
await tap('.btn.sound');
await sleep(400);
s = await state();
look = await soundLook();
check('sound on: a speaker with sound waves beside the words “Sound on”, in the highlight colour', look.text === 'Sound on' && look.state === 'on' && look.waves && !look.crossed && look.iconColor === look.textColor && look.fits && /turn it off/.test(look.title), JSON.stringify(look));
await shot('phone-sound-on');
const audio1 = await evaluate('({ contexts: window.__audio.contexts, state: window.__audio.state() })');
check('touch: tapping Sound creates the audio context', audio1.contexts === 1 && s.sound === 'true', JSON.stringify(audio1));
await tap('.chip', 'Fireflies');
await sleep(2500);
const notes = await evaluate('window.__audio.notes');
check('phase crossings play notes while sound is on', notes > 3, `${notes} notes`);
await tap('.btn.sound');
await sleep(300);
const notesOff = await evaluate('window.__audio.notes');
await sleep(1500);
check('turning sound off stops the notes', (await evaluate('window.__audio.notes')) === notesOff && (await state()).sound === 'false');
look = await soundLook();
check('and the speaker is crossed out again', look.text === 'Sound off' && look.crossed && !look.waves, JSON.stringify(look));

// save by touch
await tap('#save-name');
await send('Input.insertText', { text: 'Phone piece' });
await tap('.card form .btn', 'Save');
s = await state();
check('touch: a named save appears in the list', s.saves.includes('Phone piece'), s.saves.join(', '));

// ====================================================================================
// 2. Restore after reload
// ====================================================================================
console.log('# restore after reload');
await tap('.chip', 'Crowd');
await sleep(1200);
await tap('.transport .btn', 'Pause');
await evaluate("(() => { const i = document.querySelector('#param-coupling'); i.value = 3.15; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
await tap('#seed-input');
await evaluate("document.querySelector('#seed-input').select()");
await send('Input.insertText', { text: 'reload-me' });
await press('Enter');
for (let i = 0; i < 7; i++) await tap('.transport .btn', 'Step');
const saved = await state();
await sleep(2600); // let the 2-second autosave run, as it would for a person
await reload();
await labReady();
await sleep(600);
s = await state();
check('reload restores the sliders', JSON.stringify(s.params) === JSON.stringify(saved.params) && s.params.coupling === 3.15 && s.params.count === 300, JSON.stringify(s.params));
check('reload restores the seed', s.seed === 'reload-me' && (await evaluate("document.querySelector('#seed-input').value")) === 'reload-me');
check('reload restores paused state and time', s.paused === true && s.play === 'Play' && s.time === saved.time, `${s.time} vs ${saved.time}`);
check('reload restores every phase exactly', JSON.stringify(s.theta) === JSON.stringify(saved.theta));
check('reload shows the restored values on screen', s.readoutR === saved.readoutR && s.readoutT === saved.readoutT, `${s.readoutR} ${s.readoutT}`);
check('reload keeps named saves', s.saves.includes('Phone piece'));
check('sound stays off after a reload until tapped again', s.sound === 'false' && (await evaluate('window.__audio.contexts')) === 0);

// a running session resumes running, close to where it was
await tap('.transport .btn', 'Play');
await sleep(1500);
const running = await state();
await evaluate('window.dispatchEvent(new Event("pagehide"))'); // what the browser fires on leaving
await reload();
await labReady();
s = await state();
check('a running session is saved on leaving the page and resumes running', s.paused === false && s.time >= running.time && s.time < running.time + 1.5, `${running.time} -> ${s.time}`);

// ====================================================================================
// 3. Desktop: keyboard
// ====================================================================================
console.log('# desktop (1280 x 800, keyboard)');
await device({ width: 1280, height: 800, mobile: false });
await reload();
await labReady();
await evaluate('document.activeElement.blur()');
s = await state();
check('no sideways scrolling at 1280 px', s.overflow <= 0, `overflow ${s.overflow}px`);
const columns = await evaluate("getComputedStyle(document.querySelector('.lab')).gridTemplateColumns.split(' ').length");
check('desktop layout uses two columns', columns === 2, `${columns} columns`);

const fits = await evaluate(`(() => {
  window.scrollTo(0, 0);
  const bottom = document.querySelector('.transport').getBoundingClientRect().bottom;
  return { bottom, h: window.innerHeight };
})()`);
check('desktop: ring, readouts, plot and buttons all fit in an 800 px tall window', fits.bottom <= fits.h, JSON.stringify(fits));

await press('4');
s = await state();
check('keyboard: 4 applies the Strong lock preset', s.pressed === 3 && s.params.coupling === 4 && s.seed === '1729' && !s.paused);
await press(' ');
s = await state();
check('keyboard: Space pauses', s.paused === true);
const t0 = s.time;
await press('.');
s = await state();
check('keyboard: . steps forward', Math.abs(s.time - t0 - 0.05) < 1e-9);
await press('ArrowRight');
s = await state();
check('keyboard: → steps forward', Math.abs(s.time - t0 - 0.1) < 1e-9);
await press('r');
s = await state();
check('keyboard: R resets', s.time === 0 && s.paused === true);
await press(' ');
s = await state();
check('keyboard: Space plays again', s.paused === false);
const savesBefore = s.saves.length;
await press('s');
s = await state();
check('keyboard: S saves with a descriptive name', s.saves.length === savesBefore + 1 && s.saves[0].startsWith('K 4.00 · N 60'), s.saves[0]);
await press('m');
await sleep(400);
s = await state();
check('keyboard: M turns sound on', s.sound === 'true');
await press('m');
await sleep(300);
check('keyboard: M turns sound off', (await state()).sound === 'false');

// focus order and native slider keys
await evaluate("document.querySelector('#param-coupling').focus()");
await press(' ');
s = await state();
const tBefore = s.time;
await press('ArrowRight');
const afterArrow = await state();
check('keyboard: → on a focused slider changes the slider (4.00 → 4.05), not the step', afterArrow.params.coupling === 4.05 && !afterArrow.paused, `K=${afterArrow.params.coupling}`);
check('keyboard: Space on a focused slider does not pause', s.paused === false && tBefore > 0);
await press('Tab');
check('keyboard: Tab moves from Coupling to the next slider', (await evaluate('document.activeElement.id')) === 'param-count');
const focusOrder = await evaluate(`(() => {
  const all = [...document.querySelectorAll('a[href], button, input, summary')].filter((e) => e.offsetParent);
  return all.every((e) => e.tabIndex === 0);
})()`);
check('keyboard: every control is reachable with Tab', focusOrder);

// typing in a text field must not trigger shortcuts
await click('#seed-input');
await evaluate("document.querySelector('#seed-input').select()");
const tType = (await state()).time;
for (const key of ['r', 's', '2']) await press(key);
s = await state();
check('keyboard: typing r, s, 2 in the seed box types text and triggers nothing', (await evaluate("document.querySelector('#seed-input').value")) === 'rs2' && s.time > tType && s.pressed === -1 && s.saves.length === savesBefore + 1);
await press('Enter');
s = await state();
check('keyboard: Enter in the seed box applies the seed and restarts the run', s.seed === 'rs2' && s.time < 1);
await evaluate('document.activeElement.blur()');
await shot('desktop-lab');

// ====================================================================================
// 4. Gallery and reopening a save
// ====================================================================================
console.log('# gallery');
await goto('index.html');
await waitFor("document.querySelectorAll('#gallery li').length > 0");
await sleep(500);
const gallery = await evaluate(`({
  cards: document.querySelectorAll('#gallery li').length,
  live: [...document.querySelectorAll('#gallery a.lab-card')].map((a) => a.getAttribute('href')),
  planned: document.querySelectorAll('#gallery .planned').length,
  saved: [...document.querySelectorAll('#saved .save-name')].map((e) => e.textContent),
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  columns: getComputedStyle(document.querySelector('#gallery')).gridTemplateColumns.split(' ').length,
})`);
check('gallery lists sixteen labs, Kuramoto live, the rest live or marked planned', gallery.cards === 16 && gallery.live.includes('labs/kuramoto.html') && gallery.live.length + gallery.planned === 16, JSON.stringify(gallery));
check('gallery shows saved pieces from the lab', gallery.saved.includes('Phone piece'), gallery.saved.join(', '));
check('gallery is multi-column on desktop without overflow', gallery.columns >= 3 && gallery.overflow <= 0, `${gallery.columns} columns`);
await shot('desktop-gallery');

await device({ width: 390, height: 844, mobile: true });
await reload();
await waitFor("document.querySelectorAll('#gallery li').length > 0");
await sleep(500);
const phoneGallery = await evaluate(`({
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  columns: getComputedStyle(document.querySelector('#gallery')).gridTemplateColumns.split(' ').length,
})`);
check('gallery is one column on a phone without overflow', phoneGallery.columns === 1 && phoneGallery.overflow <= 0, JSON.stringify(phoneGallery));
await shot('phone-gallery');

await loaded(() => tap('#saved a.save-open', 'Phone piece'));
await labReady();
await sleep(400);
s = await state();
check('gallery: tapping a saved piece reopens it, paused, with its settings', s.paused === true && s.params.count === 40 && s.params.coupling === 2.2 && s.seed === '1729' && s.time > 0, JSON.stringify({ p: s.params, t: s.time }));
check('reopening cleans the address so a reload keeps the current session', (await evaluate('location.search')) === '');
await loaded(() => tap('a.back'));
await waitFor("document.querySelectorAll('#gallery li').length > 0");
check('lab links back to the gallery', (await evaluate('location.pathname')).endsWith('/index.html'));

finish();
