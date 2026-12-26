// Wild Math 03: music made from simulation data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCALES, SCALE_LIST, ROOT_FREQUENCY, degreeToFrequency, degreeToSemitones, noteName, maxDegree,
  unitToDegree, residueToDegree, createSequencer, collectNotes, createNoteLog,
} from '../site/js/core/music.js';
import { harmonicAmplitudes, envelope, renderClip, encodeWav, decodeWav, clipToWav, CLIP_SAMPLE_RATE } from '../site/js/core/synth.js';
import { DEFAULT_SOUND, SCALE_IDS } from '../site/js/core/session.js';
import { createKuramoto } from '../site/js/labs/kuramoto/model.js';
import { kuramotoMusic } from '../site/js/labs/kuramoto/lab.js';
import { spawnSync } from 'node:child_process';

const FIREFLIES = { coupling: 2.2, count: 40, spread: 1 };
const kuramotoNotes = ({ seed = '1729', params = FIREFLIES, steps = 1200, sound = DEFAULT_SOUND, sim } = {}) =>
  collectNotes({ sim: sim ?? createKuramoto({ seed, ...params }), music: kuramotoMusic, params, steps, sound });
const rms = (samples) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);

test('scales: degree 0 is A3, an octave doubles the pitch, and out-of-range degrees are clamped', () => {
  assert.deepEqual(SCALE_LIST.map((s) => s.id), SCALE_IDS);
  for (const id of SCALE_IDS) {
    const size = SCALES[id].steps.length;
    assert.equal(degreeToFrequency(id, 0), ROOT_FREQUENCY);
    assert.ok(Math.abs(degreeToFrequency(id, size) - 2 * ROOT_FREQUENCY) < 1e-9);
    assert.equal(degreeToFrequency(id, 999), degreeToFrequency(id, maxDegree(id)));
    assert.equal(degreeToFrequency(id, -5), ROOT_FREQUENCY);
    assert.equal(degreeToFrequency(id, NaN), ROOT_FREQUENCY);
    for (let d = 1; d <= maxDegree(id); d++) assert.ok(degreeToFrequency(id, d) > degreeToFrequency(id, d - 1));
  }
  assert.equal(degreeToSemitones('major', 2), 4);
  assert.equal(degreeToSemitones('nonsense', 1), 2, 'an unknown scale falls back to pentatonic');
  assert.ok(Math.abs(degreeToFrequency('chromatic', 3) - 261.6256) < 1e-3, 'three semitones above A3 is middle C');
  assert.equal(noteName('chromatic', 0), 'A3');
  assert.equal(noteName('chromatic', 3), 'C4');
  assert.equal(noteName('chromatic', 12), 'A4');
});

test('mapping helpers: unit values and residues become scale degrees', () => {
  assert.equal(unitToDegree(0), 0);
  assert.equal(unitToDegree(0.999), 9);
  assert.equal(unitToDegree(1), 9);
  assert.equal(unitToDegree(-3), 0);
  assert.equal(unitToDegree(NaN), 0);
  assert.equal(unitToDegree(0.5, 4), 2);
  assert.deepEqual([0, 1, 1, 2, 3, 5, 8, 13].map((n) => residueToDegree(n, 5)), [0, 1, 1, 2, 3, 0, 3, 3]);
  assert.equal(residueToDegree(-1, 7), 6);
});

test('sequencer: notes wait for the next sixteenth and sound together', () => {
  const seq = createSequencer({ tempo: 120, scale: 'major' }); // grid = 0.125 s
  assert.equal(seq.grid, 0.125);
  seq.reset(0);
  assert.deepEqual(seq.advance(0), [], 'nothing queued, nothing played');
  seq.push([{ degree: 2, gain: 0.3 }, { degree: 4, gain: 0.2 }]);
  assert.deepEqual(seq.advance(0.1), [], 'not yet at the tick');
  const chord = seq.advance(0.13);
  assert.deepEqual(chord.map((e) => [e.t, e.degree]), [[0.125, 2], [0.125, 4]]);
  assert.ok(Math.abs(chord[0].frequency - 220 * 2 ** (4 / 12)) < 1e-9);
  assert.deepEqual(seq.advance(5), [], 'each note plays once');
});

test('sequencer: repeats merge, a burst keeps only the loudest four, and odd notes are ignored', () => {
  const seq = createSequencer({ tempo: 120 });
  seq.reset(0);
  seq.push([{ degree: 1, gain: 0.3, timbre: 0.1 }, { degree: 1, gain: 0.4, timbre: 0.9 }]);
  const [merged] = seq.advance(0.2);
  assert.equal(merged.gain, 0.5);
  assert.equal(merged.timbre, 0.9);

  seq.push([1, 2, 3, 4, 5, 6].map((d) => ({ degree: d, gain: d / 10 })));
  assert.deepEqual(seq.advance(0.4).map((e) => e.degree), [3, 4, 5, 6]);

  seq.push([null, {}, { degree: NaN }, { degree: 'x' }, { degree: 3, gain: 9, pan: -7, timbre: 4, length: 99 }]);
  seq.push(null);
  const [odd] = seq.advance(0.6);
  assert.deepEqual([odd.degree, odd.gain, odd.pan, odd.timbre, odd.duration], [3, 1, -1, 1, 2]);
});

test('sequencer: tempo sets the grid and a reset drops queued notes', () => {
  const slow = createSequencer({ tempo: 60 });
  const fast = createSequencer({ tempo: 240 });
  assert.equal(slow.grid, 0.25);
  assert.equal(fast.grid, 0.0625);
  slow.push([{ degree: 0 }]);
  slow.reset(3.1);
  assert.deepEqual(slow.advance(3.2), []);
  slow.push([{ degree: 0 }]);
  assert.equal(slow.advance(3.3)[0].t, 3.25, 'after a reset the grid continues from the new time');
  slow.setSettings({ tempo: 120, scale: 'blues' }, 3.3);
  slow.push([{ degree: 1 }]);
  const [e] = slow.advance(3.4);
  assert.equal(e.t, 3.375);
  assert.ok(Math.abs(e.frequency - 220 * 2 ** (3 / 12)) < 1e-9);
  slow.setSettings({ tempo: 'fast', scale: 'nope' }, 3.4);
  assert.equal(slow.grid, 0.125, 'bad settings are ignored');
});

test('acceptance: the same seed and state reproduce the same note events', () => {
  const a = kuramotoNotes();
  const b = kuramotoNotes();
  assert.ok(a.length > 20, `expected a stream of notes, got ${a.length}`);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, kuramotoNotes({ seed: '31337' }), 'another seed plays another tune');

  // From a saved state: the reopened piece plays exactly what the original goes on to play.
  const original = createKuramoto({ seed: '1729', ...FIREFLIES });
  for (let i = 0; i < 700; i++) original.step(1 / 120);
  const reopened = createKuramoto({ seed: '1729', ...FIREFLIES });
  assert.equal(reopened.restore(JSON.parse(JSON.stringify(original.snapshot()))), true);
  assert.deepEqual(kuramotoNotes({ sim: reopened, steps: 900 }), kuramotoNotes({ sim: original, steps: 900 }));
});

test('note events are well formed: on the grid, in the scale, within range', () => {
  const events = kuramotoNotes({ steps: 2400 });
  const grid = 15 / DEFAULT_SOUND.tempo;
  const pitches = new Set(Array.from({ length: maxDegree('pentatonic') + 1 }, (_, d) => degreeToFrequency('pentatonic', d)));
  let previous = 0;
  for (const e of events) {
    assert.ok(Math.abs(e.t / grid - Math.round(e.t / grid)) < 1e-6, `time ${e.t} is on the grid`);
    assert.ok(e.t >= previous);
    previous = e.t;
    assert.ok(pitches.has(e.frequency));
    assert.ok(e.gain > 0 && e.gain <= 1 && e.pan >= -1 && e.pan <= 1 && e.timbre >= 0 && e.timbre <= 1 && e.duration > 0);
  }
});

test('acceptance: the lab sliders change the music (crossings to beats, density to timbre)', () => {
  const drifting = kuramotoNotes({ params: { coupling: 0, count: 40, spread: 1 }, steps: 3600 });
  const locked = kuramotoNotes({ params: { coupling: 6, count: 40, spread: 1 }, steps: 3600 });
  assert.notDeepEqual(drifting, locked);
  const mean = (events, key) => events.reduce((sum, e) => sum + e[key], 0) / events.length;
  // Locked lights cross the mark together: fewer, brighter, louder beats.
  assert.ok(mean(locked.slice(-40), 'timbre') > mean(drifting, 'timbre') + 0.2, `${mean(locked.slice(-40), 'timbre')} vs ${mean(drifting, 'timbre')}`);
  assert.ok(mean(locked.slice(-40), 'gain') > mean(drifting, 'gain'));
  const ticks = (events) => new Set(events.map((e) => e.t)).size;
  assert.ok(ticks(locked.filter((e) => e.t > 20)) < ticks(drifting.filter((e) => e.t > 20)), 'a locked crowd beats as one pulse');
  // More lights, more beats.
  assert.ok(kuramotoNotes({ params: { coupling: 0, count: 6, spread: 1 } }).length < kuramotoNotes({ params: { coupling: 0, count: 60, spread: 1 } }).length);
});

test('acceptance: scale, tempo and volume each change what is heard', () => {
  const base = kuramotoNotes();
  const minor = kuramotoNotes({ sound: { ...DEFAULT_SOUND, scale: 'minor' } });
  assert.equal(minor.length, base.length, 'a new scale keeps the rhythm');
  assert.deepEqual(minor.map((e) => e.t), base.map((e) => e.t));
  assert.notDeepEqual(minor.map((e) => e.frequency), base.map((e) => e.frequency));

  const slow = kuramotoNotes({ sound: { ...DEFAULT_SOUND, tempo: 50 } });
  const fast = kuramotoNotes({ sound: { ...DEFAULT_SOUND, tempo: 220 } });
  assert.ok(new Set(slow.map((e) => e.t)).size < new Set(fast.map((e) => e.t)).size, 'a slower grid has fewer onsets');
  assert.ok(slow.every((e) => Math.abs(e.t / 0.3 - Math.round(e.t / 0.3)) < 1e-6));

  const quiet = renderClip(base, { volume: 0.15 });
  const loud = renderClip(base, { volume: 0.9 });
  assert.ok(rms(loud.left) > 2.5 * rms(quiet.left), `${rms(loud.left)} vs ${rms(quiet.left)}`);
  assert.equal(rms(renderClip(base, { volume: 0 }).left), 0, 'volume zero is silence');
  // And the rendered sound itself differs when the scale does.
  assert.notDeepEqual(renderClip(minor, { volume: 0.6 }).left.slice(0, 20000), renderClip(base, { volume: 0.6 }).left.slice(0, 20000));
});

test('instrument: timbre adds harmonics and the envelope starts and ends at silence', () => {
  const pure = harmonicAmplitudes(0);
  const bright = harmonicAmplitudes(1);
  assert.equal(pure[0], 1);
  assert.ok(pure.slice(1).every((a) => a === 0), 'timbre 0 is a pure sine');
  assert.ok(bright[0] < 0.5 && bright[1] > 0.15);
  for (const t of [0, 0.3, 0.7, 1, 5, NaN]) assert.ok(Math.abs(harmonicAmplitudes(t).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.equal(envelope(-0.1, 0.3), 0);
  assert.equal(envelope(0, 0.3), 0);
  assert.equal(envelope(0.3, 0.3), 0);
  assert.ok(Math.abs(envelope(0.01, 0.3) - 1) < 1e-9);
  assert.ok(envelope(0.29, 0.3) < 0.01);
});

test('acceptance: an exported clip is a valid WAV that plays back the same notes', () => {
  const events = kuramotoNotes({ steps: 1800 }); // 15 seconds
  const clip = renderClip(events, { duration: 15, volume: 0.6 });
  assert.equal(clip.sampleRate, CLIP_SAMPLE_RATE);
  assert.equal(clip.left.length, Math.ceil(15.25 * CLIP_SAMPLE_RATE));
  assert.ok(rms(clip.left) > 0.005 && rms(clip.right) > 0.005, 'the clip is not silent');
  assert.ok(clip.left.every((x) => x >= -1 && x <= 1), 'never clips');
  assert.deepEqual(renderClip(events, { duration: 15, volume: 0.6 }).left, clip.left, 'rendering is repeatable');

  const wav = encodeWav(clip);
  assert.equal(String.fromCharCode(...wav.subarray(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wav.subarray(8, 12)), 'WAVE');
  assert.equal(wav.length, 44 + clip.left.length * 4);
  assert.equal(new DataView(wav.buffer).getUint32(4, true), wav.length - 8);
  assert.deepEqual(clipToWav(events, { duration: 15, volume: 0.6 }), wav);

  // Replay: read the saved file back and compare with what was rendered.
  const replay = decodeWav(wav);
  assert.equal(replay.sampleRate, CLIP_SAMPLE_RATE);
  assert.ok(Math.abs(replay.seconds - 15.25) < 0.001);
  let worst = 0;
  for (let i = 0; i < clip.left.length; i++) worst = Math.max(worst, Math.abs(replay.left[i] - clip.left[i]), Math.abs(replay.right[i] - clip.right[i]));
  assert.ok(worst <= 1 / 32767, `largest difference ${worst}`);
  // The first note is where the first event says it is.
  const first = Math.round(events[0].t * CLIP_SAMPLE_RATE);
  assert.ok(rms(replay.left.slice(0, Math.max(1, first - 1)).length ? replay.left.slice(0, Math.max(1, first - 1)) : [0]) < 1e-6);
  assert.ok(rms(replay.left.slice(first, first + 2000)) + rms(replay.right.slice(first, first + 2000)) > 0.001);

  assert.equal(decodeWav(new Uint8Array(10)), null);
  assert.equal(decodeWav(Uint8Array.from(wav, (b, i) => (i < 4 ? 0 : b))), null);
  assert.equal(decodeWav('RIFF'), null);
});

test('clips: stop means silence, and position follows pan', () => {
  assert.equal(rms(renderClip([], { duration: 1 }).left), 0, 'no events, no sound');
  const note = { t: 0, frequency: 440, gain: 0.5, timbre: 0.2, duration: 0.3 };
  const leftOnly = renderClip([{ ...note, pan: -1 }]);
  const rightOnly = renderClip([{ ...note, pan: 1 }]);
  assert.ok(rms(leftOnly.left) > 0.01 && rms(leftOnly.right) < 1e-9);
  assert.ok(rms(rightOnly.right) > 0.01 && rms(rightOnly.left) < 1e-9);
  // After a note's duration there is nothing left of it.
  const after = renderClip([{ ...note, pan: 0 }], { duration: 1 }).left.slice(Math.ceil(0.31 * CLIP_SAMPLE_RATE));
  assert.equal(rms(after), 0);
  // Broken events are skipped, not rendered as noise.
  const broken = renderClip([{ t: 0, frequency: NaN, gain: 1, duration: 1 }, { t: 0, frequency: 440, gain: 0, duration: 1 }, { t: 0, frequency: -5, gain: 1, duration: 1 }]);
  assert.equal(rms(broken.left), 0);
});

test('note log: keeps a rolling window and cuts clips that start at zero', () => {
  const log = createNoteLog({ seconds: 30 });
  for (let t = 0; t <= 40; t += 0.5) log.add({ t, frequency: 220, gain: 0.2, pan: 0, timbre: 0, duration: 0.3 });
  log.trim(40);
  assert.ok(log.length <= 61);
  const { events, duration } = log.clip(40, 15);
  assert.equal(duration, 15);
  assert.equal(events[0].t, 0);
  assert.equal(events.at(-1).t, 15);
  assert.equal(events.length, 31);
  assert.deepEqual(log.clip(4, 15).duration, 4, 'a young run gives a shorter clip');
  log.clear();
  assert.deepEqual(log.clip(40, 15).events, []);
});

test('sequencer: an absurd saved time never hangs the page', () => {
  // Run in a child process with a time limit, so a loop that never ends fails instead of hanging the suite.
  const script = `
    import { createSequencer } from ${JSON.stringify(new URL('../site/js/core/music.js', import.meta.url).href)};
    for (const time of [1e15, 2e15, 2 ** 53, 1e300, Number.MAX_VALUE, Infinity, NaN]) {
      for (const tempo of [40, 120, 240]) {
        const seq = createSequencer({ tempo });
        seq.reset(time);
        seq.push([{ degree: 3 }]);
        seq.advance(time + 1 / 120);
        seq.reset(0);
        seq.push([{ degree: 3 }]);
        if (seq.advance(0).length !== 1) throw new Error('silent after a reset from ' + time);
      }
    }`;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], { timeout: 10000, encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr || 'timed out');
});
