// The instrument, written twice from one recipe: harmonicAmplitudes() and envelope() define
// the sound, renderClip() computes it sample by sample for export, and audio.js plays the
// same recipe live through the Web Audio API. No DOM here, so clips are tested in Node.

export const HARMONICS = 6;
export const CLIP_SAMPLE_RATE = 22050;
const ATTACK = 0.01; // seconds

/**
 * Loudness of each harmonic for a timbre in [0, 1]: 0 is a pure sine, 1 is bright and buzzy.
 * Index 0 is the fundamental. The values sum to 1.
 */
export function harmonicAmplitudes(timbre) {
  const t = Math.min(1, Math.max(0, Number.isFinite(timbre) ? timbre : 0));
  const amps = new Float64Array(HARMONICS);
  let sum = 0;
  for (let h = 0; h < HARMONICS; h++) {
    amps[h] = h === 0 ? 1 : t ** h / (h + 1);
    sum += amps[h];
  }
  for (let h = 0; h < HARMONICS; h++) amps[h] /= sum;
  return amps;
}

/** Loudness of a note `age` seconds after it starts: a quick rise, then a fade to silence by `duration`. */
export function envelope(age, duration) {
  if (age < 0 || age >= duration) return 0;
  if (age < ATTACK) return age / ATTACK;
  // Falls by 60 dB over the note, with a short linear tail so it ends at exactly zero.
  const fade = Math.exp(-6.9 * (age - ATTACK) / (duration - ATTACK));
  const tail = Math.min(1, (duration - age) / 0.02);
  return fade * tail;
}

/**
 * Render note events to stereo samples.
 * @param events  [{ t, frequency, gain, pan, timbre, duration }] with t in seconds from 0
 * @returns { left, right, sampleRate } Float32Arrays in [-1, 1]
 */
export function renderClip(events, { duration, volume = 0.6, sampleRate = CLIP_SAMPLE_RATE } = {}) {
  const last = events.reduce((m, e) => Math.max(m, e.t + e.duration), 0);
  const seconds = Math.min(40, Math.max(0.25, (duration ?? last) + 0.25));
  const length = Math.ceil(seconds * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const nyquist = sampleRate / 2;
  for (const event of events) {
    if (!(event.frequency > 0) || !(event.gain > 0)) continue;
    const amps = harmonicAmplitudes(event.timbre);
    const angle = ((Math.min(1, Math.max(-1, event.pan ?? 0)) + 1) * Math.PI) / 4; // equal-power pan
    const gl = Math.cos(angle) * event.gain;
    const gr = Math.sin(angle) * event.gain;
    const first = Math.max(0, Math.round(event.t * sampleRate));
    const count = Math.min(length - first, Math.ceil(event.duration * sampleRate));
    const w = (2 * Math.PI * event.frequency) / sampleRate;
    for (let i = 0; i < count; i++) {
      const env = envelope(i / sampleRate, event.duration);
      let sample = 0;
      for (let h = 0; h < HARMONICS; h++) {
        if (event.frequency * (h + 1) < nyquist) sample += amps[h] * Math.sin(w * (h + 1) * i);
      }
      left[first + i] += sample * env * gl;
      right[first + i] += sample * env * gr;
    }
  }
  // Volume, then a gentle limiter so a dense chord cannot clip.
  const v = Math.min(1, Math.max(0, volume)) * 1.6;
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * v);
    right[i] = Math.tanh(right[i] * v);
  }
  return { left, right, sampleRate };
}

/** Stereo samples as a 16-bit PCM WAV file (bytes). */
export function encodeWav({ left, right, sampleRate }) {
  const frames = left.length;
  const bytes = new Uint8Array(44 + frames * 4);
  const view = new DataView(bytes.buffer);
  const text = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + frames * 4, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // bytes per second
  view.setUint16(32, 4, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, frames * 4, true);
  const pcm = (x) => Math.round(Math.min(1, Math.max(-1, x)) * 32767);
  for (let i = 0; i < frames; i++) {
    view.setInt16(44 + i * 4, pcm(left[i]), true);
    view.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  return bytes;
}

/** Read a WAV file written by encodeWav back into samples. Returns null if it is not one. */
export function decodeWav(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') return null;
  if (view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 2 || view.getUint16(34, true) !== 16) return null;
  const sampleRate = view.getUint32(24, true);
  const frames = Math.floor(Math.min(view.getUint32(40, true), bytes.length - 44) / 4);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = view.getInt16(44 + i * 4, true) / 32767;
    right[i] = view.getInt16(46 + i * 4, true) / 32767;
  }
  return { left, right, sampleRate, seconds: frames / sampleRate };
}

/** Note events to a finished WAV file. */
export function clipToWav(events, options) {
  return encodeWav(renderClip(events, options));
}
