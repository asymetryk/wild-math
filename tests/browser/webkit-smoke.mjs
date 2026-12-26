// A second opinion from Safari's engine: the main flows in Playwright's WebKit build with an
// iPhone profile (touch, phone viewport). This is WebKit on Linux, not Safari on a real iPhone,
// so it catches engine differences but not device ones (silent switch, toolbars, memory).
//
// Needs the `playwright` package matching the browser image; deploy/k3s/webkit.sh installs it
// inside the throwaway pod, so it is not a dependency of this repo.

import { webkit, devices } from 'playwright';

const BASE = (process.env.BASE ?? 'http://wild-math-preview.wild-math-preview.svc').replace(/\/$/, '');
const SHOTS = process.env.SHOTS ?? '';
let failures = 0;
let checks = 0;
function check(name, condition, detail = '') {
  checks++;
  if (condition) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.log(`not ok ${checks} - ${name}${detail ? `\n  # ${detail}` : ''}`); }
}

const browser = await webkit.launch();
const context = await browser.newContext({ ...devices['iPhone 15'] });
// The cipher labs' ladder of levels is covered by the start-here suite; here they open whole.
await context.addInitScript(() => { try { for (const id of ['crack-the-key', 'tiny-rsa']) localStorage.setItem(`wildmath:guide:${id}`, 'done'); } catch { /* no storage */ } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

/** The screenshot tool adds a stylesheet of its own, which the page's policy blocks: ignore that message only. */
async function shoot(file) {
  if (!SHOTS) return;
  const before = errors.length;
  await page.screenshot({ path: `${SHOTS}/${file}` });
  await page.waitForTimeout(50);
  errors.push(...errors.splice(before).filter((text) => !text.startsWith('Refused to apply a stylesheet')));
}

const state = () => page.evaluate(() => {
  const sim = window.wildMath.getSim();
  return {
    params: window.wildMath.getParams(), seed: window.wildMath.getSeed(), paused: window.wildMath.paused,
    time: sim.time, r: sim.order().r, theta: Array.from(sim.theta.subarray(0, sim.count)),
    readoutR: document.querySelector('.readouts dd.primary').textContent,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    saves: [...document.querySelectorAll('.saves .save-name')].map((e) => e.textContent),
    sound: document.querySelector('.btn.sound').getAttribute('aria-pressed'),
  };
});
// Wait for the lab, then unfold the optional cards so every control can be reached.
const ready = async () => {
  await page.waitForFunction(() => Boolean(window.wildMath?.getSim()));
  await page.evaluate(() => document.querySelectorAll('details.card.fold, details.more-controls').forEach((d) => { d.open = true; }));
};

await page.goto(`${BASE}/labs/kuramoto.html`);
await ready();
await page.waitForTimeout(1500);
let s = await state();
check('WebKit: lab loads and runs with an iPhone profile', !s.paused && s.time > 0.5, `time ${s.time}`);
check('WebKit: no sideways scrolling', s.overflow <= 0, `overflow ${s.overflow}`);
check('WebKit: coherence readout shows a number', /^[01]\.\d{3}$/.test(s.readoutR), s.readoutR);
const bright = await page.evaluate(() => {
  const c = document.querySelector('canvas.ring');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) n++;
  return n;
});
check('WebKit: the ring canvas has lights drawn on it', bright > 200, `${bright} bright pixels`);
await shoot(`webkit-iphone-lab.png`);

await page.getByRole('button', { name: 'Pause' }).tap();
s = await state();
check('WebKit touch: Pause', s.paused);
const t0 = s.time;
await page.getByRole('button', { name: 'Step', exact: true }).tap();
s = await state();
check('WebKit touch: Step advances 0.05 s', Math.abs(s.time - t0 - 0.05) < 1e-9);

await page.getByRole('button', { name: /Strong lock/ }).tap();
await page.waitForTimeout(9000);
s = await state();
check('WebKit touch: Strong lock preset raises coherence above 0.9', s.r > 0.9, `R=${s.r}`);
await page.getByRole('button', { name: /Drift/ }).tap();
await page.waitForTimeout(6000);
s = await state();
check('WebKit touch: Drift preset leaves coherence low', s.r < 0.6, `R=${s.r}`);

await page.locator('details.lesson > summary').tap();
await page.getByRole('button', { name: 'Align all' }).tap();
await page.waitForTimeout(150); // the readout is repainted on the next animation frame
s = await state();
check('WebKit lesson: Align all gives R = 1.000', s.readoutR === '1.000', s.readoutR);
await page.getByRole('button', { name: 'Space equally' }).tap();
await page.waitForTimeout(150);
s = await state();
check('WebKit lesson: Space equally gives R = 0.000', s.readoutR === '0.000', s.readoutR);

const audioBefore = await page.evaluate(() => typeof (window.AudioContext || window.webkitAudioContext));
await page.locator('.btn.sound').tap();
await page.waitForTimeout(500);
s = await state();
// Linux WebKit in a container may have no audio device; the button must then report it, not break.
console.log(`# WebKit audio: constructor ${audioBefore}, Sound button pressed=${s.sound}`);
check('WebKit: tapping Sound either starts audio or leaves the lab working', ['true', 'false'].includes(s.sound));
if (s.sound === 'true') await page.locator('.btn.sound').tap();

await page.locator('#save-name').fill('WebKit piece');
await page.getByRole('button', { name: 'Save', exact: true }).tap();
for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Step', exact: true }).tap();
const saved = await state();
await page.waitForTimeout(2600);
await page.reload();
await ready();
await page.waitForTimeout(400);
s = await state();
check('WebKit: reload restores settings, time and every phase', JSON.stringify(s.params) === JSON.stringify(saved.params)
  && s.time === saved.time && s.paused && JSON.stringify(s.theta) === JSON.stringify(saved.theta), `${s.time} vs ${saved.time}`);
check('WebKit: reload keeps the named save', s.saves.includes('WebKit piece'));

await page.goto(`${BASE}/index.html`);
await page.waitForSelector('#gallery li');
await page.waitForTimeout(600);
const gallery = await page.evaluate(() => ({
  cards: document.querySelectorAll('#gallery li').length,
  saved: [...document.querySelectorAll('#saved .save-name')].map((e) => e.textContent),
  overflow: document.documentElement.scrollWidth - window.innerWidth,
}));
check('WebKit: gallery shows 16 cards and the saved piece, no overflow', gallery.cards === 16 && gallery.saved.includes('WebKit piece') && gallery.overflow <= 0, JSON.stringify(gallery));
await shoot(`webkit-iphone-gallery.png`);

// Every live lab in WebKit: it loads, runs, paints, plays on a tap, pauses, and fits the screen.
const liveLabs = await page.evaluate(() => import('/js/core/registry.js').then((m) => m.LABS.filter((l) => l.status === 'live').map((l) => ({ id: l.id, href: l.href }))));
for (const lab of liveLabs) {
  const before = errors.length;
  await page.goto(`${BASE}/${lab.href}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();
  await page.waitForTimeout(2500);
  const seen = await page.evaluate(() => {
    const w = window.wildMath; const c = document.querySelector('.stage canvas');
    const copy = document.createElement('canvas'); copy.width = 96; copy.height = 96;
    const g = copy.getContext('2d'); let n = -1;
    try { g.drawImage(c, 0, 0, 96, 96); const d = g.getImageData(0, 0, 96, 96).data; n = 0;
      for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 30) n++; } catch (e) { n = -2; }
    const text = document.querySelector('.lab').innerText.match(/\b(NaN|Infinity|undefined)\b/);
    return { time: w.getSim().time, paused: w.paused, painted: n, bad: text ? text[0] : '', overflow: document.documentElement.scrollWidth - window.innerWidth,
      check: document.querySelector('.lesson-body .check')?.dataset.check ?? '' };
  });
  await page.locator('.transport .btn', { hasText: 'Pause' }).tap();
  const paused = await page.evaluate(() => window.wildMath.paused);
  const t1 = await page.evaluate(() => window.wildMath.getSim().time);
  await page.locator('.transport .btn', { hasText: 'Step' }).tap();
  const t2 = await page.evaluate(() => window.wildMath.getSim().time);
  check(`WebKit ${lab.id}: loads, runs, paints, pauses and steps by touch, fits the screen, example agrees`,
    seen.time > 0.5 && !seen.paused && seen.painted > 40 && !seen.bad && seen.overflow <= 0 && seen.check === 'ok' && paused && t2 > t1 && errors.length === before,
    JSON.stringify({ ...seen, paused, stepped: t2 > t1, errors: errors.slice(before, before + 3) }));
  await shoot(`webkit-${lab.id}.png`);
}

check('WebKit: no JavaScript errors', errors.length === 0, errors.slice(0, 4).join(' | '));
console.log(`\n# checks ${checks}\n# pass ${checks - failures}\n# fail ${failures}`);
await browser.close();
process.exit(failures ? 1 : 0);
