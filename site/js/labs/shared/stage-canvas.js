// A square canvas that fills the lab stage, shared by the drawing labs (phyllotaxis,
// superformula, harmonograph). It keeps the backing store sharp up to a device pixel ratio
// of 2 and asks for a repaint whenever the stage changes size. Browser only.

export const INK = {
  text: 'rgba(232, 236, 248, 0.82)',
  faint: 'rgba(232, 236, 248, 0.45)',
  line: 'rgba(163, 174, 203, 0.3)',
  warn: '#ff9a8b',
};
export const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Put a canvas in the stage. Returns a record whose `size` (CSS pixels) and `dpr` are kept
 * up to date; `onResize` is called after each change, before the repaint.
 */
export function stageCanvas(stage, api, onResize) {
  const canvas = document.createElement('canvas');
  stage.append(canvas);
  const surface = { canvas, g: canvas.getContext('2d'), size: 0, dpr: 1 };
  function resize() {
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const size = Math.max(120, Math.floor(stage.clientWidth));
    if (size === surface.size && dpr === surface.dpr) return;
    surface.size = size;
    surface.dpr = dpr;
    canvas.width = canvas.height = Math.round(size * dpr);
    onResize?.(surface);
    api.requestDraw();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  return surface;
}

/** Start a frame: CSS-pixel coordinates and a filled background. */
export function beginFrame(surface, background) {
  const { g, size, dpr } = surface;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.fillStyle = background;
  g.fillRect(0, 0, size, size);
}

/** Caption text size for a stage of this width: never below 10.5 px. */
export const captionSize = (size) => Math.max(10.5, size * 0.031);

/** One line of caption text. `align` is left, right or center; `baseline` top or bottom. */
export function caption(g, text, x, y, size, { colour = INK.text, align = 'left', baseline = 'top', weight = 600 } = {}) {
  g.font = `${weight} ${size}px ${SANS}`;
  g.textAlign = align;
  g.textBaseline = baseline;
  g.fillStyle = colour;
  g.fillText(text, x, y);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

/** Position on a palette ramp for a value that wraps round: 0 and 1 get the same colour. */
export const fold = (u) => {
  const x = u - Math.floor(u);
  return 1 - Math.abs(2 * x - 1);
};
