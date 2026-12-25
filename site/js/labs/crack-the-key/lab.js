// Crack the key: the definition the lab frame mounts, the board of keys, the hand guesses,
// the step-by-step view of one key and the scale-up meter.
//
// Every possible key is one square. A machine tries them in order; a person may try any
// square by tapping it, or with the arrow keys and Enter once the picture has focus.

import { h } from '../../core/dom.js';
import { rgbAt, lookupTable, PALETTES } from '../../core/palettes.js';
import { residueToDegree } from '../../core/music.js';
import { stageCanvas, beginFrame, INK } from '../shared/stage-canvas.js';
import {
  describeDuration, symmetricLog10Seconds, bitsForDuration, universeMultiple, rsaLog10Seconds, smallSearch,
  group, superscript, LANDMARKS, LOG10_YEAR, RSA_RECORD,
} from '../shared/key-scale.js';
import { drawScaleMeter, meterHeight } from '../shared/scale-meter.js';
import { createCracker, saesDecryptRounds, saesRoundKeys, RATES, MAX_HAND, TICKS_PER_SECOND } from './model.js';
import { crackTheKeyExplore } from '../../explore/crack-the-key.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const TEAL = '#5eead4';
const LOCKS = { caesar: 'Caesar shift', saes: 'Simplified AES', pad: 'One-time pad' };
export const WARNING = 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.';

const power = (n) => `10${superscript(n)}`;
const plural = (n, word) => `${group(n)} ${word}${n === 1 ? '' : 's'}`;
const hex4 = (value) => value.toString(16).toUpperCase().padStart(4, '0');
const fromRight = (bits) => bits.replace(/\B(?=(.{4})+$)/g, ' ');

/** How many keys the toy search covers for these settings. */
export const keyCount = (p) => (p.cipher === 'saes' ? 2 ** p.bits : p.cipher === 'pad' ? 1024 : 26);

/** A duration in seconds, in words. */
const seconds = (value) => describeDuration(Math.log10(value));

/** What the meter says for the real-size lock: the average search, in words. */
export const realTime = (p, options) => describeDuration(symmetricLog10Seconds(p.real, p.power), options);

/** The name people see for key number i: its secret bits, or the shift. */
export function keyName(puzzle, index) {
  if (puzzle.cipher === 'caesar') return `shift ${index}`;
  if (puzzle.cipher === 'pad') return `key ${puzzle.keyText(index)}`;
  return `key ${fromRight(puzzle.secretText(index))}`;
}

/** One attempt in a sentence: "Key 0110 gives “·q…”: wrong." */
export function attemptText(sim, index) {
  const z = sim.puzzle;
  const name = keyName(z, index);
  const start = `${name[0].toUpperCase()}${name.slice(1)} gives “${z.read(index)}”`;
  if (z.cipher === 'pad') return `${start}: readable, like every other answer.`;
  return z.fits(index) ? `${start}: it fits.` : `${start}: wrong.`;
}

/** The line under the picture: where the search stands. Different for a hand win and a machine win. */
export function bannerText(sim) {
  const z = sim.puzzle;
  const count = `${group(sim.tried)} of ${group(z.size)}`;
  if (sim.status === 'solved') {
    const found = `${keyName(z, sim.key)}. The message is “${z.read(sim.key)}”.`;
    const honest = sim.falseMatch ? ' This key fits everything the eavesdropper knows, but it is not the key that was used: a false match.' : '';
    if (sim.solvedBy === 'you') return `You found the key with ${count} keys tried: ${found} That was luck: a wrong key gives no hint of how close it is.${honest}`;
    return `The machine found the key after trying ${count}: ${found}${honest}`;
  }
  if (sim.status === 'exhausted') {
    return `All ${group(z.size)} keys tried. Every one gives two readable symbols, and every possible pair turns up exactly once, so the search has learned nothing.`;
  }
  if (sim.tried === 0) return sim.cracker ? 'Nothing tried yet. Press Play to start the machine, or pick a square and try it yourself.' : 'Nothing tried yet. The machine is switched off: pick a square and press “Try this key”.';
  return `${count} keys tried. ${sim.cracker ? 'The machine takes them in order.' : 'The machine is switched off: it is your move.'}`;
}

function stepLabel(sim) {
  if (sim.status !== 'searching') return bannerText(sim);
  if (!sim.cracker) return 'The machine is switched off, so no key was tried. Pick a square and press “Try this key”.';
  if (sim.lastIndex < 0) return 'No key tried yet.';
  const count = `${group(sim.tried)} of ${group(sim.puzzle.size)} tried.`;
  if (sim.rate > TICKS_PER_SECOND) return `Tried ${sim.rate / TICKS_PER_SECOND} keys in one step. The last: ${attemptText(sim, sim.lastIndex)} ${count}`;
  return `Tried: ${attemptText(sim, sim.lastIndex)} ${count}`;
}

// Something the view sets so that the “Try this key” button in the Controls card can reach it.
const ui = { tryNow: null };

function createView({ stage, aux, api }) {
  const surface = stageCanvas(stage, api);
  const { canvas, g } = surface;
  canvas.className = 'ck-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'The board of keys. Arrow keys move the selection. Enter or Space tries the selected key.');

  let palette = api.getPalette?.() ?? PALETTES[0];
  let colours = null; // lookups for the current palette
  const cache = new WeakMap(); // puzzle → { shades, offsets }
  const board = document.createElement('canvas'); // one pixel per key, for the big boards
  let boardImage = null;
  const sel = { index: 0, board: '' };
  let grow = null; // { from, start }: the new half of the board fades in
  let seen = null; // the puzzle last drawn

  // ----- under the picture
  const banner = h('p', { class: 'ck-banner' });
  const selected = h('p', { class: 'hint ck-selected' });
  const padButton = (label, name, dx, dy) => h('button', { type: 'button', class: 'btn ck-key', 'aria-label': name, title: name, onclick: () => moveSelection(dx, dy) }, label);
  const picker = h('div', { class: 'row wrap ck-pad', role: 'group', 'aria-label': 'Pick a key to try by hand' },
    padButton('←', 'Selection left', -1, 0), padButton('↑', 'Selection up', 0, -1), padButton('↓', 'Selection down', 0, 1), padButton('→', 'Selection right', 1, 0),
    h('button', { type: 'button', class: 'btn ck-try', id: 'ck-try', onclick: () => tryNow() }, 'Try this key'));
  const tripBody = h('div', { class: 'ck-trip-body' });
  const trip = h('details', { class: 'ck-fold ck-trip', ontoggle: () => { shownTrip = ''; api.requestDraw(); } },
    h('summary', {}, 'Follow one key through the lock'), tripBody);
  const meterSummary = h('summary', {});
  const meterCanvas = h('canvas', { class: 'ck-meter', role: 'img' });
  const meterLines = h('div', { class: 'ck-meter-text' });
  const meter = h('details', { class: 'ck-fold ck-scale', ontoggle: () => { shownMeter = ''; api.requestDraw(); } },
    meterSummary, meterCanvas, meterLines);
  meter.open = globalThis.matchMedia?.('(min-width: 60rem) and (min-height: 56rem)').matches ?? false;
  aux.append(h('p', { class: 'ck-warning' }, WARNING), banner, picker, selected, trip, meter);
  new ResizeObserver(() => { shownMeter = ''; api.requestDraw(); }).observe(meterCanvas);

  // ----- selecting and trying a key by hand
  /** Notice a new puzzle: a new board starts with its last key selected, and a doubled board fades its new half in. */
  function fitSelection(sim) {
    const z = sim.puzzle;
    if (seen !== z) {
      grow = !api.reducedMotion && seen && seen.cipher === 'saes' && z.cipher === 'saes' && z.size === 2 * seen.size && z.size <= 1024
        ? { from: seen.size, start: performance.now() } : null;
      seen = z;
      const board = `${z.cipher}|${z.size}`;
      if (sel.board !== board) {
        sel.board = board;
        sel.index = z.size - 1; // the far end from where the machine starts
      }
    }
    sel.index = Math.min(z.size - 1, Math.max(0, sel.index));
  }
  const place = (z, index) => { const [col, row] = z.cell(index); return `column ${col + 1}, row ${row + 1}`; };
  function selectionText(sim) {
    const z = sim.puzzle;
    const state = sim.status === 'solved' && sim.key === sel.index ? 'this is the key'
      : !sim.isTried(sel.index) ? 'not tried yet'
        : z.cipher === 'pad' ? `tried: it gives “${z.read(sel.index)}”` : 'tried and wrong';
    return `${keyName(z, sel.index)}, ${place(z, sel.index)}: ${state}`;
  }
  function select(index, sim) {
    sel.index = index;
    api.announce(`Selected ${selectionText(sim)}.`, { quiet: true });
    api.requestDraw();
  }
  function moveSelection(dx, dy) {
    const sim = api.getSim();
    fitSelection(sim);
    const z = sim.puzzle;
    const [col, row] = z.cell(sel.index);
    const target = z.indexAt(Math.min(z.cols - 1, Math.max(0, col + dx)), Math.min(z.rows - 1, Math.max(0, row + dy)));
    select(target < 0 ? sel.index : target, sim);
  }
  function tryNow() {
    const sim = api.getSim();
    fitSelection(sim);
    const result = sim.tryKey(sel.index);
    if (!result.ok) {
      api.announce(result.reason === 'solved' ? 'The key is already found. Press Reset to play again.'
        : result.reason === 'exhausted' ? 'Every key has been tried. Press Reset to play again.'
          : `You have tried ${MAX_HAND} keys by hand. Let the machine carry on.`);
      return;
    }
    api.markChanged();
    if (result.fit) api.announce(bannerText(sim));
    else api.announce(`${attemptText(sim, sel.index)}${result.repeat ? ' It had been tried already.' : ''}`, { quiet: true });
  }
  ui.tryNow = tryNow;

  canvas.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[e.key]) moveSelection(...moves[e.key]);
    else if (e.key === 'Enter' || e.key === ' ') tryNow();
    else return;
    e.preventDefault(); // the frame then leaves Space and the arrows alone
  });
  canvas.addEventListener('click', (e) => {
    const sim = api.getSim();
    fitSelection(sim);
    const z = sim.puzzle;
    const box = canvas.getBoundingClientRect();
    const L = layout(z);
    const x = ((e.clientX - box.left) / box.width) * surface.size;
    const y = ((e.clientY - box.top) / box.height) * surface.size;
    const index = z.indexAt(Math.floor((x - L.x) / L.cell), Math.floor((y - L.y) / L.cell));
    canvas.focus({ preventScroll: true });
    if (index >= 0) select(index, sim);
  });

  // ----- colours
  function buildColours() {
    const background = [1, 3, 5].map((at) => parseInt(palette.bg.slice(at, at + 2), 16));
    const dim = background.map((c, i) => Math.round(c + ([150, 165, 215][i] - c) * 0.17));
    const accent = [1, 3, 5].map((at) => parseInt(palette.accent.slice(at, at + 2), 16));
    const pack = ([r, gr, b]) => ((255 << 24) | (b << 16) | (gr << 8) | r) >>> 0;
    const css = [];
    const ink = [];
    for (let i = 0; i < 256; i++) {
      const [r, gr, b] = rgbAt(palette, i / 255);
      css.push(`rgb(${r}, ${gr}, ${b})`);
      ink.push(0.299 * r + 0.587 * gr + 0.114 * b > 135 ? 'rgba(11, 16, 32, 0.9)' : 'rgba(255, 255, 255, 0.92)');
    }
    colours = { css, ink, packed: lookupTable(palette), untried: `rgb(${dim.join(', ')})`, untriedPacked: pack(dim), accentPacked: pack(accent) };
  }
  buildColours();

  /** Per puzzle: the colour number of every key, and where each key sits in the pixel board. */
  function tables(z) {
    let found = cache.get(z);
    if (!found) {
      const shades = new Uint8Array(z.size);
      const offsets = new Uint32Array(z.size);
      for (let i = 0; i < z.size; i++) {
        shades[i] = z.shade(i);
        const [col, row] = z.cell(i);
        offsets[i] = row * z.cols + col;
      }
      found = { shades, offsets };
      cache.set(z, found);
    }
    return found;
  }

  // ----- layout: three lines of text, then the board
  function layout(z) {
    const size = surface.size;
    const font = Math.min(15, Math.max(11, size * 0.036));
    const line = font * 1.4;
    const pad = Math.max(6, size * 0.022);
    const top = pad + 3 * line + pad * 0.6;
    const width = size - 2 * pad;
    const height = size - top - pad;
    let cell = Math.min(width / z.cols, height / z.rows);
    const pixel = z.size > 1024;
    if (pixel) cell = Math.max(1, Math.floor(cell * surface.dpr)) / surface.dpr; // whole device pixels, so the squares stay even
    return { font, line, pad, cell, pixel, x: (size - cell * z.cols) / 2, y: top + (height - cell * z.rows) / 2, width: cell * z.cols, height: cell * z.rows };
  }

  function drawHeader(sim, L) {
    const z = sim.puzzle;
    const { size } = surface;
    const room = size - 2 * L.pad;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const lineY = (n) => L.pad + L.line * (n + 0.5);
    const write = (text, x, n, colour, weight = 500) => {
      g.font = `${weight} ${L.font}px ${MONO}`;
      g.fillStyle = colour;
      g.fillText(text, x, lineY(n), Math.max(10, size - L.pad - x));
      return x + Math.min(g.measureText(text).width, Math.max(10, size - L.pad - x));
    };
    let x = write('Intercepted ', L.pad, 0, INK.faint);
    write(z.scrambledText, x, 0, INK.text, 600);

    const index = sim.lastIndex;
    if (sim.status === 'exhausted') {
      write(`All ${group(z.size)} keys tried. Nothing learned.`, L.pad, 1, palette.accent, 600);
      x = write('It could be ', L.pad, 2, INK.faint);
      write(`“${z.read(sim.echoIndex)}”`, x, 2, INK.text, 600);
      return;
    }
    if (index < 0) {
      write('No key tried yet', L.pad, 1, INK.text);
      write(z.cipher === 'pad' ? 'Nothing is known about the message' : `Known: the message starts “${z.crib}”`, L.pad, 2, INK.faint);
      return;
    }
    if (z.cipher === 'saes') {
      // the bits given away are faint, the secret bits bright
      g.font = `600 ${L.font}px ${MONO}`;
      const all = z.keyText(index);
      const step = Math.min(g.measureText('0').width, (room - g.measureText('Key ').width) / all.length);
      x = write('Key ', L.pad, 1, INK.faint);
      let bit = 0;
      for (const ch of all) {
        g.fillStyle = ch === ' ' || bit >= z.known.length ? palette.accent : INK.faint;
        g.fillText(ch, x, lineY(1), step);
        if (ch !== ' ') bit++;
        x += step;
      }
    } else {
      const name = keyName(z, index);
      write(`${name[0].toUpperCase()}${name.slice(1)}`, L.pad, 1, palette.accent, 600);
    }
    x = write('gives ', L.pad, 2, INK.faint);
    x = write(`“${z.read(index)}” `, x, 2, INK.text, 600);
    if (sim.status === 'solved') write(sim.solvedBy === 'you' ? 'you found it' : 'key found', x, 2, palette.accent, 700);
    else if (z.cipher === 'pad') write('readable', x, 2, TEAL, 600);
    else write('wrong', x, 2, INK.warn, 600);
  }

  /** Boards up to 1,024 keys: one drawn square each, with labels when there is room. */
  function drawSquares(sim, L) {
    const z = sim.puzzle;
    const { shades } = tables(z);
    const gap = L.cell >= 12 ? 2 : L.cell >= 6 ? 1 : 0.5;
    const labelled = L.cell >= 38;
    const marked = L.cell >= 10 && !labelled;
    let fade = 1;
    if (grow) {
      fade = Math.min(1, (performance.now() - grow.start) / 450);
      if (fade >= 1) grow = null; else api.requestDraw();
    }
    const small = Math.max(9, Math.min(13, L.cell * 0.2));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < z.size; i++) {
      const [col, row] = z.cell(i);
      const x = L.x + col * L.cell;
      const y = L.y + row * L.cell;
      const tried = sim.isTried(i);
      const winner = sim.status === 'solved' && sim.key === i;
      g.globalAlpha = grow && i >= grow.from ? fade : 1;
      g.fillStyle = winner ? palette.accent : tried ? colours.css[shades[i]] : colours.untried;
      g.fillRect(x + gap / 2, y + gap / 2, L.cell - gap, L.cell - gap);
      const ink = winner ? 'rgba(35, 26, 0, 0.95)' : tried ? colours.ink[shades[i]] : INK.faint;
      if (labelled) {
        g.fillStyle = ink;
        g.font = `600 ${small}px ${MONO}`;
        const name = z.cipher === 'saes' ? z.secretText(i) : String(i);
        g.fillText(name, x + L.cell / 2, y + L.cell * (tried ? 0.34 : 0.5), L.cell - 6);
        if (tried) g.fillText(winner ? '✓' : `“${z.read(i).slice(0, z.cipher === 'saes' ? 2 : 3)}”`, x + L.cell / 2, y + L.cell * 0.68, L.cell - 6);
      } else if (marked && tried) {
        // a mark as well as a colour: a stroke across a wrong key, a tick on the right one
        g.strokeStyle = ink;
        g.lineWidth = 1.2;
        g.beginPath();
        if (winner) {
          g.moveTo(x + L.cell * 0.28, y + L.cell * 0.52);
          g.lineTo(x + L.cell * 0.44, y + L.cell * 0.7);
          g.lineTo(x + L.cell * 0.74, y + L.cell * 0.3);
        } else {
          g.moveTo(x + L.cell * 0.3, y + L.cell * 0.7);
          g.lineTo(x + L.cell * 0.7, y + L.cell * 0.3);
        }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  /** Bigger boards: one pixel per key on a small canvas, scaled up without smoothing. */
  function drawPixels(sim, L) {
    const z = sim.puzzle;
    const { shades, offsets } = tables(z);
    if (board.width !== z.cols || board.height !== z.rows || !boardImage) {
      board.width = z.cols;
      board.height = z.rows;
      boardImage = board.getContext('2d').createImageData(z.cols, z.rows);
    }
    const pixels = new Uint32Array(boardImage.data.buffer);
    const { packed, untriedPacked } = colours;
    const next = sim.next;
    for (let i = 0; i < z.size; i++) pixels[offsets[i]] = i < next ? packed[shades[i]] : untriedPacked;
    for (const i of sim.hand) pixels[offsets[i]] = packed[shades[i]];
    if (sim.status === 'solved') pixels[offsets[sim.key]] = colours.accentPacked;
    board.getContext('2d').putImageData(boardImage, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(board, L.x, L.y, L.width, L.height);
    g.imageSmoothingEnabled = true;
  }

  /** The selected square and the winning square are marked by shape, whatever their colour. */
  function drawMarks(sim, L) {
    const z = sim.puzzle;
    const centre = (index) => { const [col, row] = z.cell(index); return [L.x + (col + 0.5) * L.cell, L.y + (row + 0.5) * L.cell]; };
    const ring = (index, colour, width, extra) => {
      const [cx, cy] = centre(index);
      if (L.cell >= 14) {
        const half = L.cell / 2 + extra;
        g.strokeStyle = 'rgba(4, 6, 14, 0.9)';
        g.lineWidth = width + 2.5;
        g.strokeRect(cx - half, cy - half, half * 2, half * 2);
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.strokeRect(cx - half, cy - half, half * 2, half * 2);
      } else {
        const radius = Math.max(7, L.cell * 1.2) + extra;
        g.beginPath();
        g.arc(cx, cy, radius, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(4, 6, 14, 0.9)';
        g.lineWidth = width + 2.5;
        g.stroke();
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.stroke();
      }
    };
    if (sim.status === 'exhausted') ring(sim.echoIndex, TEAL, 1.5, 1);
    if (sim.status === 'solved') {
      const pulse = api.reducedMotion ? 0 : 1.5 + 1.5 * Math.sin(performance.now() / 260);
      g.shadowColor = palette.accent;
      g.shadowBlur = api.reducedMotion ? 0 : 10;
      ring(sim.key, palette.accent, 3, 2 + pulse);
      g.shadowBlur = 0;
      if (!api.reducedMotion && !api.paused) api.requestDraw();
    }
    // the selection: a white frame with a notch at each corner
    ring(sel.index, '#ffffff', 2, L.cell >= 14 ? -1 : 0);
    if (L.cell >= 14) {
      const [cx, cy] = centre(sel.index);
      const half = L.cell / 2 - 1;
      const notch = Math.max(3, L.cell * 0.16);
      g.fillStyle = '#ffffff';
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.fillRect(cx + sx * half - (sx > 0 ? notch : 0), cy + sy * half - (sy > 0 ? notch : 0), notch, notch);
      }
    }
  }

  function paint(sim) {
    if (!surface.size) return;
    fitSelection(sim);
    const z = sim.puzzle;
    beginFrame(surface, palette.bg);
    const L = layout(z);
    drawHeader(sim, L);
    if (L.pixel) drawPixels(sim, L); else drawSquares(sim, L);
    drawMarks(sim, L);
  }

  // ----- the words and panels under the picture
  const tiles = (cells) => h('span', { class: 'ck-tiles' }, cells.map((text) => h('span', { class: 'ck-tile' }, text)));
  const stepRow = (name, cells) => h('div', { class: 'ck-step' }, h('span', { class: 'ck-step-name' }, name), tiles(cells));

  function renderTrip(sim) {
    const z = sim.puzzle;
    const tried = sim.lastIndex >= 0;
    const index = tried ? sim.lastIndex : sel.index;
    const which = tried ? 'The latest key tried' : 'Nothing has been tried yet, so this is the selected key';
    const parts = [];
    if (z.cipher === 'saes') {
      const key = z.keyOf(index);
      const stages = saesDecryptRounds(z.scrambled[0], key);
      const out = stages.at(-1).state;
      const text = z.read(index).slice(0, 2);
      parts.push(
        h('p', { class: 'hint' }, `${which}: ${z.keyText(index)}, which is ${hex4(key)} in hexadecimal. Stretched into three round keys it is ${saesRoundKeys(key).map(hex4).join(', ')}. The first scrambled block goes through these steps, each shown as four hexadecimal digits.`),
        stages.map((stage) => stepRow(stage.name, hex4(stage.state).split(''))),
        h('p', { class: 'hint' }, `The block comes out as ${hex4(out)}, which reads “${text}”. The eavesdropper expects “ms”, so this key is ${text === 'ms' ? 'still in the running. The other blocks are tested the same way' : 'wrong'}. Encrypting runs the same steps the other way round.`));
    } else if (z.cipher === 'caesar') {
      parts.push(
        h('p', { class: 'hint' }, `${which}: shift ${index}. Every letter is moved ${plural(index, 'place')} back along the alphabet, going round from a to z. Punctuation stays where it is.`),
        stepRow('Scrambled', z.scrambled.split('')),
        stepRow(`Back by ${index}`, z.read(index).split('')),
        h('p', { class: 'hint' }, `The eavesdropper expects the message to start “msg”, so this shift is ${z.fits(index) ? 'the key' : 'wrong'}.`));
    } else {
      const bits = (value) => value.toString(2).padStart(10, '0').split('');
      parts.push(
        h('p', { class: 'hint' }, `${which}: ${z.keyText(index)}. Each symbol is five bits. Where the key has a 1 the bit is flipped; where it has a 0 the bit is kept.`),
        stepRow('Scrambled', bits(z.scrambled)),
        stepRow('Key', bits(index)),
        stepRow('Flipped', bits(z.scrambled ^ index)),
        h('p', { class: 'hint' }, `That reads “${z.read(index)}”. It is two ordinary symbols, and so is the answer from every other key. Nothing marks the right one.`));
    }
    tripBody.replaceChildren(...parts.flat());
  }

  function renderMeter(sim, p) {
    const z = sim.puzzle;
    const realLog = symmetricLog10Seconds(p.real, p.power);
    const real = describeDuration(realLog);
    const toy = smallSearch(z.size, RATES[p.rate]);
    const speed = `${power(p.power)} guesses a second`;
    meterSummary.textContent = `Scale it up: a real ${p.real}-bit key would take about ${real}`;
    const universe = universeMultiple(realLog);
    const eighteen = LANDMARKS.find((mark) => mark.id === 'eighteen');
    const line = (...text) => h('p', {}, text);
    meterLines.replaceChildren(
      line(h('strong', {}, 'This toy: '), `${plural(z.size, 'key')} at ${rateText(p.rate)} is about ${seconds(toy.average)} on average and ${seconds(toy.worst)} at worst.`,
        z.cipher === 'pad' ? ' The search finishes, and learns nothing.' : ''),
      line(h('strong', {}, 'The same search at real size: '), `a ${p.real}-bit key has 2${superscript(p.real)} keys. At ${speed} that is about ${real} on average${universe ? `, ${universe}` : ''}.`),
      line(`At that speed, 18 million years is the average for a key of about ${Math.round(bitsForDuration(eighteen.log10Seconds, p.power))} bits.`),
      line(h('strong', {}, 'Assumed: '), 'every key is equally likely, keys are tested one after another at a steady speed, and nobody finds a shortcut. The speed is a number you choose, not a measurement.'),
      line(`RSA and other public-key locks are a different matter. Nobody tries their keys one by one, so a 4096-bit RSA key is not 2${superscript(4096)} guesses of work: the attack is to factor a number. Scaling a ${RSA_RECORD.year} factoring run (${RSA_RECORD.bits} bits, about ${group(RSA_RECORD.coreYears)} core-years) by the formula for the best known method gives very roughly ${power(Math.round(rsaLog10Seconds(4096, 9) - LOG10_YEAR))} years with a billion processor cores. Trust that to an order of magnitude at best: it ignores the memory needed and assumes no better method is found.`),
    );
    if (!meter.open) return;
    const width = Math.max(200, Math.floor(meterCanvas.clientWidth));
    const height = meterHeight(2);
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    meterCanvas.style.height = `${height}px`;
    meterCanvas.width = Math.round(width * dpr);
    meterCanvas.height = Math.round(height * dpr);
    const mg = meterCanvas.getContext('2d');
    mg.setTransform(dpr, 0, 0, dpr, 0, 0);
    mg.clearRect(0, 0, width, height);
    drawScaleMeter(mg, {
      width,
      markers: [
        { log10Seconds: realLog, label: `real ${p.real}-bit key: ${real}`, colour: palette.accent },
        { log10Seconds: Math.log10(toy.average), label: `this toy: ${seconds(toy.average)}`, colour: TEAL },
      ],
      colours: { text: INK.text, faint: INK.text, line: INK.line },
    });
    meterCanvas.setAttribute('aria-label', `A ruler of time from a microsecond to far beyond the age of the universe, marked at 1 second, 1 day, a lifetime, 18 million years and the age of the universe. This toy sits at ${seconds(toy.average)}. A real ${p.real}-bit key at 10 to the power ${p.power} guesses a second sits at ${realTime(p, { spoken: true })}.`);
  }

  let shownWords = '';
  let shownTrip = '';
  let shownMeter = '';
  let tripAt = 0;
  function renderWords(sim) {
    const p = api.getParams();
    const z = sim.puzzle;
    const words = `${sim.status}|${sim.tried}|${sim.lastIndex}|${sim.lastBy}|${sel.index}|${sim.cracker}|${z.cipher}|${z.size}|${api.getSeed()}`;
    if (words !== shownWords) {
      shownWords = words;
      banner.textContent = bannerText(sim);
      banner.dataset.state = sim.status;
      banner.dataset.by = sim.solvedBy;
      selected.textContent = `Selected: ${selectionText(sim)}.${z.size > 512 ? ' The squares are small: the arrow buttons move one square at a time.' : ''}`;
    }
    const tripKey = `${z.cipher}|${z.size}|${api.getSeed()}|${sim.lastIndex}|${sim.lastIndex < 0 ? sel.index : ''}`;
    if (trip.open && tripKey !== shownTrip && (api.paused || performance.now() - tripAt > 250)) {
      shownTrip = tripKey;
      tripAt = performance.now();
      renderTrip(sim);
    } else if (trip.open && tripKey !== shownTrip) {
      api.requestDraw();
    }
    const meterKey = `${meter.open}|${z.cipher}|${z.size}|${p.rate}|${p.real}|${p.power}|${palette.id}`;
    if (meterKey !== shownMeter) {
      shownMeter = meterKey;
      renderMeter(sim, p);
    }
  }

  return {
    draw(sim) {
      paint(sim);
      renderWords(sim);
    },
    afterStep(sim, event) {
      // one announcement for a machine win and one for the end of a sweep; never one per guess
      if (event?.win === 'machine' || event?.done) api.announce(bannerText(sim));
    },
    paletteChanged(next) {
      palette = next;
      buildColours();
      shownMeter = '';
      api.requestDraw();
    },
    simChanged(sim) {
      fitSelection(sim);
      shownWords = shownTrip = shownMeter = '';
      api.requestDraw();
    },
  };
}

/**
 * Music. A wrong key is one short quiet note whose pitch comes from the first byte that key
 * decrypts to. The right key brings back the message as a tune, one note a letter. The pad's
 * answers are all sung like a real message, because every one of them could be.
 */
export const crackMusic = {
  hint: 'Wrong keys tick quietly. The right key plays the message back as a tune. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A wrong key', to: 'One short quiet note: the first byte it decrypts to, divided by 10, leaves a remainder that picks the pitch' },
    { from: 'Half the keys tried, and each doubling of the number tried (1, 2, 4, 8 …)', to: 'A low beat' },
    { from: 'The right key', to: 'A chime, then the message as a tune, one note a letter from a (low) to z (high), repeated' },
    { from: 'Each answer of the one-time pad', to: 'Two notes, sung like a real message, because any of them could be the message' },
  ],
  notes(event) {
    if (!event) return null;
    const notes = [];
    if (event.beat) notes.push({ degree: 0, gain: 0.3, pan: 0, timbre: 0.5, length: 0.45 });
    if (event.wrong) notes.push({ degree: 3 + residueToDegree(event.wrong.shade, 10), gain: 0.11, pan: ((event.wrong.index % 16) / 15) * 1.2 - 0.6, timbre: 0.12, length: 0.09 });
    for (const pair of [event.pair, event.echo]) {
      if (!pair) continue;
      pair.forEach((degree, i) => notes.push({ degree, gain: 0.2, pan: i ? 0.4 : -0.4, timbre: 0.3, length: 0.24 }));
    }
    if (event.win) notes.push({ degree: 7, gain: 0.36, pan: -0.2, timbre: 0.6, length: 0.6 }, { degree: 11, gain: 0.36, pan: 0.2, timbre: 0.6, length: 0.6 });
    if (event.tune) {
      const t = event.tune;
      notes.push({ degree: t.degree, gain: 0.27, pan: t.length > 1 ? (t.position / (t.length - 1)) * 1.2 - 0.6 : 0, timbre: 0.35, length: 0.3 });
    }
    return notes.length ? notes : null;
  },
};

const rateText = (v) => `${group(RATES[v])} ${RATES[v] === 1 ? 'guess' : 'guesses'} a second`;

export const crackTheKeyLab = {
  id: 'crack-the-key',
  basic: ['bits', 'rate', 'cracker'],
  title: 'Crack the key',
  stageLabel: 'A board with one square for every possible key. Dim squares have not been tried, coloured squares were tried and were wrong, and the right key is framed and glows. Above the board are the intercepted message and the latest attempt.',
  defaultSeed: '130',
  stepSeconds: (p) => 1 / Math.min(TICKS_PER_SECOND, RATES[p.rate]), // exactly one guess, up to 120 a second
  stepLabel,
  seedHint: 'The seed picks the secret key and the message. The same seed and settings always set the same puzzle. New seed gives a new one.',
  viewHint: 'Tap a square to select it, then press “Try this key”. On the biggest boards the squares are too small to tap exactly: use the arrow buttons under the picture.',

  params: [
    {
      id: 'cipher', label: 'Lock', type: 'select', value: 'saes',
      options: [
        { value: 'caesar', label: 'Caesar shift: 26 keys' },
        { value: 'saes', label: 'Simplified AES: up to 65,536 keys' },
        { value: 'pad', label: 'One-time pad: 1,024 keys, and no way in' },
      ],
      hint: (p) => (p.cipher === 'caesar' ? 'Every letter is moved the same number of places along the alphabet. There are only 26 shifts to try. The eavesdropper knows the message starts “msg”.'
        : p.cipher === 'pad' ? 'Two symbols of five bits each, scrambled with ten random key bits. The key is as long as the message, so every key gives a readable answer and nothing tells them apart.'
          : 'A teaching cipher published in 2003, with a 16-bit key and two rounds built from the same steps as real AES. It is a toy: real AES keys are 128 bits or more. The eavesdropper knows the message starts “msg:” and goes on in small letters.'),
    },
    {
      id: 'bits', label: 'Secret key bits', min: 4, max: 16, step: 1, value: 8,
      format: (v) => `${v} bits: ${group(2 ** v)} keys`,
      visible: (p) => p.cipher === 'saes',
      hint: (p) => (p.bits === 16 ? 'All 16 bits of the key are secret. That is the whole key of this toy cipher, and still a tiny one.'
        : `The other ${16 - p.bits} bits of the key are given away, on purpose, so that the search fits on the screen. Each bit you add doubles the board. A real key gives nothing away.`),
    },
    {
      id: 'rate', label: 'Cracker speed', min: 0, max: RATES.length - 1, step: 1, value: 4,
      format: rateText,
      hint: (p) => {
        const sweep = seconds(keyCount(p) / RATES[p.rate]);
        const step = RATES[p.rate] > TICKS_PER_SECOND ? `Step tries ${RATES[p.rate] / TICKS_PER_SECOND} keys.` : 'Step tries exactly one key.';
        return `Trying all ${group(keyCount(p))} keys takes ${sweep} at this speed. ${step}`;
      },
    },
    {
      id: 'cracker', label: 'Cracker running', type: 'toggle', value: true,
      hint: (p) => (p.cracker ? 'The machine tries the keys in order, starting from key 0. You can still try any square yourself.' : 'The machine is off. Only the keys you try yourself are tested.'),
    },
    {
      id: 'real', label: 'Real key size', min: 8, max: 256, step: 8, value: 128,
      format: (v) => `${v} bits`,
      hint: (p) => `${p.real === 56 ? 'The size of the old DES standard, broken by trying keys in 1998. ' : p.real === 128 || p.real === 256 ? 'A size used by AES today. ' : ''}Trying keys one by one at ${power(p.power)} a second would take about ${realTime(p)} on average. Nothing is searched here: this is arithmetic, shown on the meter under the picture.`,
    },
    {
      id: 'power', label: 'Real attacker’s speed', min: 3, max: 21, step: 1, value: 9,
      format: (v) => `${power(v)} guesses a second`,
      hint: (p) => `An assumption you choose, not a measurement. ${p.power === 9 ? 'A billion a second is the usual round figure for one fast machine.' : p.power === 18 ? 'A billion billion a second: a billion fast machines working at once.' : p.power > 18 ? 'Far more than all the computers that exist.' : p.power < 9 ? 'Slower than one fast machine.' : 'Somewhere between one fast machine and a billion of them.'}`,
    },
  ],

  actions: [
    { id: 'try', label: 'Try this key', hint: 'Test the selected square', run: () => ui.tryNow?.() },
  ],

  presets: [
    { label: 'Sixteen keys', params: { cipher: 'saes', bits: 4, rate: 1 }, note: 'Four secret bits make 16 keys. At 2 guesses a second the machine needs 8 seconds at most.' },
    { label: 'One more bit', params: { cipher: 'saes', bits: 5, rate: 1 }, note: 'Five secret bits make 32 keys: a second board beside the first, and twice the wait.' },
    { label: 'Eight bits', params: { cipher: 'saes', bits: 8, rate: 4 }, note: 'The starting point: 256 keys at 15 guesses a second, so 17 seconds at most.' },
    { label: 'All sixteen bits', params: { cipher: 'saes', bits: 16, rate: 12 }, note: 'The whole key of the toy cipher: 65,536 keys at 3,840 guesses a second, 17 seconds for a full sweep. Sixteen bits is still tiny.' },
    { label: 'Caesar’s shift', params: { cipher: 'caesar', rate: 1 }, note: 'Only 26 keys. Shift the alphabet back until the message reads: a few seconds by hand or by machine.' },
    { label: 'You against the machine', params: { cipher: 'saes', bits: 5, rate: 0 }, note: 'The machine tries one key a second. Tap squares and try them. A wrong key gives no hint, so winning is luck, and the machine usually gets there first.' },
    { label: 'The lock that can’t be picked', params: { cipher: 'pad', rate: 7 }, note: 'A one-time pad on two symbols. The machine tries all 1,024 keys, every one gives a readable answer, and it finishes knowing nothing.' },
    { label: 'Real size', params: { cipher: 'saes', bits: 8, rate: 4, real: 128, power: 18 }, note: 'The same search on a 128-bit key at a billion billion guesses a second: still hundreds of times the age of the universe. Open “Scale it up” under the picture.' },
  ],

  readouts: [
    { id: 'tried', label: 'Keys tried', primary: true },
    { id: 'latest', label: 'Latest attempt' },
    { id: 'real', label: 'Real lock would take' },
  ],
  readout(sim, params) {
    const z = sim.puzzle;
    const i = sim.lastIndex;
    return {
      tried: `${group(sim.tried)} of ${group(z.size)}`,
      latest: i < 0 ? 'none yet' : z.cipher === 'pad' ? `“${z.read(i)}”` : `key ${group(i)}: ${sim.status === 'solved' && sim.key === i ? 'right' : 'wrong'}`,
      real: realTime(params),
    };
  },

  describe: (p, seed) => `${LOCKS[p.cipher]}${p.cipher === 'saes' ? ` · ${p.bits} secret bits` : ''} · seed ${seed}`,

  createSim: ({ seed, params }) => createCracker({ seed, params }),
  createView,
  music: crackMusic,
  explore: crackTheKeyExplore,
};
