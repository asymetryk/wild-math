// Live sound with the Web Audio API, playing the same instrument that synth.js renders.
// Browsers (Safari on iPhone above all) only allow sound that starts from a tap, so nothing
// here touches audio until unlock() or start() is called from a tap, click or key handler.
//
// iPhone and iPad have two more traps. A page's Web Audio counts as "ambient" sound, which the
// ring/silent switch mutes; while sound is on we therefore tell the system this is playback,
// through navigator.audioSession where it exists and otherwise by looping a silent <audio>
// element, which has the same effect on older versions. And the system can interrupt a running
// context (a call, another app, a locked screen); wake() brings it back on the next tap.

import { harmonicAmplitudes, HARMONICS } from './synth.js';

const MAX_VOICES = 24;
const TIMBRE_BUCKETS = 8;

/** A quarter of a second of silence as a WAV file, for the keep-alive element. */
export function silentWav(sampleRate = 8000, seconds = 0.25) {
  const samples = Math.round(sampleRate * seconds);
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const text = (at, word) => { for (let i = 0; i < word.length; i++) bytes[at + i] = word.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples * 2, true);
  return bytes;
}

/** True on iPhone, iPod and iPad (which calls itself a Mac but has a touch screen). */
export function isAppleTouch(nav = globalThis.navigator) {
  if (!nav) return false;
  return /iPhone|iPad|iPod/.test(nav.userAgent ?? '') || (/Macintosh/.test(nav.userAgent ?? '') && (nav.maxTouchPoints ?? 0) > 1);
}

export function createAudio() {
  let context = null;
  let unlocked = false; // a gesture has started the context at least once
  let wanted = false; // the person has asked for sound; set before the context has finished waking
  let route = 'none'; // how the silent switch is being overridden: 'session', 'element' or 'none'
  let keepAlive = null; // the silent <audio> element, on devices that need it
  let master = null;
  let on = false;
  let volume = 0.6;
  let muted = false;
  const voices = new Set(); // every note that is still sounding
  const waves = new Map(); // timbre bucket → PeriodicWave

  const level = () => (muted ? 0 : volume);

  function waveFor(timbre) {
    const bucket = Math.round(Math.min(1, Math.max(0, timbre)) * (TIMBRE_BUCKETS - 1));
    if (!waves.has(bucket)) {
      const amps = harmonicAmplitudes(bucket / (TIMBRE_BUCKETS - 1));
      const real = new Float32Array(HARMONICS + 1);
      const imag = new Float32Array(HARMONICS + 1);
      for (let h = 0; h < HARMONICS; h++) imag[h + 1] = amps[h];
      waves.set(bucket, context.createPeriodicWave(real, imag));
    }
    return waves.get(bucket);
  }

  function silence() {
    for (const voice of voices) {
      try {
        voice.envelope.gain.cancelScheduledValues(0);
        voice.envelope.gain.value = 0;
        voice.osc.stop();
      } catch { /* already ended */ }
      voice.tail.disconnect();
    }
    voices.clear();
  }

  function ensureContext() {
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return false;
    if (!context) {
      context = new Ctor();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -18;
      limiter.ratio.value = 8;
      master = context.createGain();
      master.gain.value = level();
      master.connect(limiter).connect(context.destination);
    }
    return true;
  }

  /** Tell the system this page is playing music, so the ring/silent switch does not mute it. */
  function claimPlayback() {
    const nav = globalThis.navigator;
    try {
      if (nav && 'audioSession' in nav && nav.audioSession) {
        nav.audioSession.type = 'playback';
        route = 'session';
        return;
      }
    } catch { /* fall through to the element */ }
    if (!isAppleTouch(nav) || typeof document === 'undefined') return;
    try {
      if (!keepAlive) {
        keepAlive = document.createElement('audio');
        keepAlive.loop = true;
        keepAlive.preload = 'auto';
        keepAlive.setAttribute('playsinline', '');
        keepAlive.setAttribute('x-webkit-airplay', 'deny');
        keepAlive.disableRemotePlayback = true;
        keepAlive.src = URL.createObjectURL(new Blob([silentWav()], { type: 'audio/wav' }));
      }
      const playing = keepAlive.play();
      if (playing?.catch) playing.catch(() => {});
      route = 'element';
    } catch { /* sound still works with the switch off */ }
  }

  function releasePlayback() {
    try {
      if (route === 'session') globalThis.navigator.audioSession.type = 'auto';
      if (keepAlive) keepAlive.pause();
    } catch { /* nothing to release */ }
    route = 'none';
  }

  return {
    get on() { return on; },
    /** For the tests and the curious: what the audio engine is doing. */
    get status() {
      return { state: context ? context.state : null, unlocked, on, route, keepAlive: keepAlive ? !keepAlive.paused : false };
    },

    /**
     * Call from the first tap or key press on the page, whatever it was aimed at. iPhone Safari
     * only lets a context start inside a gesture, so this starts it once, plays one silent
     * sample, and puts it back to sleep until the person asks for sound.
     */
    unlock() {
      if (unlocked) return true;
      try {
        if (!ensureContext()) return false;
        const source = context.createBufferSource();
        source.buffer = context.createBuffer(1, 1, 22050);
        source.connect(context.destination);
        source.start(0);
        unlocked = true;
        const resumed = context.state === 'running' ? null : context.resume();
        // If the same tap also pressed Sound, start() has claimed the context by now: leave it awake.
        const rest = () => { if (!wanted && context.state === 'running') context.suspend().catch(() => {}); };
        if (resumed?.then) resumed.then(rest, () => {}); else rest();
      } catch {
        return false;
      }
      return true;
    },

    /** Call from any later tap: if the system put the context to sleep while sound is on, wake it. */
    wake() {
      if (!on || !context || context.state === 'running') return;
      try {
        claimPlayback();
        context.resume().catch(() => {});
      } catch { /* the next tap tries again */ }
    },
    get supported() {
      return Boolean(globalThis.AudioContext || globalThis.webkitAudioContext);
    },
    /** How many notes are sounding right now. */
    get voices() { return voices.size; },
    get volume() { return volume; },
    get muted() { return muted; },

    /** Call from a user gesture. Resolves true when sound is running. */
    async start() {
      try {
        // Everything up to the first await runs inside the tap, which is what iPhone Safari needs.
        if (!ensureContext()) return false;
        wanted = true;
        claimPlayback();
        unlocked = true;
        if (context.state !== 'running') await context.resume();
        on = context.state === 'running';
        if (on) master.gain.value = level();
        else { wanted = false; releasePlayback(); }
      } catch {
        on = false;
        wanted = false;
        releasePlayback();
      }
      return on;
    },

    /** Stop: every sounding note is cut at once, then the audio engine is put to sleep. */
    async stop() {
      on = false;
      wanted = false;
      silence();
      releasePlayback();
      try {
        if (master) master.gain.value = 0;
        await context?.suspend();
      } catch { /* already stopped */ }
    },

    setVolume(value) {
      volume = Math.min(1, Math.max(0, Number(value) || 0));
      if (master && on) master.gain.setTargetAtTime(level(), context.currentTime, 0.02);
    },

    /** Mute keeps the music running silently, so unmuting drops straight back in. */
    setMuted(value) {
      muted = Boolean(value);
      if (master && on) master.gain.setTargetAtTime(level(), context.currentTime, 0.02);
    },

    /**
     * Play one note event from the sequencer.
     * @param {{frequency: number, gain?: number, pan?: number, timbre?: number, duration?: number}} note
     */
    play({ frequency, gain = 0.15, pan = 0, timbre = 0.3, duration = 0.35 }) {
      if (!on || !context || voices.size >= MAX_VOICES || !(frequency > 0)) return;
      const t0 = context.currentTime;
      const osc = context.createOscillator();
      const envelope = context.createGain();
      osc.setPeriodicWave(waveFor(timbre));
      osc.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.0001, t0);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      let tail = envelope;
      if (context.createStereoPanner) {
        const panner = context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        envelope.connect(panner);
        tail = panner;
      }
      osc.connect(envelope);
      tail.connect(master);
      const voice = { osc, envelope, tail };
      voices.add(voice);
      osc.onended = () => {
        if (voices.delete(voice)) tail.disconnect();
      };
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    },
  };
}
