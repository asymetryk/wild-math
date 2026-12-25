// Helpers shared by the Mandelbrot and Julia browser checks: touch gestures on the stage,
// waiting for the progressive picture to finish, and a fingerprint of what was drawn.

import { evaluate, send, sleep, waitFor } from './harness.mjs';

export const cam = () => evaluate('window.wildMath.getCamera()');
export const camText = () => evaluate('JSON.stringify(window.wildMath.getCamera())');
export const orbit = () => evaluate(`(() => { const s = window.wildMath.getSim(); return {
  sel: s.selection, c: s.c, n: s.n, last: s.last, escapedAt: s.escapedAt, limit: s.limit, radius: s.radius, time: s.time,
  first: [0, 1, 2, 3].filter((k) => k <= s.last).map((k) => s.point(k)), paused: window.wildMath.paused, params: window.wildMath.getParams(), palette: window.wildMath.getPalette().id,
}; })()`);
export const readout = () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)");
export const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);

/** The stage canvas's box in viewport coordinates, with the page scrolled to the top. */
export async function stageBox() {
  await evaluate('window.scrollTo(0, 0)');
  await sleep(80);
  return evaluate("(() => { const b = document.querySelector('.stage canvas').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()");
}

/** Wait until the picture has finished sharpening and has been painted. */
export async function idle(timeout = 60000) {
  await sleep(120);
  await waitFor("document.querySelector('.stage canvas').dataset.busy === '0'", timeout);
  await sleep(200);
}

/** A fingerprint of every pixel of a canvas. */
export const fingerprint = (selector = '.stage canvas') => evaluate(`(() => {
  const c = document.querySelector(${JSON.stringify(selector)});
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i++) { h ^= d[i]; h = Math.imul(h, 16777619); }
  return (h >>> 0) + ':' + c.width + 'x' + c.height;
})()`);

/** Share of a canvas's pixels that are the near-black inside colour, and how many distinct colours a sample holds. */
export const census = (selector = '.stage canvas') => evaluate(`(() => {
  const c = document.querySelector(${JSON.stringify(selector)});
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let dark = 0; const seen = new Set();
  for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] < 40) dark++; if (i % 64 === 0) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); }
  return { dark: dark / (d.length / 4), colours: seen.size };
})()`);

const touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

export async function tapAt(x, y) {
  await touch('touchStart', [[x, y]]);
  await sleep(40);
  await touch('touchEnd', []);
  await sleep(150);
}

export async function dragTouch(x1, y1, x2, y2, steps = 8) {
  await touch('touchStart', [[x1, y1]]);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', [[x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps]]);
    await sleep(16);
  }
  await touch('touchEnd', []);
  await sleep(150);
}

/** Two fingers moving apart (or together) about a centre, along a horizontal line. */
export async function pinch(cx, cy, fromGap, toGap, steps = 8) {
  await touch('touchStart', [[cx - fromGap / 2, cy]]);
  await touch('touchStart', [[cx - fromGap / 2, cy], [cx + fromGap / 2, cy]]);
  for (let i = 1; i <= steps; i++) {
    const gap = fromGap + ((toGap - fromGap) * i) / steps;
    await touch('touchMove', [[cx - gap / 2, cy], [cx + gap / 2, cy]]);
    await sleep(16);
  }
  await touch('touchEnd', []);
  await sleep(150);
}

/** Press a button by its text with the keyboard: focus it, then Enter. */
export async function pressButton(label) {
  const found = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.lab button')].find((e) => e.textContent.trim() === ${JSON.stringify(label)});
    if (!b) return false;
    b.focus();
    return document.activeElement === b;
  })()`);
  if (!found) throw new Error(`no button called ${label}`);
  const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, text: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
  await sleep(120);
}

/** The longest gap between animation frames over a stretch of time, in milliseconds. */
export const longestFrame = (ms) => evaluate(`new Promise((resolve) => {
  let last = performance.now(); let worst = 0; const end = last + ${ms};
  const tick = (now) => { worst = Math.max(worst, now - last); last = now; if (now < end) requestAnimationFrame(tick); else resolve(Math.round(worst)); };
  requestAnimationFrame(tick);
})`);
