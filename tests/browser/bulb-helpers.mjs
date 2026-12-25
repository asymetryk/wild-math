// Shared by the two Mandelbulb suites (the ordinary one and the one that asks Chromium for
// software WebGL): reading the lab's state out of the page.

export function bulbHelpers({ evaluate, waitFor }) {
  const stage = (expression) => evaluate(`(() => { const c = document.querySelector('.stage canvas'); return ${expression}; })()`);
  return {
    camera: () => evaluate('window.wildMath.getCamera()'),
    text: (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`),
    readouts: () => evaluate("[...document.querySelectorAll('.readouts dd')].map((e) => e.textContent)"),
    sim: (expression) => evaluate(`(() => { const sim = window.wildMath.getSim(); return ${expression}; })()`),
    renderer: () => stage('c.dataset.renderer'),
    quality: () => stage('c.dataset.quality'),
    busy: () => stage("c.dataset.busy === '1'"),
    /** Wait until the picture has stopped sharpening. */
    idle: async (timeout = 30000) => {
      // a changed setting is noticed on the next frame, so give it one before asking
      await new Promise((r) => setTimeout(r, 250));
      await waitFor("document.querySelector('.stage canvas')?.dataset.busy === '0'", timeout);
    },
    /** The picture shrunk to 48 by 48, as numbers, for comparing two pictures. */
    grab: () => stage(`(() => { const k = document.createElement('canvas'); k.width = k.height = 48; const g = k.getContext('2d'); g.drawImage(c, 0, 0, 48, 48); return Array.from(g.getImageData(0, 0, 48, 48).data); })()`),
  };
}

/** The share of the picture where one grab shows the solid and the other shows background, 0 to 1. */
export function outlineDifference(a, b) {
  const solid = (d, i) => Math.abs(d[i] - d[d.length - 4]) + Math.abs(d[i + 1] - d[d.length - 3]) + Math.abs(d[i + 2] - d[d.length - 2]) > 24;
  let differ = 0;
  // the top three rows hold the labels
  for (let i = 4 * 48 * 3; i < a.length; i += 4) if (solid(a, i) !== solid(b, i)) differ++;
  return differ / (a.length / 4);
}

/** Mean difference per colour channel between two grabbed pictures, 0 to 255. */
export function difference(a, b) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) continue;
    sum += Math.abs(a[i] - b[i]);
    n++;
  }
  return sum / n;
}
