// Cellular automata on a phone-sized touch screen: grid editing by tap, drag, keyboard and
// buttons, Step as exactly one generation, pattern placing, the wrap toggle and its wording,
// Clear and Random, exact save and reload, and nothing overflowing.

import { check, evaluate, tap, shot, device, labReady, sleep, send, reload, setControl, freshBrowser, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/automata.html');
await labReady();

const sim = (expression) => evaluate(`(() => { const s = window.wildMath.getSim(); return ${expression}; })()`);
const live = () => sim(`(() => { const out = []; for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (s.cells[y * s.width + x]) out.push(x + ',' + y); return out.join(' '); })()`);
const readout = (i) => evaluate(`document.querySelectorAll('.readouts dd')[${i}].textContent`);
const pause = () => evaluate('window.wildMath.pause()');
const step = async (times = 1) => { for (let i = 0; i < times; i++) await tap('.transport .btn', 'Step'); await sleep(200); };
const caption = () => evaluate("document.querySelector('.ca-caption').textContent");
const cursorText = () => evaluate("document.querySelector('.ca-cursor').textContent");
const canvasBox = () => evaluate(`(() => { document.querySelector('.stage canvas').scrollIntoView({ block: 'center' }); const b = document.querySelector('.stage canvas').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
const key = async (name, code, vk, text) => {
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk });
  await sleep(80);
};
const arrow = { left: ['ArrowLeft', 'ArrowLeft', 37], up: ['ArrowUp', 'ArrowUp', 38], right: ['ArrowRight', 'ArrowRight', 39], down: ['ArrowDown', 'ArrowDown', 40] };
const tall = async (name) => { await device({ width: 390, height: 1700, mobile: true }); await sleep(400); await shot(name); await device({ width: 390, height: 844, mobile: true }); await sleep(300); };

section('Rule 30 and Step');
await pause();
await tap('.transport .btn', 'Reset');
await sleep(300);
check('Rule 30 starts from one live cell in the middle', (await sim('s.rowText().indexOf("O")')) === 48 && (await sim('s.population()')) === 1 && (await readout(0)) === '0', await readout(0));
const rows = [];
for (let g = 1; g <= 4; g++) { await step(); rows.push(await sim('s.rowText().replaceAll(".", " ").trim().replaceAll(" ", "0").replaceAll("O", "1")')); }
check('each Step is exactly one generation: 111, 11001, 1101111, 110010001', rows.join() === '111,11001,1101111,110010001' && (await readout(0)) === '4', `${rows.join()} gen ${await readout(0)}`);
check('the page states the rule in binary and what the edges do', /30 is 00011110 in binary/.test(await caption()) && /not wrapped: .* dead/.test(await caption()) && (await readout(2)) === 'dead', await caption());
await setControl('wrap', true);
await sleep(250);
check('the wrap toggle changes the wording and the readout, and keeps the grid', /wrapped: the left end of the row touches the right end/.test(await caption()) && (await readout(2)) === 'wrapped' && (await readout(0)) === '4', await caption());
await setControl('speed', 12);
await step();
check('Step is still one generation at another speed', (await readout(0)) === '5', await readout(0));
await setControl('wrap', false);
await setControl('speed', 8);

section('editing a row');
let box = await canvasBox();
const cellPoint = (x, y, w, h) => ({ x: box.x + ((x + 0.5) / w) * box.w, y: box.y + ((y + 0.5) / h) * box.h });
const touch = async (points) => {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
  for (const p of points.slice(1)) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
};
const rowBefore = await sim('s.rowText()');
await touch([cellPoint(10, 60, 97, 97)]);
check('a tap anywhere in a column switches that cell of the newest row', (await sim('s.rowText()[10]')) === 'O' && (await sim('s.rowText()')) !== rowBefore && (await sim('s.rowText(0).replaceAll(".", "").length')) === 1);
await evaluate("document.querySelector('.ca-edit > summary').scrollIntoView({ block: 'center' })");
await tap('.ca-edit > summary');
await sleep(200);
check('the cursor line says where the cursor is', /Column 11 of the newest row: live/.test(await cursorText()), await cursorText());
await tap('.ca-key[aria-label="Cursor right"]');
await tap('.ca-switch');
await sleep(200);
check('the → and “Switch cell” buttons edit the next cell', (await sim('s.rowText()[11]')) === 'O' && /Column 12 of the newest row: live/.test(await cursorText()), await cursorText());
check('patterns are offered only for the Game of Life', await evaluate("document.querySelector('.ca-patterns').hidden"));

section('Game of Life: start, Step and the blinker');
await setControl('rule', 'life');
await sleep(300);
await pause();
check('the Life start is a blinker and a glider at generation 0', (await sim('s.population()')) === 8 && (await readout(0)) === '0' && (await readout(1)) === '8' && /30,17 31,17 32,17/.test(await live()), await live());
check('the page states the Life rule and the dead edges', /born on exactly 3/.test(await caption()) && /beyond the edge is dead/.test(await caption()), await caption());
await step();
check('one Step: the blinker stands up', /31,16/.test(await live()) && /31,18/.test(await live()) && !/30,17/.test(await live()) && (await readout(0)) === '1', await live());
await step();
check('two Steps: the blinker is back, period 2', /30,17 31,17 32,17/.test(await live()) && (await readout(0)) === '2');
await step(2);
check('four Steps: the glider has moved one cell right and one down', (await live()) === '6,15 7,16 5,17 6,17 7,17 30,17 31,17 32,17', await live());

section('editing the Life grid');
await tap('[data-action="clear"]');
await sleep(250);
check('Clear empties the grid and returns to generation 0', (await sim('s.population()')) === 0 && (await readout(0)) === '0' && (await readout(1)) === '0');
box = await canvasBox();
await touch([cellPoint(10, 10, 48, 48)]);
check('a tap makes a dead cell live', (await live()) === '10,10', await live());
await touch([cellPoint(10, 10, 48, 48)]);
check('a second tap makes it dead again', (await live()) === '', await live());
await touch([cellPoint(20, 30, 48, 48), cellPoint(21, 30, 48, 48), cellPoint(22, 30, 48, 48)]);
check('a drag draws a row of three', (await live()) === '20,30 21,30 22,30', await live());
await step();
check('the drawn blinker stands up after one Step', (await live()) === '21,29 21,30 21,31', await live());
await touch([cellPoint(21, 29, 48, 48), cellPoint(21, 30, 48, 48), cellPoint(21, 31, 48, 48)]);
check('a drag that starts on a live cell erases', (await live()) === '', await live());

// keyboard: focus the picture, move with the arrows, switch with Space and Enter
await evaluate("document.querySelector('.stage canvas').focus()");
const stage = await evaluate(`(() => { const c = document.querySelector('.stage canvas'); return { tab: c.tabIndex, label: c.getAttribute('aria-label') || '', focused: document.activeElement === c }; })()`);
check('the picture can take keyboard focus and says how to edit', stage.tab === 0 && stage.focused && /Arrow keys/.test(stage.label), JSON.stringify(stage));
const from = (await cursorText()).match(/Column (\d+), row (\d+)/).slice(1).map(Number);
await key(...arrow.right);
await key(...arrow.right);
await key(...arrow.down);
await key(...arrow.left);
await key(...arrow.up);
await key(...arrow.up);
check('the arrow keys move the cursor', new RegExp(`Column ${from[0] + 1}, row ${from[1] - 1}: dead`).test(await cursorText()), `${from} → ${await cursorText()}`);
const generationBefore = await readout(0);
await key(' ', 'Space', 32, ' ');
await sleep(200);
check('Space switches the cell under the cursor and does not start Play', (await live()) === `${from[0]},${from[1] - 2}` && /: live/.test(await cursorText()) && (await evaluate('window.wildMath.paused')) === true, `${await live()} ${await cursorText()}`);
await key(...arrow.right);
await key('Enter', 'Enter', 13, '\r');
await sleep(200);
check('Enter does the same, and ArrowRight did not step the lab', (await sim('s.population()')) === 2 && (await readout(0)) === generationBefore, `${await live()} gen ${await readout(0)}`);

section('placing patterns');
await tap('[data-action="clear"]');
const options = await evaluate("[...document.querySelectorAll('#ca-pattern option')].map((o) => o.textContent)");
check('glider, blinker, block, beehive, pulsar and the glider gun can be placed', ['Glider', 'Blinker', 'Block', 'Beehive', 'Pulsar', 'Glider gun'].every((name) => options.includes(name)), options.join(', '));
await evaluate(`(() => { const el = document.querySelector('#ca-pattern'); el.value = 'pulsar'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
await evaluate("document.querySelector('#ca-place').scrollIntoView({ block: 'center' })");
await tap('#ca-place');
await sleep(250);
check('“Place at cursor” puts a 48-cell pulsar on the grid', (await sim('s.population()')) === 48 && (await readout(1)) === '48', await readout(1));
const pulsar = await live();
await step(3);
check('the pulsar repeats after 3 Steps', (await live()) === pulsar && (await readout(0)) === '3');
await step();
check('and is different in between', (await live()) !== pulsar && (await sim('s.population()')) === 56, String(await sim('s.population()')));
await tall('automata-pulsar-editor');

section('wrapped and dead edges');
await tap('[data-action="clear"]');
await evaluate(`(() => { window.wildMath.getSim().place('glider', 44, 44); window.wildMath.markChanged(); })()`);
await setControl('wrap', true);
await sleep(200);
check('the page says the edges are wrapped', /left edge touches the right one and the top touches the bottom/.test(await caption()) && (await readout(2)) === 'wrapped', await caption());
await evaluate(`(() => { const s = window.wildMath.getSim(); for (let g = 0; g < 16; g++) s.advance(); window.wildMath.markChanged(); })()`);
await sleep(250);
check('with wrapped edges the glider crosses the corner and reappears at the top left', (await live()) === '1,0 2,1 0,2 1,2 2,2', await live());
await tap('[data-action="clear"]');
await evaluate(`(() => { window.wildMath.getSim().place('glider', 44, 44); window.wildMath.markChanged(); })()`);
await setControl('wrap', false);
await sleep(200);
await evaluate(`(() => { const s = window.wildMath.getSim(); for (let g = 0; g < 60; g++) s.advance(); window.wildMath.markChanged(); })()`);
await sleep(250);
const wrecked = await live();
await evaluate(`(() => { const s = window.wildMath.getSim(); for (let g = 0; g < 4; g++) s.advance(); window.wildMath.markChanged(); })()`);
check('with dead edges it stops in the corner: what is left no longer moves', (await live()) === wrecked && wrecked !== '1,0 2,1 0,2 1,2 2,2' && (await sim('s.population()')) <= 4, wrecked);

section('Random, presets, save and reload');
await tap('[data-action="random"]');
await sleep(250);
const first = await live();
await tap('[data-action="random"]');
await sleep(250);
check('Random fills the grid from the seed, differently each press', first.length > 1000 && (await live()) !== first && (await readout(0)) === '0');
await step(3);
const saved = `${await live()}|${await readout(0)}`;
await evaluate('window.wildMath.persist()');
await reload();
await labReady();
await sleep(300);
check('a reload restores the edited grid and its generation exactly', `${await live()}|${await readout(0)}` === saved);
for (const [label, cells] of [['Still lifes', 62], ['Oscillators', 111], ['Glider gun', 36]]) {
  await tap('.chip', label);
  await pause();
  await tap('.transport .btn', 'Reset');
  await sleep(400);
  check(`${label} starts with ${cells} live cells`, (await sim('s.population()')) === cells, String(await sim('s.population()')));
}
await tap('.chip', 'Still lifes');
await pause();
await tap('.transport .btn', 'Reset');
await sleep(300);
const still = await live();
await step(5);
check('the still lifes do not change when stepped', (await live()) === still && (await readout(0)) === '5');
await shot('automata-still-lifes');
await tap('.chip', 'Glider gun');
await evaluate(`(() => { window.wildMath.pause(); const s = window.wildMath.getSim(); while (s.generation < 150) s.advance(); window.wildMath.markChanged(); })()`);
await sleep(300);
check('the gun is firing: three gliders are in flight after 150 generations', (await sim('s.population()')) === 36 + 15, String(await sim('s.population()')));
await shot('automata-gun');
await tap('.chip', 'Rule 110');
await evaluate(`(() => { window.wildMath.pause(); const s = window.wildMath.getSim(); while (s.generation < 96) s.advance(); window.wildMath.markChanged(); })()`);
await sleep(300);
check('Rule 110 starts at the right-hand end and fills the picture after 96 generations', (await sim('s.filled')) === 97 && (await sim('s.rowText(0).indexOf("O")')) === 96);
await shot('automata-rule110');
await tap('.chip', 'Rule 30');
await evaluate(`(() => { window.wildMath.pause(); const s = window.wildMath.getSim(); while (s.generation < 96) s.advance(); window.wildMath.markChanged(); })()`);
await sleep(300);
await shot('automata-rule30');
check('no NaN, Infinity or undefined anywhere in the lab', !(await evaluate(`/NaN|Infinity|undefined/.test(document.querySelector('.lab').innerText)`)));
check('no sideways scrolling at 390 px', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);
const small = await evaluate(`[...document.querySelectorAll('.aux button, .aux select, .aux summary')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim().slice(0, 20))`);
check('the editor’s controls are at least 44 px tall', small.length === 0, small.join(', '));

finish();
