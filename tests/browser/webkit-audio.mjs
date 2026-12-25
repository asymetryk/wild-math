// Sound in Safari's engine with an iPhone profile: nothing touches audio before a tap, the
// first tap anywhere starts the audio context, the Sound button then plays, and while sound is
// on the page asks the system to treat it as playback so the ring/silent switch does not mute
// it. Both ways of asking are exercised: navigator.audioSession (current iOS) and the looping
// silent <audio> element (older iOS).
//
// This is WebKit on Linux, not an iPhone. It proves the page takes the steps iOS needs; only a
// real phone with its switch set to silent can prove that sound then comes out of the speaker.

import { webkit, devices } from 'playwright';

const BASE = (process.env.BASE ?? 'http://wild-math-preview.wild-math-preview.svc').replace(/\/$/, '');
let failures = 0;
let checks = 0;
function check(name, condition, detail = '') {
  checks++;
  if (condition) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.log(`not ok ${checks} - ${name}${detail ? `\n  # ${detail}` : ''}`); }
}

const browser = await webkit.launch();
const errors = [];

async function open(lab, { fakeSession = false } = {}) {
  const context = await browser.newContext({ ...devices['iPhone 15'] });
  if (fakeSession) await context.addInitScript(() => { if (!('audioSession' in navigator)) Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true }); });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE}/labs/${lab}.html`);
  await page.waitForFunction(() => Boolean(window.wildMath?.getSim()));
  await page.waitForTimeout(400);
  return { context, page };
}
const status = (page) => page.evaluate(() => ({
  ...window.wildMath.music.status,
  voices: window.wildMath.music.voices,
  logged: window.wildMath.music.logged,
  pressed: document.querySelector('.btn.sound').getAttribute('aria-pressed'),
  label: document.querySelector('.btn.sound').textContent,
  session: 'audioSession' in navigator ? navigator.audioSession.type : null,
  elements: [...document.querySelectorAll('audio')].length,
}));
/** Watch for sounding notes for a while: the largest number of voices seen at once. */
const loudest = async (page, ms) => {
  let most = 0;
  for (let waited = 0; waited < ms; waited += 100) {
    most = Math.max(most, await page.evaluate(() => window.wildMath.music.voices));
    await page.waitForTimeout(100);
  }
  return most;
};

// ---------- the route a phone without navigator.audioSession takes
{
  const { context, page } = await open('kuramoto');
  const native = await page.evaluate(() => ({ ctor: typeof (window.AudioContext || window.webkitAudioContext), session: 'audioSession' in navigator }));
  console.log(`# this WebKit: AudioContext ${native.ctor}, navigator.audioSession ${native.session ? 'present' : 'absent'}`);
  let s = await status(page);
  check('before any tap no audio context exists', s.state === null && !s.unlocked && !s.on, JSON.stringify(s));

  await page.locator('.stage canvas').first().tap();
  await page.waitForTimeout(400);
  s = await status(page);
  check('the first tap anywhere on the page starts the audio context', s.unlocked && s.state !== null, JSON.stringify(s));
  check('that tap does not switch sound on or make a note', !s.on && s.pressed === 'false' && s.voices === 0 && s.route === 'none', JSON.stringify(s));
  check('the unlocked context is put back to sleep until sound is wanted', s.state === 'suspended', JSON.stringify(s));

  await page.getByRole('button', { name: /Strong lock/ }).tap();
  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(500);
  s = await status(page);
  check('tapping Sound starts the audio: context running, button says so', s.on && s.state === 'running' && s.pressed === 'true' && /on/i.test(s.label), JSON.stringify(s));
  if (!native.session) {
    check('with no audioSession the page loops a silent audio element to leave ambient mode', s.route === 'element' && s.keepAlive, JSON.stringify(s));
  } else {
    check('with audioSession present the page declares playback', s.route === 'session' && s.session === 'playback', JSON.stringify(s));
  }
  const most = await loudest(page, 6000);
  s = await status(page);
  check('notes sound while the simulation runs', most > 0 && s.logged > 0, `${most} voices at once, ${s.logged} notes logged`);

  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(400);
  s = await status(page);
  check('tapping Sound again stops every voice and hands the audio session back', !s.on && s.voices === 0 && s.route === 'none' && !s.keepAlive && s.pressed === 'false', JSON.stringify(s));

  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(400);
  s = await status(page);
  check('sound can be switched on a second time', s.on && s.state === 'running', JSON.stringify(s));
  await page.reload();
  await page.waitForFunction(() => Boolean(window.wildMath?.getSim()));
  s = await status(page);
  check('after a reload sound is off again and no context exists until a tap', !s.on && s.state === null && s.pressed === 'false', JSON.stringify(s));
  await context.close();
}

// ---------- the very first tap on the page is the Sound button itself
{
  const { context, page } = await open('clifford');
  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(800);
  const s = await status(page);
  check('when the first tap is Sound itself, the audio stays awake', s.on && s.state === 'running' && s.pressed === 'true', JSON.stringify(s));
  const most = await loudest(page, 4000);
  check('and notes sound', most > 0, `${most} voices at once`);
  await context.close();
}

// ---------- the route current iOS takes: navigator.audioSession
{
  const { context, page } = await open('lorenz', { fakeSession: true });
  let s = await status(page);
  check('audioSession: left on "auto" before sound is asked for', s.session === 'auto' && s.state === null, JSON.stringify(s));
  await page.locator('.stage canvas').first().tap();
  await page.waitForTimeout(300);
  s = await status(page);
  check('audioSession: the unlocking tap does not claim playback, so other apps keep playing', s.unlocked && s.session === 'auto', JSON.stringify(s));
  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(500);
  s = await status(page);
  check('audioSession: Sound sets the type to "playback", which the silent switch does not mute', s.on && s.session === 'playback' && s.route === 'session', JSON.stringify(s));
  check('audioSession: no extra audio element is needed', !s.keepAlive, JSON.stringify(s));
  await page.locator('.btn.sound').tap();
  await page.waitForTimeout(400);
  s = await status(page);
  check('audioSession: switching sound off returns the type to "auto"', !s.on && s.session === 'auto' && s.route === 'none', JSON.stringify(s));
  await context.close();
}

check('WebKit audio: no JavaScript errors', errors.length === 0, errors.slice(0, 4).join(' | '));
console.log(`\n# checks ${checks}\n# pass ${checks - failures}\n# fail ${failures}`);
await browser.close();
process.exit(failures ? 1 : 0);
