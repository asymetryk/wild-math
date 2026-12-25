// Colour palettes shared by every lab. A palette is a background, an accent and a ramp of
// stops; colourAt() blends along the ramp. No DOM, so labs and tests can both use it.

export const PALETTES = [
  { id: 'aurora', name: 'Aurora', bg: '#0b1020', accent: '#ffc857', stops: ['#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#fb7185'] },
  { id: 'ember', name: 'Ember', bg: '#140b0b', accent: '#fde68a', stops: ['#7f1d1d', '#dc2626', '#f97316', '#fbbf24', '#fef3c7'] },
  { id: 'ocean', name: 'Ocean', bg: '#061722', accent: '#f0abfc', stops: ['#0c4a6e', '#0284c7', '#22d3ee', '#a7f3d0', '#f0fdfa'] },
  { id: 'forest', name: 'Forest', bg: '#0b140d', accent: '#fca5a5', stops: ['#14532d', '#16a34a', '#84cc16', '#fde047', '#fefce8'] },
  { id: 'mono', name: 'Ink', bg: '#0d0d10', accent: '#f472b6', stops: ['#3f3f46', '#71717a', '#a1a1aa', '#e4e4e7', '#ffffff'] },
  { id: 'candy', name: 'Candy', bg: '#150b1e', accent: '#bef264', stops: ['#7c3aed', '#db2777', '#fb7185', '#fdba74', '#fef08a'] },
];

export const DEFAULT_PALETTE = PALETTES[0].id;

export const paletteById = (id) => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Red, green and blue (0–255) at position t (0–1) along a palette's ramp. */
export function rgbAt(palette, t) {
  const stops = palette.rgb ?? (palette.rgb = palette.stops.map(hexToRgb));
  const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/** A CSS colour at position t along the ramp, with optional opacity. */
export function colourAt(palette, t, alpha = 1) {
  const [r, g, b] = rgbAt(palette, t);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A 256-entry lookup table of packed little-endian RGBA values, for filling ImageData quickly. */
export function lookupTable(palette, size = 256) {
  const table = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    const [r, g, b] = rgbAt(palette, i / (size - 1));
    table[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  return table;
}
