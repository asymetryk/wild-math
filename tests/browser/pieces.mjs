// Wild Math 02: saved pieces with thumbnails, palette, remix, file export and import,
// PNG export, invalid files and full storage. Runs on a phone-sized touch screen.

import { writeFileSync } from 'node:fs';
import { check, send, evaluate, waitFor, loaded, tap, shot, device, goto, reload, labReady, sleep, typeText, setControl, freshBrowser, section, finish } from './harness.mjs';

const saves = () => evaluate("JSON.parse(localStorage.getItem('wildmath:v1:saves') || '[]')");
const toast = () => evaluate("document.querySelector('.toast').textContent");
const rows = () => evaluate("[...document.querySelectorAll('.saves li.piece')].map((li) => ({ name: li.querySelector('.save-name').textContent, thumb: li.querySelector('img.thumb')?.src.slice(0, 22) ?? null }))");
const sim = () => evaluate(`(() => { const s = window.wildMath.getSim(); return { time: s.time, theta: Array.from(s.theta.subarray(0, s.count)), paused: window.wildMath.paused, params: window.wildMath.getParams(), seed: window.wildMath.getSeed(), palette: window.wildMath.getPalette().id }; })()`);
const lastDownload = () => evaluate('window.__downloads.at(-1) ?? null');

/** Put a file into the page's hidden file input, as the file picker would. */
async function pickFile(name, text) {
  const path = `/tmp/${name}`;
  writeFileSync(path, text);
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' });
  await send('DOM.setFileInputFiles', { nodeId, files: [path] });
  await sleep(500);
}

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/kuramoto.html');
await labReady();
await sleep(1200);

// ---------------------------------------------------------------- snapshot contents
section('named snapshots');
await tap('.swatch[data-palette="ember"]');
check('palette: tapping a swatch changes the palette', (await sim()).palette === 'ember' && (await evaluate("document.querySelector('.swatch[data-palette=ember]').getAttribute('aria-pressed')")) === 'true');
await tap('.transport .btn', 'Pause');
await tap('#save-name');
await typeText('Thumb piece');
await tap('.card form .btn', 'Save');
let list = await saves();
let piece = list[0];
check('a save is stored with a name and a JPEG thumbnail', list.length === 1 && piece.name === 'Thumb piece' && /^data:image\/jpeg;base64,/.test(piece.thumb ?? ''), JSON.stringify({ n: list.length, thumb: (piece.thumb ?? '').slice(0, 30) }));
check('thumbnail is small enough to keep many', (piece.thumb ?? '').length < 30000, `${(piece.thumb ?? '').length} chars`);
const session = piece.session;
check('snapshot holds version, seed, parameters and simulation state', session.v === 2 && session.seed === '1729' && session.params.count === 40 && session.state.theta.length === 40 && session.state.t > 0, JSON.stringify({ v: session.v, seed: session.seed }));
check('snapshot holds palette, camera and sound settings', session.palette === 'ember' && 'camera' in session && session.sound && typeof session.sound.volume === 'number' && typeof session.sound.scale === 'string', JSON.stringify({ palette: session.palette, camera: session.camera, sound: session.sound }));
let shown = await rows();
check('the list shows the piece with its thumbnail', shown.length === 1 && shown[0].name === 'Thumb piece' && shown[0].thumb === 'data:image/jpeg;base64', JSON.stringify(shown));
check('storage limits are explained next to the saves', /5 MB/.test(await evaluate("document.querySelector('.about-storage').textContent")) && /1 of 60 pieces/.test(await evaluate("document.querySelector('[data-role=usage]').textContent")));
const small = await evaluate(`[...document.querySelectorAll('button, a.btn, .about-storage summary')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim())`);
check('every button in the lab is at least 44 px tall', small.length === 0, small.join(', '));
await shot('phone-saves');

// ---------------------------------------------------------------- reload restores a moving experiment
section('restore a moving experiment after reload');
await tap('.transport .btn', 'Play');
await sleep(1500);
const moving = await sim();
await evaluate('window.dispatchEvent(new Event("pagehide"))');
await reload();
await labReady();
let now = await sim();
check('after reload the experiment is still moving, from the saved frame', now.paused === false && now.time >= moving.time && now.time < moving.time + 1.5, `${moving.time} -> ${now.time}`);
check('after reload the palette is restored', now.palette === 'ember' && (await evaluate("document.querySelector('.swatch[data-palette=ember]').getAttribute('aria-pressed')")) === 'true');
check('after reload the saved piece and its thumbnail are still listed', (await rows())[0]?.thumb === 'data:image/jpeg;base64');

// ---------------------------------------------------------------- remix
section('remix without overwriting');
const originalBefore = JSON.stringify((await saves()).find((s) => s.name === 'Thumb piece'));
await tap('.piece-actions .btn', 'Remix');
await sleep(300);
list = await saves();
const copy = list.find((s) => s.name === 'Thumb piece (remix)');
check('remix adds a copy that points back at the original', list.length === 2 && copy && copy.remixOf === piece.id && copy.id !== piece.id, list.map((s) => s.name).join(', '));
now = await sim();
check('the remix opens playing from the saved frame, in the saved palette', now.paused === false && now.time >= session.state.t && now.time < session.state.t + 1.5 && now.palette === 'ember', JSON.stringify({ t: now.time, saved: session.state.t }));
check('the page says the original is safe', /original stays as it was/.test(await toast()), await toast());
await setControl('coupling', 7.5);
await tap('.swatch[data-palette="ocean"]');
await tap('#save-name');
await typeText('Changed remix');
await tap('.card form .btn', 'Save');
list = await saves();
check('saving the changed remix adds a third piece', list.length === 3 && list[0].name === 'Changed remix' && list[0].session.params.coupling === 7.5 && list[0].session.palette === 'ocean');
check('the original is byte for byte unchanged', JSON.stringify(list.find((s) => s.name === 'Thumb piece')) === originalBefore);

// ---------------------------------------------------------------- export
section('export');
await tap('li.piece[data-id="' + piece.id + '"] .piece-actions .btn', 'Export');
await sleep(300);
let download = await lastDownload();
const fileText = download?.text ?? '';
let parsed = {};
try { parsed = JSON.parse(fileText); } catch { /* checked below */ }
check('Export downloads one .wildmath.json file for the piece', download?.name === 'wild-math-thumb-piece.wildmath.json' && parsed.format === 'wildmath-pieces' && parsed.pieces?.length === 1 && parsed.pieces[0].name === 'Thumb piece', JSON.stringify({ name: download?.name, type: download?.type }));
check('the file carries state, palette, camera, sound and thumbnail', parsed.pieces?.[0]?.session.state.theta.length === 40 && parsed.pieces[0].session.palette === 'ember' && 'camera' in parsed.pieces[0].session && parsed.pieces[0].session.sound.scale && /^data:image\/jpeg/.test(parsed.pieces[0].thumb));
await tap('.piece-tools .btn', 'Export these');
await sleep(300);
download = await lastDownload();
check('Export these downloads every piece of this lab in one file', download?.name === 'wild-math-3-pieces.wildmath.json' && JSON.parse(download.text).pieces.length === 3, download?.name);
const allText = download.text;

await tap('.btn', 'Download PNG');
await sleep(600);
download = await lastDownload();
check('Download PNG produces a real PNG of the picture', download?.type === 'image/png' && download.name === 'wild-math-kuramoto-1729.png' && download.size > 2000 && JSON.stringify(download.head.slice(0, 8)) === '[137,80,78,71,13,10,26,10]', JSON.stringify({ type: download?.type, name: download?.name, size: download?.size }));

// ---------------------------------------------------------------- second browser
section('reimport on a second browser');
await freshBrowser('index.html');
await waitFor("document.querySelectorAll('#gallery li').length > 0");
check('a second browser starts with no pieces', (await saves()).length === 0 && /Nothing saved yet/.test(await evaluate("document.querySelector('#saved').textContent")));
await pickFile('travelling.wildmath.json', fileText);
list = await saves();
check('picking the exported file imports the piece', list.length === 1 && list[0].name === 'Thumb piece' && list[0].id !== piece.id, list.map((s) => s.name).join(', '));
check('the gallery says what happened', /Imported 1 piece\./.test(await evaluate("document.querySelector('#saved-status').textContent")), await evaluate("document.querySelector('#saved-status').textContent"));
const card = await evaluate("(() => { const li = document.querySelector('#saved li.piece'); return { name: li.querySelector('.save-name').textContent, where: li.querySelector('.save-date').textContent, thumb: li.querySelector('img.thumb')?.naturalWidth ?? 0 }; })()");
check('the gallery shows the imported piece with its thumbnail and lab', card.name === 'Thumb piece' && card.where.startsWith('Kuramoto fireflies') && card.thumb > 0, JSON.stringify(card));
await shot('phone-gallery-saved');
await loaded(() => tap('#saved a.save-open', 'Thumb piece'));
await labReady();
await sleep(400);
now = await sim();
check('opening it restores the exact frame, settings and palette, paused', now.paused === true && now.time === session.state.t && JSON.stringify(now.theta) === JSON.stringify(session.state.theta) && now.palette === 'ember' && now.seed === '1729', JSON.stringify({ t: now.time, saved: session.state.t, palette: now.palette }));

// ---------------------------------------------------------------- remix from the gallery
await goto('index.html');
await waitFor("document.querySelectorAll('#saved li.piece').length > 0");
const importedBefore = JSON.stringify((await saves())[0]);
await loaded(() => tap('#saved .piece-actions a.btn', 'Remix'));
await labReady();
await sleep(400);
list = await saves();
now = await sim();
check('gallery: Remix opens a playing copy and leaves the original alone', list.length === 2 && list[0].name === 'Thumb piece (remix)' && JSON.stringify(list[1]) === importedBefore && now.paused === false && (await evaluate('location.search')) === '', list.map((s) => s.name).join(', '));
await reload();
await labReady();
check('reloading after a remix does not remix again', (await saves()).length === 2);

// ---------------------------------------------------------------- invalid files
section('invalid files');
await goto('index.html');
await waitFor("document.querySelectorAll('#saved li.piece').length > 0");
const status = () => evaluate("document.querySelector('#saved-status').textContent");
const invalid = [
  ['empty.json', '', /Nothing imported.*empty/],
  ['notes.txt', 'just some text, not a piece', /Nothing imported.*not a Wild Math piece/],
  ['other.json', JSON.stringify({ format: 'something-else', pieces: [] }), /Nothing imported.*not a Wild Math piece/],
  ['future.wildmath.json', JSON.stringify({ format: 'wildmath-pieces', formatVersion: 42, pieces: [{}] }), /newer version/],
  ['broken.wildmath.json', JSON.stringify({ format: 'wildmath-pieces', formatVersion: 1, pieces: [{ name: 'x', lab: 'kuramoto', session: { v: 2, lab: 'kuramoto', seed: '' } }, null] }), /None of the pieces/],
  ['truncated.wildmath.json', allText.slice(0, Math.floor(allText.length / 2)), /could not be read as JSON/],
];
for (const [name, text, expected] of invalid) {
  await pickFile(name, text);
  const said = await status();
  check(`invalid file ${name} is refused with a reason`, expected.test(said) && (await saves()).length === 2, said);
}
const mixed = JSON.parse(allText);
mixed.pieces[1].session.v = 99;
await pickFile('mixed.wildmath.json', JSON.stringify(mixed));
check('a file with one damaged piece imports the rest and says so', (await saves()).length === 4 && /Imported 2 pieces\. 1 could not be read/.test(await status()), await status());
// a damaged state inside an otherwise valid piece must not break the lab that opens it
const hostile = JSON.parse(fileText);
hostile.pieces[0].name = '<img src=x onerror=alert(1)>';
hostile.pieces[0].session.state = { t: 'soon', theta: ['a', null, {}] };
hostile.pieces[0].session.params = { coupling: 9999, count: -5, spread: 'wide' };
await pickFile('hostile.wildmath.json', JSON.stringify(hostile));
check('a piece with a markup name is shown as text, not run', (await evaluate("document.querySelectorAll('#saved img:not(.thumb)').length")) === 0 && (await evaluate("document.querySelector('#saved .save-name').textContent")) === '<img src=x onerror=alert(1)>');
await loaded(() => tap('#saved a.save-open', '<img'));
await labReady();
await sleep(300);
now = await sim();
check('opening a piece with damaged state and wild settings still gives a working lab', now.params.coupling === 8 && now.params.count === 2 && Number.isFinite(now.time) && now.theta.every(Number.isFinite), JSON.stringify(now.params));

// ---------------------------------------------------------------- full storage
section('full storage');
const before = await saves();
const filled = await evaluate(`(() => {
  let chunk = 'x'.repeat(1 << 20), n = 0;
  while (chunk.length >= 16) {
    try { localStorage.setItem('junk:' + n, chunk); n++; } catch { chunk = chunk.slice(0, chunk.length >> 1); }
  }
  return n;
})()`);
await tap('#save-name');
await typeText('No room');
await tap('.card form .btn', 'Save');
const refused = await toast();
const after = await saves();
check('with storage full a save is refused with a clear message', filled > 0 && /Not saved: this browser’s storage is full/.test(refused) && /Nothing already saved was lost/.test(refused), refused);
check('nothing already saved is lost and the lab keeps running', JSON.stringify(after) === JSON.stringify(before) && Number.isFinite((await sim()).time));
check('the name stays in the box so it can be saved once there is room', (await evaluate("document.querySelector('#save-name').value")) === 'No room');
await evaluate("Object.keys(localStorage).filter((k) => k.startsWith('junk:')).forEach((k) => localStorage.removeItem(k))");
await tap('.card form .btn', 'Save');
check('after freeing space the same save succeeds', (await saves())[0].name === 'No room' && /Saved “No room”/.test(await toast()), await toast());

// ---------------------------------------------------------------- delete
await tap('li.piece .piece-actions .btn', 'Delete');
await tap('li.piece .piece-actions .btn', 'Really delete?');
check('delete asks once, then removes the piece', !(await saves()).some((s) => s.name === 'No room'));

finish();
