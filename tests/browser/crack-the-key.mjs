// Crack the key on a phone-sized touch screen: picking and trying keys by tap, by the arrow
// buttons and by keyboard; Step as exactly one guess; the two different endings, each announced
// once; one more bit doubling the board; the pad that never yields; the 16-bit sweep staying
// smooth; the warning always in view; exact save and reload; nothing overflowing.

import { check, evaluate, tap, shot, device, labReady, sleep, send, reload, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/crack-the-key.html');
await labReady();

const sim = (expression) => evaluate(`(() => { const s = window.wildMath.getSim(); return ${expression}; })()`);
const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const pause = () => evaluate('window.wildMath.pause()');
const banner = () => evaluate("document.querySelector('.ck-banner').textContent");
const selected = () => evaluate("document.querySelector('.ck-selected').textContent");
const step = async (times = 1) => { for (let i = 0; i < times; i++) await tap('.transport .btn', 'Step'); await sleep(200); };
const start = async (label) => { await tap('.chip', label); await pause(); await tap('.transport .btn', 'Reset'); await sleep(350); };
const key = async (name, code, vk, text) => {
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk });
  await sleep(90);
};
const arrow = { left: ['ArrowLeft', 'ArrowLeft', 37], up: ['ArrowUp', 'ArrowUp', 38], right: ['ArrowRight', 'ArrowRight', 39], down: ['ArrowDown', 'ArrowDown', 40] };
/** Everything said to screen readers since the last call. */
await evaluate(`(() => {
  window.__said = [];
  const status = document.querySelector('[role="status"]');
  new MutationObserver(() => { if (status.textContent) window.__said.push(status.textContent); }).observe(status, { childList: true, characterData: true, subtree: true });
})()`);
const said = async () => { await sleep(120); return evaluate('window.__said.splice(0)'); };
/** Tap the square in this column and row of the board, worked out the way the lab lays it out. */
async function tapSquare(col, row) {
  const p = await evaluate(`(() => {
    const c = document.querySelector('.stage canvas');
    c.scrollIntoView({ block: 'center' });
    const b = c.getBoundingClientRect();
    const z = window.wildMath.getSim().puzzle;
    const size = b.width;
    const font = Math.min(15, Math.max(11, size * 0.036));
    const pad = Math.max(6, size * 0.022);
    const top = pad + 3 * font * 1.4 + pad * 0.6;
    const height = size - top - pad;
    const cell = Math.min((size - 2 * pad) / z.cols, height / z.rows);
    return { x: b.left + (size - cell * z.cols) / 2 + (${col} + 0.5) * cell, y: b.top + top + (height - cell * z.rows) / 2 + (${row} + 0.5) * cell };
  })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
}
const tapTry = async () => { await tap('#ck-try'); await sleep(250); };
const cellOf = (index) => sim(`s.puzzle.cell(${index})`);

section('the page at phone size');
await sleep(500);
const warning = await evaluate(`(() => { const el = document.querySelector('.ck-warning'); const b = el.getBoundingClientRect(); return { text: el.textContent, height: b.height, width: b.width, inDetails: Boolean(el.closest('details')), shown: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' }; })()`);
check('the warning is on the page, outside any folded panel', warning.text === 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.' && warning.height > 10 && warning.shown && !warning.inDetails, JSON.stringify(warning));
check('the default puzzle is 256 keys of Simplified AES', (await sim('s.puzzle.size')) === 256 && (await sim('s.puzzle.cipher')) === 'saes' && /of 256/.test(await readout(0)), await readout(0));
await shot('crack-the-key-default');

section('Step is one guess');
await start('Sixteen keys');
check('sixteen squares, none tried', (await sim('s.puzzle.size')) === 16 && (await readout(0)) === '0 of 16' && /^Nothing tried yet/.test(await banner()), `${await readout(0)} | ${await banner()}`);
await said();
await step();
let heard = await said();
check('one Step tries exactly one key and says which', (await readout(0)) === '1 of 16' && (await sim('s.next')) === 1 && heard.some((t) => /^Tried: Key 0000 gives “.{8}”: wrong\. 1 of 16 tried\.$/.test(t)), heard.join(' | '));
await step(2);
check('three Steps, three keys', (await readout(0)) === '3 of 16' && /key 2: wrong/.test(await readout(1)), `${await readout(0)} ${await readout(1)}`);
await setControl('rate', 6);
await step();
check('still one key a Step at 60 guesses a second', (await readout(0)) === '4 of 16', await readout(0));
await setControl('rate', 1);

section('trying keys by touch');
const secret = await sim('s.puzzle.secret');
const wrong = [15, 14, 13, 12].find((i) => i !== secret);
let [col, row] = await cellOf(wrong);
await said();
await tapSquare(col, row);
heard = await said();
check('a tap on a square selects that key', new RegExp(`^Selected: key ${wrong.toString(2).padStart(4, '0')}, column ${col + 1}, row ${row + 1}: not tried yet`).test(await selected()) && heard.length === 1 && /^Selected key/.test(heard[0]), `${await selected()} | ${heard.join(' | ')}`);
check('selecting tries nothing', (await readout(0)) === '4 of 16');
await tapTry();
heard = await said();
check('“Try this key” tests it: wrong, counted once, and said once', (await readout(0)) === '5 of 16' && (await sim(`s.isTried(${wrong})`)) && /tried and wrong/.test(await selected()) && heard.filter((t) => /gives “.{8}”: wrong\.$/.test(t)).length === 1, `${await readout(0)} | ${await selected()} | ${heard.join(' | ')}`);
await tapTry();
heard = await said();
check('trying it again does not count twice', (await readout(0)) === '5 of 16' && heard.some((t) => /It had been tried already/.test(t)), heard.join(' | '));
await tap('.ck-key[aria-label="Selection left"]');
await sleep(150);
check('the arrow buttons move the selection one square', new RegExp(`column ${col}, row ${row + 1}`).test(await selected()), await selected());
await tap('.ck-key[aria-label="Selection right"]');
await evaluate(`document.querySelector('[data-action="try"]').scrollIntoView({ block: 'center' })`);
check('the Controls card has the same button', (await evaluate(`document.querySelector('[data-action="try"]').textContent`)) === 'Try this key');

section('trying keys by keyboard');
await evaluate("document.querySelector('.stage canvas').focus()");
const stage = await evaluate(`(() => { const c = document.querySelector('.stage canvas'); return { tab: c.tabIndex, label: c.getAttribute('aria-label') || '', focused: document.activeElement === c }; })()`);
check('the board takes keyboard focus and says how to use it', stage.tab === 0 && stage.focused && /Arrow keys/.test(stage.label) && /Enter or Space/.test(stage.label), JSON.stringify(stage));
await start('Sixteen keys');
await evaluate("document.querySelector('.stage canvas').focus()");
const triedBefore = await readout(0);
const timeBefore = await sim('s.time');
// the selection starts on the last key, bottom right: go up one and left two
await key(...arrow.up);
await key(...arrow.left);
await key(...arrow.left);
await key(...arrow.right);
check('the arrow keys move the selection and do not step the lab', /column 3, row 3/.test(await selected()) && (await readout(0)) === triedBefore && (await sim('s.time')) === timeBefore, `${await selected()} ${await readout(0)}`);
const picked = await sim('s.puzzle.indexAt(2, 2)');
await key('Enter', 'Enter', 13, '\r');
await sleep(200);
check('Enter tries the selected key', (await sim(`s.isTried(${picked})`)) && (await readout(0)) === '1 of 16', await readout(0));
await key(...arrow.up);
const second = await sim('s.puzzle.indexAt(2, 1)');
await key(' ', 'Space', 32, ' ');
await sleep(200);
check('Space tries it too, and does not start Play', (await sim(`s.isTried(${second})`)) && (await evaluate('window.wildMath.paused')) === true && (await sim('s.time')) === timeBefore, await readout(0));

section('the two endings');
await start('Sixteen keys');
[col, row] = await cellOf(secret);
await tapSquare(col, row);
await said();
await tapTry();
heard = await said();
const handBanner = await banner();
check('finding the key by hand is credited to the person', (await sim('s.status')) === 'solved' && (await sim('s.solvedBy')) === 'you' && /^You found the key with 1 of 16 keys tried/.test(handBanner) && /That was luck/.test(handBanner) && (await evaluate("document.querySelector('.ck-banner').dataset.by")) === 'you', handBanner);
check('and announced once', heard.filter((t) => /^You found the key/.test(t)).length === 1 && heard.length === 1, heard.join(' | '));
check('the recovered message is the one that was scrambled, and sings the same notes', (await sim('s.puzzle.read(s.key) === s.puzzle.message')) && /^msg:[a-z]{4}$/.test(await sim('s.puzzle.message')) && (await sim(`JSON.stringify(s.puzzle.tune(s.key)) === JSON.stringify([...s.puzzle.message].map((ch) => { const c = ch.charCodeAt(0); return c >= 97 && c <= 122 ? 1 + Math.floor(((c - 97) * 13) / 25) : 0; }))`)));
await tapTry();
heard = await said();
check('after that, trying a key says the search is over', heard.some((t) => /already found/.test(t)) && (await readout(0)) === '1 of 16', heard.join(' | '));
await shot('crack-the-key-hand-win');

await tap('.transport .btn', 'Reset');
await sleep(300);
await said();
await evaluate('window.wildMath.play()');
for (let i = 0; i < 60 && (await sim('s.status')) === 'searching'; i++) await sleep(200);
await sleep(300);
heard = await said();
const machineBanner = await banner();
check('left alone, the machine finds the same key and is credited', (await sim('s.solvedBy')) === 'machine' && (await sim('s.key')) === secret && new RegExp(`^The machine found the key after trying ${secret + 1} of 16`).test(machineBanner) && (await evaluate("document.querySelector('.ck-banner').dataset.by")) === 'machine', machineBanner);
check('the two endings read differently', machineBanner !== handBanner && !/You found/.test(machineBanner) && !/machine found/.test(handBanner));
check('the machine’s win is announced once, and wrong keys are not announced one by one', heard.filter((t) => /^The machine found the key/.test(t)).length === 1 && heard.filter((t) => /wrong/.test(t)).length === 0, heard.join(' | '));
const foundAt = await sim('s.snapshot().at');
check('it found it on the step it should: guess number secret + 1 at 2 guesses a second, within the 8 seconds of a full sweep', foundAt === Math.ceil(((secret + 1) * 120 - 119) / 2) && foundAt <= 8 * 120, String(foundAt));
await pause();
await shot('crack-the-key-machine-win');

section('one more bit');
await start('Sixteen keys');
const four = await sim('({ size: s.puzzle.size, cols: s.puzzle.cols, rows: s.puzzle.rows, secret: s.puzzle.secret })');
await setControl('bits', 5);
await sleep(700);
const five = await sim('({ size: s.puzzle.size, cols: s.puzzle.cols, rows: s.puzzle.rows, secret: s.puzzle.secret })');
check('going from 4 bits to 5 doubles the squares: 16 to 32, a second board beside the first', four.size === 16 && five.size === 32 && five.cols === 2 * four.cols && five.rows === four.rows && (await readout(0)) === '0 of 32', JSON.stringify([four, five]));
check('the key is the same one with one more bit kept secret', (five.secret & 15) === four.secret, JSON.stringify([four, five]));
check('the slider says so', /5 bits: 32 keys/.test(await evaluate(`document.querySelector('#param-bits').closest('.field').textContent`)));
await shot('crack-the-key-five-bits');
await setControl('bits', 16);
await sleep(500);
check('at 16 bits there are 65,536 squares', (await sim('s.puzzle.size')) === 65536 && (await readout(0)) === '0 of 65,536', await readout(0));

section('the one-time pad');
await start('The lock that can’t be picked');
check('the pad has 1,024 keys and the bits slider is hidden', (await sim('s.puzzle.size')) === 1024 && (await evaluate(`(() => { const el = document.querySelector('#param-bits'); return !el || !el.offsetParent; })()`)));
await said();
await evaluate('window.wildMath.play()');
let everSolved = false;
for (let i = 0; i < 90 && (await sim('s.status')) !== 'exhausted'; i++) { everSolved = everSolved || (await sim('s.status')) === 'solved'; await sleep(200); }
await sleep(300);
heard = await said();
check('the sweep finishes with every key tried and never claims a win', (await sim('s.status')) === 'exhausted' && !everSolved && (await sim('s.solvedBy')) === 'none' && (await readout(0)) === '1,024 of 1,024', `${await sim('s.status')} ${await readout(0)}`);
check('the banner says nothing was learned, and it is announced once', /^All 1,024 keys tried\. Every one gives two readable symbols/.test(await banner()) && /learned nothing/.test(await banner()) && heard.filter((t) => /learned nothing/.test(t)).length === 1, `${await banner()} | ${heard.length}`);
check('the latest answer is shown as readable, never as “wrong” or “the key”', /^“..”$/.test(await readout(1)), await readout(1));
await pause();
await shot('crack-the-key-pad');

section('Caesar');
await start('Caesar’s shift');
check('26 squares in rows of seven', (await sim('s.puzzle.size')) === 26 && (await sim('s.puzzle.cols')) === 7);
await evaluate('window.wildMath.play()');
for (let i = 0; i < 80 && (await sim('s.status')) === 'searching'; i++) await sleep(200);
check('the machine finds the shift', (await sim('s.status')) === 'solved' && (await sim('s.key === s.puzzle.secret')) && /shift \d+\. The message is “msg:[a-z]{4}”/.test(await banner()), await banner());
await pause();
await shot('crack-the-key-caesar');

section('all sixteen bits');
await start('All sixteen bits');
await evaluate(`(() => {
  window.__frames = [];
  let last = 0;
  const tick = (now) => { if (last) window.__frames.push(now - last); last = now; if (window.__frames.length < 400) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`);
await evaluate('window.wildMath.play()');
await sleep(3500);
const frames = await evaluate('window.__frames.slice(10)');
const worst = Math.max(...frames);
check('during the 65,536-key sweep no frame takes longer than 50 ms', frames.length > 60 && worst <= 50, `${frames.length} frames, worst ${worst.toFixed(1)} ms, median ${[...frames].sort((a, b) => a - b)[frames.length >> 1].toFixed(1)} ms`);
check('the sweep is moving at about 3,840 keys a second', (await sim('s.tried')) > 3840 * 2, String(await sim('s.tried')));
await shot('crack-the-key-sixteen-bits');
for (let i = 0; i < 100 && (await sim('s.status')) === 'searching'; i++) await sleep(200);
check('and it ends on the planted key', (await sim('s.status')) === 'solved' && (await sim('s.key === s.puzzle.secret')) && (await sim('s.falseMatch')) === false, await banner());
await pause();

section('the panels under the picture');
await start('Eight bits');
await step(3);
await evaluate("document.querySelector('.ck-trip > summary').scrollIntoView({ block: 'center' })");
await tap('.ck-trip > summary');
await sleep(400);
const trip = await evaluate(`({ rows: document.querySelectorAll('.ck-trip .ck-step').length, tiles: document.querySelectorAll('.ck-trip .ck-tile').length, text: document.querySelector('.ck-trip-body').textContent })`);
check('“Follow one key” shows the latest key going through the nine stages, four digits each', trip.rows === 9 && trip.tiles === 36 && /Add round key 2/.test(trip.text) && /Mix columns back/.test(trip.text) && /so this key is wrong/.test(trip.text), JSON.stringify(trip).slice(0, 300));
const ends = await evaluate(`(() => { const rows = [...document.querySelectorAll('.ck-trip .ck-step .ck-tiles')].map((el) => el.textContent); return { first: rows[0], last: rows.at(-1) }; })()`);
check('it starts from the intercepted block and ends on the block the text names', ends.first === (await sim('s.puzzle.scrambledText.slice(0, 4)')) && trip.text.includes(`The block comes out as ${ends.last}`), JSON.stringify(ends));
if (!(await evaluate("document.querySelector('.ck-scale').open"))) {
  await evaluate("document.querySelector('.ck-scale > summary').scrollIntoView({ block: 'center' })");
  await tap('.ck-scale > summary');
  await sleep(400);
}
const meterText = () => evaluate("document.querySelector('.ck-scale').textContent");
check('the meter says what a real 128-bit key would cost, and on what assumptions', /a real 128-bit key would take about 5\.4 × 10²¹ years/.test(await meterText()) && /Assumed: every key is equally likely/.test(await meterText()) && /not a measurement/.test(await meterText()), (await meterText()).slice(0, 200));
const inked = await evaluate(`(() => { const c = document.querySelector('.ck-meter'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return { n, w: c.width, label: c.getAttribute('aria-label') || '' }; })()`);
check('the ruler is drawn and described in words', inked.n > 500 && /18 million years/.test(inked.label) && /5\.4 times 10 to the power 21 years/.test(inked.label), JSON.stringify(inked).slice(0, 300));
await setControl('real', 80);
await sleep(300);
check('an 80-bit key at a billion guesses a second: about 19 million years', /a real 80-bit key would take about 19 million years/.test(await meterText()) && (await readout(2)) === '19 million years', await readout(2));
await setControl('power', 18);
await sleep(300);
check('the same key at a billion billion a second: about 7 days', (await readout(2)) === '7 days' && /18 million years is the average for a key of about 110 bits/.test(await meterText()), await readout(2));
await setControl('real', 256);
await setControl('power', 3);
await sleep(300);
check('the largest key at the slowest speed is still a finite number', (await readout(2)) === '1.8 × 10⁶⁶ years', await readout(2));
await device({ width: 390, height: 2300, mobile: true });
await sleep(400);
await shot('crack-the-key-panels');
await device({ width: 390, height: 844, mobile: true });
await sleep(300);
await setControl('real', 128);
await setControl('power', 9);

section('save and reload');
await start('Eight bits');
await step(5);
[col, row] = await cellOf(200);
await tapSquare(col, row);
await tapTry();
const savedState = await sim('JSON.stringify(s.snapshot())');
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await sleep(400);
check('a reload restores the search exactly: the same keys tried, by the machine and by hand', (await sim('JSON.stringify(s.snapshot())')) === savedState && (await readout(0)) === '6 of 256' && (await sim('s.isTried(200)')), `${await readout(0)} ${savedState}`);

section('fit and finish');
check('no NaN, Infinity or undefined anywhere in the lab', !(await evaluate(`/NaN|Infinity|undefined/.test(document.querySelector('.lab').innerText)`)));
check('no sideways scrolling at 390 px', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
await evaluate(`document.querySelectorAll('.ck-fold').forEach((d) => { d.open = true; })`);
await sleep(300);
check('still none with both panels open', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
const small = await evaluate(`[...document.querySelectorAll('.aux button, .aux select, .aux summary, [data-action="try"]')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.textContent.trim().slice(0, 20))`);
check('the lab’s own buttons and panel headings are at least 44 px', small.length === 0, small.join(', '));
check('no long dashes in the lab’s words', !(await evaluate(`document.querySelector('.lab').innerText.includes('\\u2014')`)));

finish();
