// Every live lab, whatever its mathematics, on a phone-sized touch screen: it loads and
// paints, the transport works, presets apply, a saved piece reopens at the same state after
// a reload, the explorer's worked example agrees, music events are logged without audio,
// the picture exports, and nothing overflows or is too small to tap.
//
//   LABS=mandelbrot,julia node labs.mjs     limits the run to the named labs

import { check, evaluate, tap, shot, device, goto, reload, labReady, sleep, freshBrowser, waitFor, typeText, section, finish } from './harness.mjs';

await device({ width: 390, height: 844, mobile: true });
await goto('index.html');
await waitFor("document.querySelectorAll('#gallery li').length > 0");
const only = (process.env.LABS ?? '').split(',').filter(Boolean);
const labs = (await evaluate(`import('./js/core/registry.js').then((m) => m.LABS.filter((l) => l.status === 'live').map((l) => ({ id: l.id, href: l.href, title: l.title })))`))
  .filter((l) => only.length === 0 || only.includes(l.id));
check('there are live labs to test', labs.length > 0, labs.map((l) => l.id).join(', '));

const state = () => evaluate(`(() => { const w = window.wildMath; const sim = w.getSim(); return {
  time: sim.time, paused: w.paused, params: w.getParams(), seed: w.getSeed(), palette: w.getPalette().id,
  camera: JSON.stringify(w.getCamera()), snap: JSON.stringify(sim.snapshot()).length, logged: w.music.logged, audio: window.__audio ? window.__audio.notes : 0, audioState: window.__audio ? window.__audio.state() : 'none',
}; })()`);
const fingerprint = () => evaluate(`(() => { const s = JSON.stringify(window.wildMath.getSim().snapshot()); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; })()`);
const painted = () => evaluate(`(() => {
  const c = document.querySelector('.stage canvas');
  if (!c || !c.width) return -1;
  const copy = document.createElement('canvas'); copy.width = 96; copy.height = 96;
  const g = copy.getContext('2d'); g.drawImage(c, 0, 0, 96, 96);
  const d = g.getImageData(0, 0, 96, 96).data; let n = 0;
  for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 30) n++;
  return n;
})()`);
const overflow = () => evaluate('document.documentElement.scrollWidth - window.innerWidth');

for (const lab of labs) {
  section(`${lab.id}`);
  const name = (text) => `${lab.id}: ${text}`;
  await freshBrowser(lab.href);
  await labReady();
  await sleep(1200);
  let s = await state();
  check(name('loads, runs and reports a title'), (await evaluate('document.title')).includes(lab.title) && Number.isFinite(s.time), JSON.stringify(s.time));
  check(name('the stage has an accessible description'), (await evaluate("(document.querySelector('.stage').getAttribute('aria-label') || '').length")) > 20);
  await evaluate('window.wildMath.pause()');
  await sleep(150);
  const drawn = await painted();
  await tap('.btn', 'Download PNG');
  await sleep(700);
  const png = await evaluate('window.__downloads.at(-1)');
  check(name('paints a picture and exports it as a PNG'), (drawn > 40 || png?.size > 6000) && png?.type === 'image/png' && png.size > 1500, `painted ${drawn}, png ${png?.size}`);

  // transport
  const t0 = (await state()).time;
  await tap('.transport .btn', 'Step');
  s = await state();
  check(name('Step advances while paused'), s.time > t0 && s.paused, `${t0} -> ${s.time}`);
  await tap('.transport .btn', 'Play');
  await sleep(700);
  s = await state();
  check(name('Play runs'), s.time > t0 + 0.2 && !s.paused, String(s.time));
  await tap('.transport .btn', 'Reset');
  await sleep(100);
  await evaluate('window.wildMath.pause()');
  check(name('Reset returns near time zero'), (await state()).time < 0.6);

  // presets
  const presetCount = await evaluate("document.querySelectorAll('.chip').length");
  let presetsOk = presetCount >= 3;
  const notes = [];
  for (let i = 0; i < presetCount; i++) {
    await evaluate(`document.querySelectorAll('.chip')[${i}].click()`);
    await sleep(350);
    const pressed = await evaluate(`document.querySelectorAll('.chip')[${i}].getAttribute('aria-pressed')`);
    const note = await evaluate("document.querySelector('.chips + .hint').textContent");
    s = await state();
    if (pressed !== 'true' || note.length < 10 || !Number.isFinite(s.time)) { presetsOk = false; notes.push(`preset ${i + 1}: pressed=${pressed} note=${note.length}`); }
  }
  check(name(`all ${presetCount} presets apply and are annotated`), presetsOk, notes.join('; '));
  check(name('no sideways scrolling'), (await overflow()) <= 0, String(await overflow()));
  const leaked = await evaluate("[...document.querySelectorAll('.lab [hidden]')].filter((e) => e.getClientRects().length > 0).map((e) => e.querySelector('input, select')?.id || e.className || e.tagName)");
  check(name('nothing marked hidden is on screen'), leaked.length === 0, leaked.join(', '));
  const small = await evaluate(`[...document.querySelectorAll('.lab button, .lab select, .lab input:not([type=checkbox]), .lab summary, .lab a.btn')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent.trim().slice(0, 18))`);
  check(name('every control is at least 44 px tall'), small.length === 0, small.join(', '));

  // music without audio
  await evaluate(`document.querySelectorAll('.chip')[0].click()`);
  await sleep(2500);
  s = await state();
  check(name('music events are logged from the data: no notes, and any audio engine is asleep'), s.logged >= 1 && s.audio === 0 && s.audioState !== 'running' && (await evaluate("document.querySelectorAll('.mappings > div').length")) >= 2, JSON.stringify({ logged: s.logged, notes: s.audio, state: s.audioState }));

  // explorer
  check(name('the explorer’s worked example recomputes and agrees'), (await evaluate("document.querySelector('.lesson-body .check')?.dataset.check")) === 'ok');
  check(name('equations have live controls'), (await evaluate("document.querySelectorAll('.variables [data-linked]').length")) >= 1);

  // save, reload, reopen at the same state
  await evaluate('window.wildMath.pause()');
  await tap('.swatch[data-palette="ember"]').catch(() => {});
  await tap('#save-name');
  await typeText(`Piece of ${lab.id}`);
  await tap('.card form .btn', 'Save');
  await sleep(400);
  const saved = await state();
  const savedPrint = await fingerprint();
  await evaluate(`document.querySelectorAll('.chip')[1].click()`);
  await sleep(500);
  await evaluate('window.wildMath.persist()');
  await reload();
  await labReady();
  check(name('the saved piece survives a reload with a thumbnail'), (await evaluate("document.querySelectorAll('li.piece').length")) === 1 && (await evaluate("(document.querySelector('li.piece img')?.getAttribute('src') || '').length")) > 800);
  await tap('.save-open');
  await sleep(500);
  s = await state();
  check(name('reopening restores settings, seed, palette, view and the exact state'), JSON.stringify(s.params) === JSON.stringify(saved.params) && s.seed === saved.seed && s.palette === saved.palette && s.camera === saved.camera && Math.abs(s.time - saved.time) < 1e-9 && (await fingerprint()) === savedPrint && s.paused, JSON.stringify({ saved, now: s }));

  // a settings link reproduces the settings and the view
  const link = await evaluate('window.wildMath.link()');
  await freshBrowser(lab.href);
  await labReady();
  await evaluate(`location.hash = ${JSON.stringify(link.slice(link.indexOf('#')))}`);
  await sleep(700);
  s = await state();
  check(name('a settings link reproduces settings, seed, palette and view'), JSON.stringify(s.params) === JSON.stringify(saved.params) && s.seed === saved.seed && s.palette === saved.palette && s.camera === saved.camera, JSON.stringify({ saved: saved.params, now: s.params, cam: [saved.camera, s.camera] }));
  await shot(`lab-${lab.id}`);
}

finish();
