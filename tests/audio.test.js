// The parts of the live audio engine that can be checked without a browser: the silent file
// used to keep iPhone audio out of "ambient" mode, the device test, and behaviour with no Web Audio.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio, isAppleTouch, silentWav } from '../site/js/core/audio.js';

test('silentWav: a valid 16-bit mono WAV file holding only zeros', () => {
  const bytes = silentWav(8000, 0.25);
  const view = new DataView(bytes.buffer);
  const word = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  assert.equal(word(0), 'RIFF');
  assert.equal(word(8), 'WAVE');
  assert.equal(word(12), 'fmt ');
  assert.equal(word(36), 'data');
  assert.equal(view.getUint32(4, true), bytes.length - 8);
  assert.equal(view.getUint16(20, true), 1, 'PCM');
  assert.equal(view.getUint16(22, true), 1, 'one channel');
  assert.equal(view.getUint32(24, true), 8000);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 2000 * 2);
  assert.equal(bytes.length, 44 + 4000);
  assert.ok(bytes.subarray(44).every((b) => b === 0), 'every sample is silence');
});

test('isAppleTouch: iPhone and iPad yes, including an iPad that calls itself a Mac; others no', () => {
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', maxTouchPoints: 5 }), true);
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', maxTouchPoints: 5 }), true);
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', maxTouchPoints: 5 }), true);
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', maxTouchPoints: 0 }), false);
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', maxTouchPoints: 5 }), false);
  assert.equal(isAppleTouch({}), false);
  assert.equal(isAppleTouch(null), false);
});

test('without Web Audio nothing starts and nothing throws', async () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined', 'this test expects Node, which has no AudioContext');
  const audio = createAudio();
  assert.equal(audio.supported, false);
  assert.equal(audio.unlock(), false);
  audio.wake();
  assert.equal(await audio.start(), false);
  audio.play({ frequency: 440 });
  await audio.stop();
  assert.deepEqual(audio.status, { state: null, unlocked: false, on: false, route: 'none', keepAlive: false });
});

test('with a context: the first tap unlocks and sleeps, Sound claims playback, Stop gives it back', async () => {
  const log = [];
  class FakeContext {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; }
    createDynamicsCompressor() { return { threshold: {}, ratio: {}, connect: (x) => x }; }
    createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect: (x) => x }; }
    createBuffer() { return {}; }
    createBufferSource() { return { connect() {}, start: () => log.push('silent sample') }; }
    resume() { log.push('resume'); this.state = 'running'; return Promise.resolve(); }
    suspend() { log.push('suspend'); this.state = 'suspended'; return Promise.resolve(); }
  }
  const session = { type: 'auto' };
  globalThis.AudioContext = FakeContext;
  const hadNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'iPhone', audioSession: session }, configurable: true });
  try {
    const audio = createAudio();
    assert.equal(audio.unlock(), true);
    assert.equal(audio.status.unlocked, true);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(log, ['silent sample', 'resume', 'suspend'], 'started inside the tap, then put back to sleep');
    assert.equal(audio.on, false, 'unlocking is not the same as switching sound on');
    assert.equal(session.type, 'auto', 'other apps keep playing until the person asks for sound');
    assert.equal(audio.unlock(), true);
    assert.equal(log.length, 3, 'a second tap does nothing more');

    assert.equal(await audio.start(), true);
    assert.equal(session.type, 'playback', 'the silent switch no longer mutes the page');
    assert.deepEqual(audio.status, { state: 'running', unlocked: true, on: true, route: 'session', keepAlive: false });

    await audio.stop();

    // one tap that both unlocks and presses Sound: the unlock must not put the context back to sleep
    const both = createAudio();
    log.length = 0;
    both.unlock();
    const starting = both.start();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(await starting, true);
    assert.equal(both.status.state, 'running', 'still awake after the unlock has settled');
    assert.ok(!log.includes('suspend'), log.join(', '));
    await both.stop();
    assert.equal(await audio.start(), true);

    // the phone interrupts the context; the next tap wakes it
    log.length = 0;
    audio.wake();
    assert.deepEqual(log, [], 'a running context is left alone');
    await audio.stop();
    assert.equal(session.type, 'auto');
    assert.equal(audio.status.route, 'none');
    audio.wake();
    assert.deepEqual(log, ['suspend'], 'with sound off a sleeping context is not woken');
  } finally {
    delete globalThis.AudioContext;
    if (hadNavigator) Object.defineProperty(globalThis, 'navigator', hadNavigator); else delete globalThis.navigator;
  }
});
