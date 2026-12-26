// The delivery checklist: for every live lab, one row of actual results for rendering, audio,
// export, restoration, proof and application links, plus keyboard, reduced motion, desktop
// layout and frame pacing. Each row is printed as a line starting with "ROW " followed by
// JSON, so deploy/k3s/checklist.sh can turn the run into docs/CHECKLIST.md.
//
//   LABS=mandelbrot,julia node checklist.mjs     limits the run to the named labs

import { check, evaluate, tap, send, press, device, goto, reload, labReady, sleep, freshBrowser, waitFor, typeText, section, shot, finish } from './harness.mjs';

/** The status of a link on the page, asked from here because the page's own policy blocks requests. */
const statusOf = async (href) => (await fetch(new URL(href, await evaluate('location.href')))).status;

const PHONE = { width: 390, height: 844, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };
await device(PHONE);
await goto('index.html');
await waitFor("document.querySelectorAll('#gallery li').length > 0");
const only = (process.env.LABS ?? '').split(',').filter(Boolean);
const all = await evaluate(`import('./js/core/registry.js').then((m) => m.LABS.map((l) => ({ id: l.id, href: l.href ?? null, title: l.title, status: l.status })))`);
const labs = all.filter((l) => l.status === 'live' && (only.length === 0 || only.includes(l.id)));
check('every lab in the registry is live', only.length > 0 || labs.length === all.length, `${labs.length} of ${all.length}`);
const galleryLinks = await evaluate("[...document.querySelectorAll('#gallery a[href]')].map((a) => a.getAttribute('href'))");
check('the gallery links to every live lab', labs.every((l) => galleryLinks.includes(l.href)), galleryLinks.join(' '));

const painted = () => evaluate(`(() => {
  const c = document.querySelector('.stage canvas');
  if (!c || !c.width) return -1;
  const copy = document.createElement('canvas'); copy.width = 96; copy.height = 96;
  const g = copy.getContext('2d'); g.drawImage(c, 0, 0, 96, 96);
  const d = g.getImageData(0, 0, 96, 96).data; let n = 0;
  for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 30) n++;
  return n;
})()`);
const sim = () => evaluate(`(() => { const w = window.wildMath; const s = w.getSim(); const j = JSON.stringify(s.snapshot()); let h = 0; for (let i = 0; i < j.length; i++) h = (h * 31 + j.charCodeAt(i)) | 0;
  return { time: s.time, paused: w.paused, print: h + ':' + j.length, camera: JSON.stringify(w.getCamera()), params: JSON.stringify(w.getParams()), palette: w.getPalette().id, logged: w.music.logged,
    contexts: window.__audio.contexts, audioState: window.__audio.state(), notes: window.__audio.notes }; })()`);
const badText = () => evaluate(`(() => { const t = document.querySelector('.lab').innerText; const m = t.match(/\\b(NaN|Infinity|undefined)\\b/); return m ? m[0] : ''; })()`);
const overflow = () => evaluate('document.documentElement.scrollWidth - window.innerWidth');
/** Frames in two seconds and the longest gap between frames, while the lab plays. */
const pacing = () => evaluate(`new Promise((resolve) => { let n = 0, worst = 0, last = performance.now(); const start = last;
  const tick = (now) => { n++; worst = Math.max(worst, now - last); last = now; if (now - start < 2000) requestAnimationFrame(tick); else resolve({ fps: Math.round(n / ((now - start) / 1000)), worst: Math.round(worst) }); };
  requestAnimationFrame(tick); })`);

const rows = [];
for (const lab of labs) {
  section(lab.id);
  const row = { id: lab.id, title: lab.title };
  const name = (text) => `${lab.id}: ${text}`;

  // ---------- rendering, phone
  await device(PHONE);
  await freshBrowser(lab.href);
  await labReady();
  await sleep(2500);
  let s = await sim();
  const drawn = await painted();
  row.rendering = drawn > 40 && s.time > 0 && !(await badText());
  row.renderingDetail = `${drawn} of 9216 sample pixels differ from the background after ${s.time.toFixed(1)} s`;
  check(name('renders on a phone-sized screen with no NaN or Infinity on the page'), row.rendering, `${row.renderingDetail} ${await badText()}`);
  const pace = await pacing();
  row.pacing = `${pace.fps} frames a second, longest gap ${pace.worst} ms`;
  check(name('keeps drawing while it plays'), pace.fps >= 10, row.pacing);
  row.phoneOverflow = (await overflow()) <= 0;

  // ---------- audio: silent until Sound is tapped, then notes, then silence again
  const before = s.contexts;
  await tap('.btn.sound');
  await sleep(4000);
  s = await sim();
  const playing = s.contexts === 1 && s.audioState === 'running' && s.notes > 0;
  await tap('.btn.sound');
  await sleep(300);
  const after = await sim();
  const notesAtStop = after.notes;
  await sleep(1200);
  const later = await sim();
  row.audio = before === 0 && playing && later.notes === notesAtStop;
  row.audioDetail = `no audio engine before the tap; ${s.notes} notes in 4 s after it; none after Sound off`;
  check(name('audio starts only on a tap, plays notes, and stops'), row.audio, JSON.stringify({ before, state: s.audioState, notes: s.notes, afterStop: later.notes - notesAtStop }));

  // ---------- export: PNG, WAV clip, portable file
  await evaluate('window.wildMath.pause()');
  await evaluate('window.__downloads.length = 0');
  await tap('.btn', 'Download PNG');
  await sleep(700);
  const png = await evaluate("window.__downloads.find((d) => d.type === 'image/png') ?? null");
  await tap('#music-export');
  await sleep(2000);
  const wav = await evaluate("window.__downloads.find((d) => d.type === 'audio/wav') ?? null");
  const riff = wav?.head ? String.fromCharCode(...wav.head.slice(0, 4)) : '';
  await tap('#save-name');
  await typeText(`Checklist ${lab.id}`);
  await tap('.card form .btn', 'Save');
  await sleep(500);
  const saved = await sim();
  await evaluate("[...document.querySelectorAll('.lab .btn')].find((b) => /Export all|Export/.test(b.textContent) && !/WAV|PNG/.test(b.textContent) && b.id !== 'music-export')?.click()");
  await sleep(700);
  const file = await evaluate("window.__downloads.find((d) => /json/.test(d.type) || (d.name || '').endsWith('.wildmath.json')) ?? null");
  row.export = Boolean(png && png.size > 1500 && wav && wav.size > 20000 && riff === 'RIFF' && file && file.size > 200);
  row.exportDetail = `PNG ${png?.size ?? 0} bytes, WAV ${wav?.size ?? 0} bytes, piece file ${file?.size ?? 0} bytes`;
  check(name('exports a PNG, a WAV clip and a portable piece file'), row.export, row.exportDetail);

  // ---------- restoration: change things, reload, reopen the saved piece
  await evaluate("document.querySelectorAll('.chip')[1].click()");
  await sleep(400);
  await evaluate('window.wildMath.persist()');
  await reload();
  await labReady();
  await tap('.save-open');
  await sleep(600);
  s = await sim();
  row.restoration = s.print === saved.print && s.params === saved.params && s.camera === saved.camera && s.palette === saved.palette && Math.abs(s.time - saved.time) < 1e-9;
  row.restorationDetail = `saved at ${saved.time.toFixed(2)} s; after reload and reopen the state, settings, palette and view are ${row.restoration ? 'identical' : 'DIFFERENT'}`;
  check(name('a saved piece reopens at the exact state after a reload'), row.restoration, JSON.stringify({ time: [saved.time, s.time], same: s.print === saved.print }));

  // ---------- proof and application, in the lab and on the proofs page
  const inLab = await evaluate(`(() => { const body = document.querySelector('.lesson-body'); if (!body) return null; const proof = body.querySelector('details.proof');
    return { check: body.querySelector('.check')?.dataset.check, proofSteps: proof ? proof.querySelectorAll('.proof-steps li').length : 0, kind: proof?.querySelector('.badge')?.textContent ?? '',
      use: body.querySelector('[class*="badge use-"]')?.textContent ?? '', sources: body.querySelectorAll('[id*="-source-"]').length,
      proofsLink: [...body.querySelectorAll('a')].find((a) => /proofs\\.html#/.test(a.getAttribute('href') || ''))?.getAttribute('href') ?? '',
      related: [...body.querySelectorAll('.related a')].map((a) => a.getAttribute('href')) }; })()`);
  const targets = [...new Set(inLab?.related ?? [])];
  const broken = [];
  for (const href of targets) {
    const status = await statusOf(href);
    if (status !== 200) broken.push(`${href} ${status}`);
  }
  await goto(`proofs.html#${lab.id}`);
  await waitFor(`Boolean(document.querySelector('#${lab.id}'))`);
  await sleep(500);
  const onPage = await evaluate(`(() => { const d = document.getElementById(${JSON.stringify(lab.id)});
    return { open: d.open, check: d.querySelector('.check')?.dataset.check, live: Boolean(d.querySelector('summary .tag.live')),
      labLinks: [...d.querySelectorAll('a.btn')].map((a) => a.getAttribute('href')), use: d.querySelector('[class*="badge use-"]')?.textContent ?? '',
      sources: d.querySelectorAll('[id*="-source-"]').length, external: [...d.querySelectorAll('a[rel~="external"]')].map((a) => a.href) }; })()`);
  const labLinkStatus = onPage.labLinks.length ? await statusOf(onPage.labLinks[0]) : 0;
  row.proof = Boolean(inLab && inLab.check === 'ok' && inLab.proofSteps >= 2 && inLab.proofsLink.endsWith(`#${lab.id}`) && onPage.open && onPage.check === 'ok' && onPage.live && labLinkStatus === 200 && broken.length === 0);
  row.proofDetail = `${inLab?.kind || 'no proof'} with ${inLab?.proofSteps ?? 0} steps; worked example ${inLab?.check === 'ok' ? 'recomputed and agrees' : 'FAILED'}; lab to proofs page and back both open; ${targets.length} related-lab links open`;
  check(name('proof links work in both directions and the worked example agrees'), row.proof, JSON.stringify({ inLab, onPage, labLinkStatus, broken }));
  const wellFormed = onPage.external.every((u) => /^https:\/\/[^\s]+$/.test(u));
  row.application = Boolean(inLab && inLab.use && inLab.sources >= 2 && onPage.use === inLab.use && onPage.sources === inLab.sources && wellFormed);
  row.applicationDetail = `labelled "${inLab?.use ?? ''}", ${inLab?.sources ?? 0} sources cited, ${onPage.external.length} outside links (well formed; not fetched)`;
  check(name('the application is labelled and sources are cited'), row.application, JSON.stringify({ use: [inLab?.use, onPage.use], sources: [inLab?.sources, onPage.sources], external: onPage.external }));

  // ---------- keyboard only, desktop size
  await device(DESKTOP);
  await freshBrowser(lab.href);
  await labReady();
  await sleep(800);
  await evaluate('window.wildMath.pause()');
  await evaluate('document.activeElement?.blur?.()');
  const t0 = (await sim()).time;
  await press('ArrowRight');
  await sleep(150);
  const stepped = (await sim()).time > t0;
  await press(' ');
  await sleep(600);
  const playingByKey = !(await sim()).paused;
  await press(' ');
  await sleep(100);
  const pausedByKey = (await sim()).paused;
  // every control must be reachable by Tab
  const reach = await evaluate(`(() => { const els = [...document.querySelectorAll('.lab button, .lab select, .lab input, .lab summary, .lab a[href]')].filter((e) => e.offsetParent && !e.disabled);
    const bad = els.filter((e) => e.tabIndex < 0).map((e) => e.id || e.textContent.trim().slice(0, 20)); return { count: els.length, bad }; })()`);
  row.keyboard = stepped && playingByKey && pausedByKey && reach.bad.length === 0;
  row.keyboardDetail = `Right arrow steps, Space plays and pauses; ${reach.count} controls, all reachable by Tab`;
  check(name('keyboard alone: step, play, pause, and every control is reachable'), row.keyboard, JSON.stringify({ stepped, playingByKey, pausedByKey, bad: reach.bad }));
  const wide = await overflow();
  // At every desktop window size the whole picture must stay on screen while the page scrolls,
  // and the buttons under it must be reachable. Labs with long panels under the picture cannot
  // pin that whole column; they pin the picture alone.
  const sizeFaults = [];
  for (const [width, height] of [[1024, 600], [1280, 640], [1366, 700], [1920, 1000], [2560, 1300]]) {
    await device({ width, height, mobile: false });
    await sleep(350);
    for (const part of [0, 0.25, 0.6]) {
      await evaluate(`window.scrollTo(0, ${part} * (document.documentElement.scrollHeight - innerHeight))`);
      await sleep(120);
      const seen = await evaluate("(() => { const s = document.querySelector('.stage').getBoundingClientRect(); return { top: Math.round(s.top), bottom: Math.round(s.bottom), size: Math.round(s.width), window: innerHeight, fit: document.querySelector('.lab-main').dataset.fit }; })()");
      if (seen.top < -1 || seen.bottom > seen.window + 1 || seen.size < 0.39 * seen.window) sizeFaults.push(`${width}x${height} at ${part}: ${JSON.stringify(seen)}`);
      // where the whole column is pinned, the buttons must be in the window from the very top
      if (part === 0 && seen.fit === 'pin') {
        const low = await evaluate("Math.round(document.querySelector('.transport').getBoundingClientRect().bottom)");
        if (low > seen.window) sizeFaults.push(`${width}x${height}: buttons below the window at the top of the page (${low})`);
      }
    }
    const reach = await evaluate("(() => { const t = document.querySelector('.transport'); t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), window: innerHeight }; })()");
    if (reach.top < 0 || reach.bottom > reach.window) sizeFaults.push(`${width}x${height}: buttons out of reach ${JSON.stringify(reach)}`);
    if ((await overflow()) > 0) sizeFaults.push(`${width}x${height}: sideways scrolling`);
  }
  // a small phone: nothing may push the page wider than the screen
  await device({ width: 360, height: 740, mobile: true });
  await sleep(350);
  const smallPhone = await overflow();
  if (smallPhone > 0) sizeFaults.push(`360 px phone: page is ${smallPhone} px too wide`);
  const shortOk = sizeFaults.length === 0;
  check(name('the picture stays whole on screen at five desktop sizes, and a 360 px phone has no sideways scroll'), shortOk, sizeFaults.join('; '));
  await evaluate('window.scrollTo(0, 0)');
  await device(DESKTOP);
  await sleep(200);
  const desktopDrawn = await painted();
  row.responsive = row.phoneOverflow && wide <= 0 && desktopDrawn > 40 && shortOk;
  row.responsiveDetail = `no sideways scrolling at 360, 390 or 1280 px; picture drawn; picture stays whole on screen while scrolling at five desktop sizes`;
  check(name('lays out at phone and desktop widths'), row.responsive, JSON.stringify({ phone: row.phoneOverflow, wide, desktopDrawn }));
  if (lab.id === labs[0].id || process.env.SHOTS_ALL) await shot(`desktop-${lab.id}`);

  // ---------- reduced motion
  await device(PHONE);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await freshBrowser(lab.href);
  await labReady();
  await sleep(900);
  s = await sim();
  const stillDrawn = await painted();
  const tReduced = s.time;
  await sleep(600);
  const held = (await sim()).time === tReduced;
  await tap('.transport .btn', 'Play');
  await sleep(600);
  const runsOnRequest = (await sim()).time > tReduced;
  row.reducedMotion = s.paused && held && stillDrawn > 40 && runsOnRequest;
  row.reducedMotionDetail = `starts paused with the picture drawn; runs only after Play`;
  check(name('reduced motion: starts paused with a picture, runs on request'), row.reducedMotion, JSON.stringify({ paused: s.paused, held, stillDrawn, runsOnRequest }));
  await send('Emulation.setEmulatedMedia', { features: [] });

  console.log(`ROW ${JSON.stringify(row)}`);
  rows.push(row);
}

// The same results as a document. deploy/k3s/checklist.sh keeps the lines between the markers.
const mark = (ok) => (ok ? 'pass' : '**FAIL**');
const columns = [['rendering', 'Rendering'], ['audio', 'Audio'], ['export', 'Export'], ['restoration', 'Restoration'], ['proof', 'Proof links'], ['application', 'Application'], ['keyboard', 'Keyboard'], ['reducedMotion', 'Reduced motion'], ['responsive', 'Phone and desktop']];
const out = ['<!-- checklist:start -->', `| Lab | ${columns.map((c) => c[1]).join(' | ')} |`, `| --- | ${columns.map(() => '---').join(' | ')} |`];
for (const row of rows) out.push(`| ${row.title} | ${columns.map((c) => mark(row[c[0]])).join(' | ')} |`);
out.push('', `${rows.filter((row) => columns.every((c) => row[c[0]])).length} of ${rows.length} labs pass every column.`, '', '### What was measured, lab by lab', '');
for (const row of rows) {
  out.push(`**${row.title}** (\`labs/${row.id}.html\`)`, '');
  for (const [key, label] of columns) out.push(`- ${label}: ${mark(row[key])}. ${row[`${key}Detail`]}.`);
  out.push(`- Frame pacing in the test browser: ${row.pacing}.`, '');
}
out.push('<!-- checklist:end -->');
console.log(out.join('\n'));

finish();
