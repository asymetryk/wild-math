// Wild Math 03: playable music. Audio starts only on a tap, the controls change what is
// heard, Stop silences every voice, and an exported clip can be replayed.

import { check, evaluate, tap, press, shot, device, reload, labReady, sleep, setControl, freshBrowser, section, finish } from './harness.mjs';

const audio = () => evaluate(`({
  contexts: window.__audio.contexts, state: window.__audio.state(), notes: window.__audio.notes,
  voices: window.wildMath.music.voices, on: window.wildMath.music.on, volume: window.wildMath.music.volume, muted: window.wildMath.music.muted,
  logged: window.wildMath.music.logged, sound: window.wildMath.getSound(),
  button: document.querySelector('.btn.sound').getAttribute('aria-pressed'),
})`);
const recentFreqs = (n) => evaluate(`window.__audio.freqs().slice(-${n})`);
const clipEvents = (seconds) => evaluate(`window.wildMath.music.clip(${seconds}).events`);
const setMusic = (id, value) => evaluate(`(() => { const el = document.querySelector('#music-${id}'); el.value = ${JSON.stringify(String(value))}; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
const toast = () => evaluate("document.querySelector('.toast').textContent");
const pentatonic = [0, 2, 4, 7, 9].flatMap((s) => [0, 1, 2, 3].map((o) => Math.round(220 * 2 ** ((s + 12 * o) / 12) * 100) / 100));
const whole = [0, 2, 4, 6, 8, 10].flatMap((s) => [0, 1, 2, 3].map((o) => Math.round(220 * 2 ** ((s + 12 * o) / 12) * 100) / 100));

await device({ width: 390, height: 844, mobile: true });
await freshBrowser('labs/kuramoto.html');
await labReady();

// ---------------------------------------------------------------- audio only on a tap
section('audio starts only on a tap');
await sleep(2000);
let a = await audio();
check('the lab runs and logs note events with no audio engine at all', a.contexts === 0 && a.logged > 3 && a.on === false && a.button === 'false', JSON.stringify(a));
await tap('.chip', 'Strong lock');
await setControl('coupling', 3);
await setMusic('scale', 'major');
await setMusic('tempo', 150);
await setMusic('volume', 0.5);
await tap('#music-mute');
await tap('#music-mute');
await tap('.transport .btn', 'Step');
await tap('.transport .btn', 'Play');
await sleep(600);
a = await audio();
check('presets, sliders, music settings, mute, step and play make no sound: the first tap only wakes the audio engine and puts it back to sleep', a.contexts === 1 && a.state === 'suspended' && a.notes === 0 && a.on === false && a.button === 'false', JSON.stringify(a));
check('the music card shows the mappings from data to sound', (await evaluate("document.querySelectorAll('.mappings > div').length")) >= 3 && /One beat/.test(await evaluate("document.querySelector('.mappings').textContent")) && /Timbre/.test(await evaluate("document.querySelector('.mappings').textContent")));
await setMusic('scale', 'pentatonic');
await setMusic('tempo', 120);
await tap('.chip', 'Fireflies');
await tap('.btn.sound');
await sleep(2500);
a = await audio();
check('tapping Sound starts the audio engine and notes play', a.contexts === 1 && a.state === 'running' && a.on && a.button === 'true' && a.notes > 4, JSON.stringify(a));
let freqs = await recentFreqs(12);
check('notes are pitches of the chosen scale (pentatonic)', freqs.length > 3 && freqs.every((f) => pentatonic.includes(f)), freqs.join(' '));
check('the card shows the note now playing', /^[A-G]♯?\d at \d+\.\d\d s$/.test(await evaluate("document.querySelector('#music-note').textContent")), await evaluate("document.querySelector('#music-note').textContent"));
await shot('phone-music');

// ---------------------------------------------------------------- sliders change the music
section('sliders audibly change the music');
await setMusic('scale', 'whole');
await sleep(2500);
freqs = await recentFreqs(8);
check('changing the scale changes the pitches that play', freqs.every((f) => whole.includes(f)) && freqs.some((f) => !pentatonic.includes(f)), freqs.join(' '));

await setMusic('tempo', 50);
await sleep(4200);
const slow = (await clipEvents(4)).map((e) => e.t);
await setMusic('tempo', 240);
await sleep(4200);
const fast = (await clipEvents(4)).map((e) => e.t);
const onsets = (times) => new Set(times.map((t) => t.toFixed(3))).size;
check('a faster tempo lets through more onsets than a slow one', onsets(fast) > onsets(slow) * 1.5 && onsets(slow) > 0, `${onsets(slow)} onsets at 50 BPM, ${onsets(fast)} at 240 BPM`);
check('tempo and scale are shown', (await evaluate("document.querySelector('output[for=music-tempo]').textContent")) === '240 BPM');

await setMusic('volume', 0.2);
a = await audio();
check('the volume slider sets the output level', a.volume === 0.2 && a.sound.volume === 0.2 && (await evaluate("document.querySelector('output[for=music-volume]').textContent")) === '20%');
await setMusic('tempo', 120);

// a lab slider: zero coupling scatters the beats, strong coupling gathers them into chords
await tap('.chip', 'Drift');
await sleep(5000);
const drift = await clipEvents(4);
await tap('.chip', 'Strong lock');
await sleep(9000);
const lock = await clipEvents(4);
const mean = (list, key) => list.reduce((s, e) => s + e[key], 0) / Math.max(1, list.length);
check('the lab’s own sliders change the music: a locked crowd is brighter than a drifting one', mean(lock, 'timbre') > mean(drift, 'timbre') + 0.15, `timbre ${mean(drift, 'timbre').toFixed(2)} drifting, ${mean(lock, 'timbre').toFixed(2)} locked`);

// ---------------------------------------------------------------- mute and stop
section('mute and stop');
await tap('#music-mute');
a = await audio();
const notesAtMute = a.notes;
check('Mute silences the output but keeps the music running', a.muted === true && a.on === true && (await evaluate("document.querySelector('#music-mute').getAttribute('aria-pressed')")) === 'true');
await sleep(1200);
check('while muted the notes keep coming, ready to be heard again', (await audio()).notes > notesAtMute);
await tap('#music-mute');
check('unmuting restores the level', (await audio()).muted === false);

await tap('.chip', 'Crowd');
let peak = 0;
for (let i = 0; i < 12; i++) { await sleep(150); peak = Math.max(peak, (await audio()).voices); }
check('several voices sound at once in a busy passage', peak >= 2, `${peak} voices`);
await tap('.btn.sound');
a = await audio();
check('Stop silences every voice at once', a.voices === 0 && a.on === false && a.button === 'false', JSON.stringify(a));
const notesAtStop = a.notes;
await sleep(1500);
a = await audio();
check('after Stop no further notes are made and the engine is asleep', a.notes === notesAtStop && a.voices === 0 && a.state === 'suspended', JSON.stringify(a));
await press('m');
await sleep(600);
check('keyboard: M turns sound back on', (await audio()).on === true);
await press('m');
await sleep(200);
check('keyboard: M stops it again, with no voices left', (await audio()).voices === 0 && (await audio()).on === false);

// ---------------------------------------------------------------- export and replay a clip
section('export and replay a clip');
await tap('.chip', 'Fireflies');
await sleep(4000);
await tap('#music-export');
await sleep(1500);
const download = await evaluate('window.__downloads.find((d) => d.name && d.name.endsWith(".wav")) ?? null');
check('Export downloads a WAV file of the last seconds', download?.name === 'wild-math-kuramoto-clip.wav' && download.type === 'audio/wav' && download.size > 50000 && String.fromCharCode(...download.head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...download.head.slice(8, 12)) === 'WAVE', JSON.stringify({ name: download?.name, size: download?.size }));
check('the page says how long the clip is', /Exported \d+ s of music as a WAV file/.test(await toast()), await toast());
const player = await evaluate(`new Promise((resolve) => {
  const el = document.querySelector('audio.clip-player');
  const done = () => resolve({ hidden: el.hidden, duration: el.duration, hasSrc: el.src.startsWith('blob:') });
  if (el.readyState >= 1) done(); else { el.addEventListener('loadedmetadata', done, { once: true }); setTimeout(done, 4000); }
})`);
check('the exported clip appears in a player with its length', player.hidden === false && player.hasSrc && player.duration > 3 && player.duration < 17, JSON.stringify(player));
const replay = await evaluate(`(async () => {
  const el = document.querySelector('audio.clip-player');
  try { await el.play(); } catch (e) { return { error: String(e) }; }
  await new Promise((r) => setTimeout(r, 1200));
  const t = el.currentTime;
  el.pause();
  return { t, paused: el.paused, error: el.error ? el.error.code : null };
})()`);
check('the exported clip replays', replay.t > 0.5 && replay.error === null, JSON.stringify(replay));
const decoded = await evaluate(`(async () => {
  const bytes = await window.__blobs.get(document.querySelector('audio.clip-player').src).arrayBuffer();
  const view = new DataView(bytes);
  let peak = 0;
  for (let i = 44; i + 1 < bytes.byteLength; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i, true)));
  return { bytes: bytes.byteLength, rate: view.getUint32(24, true), channels: view.getUint16(22, true), peak };
})()`);
check('the clip holds real sound: stereo, 22.05 kHz, not silent', decoded.rate === 22050 && decoded.channels === 2 && decoded.peak > 500, JSON.stringify(decoded));
check('exporting a clip did not need or start the audio engine', (await audio()).on === false);

// ---------------------------------------------------------------- settings persist, sound does not
section('settings are saved, sound never restarts by itself');
await setMusic('scale', 'blues');
await setMusic('tempo', 96);
await sleep(2600);
await reload();
await labReady();
a = await audio();
check('reload keeps scale, tempo and volume', a.sound.scale === 'blues' && a.sound.tempo === 96 && a.sound.volume === 0.2 && (await evaluate("document.querySelector('#music-scale').value")) === 'blues', JSON.stringify(a.sound));
check('reload never restarts sound: no audio engine until the next tap', a.contexts === 0 && a.on === false && a.button === 'false');
const small = await evaluate(`[...document.querySelectorAll('.music button, .music select, .music input')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim())`);
check('music controls are at least 44 px tall', small.length === 0, small.join(', '));
check('no sideways scrolling with the music card', (await evaluate('document.documentElement.scrollWidth - window.innerWidth')) <= 0);

finish();
