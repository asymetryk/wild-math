// Music from simulation data. A lab turns what just happened in its simulation into notes
// (scale degrees with loudness, position and brightness); the sequencer here lines those
// notes up on a tempo grid and gives each one a pitch from the chosen scale.
//
// Nothing here touches the DOM or the audio hardware, and nothing is random: the same seed
// and state always give the same note events. Tested in Node.

import { SCALE_IDS, DEFAULT_SOUND } from './session.js';

export const ROOT_FREQUENCY = 220; // A3

/** Semitone steps of each scale within one octave. */
export const SCALES = {
  pentatonic: { name: 'Pentatonic', steps: [0, 2, 4, 7, 9] },
  major: { name: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  whole: { name: 'Whole tone', steps: [0, 2, 4, 6, 8, 10] },
  chromatic: { name: 'Chromatic', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};
export const SCALE_LIST = SCALE_IDS.map((id) => ({ id, name: SCALES[id].name }));

const OCTAVES = 3;
const NOTE_NAMES = ['A', 'A♯', 'B', 'C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯'];

/** Highest degree a scale offers (three octaves above the root). */
export const maxDegree = (scaleId) => (SCALES[scaleId] ?? SCALES.pentatonic).steps.length * OCTAVES;

/** Semitones above the root for a scale degree. Degrees beyond the range are clamped. */
export function degreeToSemitones(scaleId, degree) {
  const { steps } = SCALES[scaleId] ?? SCALES.pentatonic;
  const d = Math.min(steps.length * OCTAVES, Math.max(0, Math.round(Number.isFinite(degree) ? degree : 0)));
  return 12 * Math.floor(d / steps.length) + steps[d % steps.length];
}

/** Pitch in hertz for a scale degree. Degree 0 is the root, A3 = 220 Hz. */
export function degreeToFrequency(scaleId, degree) {
  return ROOT_FREQUENCY * 2 ** (degreeToSemitones(scaleId, degree) / 12);
}

/** Note name such as "C♯5", for showing what is playing. */
export function noteName(scaleId, degree) {
  const semitones = degreeToSemitones(scaleId, degree);
  // A3 is 9 semitones above C3, so the octave number rolls over at C.
  return `${NOTE_NAMES[semitones % 12]}${3 + Math.floor((semitones + 9) / 12)}`;
}

/** Map a value in [0, 1] to a scale degree across `span` degrees: the usual way a lab picks a pitch. */
export function unitToDegree(value, span = 10) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return Math.min(span - 1, Math.floor(v * span));
}

/** A whole number's residue as a scale degree: n mod m, always in 0 … m − 1. */
export function residueToDegree(n, modulus) {
  const m = Math.max(1, Math.round(modulus));
  return ((Math.round(n) % m) + m) % m;
}

const clamp01 = (v, fallback) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/**
 * Lines notes up on a grid of sixteenth notes at the chosen tempo.
 * Notes pushed between two ticks sound together on the next tick, at most `maxPerTick` of
 * them (the loudest), so a burst of events becomes a chord rather than a smear.
 */
export function createSequencer({ tempo = DEFAULT_SOUND.tempo, scale = DEFAULT_SOUND.scale, maxPerTick = 4 } = {}) {
  let grid = 15 / tempo; // seconds per sixteenth note
  let scaleId = scale;
  let tick = 0; // index of the next tick; its time is tick · grid
  const pending = new Map(); // degree → note

  return {
    get grid() { return grid; },
    get scale() { return scaleId; },

    /** Forget queued notes and continue from this simulation time. */
    reset(time = 0) {
      pending.clear();
      tick = Math.ceil(Math.max(0, time) / grid - 1e-9);
    },

    setSettings({ tempo: nextTempo, scale: nextScale }, time = 0) {
      if (SCALES[nextScale]) scaleId = nextScale;
      if (Number.isFinite(nextTempo) && nextTempo > 0) {
        const next = 15 / Math.min(240, Math.max(40, nextTempo));
        if (next !== grid) {
          grid = next;
          tick = Math.ceil(Math.max(0, time) / grid - 1e-9);
        }
      }
    },

    /** Queue notes: { degree, gain?, pan?, timbre?, length? }. Same degree twice merges into one louder note. */
    push(notes) {
      if (!notes) return;
      for (const note of notes) {
        if (!note || !Number.isFinite(note.degree)) continue;
        const degree = Math.min(maxDegree(scaleId), Math.max(0, Math.round(note.degree)));
        const gain = clamp01(note.gain, 0.2);
        const held = pending.get(degree);
        if (held) {
          held.gain = Math.min(1, Math.hypot(held.gain, gain));
          held.timbre = Math.max(held.timbre, clamp01(note.timbre, 0.3));
        } else {
          pending.set(degree, {
            degree,
            gain,
            pan: Number.isFinite(note.pan) ? Math.min(1, Math.max(-1, note.pan)) : 0,
            timbre: clamp01(note.timbre, 0.3),
            length: Number.isFinite(note.length) ? Math.min(2, Math.max(0.08, note.length)) : 0.35,
          });
        }
      }
    },

    /** Everything due up to this simulation time, as note events ready to play or record. */
    advance(time) {
      const out = [];
      // A piece file can carry any time at all. Past 2^53 ticks, tick++ no longer changes the
      // number and the loop would never end, so such a run simply stays silent.
      if (!Number.isSafeInteger(Math.floor((time + 1e-9) / grid) + 1)) return out;
      while (tick * grid <= time + 1e-9) {
        if (pending.size) {
          const due = [...pending.values()].sort((a, b) => b.gain - a.gain || a.degree - b.degree).slice(0, maxPerTick);
          due.sort((a, b) => a.degree - b.degree);
          for (const note of due) {
            out.push({
              t: Number((tick * grid).toFixed(6)),
              degree: note.degree,
              frequency: degreeToFrequency(scaleId, note.degree),
              gain: Number(note.gain.toFixed(4)),
              pan: Number(note.pan.toFixed(3)),
              timbre: Number(note.timbre.toFixed(3)),
              duration: note.length,
            });
          }
          pending.clear();
        }
        tick++;
      }
      return out;
    },
  };
}

/**
 * Run a lab's music mapping over a simulation without any audio: the list of note events for
 * `steps` steps of `dt`. Used by tests and by anything that wants to preview a piece's music.
 */
export function collectNotes({ sim, music, params, steps, dt = 1 / 120, sound = DEFAULT_SOUND }) {
  const sequencer = createSequencer(sound);
  sequencer.reset(sim.time);
  const events = [];
  for (let i = 0; i < steps; i++) {
    const happened = sim.step(dt);
    sequencer.push(music.notes(happened, sim, params));
    for (const event of sequencer.advance(sim.time)) events.push(event);
  }
  return events;
}

/** A rolling record of recent note events, for exporting a clip. */
export function createNoteLog({ seconds = 30, maxEvents = 4000 } = {}) {
  let events = [];
  return {
    add(event) {
      events.push(event);
      if (events.length > maxEvents) events = events.slice(-maxEvents);
    },
    clear() { events = []; },
    get length() { return events.length; },
    /** Events from the last `window` seconds before `now`, with times shifted to start at 0. */
    clip(now, window = 15) {
      const start = Math.max(0, now - Math.min(window, seconds));
      const from = events.length ? Math.max(start, 0) : start;
      const picked = events.filter((e) => e.t >= from && e.t <= now).map((e) => ({ ...e, t: Number((e.t - from).toFixed(6)) }));
      return { events: picked, duration: Math.max(0, now - from) };
    },
    trim(now) {
      const cutoff = now - seconds;
      if (events.length && events[0].t < cutoff) events = events.filter((e) => e.t >= cutoff);
    },
  };
}
