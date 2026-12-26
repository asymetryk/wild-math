// Shared plumbing for the browser checks. Importing this file starts headless Chromium and
// connects to it; each suite then drives the page with the helpers exported here.
//
// No dependencies: Chromium is driven directly over the DevTools protocol using Node's
// built-in WebSocket. Run the suites on k3s with deploy/k3s/e2e.sh; file names end in .mjs
// (not .test.js) so `node --test` does not pick them up as unit tests.
//
//   BASE=http://host/  CHROME=/path/to/chrome  node tests/browser/<suite>.mjs

import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = (process.env.BASE ?? 'http://wild-math-preview.wild-math-preview.svc').replace(/\/$/, '');
export const SHOTS = process.env.SHOTS ?? ''; // directory for screenshots, optional
const CHROME = process.env.CHROME ?? (() => {
  const root = '/ms-playwright';
  const dir = readdirSync(root).find((d) => /^chromium-\d+$/.test(d));
  return join(root, dir, 'chrome-linux', 'chrome');
})();

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
let checks = 0;
export function check(name, condition, detail = '') {
  checks++;
  if (condition) console.log(`ok ${checks} - ${name}`);
  else { failures++; console.log(`not ok ${checks} - ${name}${detail ? `\n  # ${detail}` : ''}`); }
}

// ---------- launch Chromium and connect
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--mute-audio',
  '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'wm-'))}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let text = '';
  chrome.stderr.on('data', (chunk) => {
    text += chunk;
    const m = text.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) resolve(m[1]);
  });
  chrome.on('exit', (code) => reject(new Error(`Chromium exited early (${code}): ${text.slice(-400)}`)));
  setTimeout(() => reject(new Error('Chromium did not start in 20 s')), 20000);
});

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
export const pageErrors = [];
let onLoad = null;
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const p = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) p.reject(new Error(`${p.method}: ${message.error.message}`));
    else p.resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    pageErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    pageErrors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
  } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    pageErrors.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`);
  } else if (message.method === 'Page.loadEventFired') {
    onLoad?.();
  }
};
let sessionId;
export function send(method, params = {}) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }));
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
// Count audio objects so we can prove nothing audio-related exists before a tap.
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__audio = { contexts: 0, notes: 0, oscs: [], state: () => window.__audio.ctx ? window.__audio.ctx.state : 'none',
      freqs: () => window.__audio.oscs.map((o) => Math.round(o.frequency.value * 100) / 100) };
    if (window.AudioContext) {
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor(...a) { super(...a); window.__audio.contexts++; window.__audio.ctx = this; }
        createOscillator() { window.__audio.notes++; const o = super.createOscillator(); window.__audio.oscs.push(o); return o; }
      };
    }`,
});

// ---------- helpers
export async function evaluate(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(`evaluate failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}\n${expression}`);
  return result.value;
}
export async function waitFor(expression, timeout = 10000) {
  const start = Date.now();
  for (;;) {
    const value = await evaluate(expression);
    if (value) return value;
    if (Date.now() - start > timeout) {
      const where = await evaluate('location.href').catch(() => '?');
      throw new Error(`timed out waiting for: ${expression}\n  at ${where}\n  page errors: ${pageErrors.join(' | ') || 'none'}`);
    }
    await sleep(100);
  }
}
export async function loaded(action) {
  const fired = new Promise((resolve) => { onLoad = resolve; });
  await action();
  await Promise.race([fired, sleep(15000)]);
  onLoad = null;
}
export const goto = (path) => loaded(() => send('Page.navigate', { url: `${BASE}/${path}` }));
export const reload = () => loaded(() => send('Page.reload'));
/** Wait for the lab, then unfold the optional cards so a suite can reach every control. */
// The two cipher labs open on a ladder of levels that holds most of the page back. The suites
// written for the whole page start with the ladder finished; newcomer() gives the first visit.
const LEVELS_DONE = `try { for (const id of ['crack-the-key', 'tiny-rsa']) localStorage.setItem('wildmath:guide:' + id, 'done'); } catch {}`;
let levelsDone = (await send('Page.addScriptToEvaluateOnNewDocument', { source: LEVELS_DONE })).identifier;
export async function newcomer(on = true) {
  if (on && levelsDone) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: levelsDone }); levelsDone = ''; }
  if (!on && !levelsDone) levelsDone = (await send('Page.addScriptToEvaluateOnNewDocument', { source: LEVELS_DONE })).identifier;
}

export const labReady = async ({ unfold = true } = {}) => {
  await waitFor('Boolean(window.wildMath && window.wildMath.getSim())');
  if (unfold) await evaluate("document.querySelectorAll('details.card.fold, details.more-controls').forEach((d) => { d.open = true; })");
};

/** Centre of the first element matching a selector (optionally containing text), scrolled into view. */
export async function locate(selector, text = '') {
  const point = await evaluate(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .find((e) => !${JSON.stringify(text)} || e.textContent.trim().includes(${JSON.stringify(text)}));
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
  })()`);
  if (!point) throw new Error(`no element for ${selector} ${text}`);
  return point;
}
export async function tap(selector, text = '') {
  const p = await locate(selector, text);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  return p;
}
export async function click(selector, text = '') {
  const p = await locate(selector, text);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  }
  await sleep(120);
}
const KEYS = {
  ' ': { code: 'Space', vk: 32, text: ' ' },
  '.': { code: 'Period', vk: 190, text: '.' },
  ArrowRight: { code: 'ArrowRight', vk: 39 },
  Enter: { code: 'Enter', vk: 13, text: '\r' },
  Tab: { code: 'Tab', vk: 9 },
};
export async function press(key) {
  const spec = KEYS[key] ?? { code: /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`, vk: key.toUpperCase().charCodeAt(0), text: key };
  const base = { key, code: spec.code, windowsVirtualKeyCode: spec.vk };
  await send('Input.dispatchKeyEvent', { type: spec.text ? 'keyDown' : 'rawKeyDown', ...base, text: spec.text });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(120);
}
export async function shot(name) {
  if (!SHOTS) return;
  await evaluate('window.scrollTo(0, 0)');
  await sleep(200);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
}
export async function device({ width, height, mobile }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 3 : 1, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  await send('Emulation.setUserAgentOverride', mobile
    ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
    : { userAgent: '' });
}


/** Type into the focused field as a person would. */
export const typeText = (text) => send('Input.insertText', { text });

/** Set a slider or choice by id and fire the event the lab listens for. */
export const setControl = (id, value) => evaluate(`(() => {
  const el = document.querySelector('#param-${id}');
  if (el.type === 'checkbox') { el.checked = ${JSON.stringify(value)}; el.dispatchEvent(new Event('change', { bubbles: true })); return; }
  el.value = ${JSON.stringify(String(value))};
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
})()`);

/** How many pixels of the lab's main canvas differ from its top-left pixel: zero means blank. */
export const paintedPixels = (selector = '.stage canvas') => evaluate(`(() => {
  const c = document.querySelector(${JSON.stringify(selector)});
  if (!c || !c.width) return -1;
  const copy = document.createElement('canvas');
  copy.width = Math.min(256, c.width); copy.height = Math.min(256, c.height);
  const g = copy.getContext('2d');
  g.drawImage(c, 0, 0, copy.width, copy.height);
  const d = g.getImageData(0, 0, copy.width, copy.height).data;
  let n = 0;
  for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 40) n++;
  return n;
})()`);

/** Start again with empty storage, as a browser that has never seen the site. */
export async function freshBrowser(path) {
  await goto(path);
  await evaluate('localStorage.clear()');
  await reload();
}

/** Downloads cannot be saved in the test pod, so record what the page tried to download instead. */
export const DOWNLOAD_SPY = `
  window.__downloads = [];
  window.__blobs = new Map(); // address → blob: the page's own policy blocks fetching them
  const realCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (blob) => {
    const record = { type: blob.type, size: blob.size, name: null, text: null, head: null };
    window.__downloads.push(record);
    if (/json|text/.test(blob.type)) blob.text().then((t) => { record.text = t; });
    else blob.arrayBuffer().then((b) => { record.head = Array.from(new Uint8Array(b.slice(0, 12))); });
    const url = realCreate(blob);
    window.__blobs.set(url, blob);
    return url;
  };
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) { const last = window.__downloads.at(-1); if (last) last.name = this.download; return; }
    return realClick.call(this);
  };`;

await send('Page.addScriptToEvaluateOnNewDocument', { source: DOWNLOAD_SPY });

export function section(title) {
  console.log(`# ${title}`);
}

/** Print the totals, close the browser and exit with a failing status if anything failed. */
export function finish() {
  check('no JavaScript errors or failed requests during the whole run', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
  console.log(`\n# checks ${checks}\n# pass ${checks - failures}\n# fail ${failures}`);
  ws.close();
  chrome.kill();
  process.exit(failures ? 1 : 0);
}
