// RSA with tiny primes: the definition the lab frame mounts, the ring of numbers, the message
// strip, the box for guessing a factor and the scale-up meter.
//
// Every number from 0 to N − 1 is a point on a ring. Sending a letter is a jump across the
// ring, from m to m^e mod N. The owner of d jumps back. The eavesdropper sits in the middle
// dividing N by one prime after another.

import { h } from '../../core/dom.js';
import { colourAt, PALETTES } from '../../core/palettes.js';
import { residueToDegree } from '../../core/music.js';
import { stageCanvas, beginFrame, INK } from '../shared/stage-canvas.js';
import {
  describeDuration, bigNumber, rsaLog10Seconds, rsaLog10CoreYears, trialDivisionLog10, trialDivisionLog10Seconds,
  gpuYearLog10CoreYears, group, superscript, LOG10_YEAR, RSA_RECORD, RSA_GPU_RECORD,
} from '../shared/key-scale.js';
import { drawScaleMeter, meterHeight } from '../shared/scale-meter.js';
import {
  createRsa, encrypt, fixedPointCount, DIVISION_RATES, LOCK_BEATS, MAX_HAND, MAX_BEAT, MIN_BITS, MAX_BITS,
} from './model.js';
import { tinyRsaExplore } from '../../explore/tiny-rsa.js';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TEAL = '#5eead4';
export const WARNING = 'These are toys for learning. They protect nothing. Real software should use well-tested libraries.';
const MAP_LIMIT = 255; // the largest N for which every number's jump is drawn
const BILLION_LOG10 = 9; // divisions a second granted to each computer on the "toy's method" line

const power = (n) => `10${superscript(n)}`;
const raised = (base, exponent) => `${base}${superscript(exponent)}`;
const plural = (n, word) => `${group(n)} ${word}${n === 1 ? '' : 's'}`;
const seconds = (value) => describeDuration(Math.log10(value));

/** What the meter says for the real-size key by the best method known, in words. */
export const realTime = (p, options) => describeDuration(rsaLog10Seconds(p.real, p.cores), options);
/** The same job by the toy's method: every candidate up to the square root, a billion divisions a second on each computer. */
export const realTrialTime = (p, options) => describeDuration(trialDivisionLog10Seconds(p.real, p.cores + BILLION_LOG10), options);

const rateText = (v) => `${group(DIVISION_RATES[v])} ${DIVISION_RATES[v] === 1 ? 'division' : 'divisions'} a second`;

/** The beat that has just happened, as a sentence. The secret exponent is shown as a number only once it has been found. */
export function beatText(sim) {
  const beat = sim.lastBeat;
  const { n, e, d } = sim.key;
  if (!beat) return 'Nothing has happened yet. Press Play or Step to make the lock.';
  if (beat.phase === 'lock') {
    return [
      'The owner picks two prime numbers and keeps them secret.',
      `The owner multiplies the two primes and publishes the answer: N = ${group(n)}.`,
      `The owner publishes e = ${e} as well. N and e together are the lock, and anyone may use it.`,
      'The owner works out d from the two primes and keeps it secret. That is the key.',
    ][beat.stage];
  }
  if (beat.phase === 'rest') return 'The whole message has arrived. After a pause it is sent again.';
  const letter = sim.puzzle.word[beat.i];
  const m = sim.puzzle.plain[beat.i];
  const c = sim.puzzle.cipher[beat.i];
  if (beat.phase === 'send') return `Sent “${letter}”, which is the number ${m}: ${raised(m, e)} divided by ${group(n)} leaves ${group(c)}.`;
  const exponent = sim.cracked ? raised(group(c), d) : `${group(c)} to the secret power d`;
  return `Received ${group(c)}: ${exponent}, divided by ${group(n)}, leaves ${m}, which is “${letter}”.`;
}

/** Where the eavesdropper stands, as a sentence. */
export function spyText(sim) {
  const { n, p, q } = sim.key;
  if (sim.cracked) return `${group(n)} = ${group(p)} × ${group(q)}.`;
  const last = sim.lastDivision;
  if (!last) return sim.cracker ? 'The eavesdropper has not divided yet.' : 'The eavesdropper is switched off.';
  return `The eavesdropper has tried ${group(sim.tried)} of at most ${plural(sim.most, 'prime')}: ${group(n)} ÷ ${group(last.divisor)} leaves ${group(last.remainder)}.`;
}

/** The line under the picture: where things stand. Different for a hand win and a machine win. */
export function bannerText(sim) {
  const { n, p, q, d } = sim.key;
  const split = `${group(n)} = ${group(p)} × ${group(q)}`;
  const after = `With the two primes anyone can work out d = ${group(d)} and read every message: “${sim.puzzle.word}”.`;
  if (sim.solvedBy === 'you') return `You found a factor before the eavesdropper: ${split}. ${after} That was possible only because N is tiny.`;
  if (sim.solvedBy === 'machine') return `The eavesdropper found a factor on division ${group(sim.tried)}: ${split}. ${after} That was possible only because N is tiny.`;
  if (sim.lockStage < LOCK_BEATS) return 'A lock is being made. Press Play, or use Step to follow one thing at a time.';
  if (sim.tried === 0 && sim.hand.length === 0) return `The lock is public: N = ${group(n)} and e = ${sim.key.e}. The key d stays secret as long as nobody can split N into its two primes.`;
  return `${spyText(sim)} No factor yet, so the message is still secret.`;
}

function stepLabel(sim) {
  const tail = sim.cracked || !sim.cracker || sim.tried === 0 ? '' : ` ${spyText(sim)}`;
  return `${beatText(sim)}${tail}`;
}

// Something the view sets so that the “Guess a factor” button in the Controls card can reach it.
const ui = { focusGuess: null };

function createView({ stage, aux, api }) {
  const surface = stageCanvas(stage, api);
  const { canvas, g } = surface;
  canvas.className = 'rsa-canvas';
  let palette = api.getPalette?.() ?? PALETTES[0];
  let jumps = null; // { n, e, to }: where every number goes, for the small rings

  // ----- under the picture
  const banner = h('p', { class: 'rsa-banner' });
  const guessInput = h('input', { type: 'text', id: 'rsa-guess', inputmode: 'numeric', autocomplete: 'off', maxlength: '9', placeholder: 'a number', 'aria-describedby': 'rsa-guess-result' });
  const guessLabel = h('label', { for: 'rsa-guess', class: 'rsa-guess-label' }, 'Guess a factor of N');
  const guessResult = h('p', { class: 'hint rsa-guess-result', id: 'rsa-guess-result' });
  const guessForm = h('form', { class: 'rsa-guess', onsubmit: (e) => { e.preventDefault(); tryGuess(); } },
    guessLabel,
    h('div', { class: 'row rsa-guess-row' }, guessInput, h('button', { type: 'submit', class: 'btn', id: 'rsa-try' }, 'Divide')));
  const tableBody = h('tbody', {});
  const tableCaption = h('caption', {});
  const table = h('details', { class: 'rsa-fold rsa-letters', open: true },
    h('summary', {}, 'The message, letter by letter'),
    h('div', { class: 'rsa-table-wrap' }, h('table', { class: 'rsa-table' }, tableCaption,
      h('thead', {}, h('tr', {}, ['Letter', 'Number', 'Sent', 'Received', 'Eavesdropper'].map((text) => h('th', { scope: 'col' }, text)))),
      tableBody)));
  const secretsBody = h('div', { class: 'rsa-secrets-body' });
  const secrets = h('details', { class: 'rsa-fold rsa-secrets', ontoggle: () => { shownSecrets = ''; api.requestDraw(); } },
    h('summary', {}, 'The owner’s secrets (opening this gives the race away)'), secretsBody);
  const meterSummary = h('summary', {});
  const meterCanvas = h('canvas', { class: 'rsa-meter', role: 'img' });
  const meterLines = h('div', { class: 'rsa-meter-text' });
  const meter = h('details', { class: 'rsa-fold rsa-scale', ontoggle: () => { shownMeter = ''; api.requestDraw(); } },
    meterSummary, meterCanvas, meterLines);
  meter.open = globalThis.matchMedia?.('(min-width: 60rem) and (min-height: 56rem)').matches ?? false;
  aux.append(h('p', { class: 'rsa-warning' }, WARNING), banner, guessForm, guessResult, table, secrets, meter);
  new ResizeObserver(() => { shownMeter = ''; api.requestDraw(); }).observe(meterCanvas);

  // ----- guessing a factor by hand
  function tryGuess() {
    const sim = api.getSim();
    const n = sim.key.n;
    const say = (text, quiet = true) => { guessResult.textContent = text; api.announce(text, { quiet }); };
    if (sim.lockStage < 2) { say('N has not been published yet. Press Play or Step first.'); return; }
    const text = guessInput.value.trim();
    if (!/^\d{1,9}$/.test(text)) { say(`Type a whole number from 2 to ${group(n - 1)}.`); return; }
    const value = Number(text);
    const result = sim.guess(value);
    if (!result.ok) {
      say(result.reason === 'cracked' ? 'The factors are already found. Press Reset to play again, or New seed for a new lock.'
        : result.reason === 'full' ? `You have tried ${MAX_HAND} numbers by hand. Let the eavesdropper carry on.`
          : `Type a whole number from 2 to ${group(n - 1)}.`);
      return;
    }
    api.markChanged();
    if (result.hit) {
      guessResult.textContent = `${group(n)} ÷ ${group(value)} = ${group(result.quotient)} exactly. You have both primes.`;
      api.announce(bannerText(sim));
    } else {
      say(`${group(n)} ÷ ${group(value)} = ${group(result.quotient)}, remainder ${group(result.remainder)}. Not a factor.${result.repeat ? ' You had tried it already.' : ''}`);
    }
    guessInput.select();
  }
  ui.focusGuess = () => {
    guessInput.scrollIntoView({ block: 'center' });
    guessInput.focus({ preventScroll: true });
  };

  // ----- the ring
  const letterColour = (i, count, alpha = 1) => colourAt(palette, count > 1 ? i / (count - 1) : 0.5, alpha);

  function allJumps(key) {
    if (!jumps || jumps.n !== key.n || jumps.e !== key.e) {
      const to = new Uint32Array(key.n);
      for (let m = 0; m < key.n; m++) to[m] = encrypt(m, key);
      jumps = { n: key.n, e: key.e, to };
    }
    return jumps.to;
  }

  function layout(length) {
    const size = surface.size;
    const font = Math.min(15, Math.max(11, size * 0.035));
    const line = font * 1.42;
    const pad = Math.max(7, size * 0.022);
    const top = pad + 3 * line + pad * 0.4;
    const stripTop = size - pad - 3 * line;
    const boxHeight = stripTop - pad * 0.6 - top;
    const radius = Math.max(30, Math.min(size - 2 * pad, boxHeight) / 2 - (font + 7));
    return { size, font, line, pad, top, stripTop, cx: size / 2, cy: top + boxHeight / 2, radius, length };
  }

  function write(text, x, y, { colour = INK.text, weight = 500, size, family = MONO, align = 'left', max } = {}) {
    g.font = `${weight} ${size}px ${family}`;
    g.fillStyle = colour;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (max) g.fillText(text, x, y, max); else g.fillText(text, x, y);
    return x + (align === 'left' ? Math.min(g.measureText(text).width, max ?? Infinity) : 0);
  }

  function drawHeader(sim, L) {
    const { n, e, p, q, d } = sim.key;
    const stage = sim.lockStage;
    const lineY = (row) => L.pad + L.line * (row + 0.5);
    const room = L.size - 2 * L.pad;
    const label = (text, row) => write(text, L.pad, lineY(row), { colour: INK.faint, size: L.font });
    let x = label('Public  ', 0);
    if (stage < 2) write(stage === 0 ? 'no lock yet' : 'N = ?', x, lineY(0), { size: L.font, colour: INK.faint, max: room });
    else {
      x = write(`N = ${group(n)}`, x, lineY(0), { size: L.font, weight: 700 });
      write(stage >= 3 ? `   e = ${e}` : '   e = ?', x, lineY(0), { size: L.font, weight: 700, colour: stage >= 3 ? INK.text : INK.faint });
    }
    if (sim.cracked) {
      x = label('Found   ', 1);
      write(`p = ${group(p)}   q = ${group(q)}   d = ${group(d)}`, x, lineY(1), { size: L.font, weight: 700, colour: palette.accent, max: L.size - L.pad - x });
    } else {
      x = label('Secret  ', 1);
      write(stage === 0 ? 'nothing yet' : `p = ?   q = ?${stage >= LOCK_BEATS ? '   d = ?' : ''}`, x, lineY(1), { size: L.font, colour: stage === 0 ? INK.faint : INK.text });
    }
    // what has just happened, in symbols
    const beat = sim.lastBeat;
    let text = 'Press Play or Step to make the lock';
    if (beat?.phase === 'lock') text = ['Two primes are picked and kept secret', 'The primes are multiplied: N is published', 'e is published too: the lock is complete', 'd is worked out from the primes: the key'][beat.stage];
    else if (beat?.phase === 'rest') text = 'Arrived. The message will be sent again';
    else if (beat) {
      const m = sim.puzzle.plain[beat.i];
      const c = sim.puzzle.cipher[beat.i];
      const letter = sim.puzzle.word[beat.i];
      text = beat.phase === 'send' ? `send “${letter}” = ${m}:  ${raised(m, e)} mod ${n} = ${c}`
        : `receive ${c}${sim.cracked ? superscript(d) : 'ᵈ'} mod ${n} = ${m} = “${letter}”`;
    }
    write(text, L.pad, lineY(2), { size: L.font, weight: 600, colour: beat?.phase === 'receive' ? TEAL : palette.accent, max: room });
  }

  function drawRing(sim, L, params) {
    const { n } = sim.key;
    const { cx, cy, radius } = L;
    const angle = (value) => -Math.PI / 2 + (2 * Math.PI * value) / n;
    const point = (value, r = radius) => [cx + r * Math.cos(angle(value)), cy + r * Math.sin(angle(value))];
    const open = sim.lockStage >= 3; // e is public, so anyone can work out where a number goes

    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(163, 174, 203, 0.6)';
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.stroke();
    // the top of the ring is 0
    g.beginPath();
    g.moveTo(cx, cy - radius - 5);
    g.lineTo(cx, cy - radius + 5);
    g.stroke();
    write('0', cx, cy - radius - L.font * 0.75 - 2, { size: L.font * 0.8, colour: INK.faint, align: 'center' });

    if (n <= MAP_LIMIT) {
      const to = allJumps(sim.key);
      if (params.map && open) {
        g.lineWidth = 1;
        for (let m = 0; m < n; m++) {
          if (to[m] === m) continue;
          g.strokeStyle = colourAt(palette, m / n, n > 100 ? 0.2 : 0.3);
          g.beginPath();
          g.moveTo(...point(m));
          g.lineTo(...point(to[m]));
          g.stroke();
        }
      }
      const dot = Math.max(1.1, Math.min(2.6, (Math.PI * radius) / n / 1.6));
      for (let m = 0; m < n; m++) {
        const [x, y] = point(m);
        const still = params.map && open && to[m] === m;
        g.fillStyle = still ? palette.accent : 'rgba(232, 236, 248, 0.6)';
        g.beginPath();
        g.arc(x, y, still ? dot + 1 : dot, 0, Math.PI * 2);
        g.fill();
        if (still) {
          // a number that never moves is ringed as well as coloured
          g.strokeStyle = palette.accent;
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(x, y, dot + 4, 0, Math.PI * 2);
          g.stroke();
        }
      }
    }

    // this round's jumps: one chord for each letter sent so far
    const { sent, received } = sim.progress;
    const beat = sim.lastBeat;
    const current = beat && (beat.phase === 'send' || beat.phase === 'receive') ? beat : null;
    g.lineCap = 'round';
    for (let i = 0; i < sent; i++) {
      if (current && current.i === i) continue;
      const done = i < received;
      g.strokeStyle = letterColour(i, L.length, done ? 0.32 : 0.75);
      g.lineWidth = done ? 1.2 : 1.8;
      g.beginPath();
      g.moveTo(...point(sim.puzzle.plain[i]));
      g.lineTo(...point(sim.puzzle.cipher[i]));
      g.stroke();
    }
    if (current) {
      const m = sim.puzzle.plain[current.i];
      const c = sim.puzzle.cipher[current.i];
      const [from, to] = current.phase === 'send' ? [m, c] : [c, m];
      const [x0, y0] = point(from);
      const [x1, y1] = point(to);
      const colour = current.phase === 'send' ? letterColour(current.i, L.length) : TEAL;
      g.strokeStyle = 'rgba(4, 6, 14, 0.85)';
      g.lineWidth = 5.5;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.strokeStyle = colour;
      g.lineWidth = 3;
      if (current.phase === 'receive') g.setLineDash([7, 5]);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.setLineDash([]);
      // an arrowhead where the jump lands, and a ring where it started
      const length = Math.hypot(x1 - x0, y1 - y0) || 1;
      const [ux, uy] = [(x1 - x0) / length, (y1 - y0) / length];
      const head = Math.max(8, L.font * 0.8);
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
      g.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
      g.closePath();
      g.fill();
      g.strokeStyle = colour;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x0, y0, 5, 0, Math.PI * 2);
      g.stroke();
      // both ends are named, outside the ring
      const name = (value, text, tint) => {
        const a = angle(value);
        const [x, y] = point(value, radius + 9);
        const side = Math.cos(a);
        const align = side > 0.3 ? 'left' : side < -0.3 ? 'right' : 'center';
        const lift = align === 'center' ? Math.sign(Math.sin(a)) * L.font * 0.55 : 0;
        const room = align === 'left' ? L.size - L.pad - x : align === 'right' ? x - L.pad : L.size - 2 * L.pad;
        write(text, x, y + lift, { size: L.font * 0.92, weight: 700, colour: tint, align, max: Math.max(20, room) });
      };
      name(m, `${sim.puzzle.word[current.i]} = ${m}`, INK.text);
      if (c !== m) name(c, String(c), palette.accent);
    }
    g.lineCap = 'butt';
  }

  /** The eavesdropper, in the middle of the ring. */
  function drawSpy(sim, L) {
    const { n, p, q } = sim.key;
    const small = L.font * 0.8;
    const lines = [];
    if (sim.cracked) {
      lines.push([sim.solvedBy === 'you' ? 'you found it' : 'eavesdropper found it', INK.text, 600, small]);
      lines.push([`${n} = ${p} × ${q}`, palette.accent, 700, L.font]);
      lines.push(['every message is readable', INK.text, 500, small]);
    } else if (sim.lockStage < 2) {
      return;
    } else {
      lines.push(['eavesdropper', INK.faint, 600, small]);
      const last = sim.lastDivision;
      if (!sim.cracker && !last) lines.push(['switched off', INK.text, 600, L.font * 0.9]);
      else if (!last) lines.push(['about to divide N', INK.text, 600, L.font * 0.9]);
      else {
        lines.push([`${n} ÷ ${last.divisor}`, INK.text, 700, L.font * 0.95]);
        lines.push([`leaves ${last.remainder}`, INK.warn, 600, L.font * 0.9]);
        lines.push([`${group(sim.tried)} of ${group(sim.most)} tried`, INK.faint, 500, small]);
      }
    }
    const rowHeight = L.font * 1.3;
    let width = 0;
    for (const [text, , weight, size] of lines) {
      g.font = `${weight} ${size}px ${MONO}`;
      width = Math.max(width, g.measureText(text).width);
    }
    width = Math.min(width + 16, L.radius * 1.75);
    const height = lines.length * rowHeight + 10;
    g.fillStyle = 'rgba(8, 11, 22, 0.86)';
    g.strokeStyle = sim.cracked ? palette.accent : 'rgba(163, 174, 203, 0.45)';
    g.lineWidth = sim.cracked ? 2 : 1;
    g.beginPath();
    if (g.roundRect) g.roundRect(L.cx - width / 2, L.cy - height / 2, width, height, 8); else g.rect(L.cx - width / 2, L.cy - height / 2, width, height);
    g.fill();
    g.stroke();
    lines.forEach(([text, colour, weight, size], row) => {
      write(text, L.cx, L.cy - height / 2 + 5 + rowHeight * (row + 0.5), { size, weight, colour, align: 'center', max: width - 10 });
    });
  }

  /** Three rows under the ring: the letters, the numbers sent, the letters that came back. */
  function drawStrip(sim, L) {
    const { word, plain, cipher } = sim.puzzle;
    const { sent, received } = sim.progress;
    const beat = sim.lastBeat;
    const small = L.font * 0.82;
    g.font = `500 ${small}px ${SANS}`;
    const labelWidth = g.measureText('received').width + 8;
    const x0 = L.pad + labelWidth;
    const cell = (L.size - L.pad - x0) / word.length;
    const rowY = (row) => L.stripTop + L.line * (row + 0.5);
    ['message', 'sent', 'received'].forEach((text, row) => write(text, L.pad, rowY(row), { size: small, colour: INK.faint, family: SANS }));
    for (let i = 0; i < word.length; i++) {
      const x = x0 + cell * (i + 0.5);
      const now = beat && beat.i === i && (beat.phase === 'send' || beat.phase === 'receive');
      if (now) {
        const row = beat.phase === 'send' ? 1 : 2;
        g.fillStyle = 'rgba(232, 236, 248, 0.14)';
        g.fillRect(x0 + cell * i + 1.5, L.stripTop + L.line * row + 1, cell - 3, L.line - 2);
      }
      write(`${word[i]} ${plain[i]}`, x, rowY(0), { size: L.font, weight: 700, colour: letterColour(i, word.length), align: 'center', max: cell - 4 });
      if (i < sent) write(String(cipher[i]), x, rowY(1), { size: L.font * 0.92, weight: 600, colour: INK.text, align: 'center', max: cell - 5 });
      else write('·', x, rowY(1), { size: L.font, colour: INK.faint, align: 'center' });
      if (i < received) write(word[i], x, rowY(2), { size: L.font, weight: 700, colour: TEAL, align: 'center' });
      else write('·', x, rowY(2), { size: L.font, colour: INK.faint, align: 'center' });
    }
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
  }

  function paint(sim) {
    if (!surface.size) return;
    beginFrame(surface, palette.bg);
    const L = layout(sim.puzzle.length);
    drawHeader(sim, L);
    drawRing(sim, L, api.getParams());
    drawSpy(sim, L);
    drawStrip(sim, L);
  }

  // ----- the words and panels under the picture
  function renderTable(sim) {
    const { word, plain, cipher, key } = sim.puzzle;
    const { sent, received } = sim.progress;
    const open = sim.lockStage >= LOCK_BEATS;
    tableCaption.textContent = open
      ? `Each letter is a number m. It is sent as m to the power ${key.e}, divided by ${group(key.n)}, keeping the remainder. The same letter always gives the same number.`
      : 'The message waits until the lock is made.';
    tableBody.replaceChildren(...[...word].map((letter, i) => h('tr', {},
      h('th', { scope: 'row' }, letter),
      h('td', {}, String(plain[i])),
      h('td', {}, i < sent ? group(cipher[i]) : '–'),
      h('td', { class: i < received ? 'rsa-back' : null }, i < received ? letter : '–'),
      h('td', {}, i < sent ? (sim.cracked ? letter : `${group(cipher[i])}, unreadable`) : '–'))));
  }

  function renderSecrets(sim) {
    const { p, q, n, lambda, phi, e, d } = sim.key;
    const line = (...text) => h('p', { class: 'hint' }, text);
    if (sim.lockStage < LOCK_BEATS) {
      secretsBody.replaceChildren(line('The lock is not finished yet. Press Play or Step.'));
      return;
    }
    const k = (e * d - 1) / lambda;
    const still = fixedPointCount(sim.key);
    secretsBody.replaceChildren(
      line(h('strong', {}, 'The two primes: '), `p = ${group(p)} and q = ${group(q)}. Multiplied, they give N = ${group(n)}. Multiplying is easy. Going back from N to p and q is the hard direction.`),
      line(h('strong', {}, 'The number λ: '), `the smallest number that both p − 1 = ${group(p - 1)} and q − 1 = ${group(q - 1)} divide, which is ${group(lambda)}. (The 1978 paper used (p − 1) × (q − 1) = ${group(phi)} in its place. Either works.)`),
      line(h('strong', {}, 'The public exponent: '), `e = ${e}. It is the smallest odd number that shares no factor with λ, is large enough that even ${raised(2, e)} is bigger than N, and is not its own partner.`),
      line(h('strong', {}, 'The key: '), `d = ${group(d)}, because e × d = ${group(e * d)} = ${group(k)} × ${group(lambda)} + 1. Finding d takes a few steps of Euclid’s algorithm, but only if you know λ, and λ needs the two primes.`),
      line(h('strong', {}, 'Numbers that never move: '), `${group(still)} of the ${group(n)} numbers encrypt to themselves, 0, 1 and ${group(n - 1)} among them. Every RSA key has at least nine.`),
    );
  }

  function renderMeter(sim, p) {
    const { n, bits } = sim.key;
    const rate = DIVISION_RATES[p.guesses];
    const toyWorst = sim.most / rate;
    const nfsLog = rsaLog10Seconds(p.real, p.cores);
    const trialLog = trialDivisionLog10Seconds(p.real, p.cores + BILLION_LOG10);
    const nfs = describeDuration(nfsLog);
    const trial = describeDuration(trialLog);
    const coreYears = bigNumber(rsaLog10CoreYears(p.real));
    const speedUp = bigNumber(gpuYearLog10CoreYears());
    meterSummary.textContent = `Scale it up: a real ${p.real}-bit key would take about ${nfs}`;
    const line = (...text) => h('p', {}, text);
    meterLines.replaceChildren(
      line(h('strong', {}, 'This toy: '), `N = ${group(n)} has ${bits} bits. Dividing by every prime up to its square root is at most ${plural(sim.most, 'division')}: ${seconds(toyWorst)} at ${rateText(p.guesses)}.`),
      line(h('strong', {}, 'The toy’s method at real size: '), `the square root of a ${p.real}-bit number is about ${bigNumber(trialDivisionLog10(p.real))}. Trying every candidate below it, on ${power(p.cores)} computers that each make a billion divisions a second, would take about ${trial}. Nobody attacks RSA this way.`),
      line(h('strong', {}, 'The best method known: '), `the general number field sieve. In ${RSA_RECORD.year} a team factored an ${RSA_RECORD.bits}-bit number with it and measured the work at about ${group(RSA_RECORD.coreYears)} core-years. Scaling that by the sieve’s formula gives about ${coreYears} core-years for ${p.real} bits, which is about ${nfs} with ${power(p.cores)} cores.`),
      line(h('strong', {}, 'Assumed: '), 'the formula leaves out a term the theory does not pin down, the enormous memory needed is ignored, and no better method is found. Trust the figure to an order of magnitude at best. The number of cores is yours to choose, not a measurement.'),
      line(h('strong', {}, 'Since then: '), `in September ${RSA_GPU_RECORD.year} an ${RSA_GPU_RECORD.bits}-bit RSA number was factored with the same method on graphics processors, reported as about ${RSA_GPU_RECORD.gpuYears} GPU-years. This scale puts ${RSA_GPU_RECORD.bits} bits at about ${bigNumber(rsaLog10CoreYears(RSA_GPU_RECORD.bits))} core-years, so one of those processors did the work of roughly ${speedUp} of the ${RSA_RECORD.year} cores. Counting in such processors would shorten every figure here by two or three powers of ten.`),
      line(`A ${p.real}-bit key is not 2${superscript(p.real)} guesses of work, because nobody tries RSA keys one by one. A large, reliable quantum computer running Shor’s algorithm would factor N quickly at any of these sizes. No such machine has been built.`),
    );
    if (!meter.open) return;
    const width = Math.max(200, Math.floor(meterCanvas.clientWidth));
    const height = meterHeight(3);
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
        { log10Seconds: nfsLog, label: `${p.real} bits, best method known: ${nfs}`, colour: palette.accent },
        { log10Seconds: trialLog, label: `${p.real} bits, the toy’s method: ${trial}`, colour: INK.warn },
        { log10Seconds: Math.log10(toyWorst), label: `this toy: ${seconds(toyWorst)}`, colour: TEAL },
      ],
      colours: { text: INK.text, faint: INK.text, line: INK.line },
    });
    meterCanvas.setAttribute('aria-label', `A ruler of time from a microsecond to far beyond the age of the universe, marked at 1 second, 1 day, a lifetime, 18 million years and the age of the universe. This toy sits at ${seconds(toyWorst)}. A real ${p.real}-bit key with 10 to the power ${p.cores} cores sits at ${realTime(p, { spoken: true })} by the best method known, and at ${realTrialTime(p, { spoken: true })} by the toy’s method, which is off the end of the ruler when it is longer than 10 to the power 80 seconds.`);
  }

  let shownWords = '';
  let shownSecrets = '';
  let shownMeter = '';
  function renderWords(sim) {
    const p = api.getParams();
    const key = sim.key;
    const words = `${sim.beats}|${sim.tried}|${sim.solvedBy}|${sim.hand.length}|${sim.cracker}|${key.n}|${api.getSeed()}`;
    if (words !== shownWords) {
      shownWords = words;
      banner.textContent = bannerText(sim);
      banner.dataset.by = sim.solvedBy;
      guessLabel.textContent = sim.lockStage >= 2 ? `Guess a factor of N = ${group(key.n)}` : 'Guess a factor of N';
      renderTable(sim);
    }
    const secretsKey = `${secrets.open}|${key.n}|${sim.lockStage >= LOCK_BEATS}`;
    if (secrets.open && secretsKey !== shownSecrets) {
      shownSecrets = secretsKey;
      renderSecrets(sim);
    }
    const meterKey = `${meter.open}|${key.n}|${p.guesses}|${p.real}|${p.cores}|${palette.id}`;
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
      // phase changes of the first round and the result are announced; single beats are not
      if (event?.win === 'machine') api.announce(bannerText(sim));
      const beat = event?.beat;
      if (!beat || beat.round > 0) return;
      if (beat.phase === 'lock' && beat.stage === LOCK_BEATS - 1) api.announce(`The lock is made: N = ${group(sim.key.n)}, e = ${sim.key.e}. Sending starts.`, { quiet: true });
      else if (beat.phase === 'receive' && beat.i === 0) api.announce('Every letter is sent. The owner of the key now turns the numbers back.', { quiet: true });
      else if (beat.phase === 'rest') api.announce(`The message arrived: “${sim.puzzle.word}”. It will be sent again.`, { quiet: true });
    },
    paletteChanged(next) {
      palette = next;
      shownMeter = '';
      api.requestDraw();
    },
    simChanged() {
      shownWords = shownSecrets = shownMeter = '';
      guessResult.textContent = '';
      api.requestDraw();
    },
  };
}

/**
 * Music. The message is a tune: each letter has a note. Sending a letter plays its note on the
 * left and the note of its encrypted number on the right. Receiving plays the letter's note
 * again, so the tune is heard scrambled and then restored.
 */
export const rsaMusic = {
  hint: 'Left: the message. Right: the numbers that travel. If you hear nothing on iPhone, turn the volume up.',
  mappings: [
    { from: 'A letter being sent', to: 'Its own note on the left, a (low) to z (high), quietly' },
    { from: 'The encrypted number that travels', to: 'A bright note on the right: the number divided by 15 leaves a remainder that picks the pitch' },
    { from: 'A letter received and decrypted', to: 'The letter’s own note again, clearly: the tune comes back' },
    { from: 'A division by the eavesdropper that leaves a remainder', to: 'A short quiet tick' },
    { from: 'A factor found', to: 'A chord. After that the eavesdropper sings along with every letter' },
    { from: 'Each step of making the lock', to: 'A low note' },
  ],
  notes(event) {
    if (!event) return null;
    const notes = [];
    const beat = event.beat;
    if (beat?.phase === 'lock') notes.push({ degree: beat.stage === LOCK_BEATS - 1 ? 2 : 0, gain: 0.24, pan: 0, timbre: 0.4, length: 0.4 });
    if (beat?.phase === 'send') {
      const degree = 1 + Math.floor(((beat.m - 2) * 13) / 25);
      notes.push({ degree, gain: beat.read ? 0.26 : 0.16, pan: beat.read ? 0 : -0.6, timbre: 0.15, length: 0.3 });
      notes.push({ degree: residueToDegree(beat.c, 15), gain: 0.24, pan: 0.6, timbre: 0.75, length: 0.2 });
    }
    if (beat?.phase === 'receive') notes.push({ degree: 1 + Math.floor(((beat.m - 2) * 13) / 25), gain: 0.3, pan: -0.3, timbre: 0.3, length: 0.34 });
    if (event.miss) notes.push({ degree: 10 + residueToDegree(event.miss.remainder, 5), gain: 0.06, pan: 0.2, timbre: 0.1, length: 0.06 });
    if (event.hand && !event.hand.hit) notes.push({ degree: 10 + residueToDegree(event.hand.remainder, 5), gain: 0.1, pan: -0.2, timbre: 0.1, length: 0.08 });
    if (event.win) notes.push({ degree: 5, gain: 0.34, pan: -0.25, timbre: 0.6, length: 0.7 }, { degree: 7, gain: 0.34, pan: 0, timbre: 0.6, length: 0.7 }, { degree: 9, gain: 0.34, pan: 0.25, timbre: 0.6, length: 0.7 });
    return notes.length ? notes : null;
  },
};

export const tinyRsaLab = {
  id: 'tiny-rsa',
  basic: ['size', 'cracker', 'guesses'],
  title: 'RSA with tiny primes',
  stageLabel: 'A ring with a point for every number from 0 to N minus 1. Each letter sent is drawn as a jump across the ring, from its number to its encrypted number, and each letter received as a jump back. In the middle, the eavesdropper’s latest division. Above, the public and secret numbers. Below, the message, the numbers sent and the letters received.',
  defaultSeed: '3233',
  stepSeconds: (p) => 1 / p.beat, // exactly one beat: one letter sent or received
  stepLabel,
  seedHint: 'The seed picks the two primes and the message. The same seed and size always make the same lock. New seed makes a new one.',
  viewHint: 'The top of the ring is 0 and the numbers run clockwise. Ringed dots are numbers that encryption leaves where they are.',

  params: [
    {
      id: 'size', label: 'Size of the public number N', min: MIN_BITS, max: MAX_BITS, step: 1, value: 8,
      format: (v) => `${v} bits`,
      hint: (p) => `N is a number between ${group(2 ** (p.size - 1))} and ${group(2 ** p.size - 1)}: the product of two primes. ${p.size <= 8 ? 'Small enough to factor in your head, or nearly.' : p.size <= 14 ? 'Hard by hand, quick for a machine.' : 'Hopeless by hand, and still instant for a machine.'} Real keys have 2,048 bits or more.`,
    },
    {
      id: 'beat', label: 'Letters per second', min: 1, max: MAX_BEAT, step: 1, value: 3,
      format: (v) => `${v} a second`,
      hint: () => 'How fast letters are sent and received. Step always does exactly one.',
    },
    {
      id: 'cracker', label: 'Eavesdropper running', type: 'toggle', value: true,
      hint: (p) => (p.cracker ? 'The eavesdropper divides N by 2, 3, 5, 7 and so on, one prime after another, until a division is exact.' : 'The eavesdropper is off. Only your own guesses are tested.'),
    },
    {
      id: 'guesses', label: 'Eavesdropper’s speed', min: 0, max: DIVISION_RATES.length - 1, step: 1, value: 0,
      format: rateText,
      hint: (p) => `An N of ${p.size} bits has a square root below ${group(Math.ceil(Math.sqrt(2 ** p.size)))}, so there are at most ${plural(primeCountBelowRoot(p.size), 'prime')} to try: ${seconds(primeCountBelowRoot(p.size) / DIVISION_RATES[p.guesses])} at this speed.`,
    },
    {
      id: 'map', label: 'Show every number’s jump', type: 'toggle', value: true,
      visible: (p) => p.size <= 8,
      hint: (p) => (p.map ? 'A faint line joins every number to the number it encrypts to. Ringed dots are numbers that do not move.' : 'Only the letters of the message are drawn.'),
    },
    {
      id: 'real', label: 'Real RSA size', min: 512, max: 4096, step: 512, value: 4096,
      format: (v) => `${group(v)} bits`,
      hint: (p) => `${p.real === 512 ? 'A number this size was first factored in public in 1999. ' : p.real === 1024 ? 'No 1024-bit RSA key has been factored in public, but NIST no longer approves the size. ' : p.real === 2048 ? 'NIST rates this about as strong as a 112-bit key of the kind searched in Crack the key. ' : p.real === 3072 ? 'NIST rates this about as strong as a 128-bit key of the kind searched in Crack the key. ' : ''}By the best method known, with ${power(p.cores)} cores, factoring it would take about ${realTime(p)}. Nothing is factored here: this is arithmetic, shown on the meter under the picture.`,
    },
    {
      id: 'cores', label: 'Real attacker’s computers', min: 3, max: 12, step: 1, value: 9,
      format: (v) => `${power(v)} cores`,
      hint: (p) => `An assumption you choose, not a measurement. ${p.cores <= 6 ? 'From a thousand cores to a million: one cluster, up to a very large data centre.' : p.cores < 9 ? 'Many large data centres working together.' : p.cores === 9 ? 'A billion cores is about one for every eight people alive.' : 'More than one core for every person alive.'}`,
    },
  ],

  actions: [
    { id: 'guess', label: 'Guess a factor', hint: 'Go to the box under the picture and type a number', run: () => ui.focusGuess?.() },
  ],

  presets: [
    { label: 'Tiny lock', params: { size: 6, beat: 2, guesses: 0 }, note: 'N has only 6 bits, so it is below 64. Find its two prime factors in your head before the eavesdropper does.' },
    { label: 'Eight bits', params: { size: 8, beat: 3, guesses: 0 }, note: 'The starting point: N is below 256 and the eavesdropper needs at most 6 divisions, one a second.' },
    { label: 'Find the factors', params: { size: 12, beat: 3, guesses: 0 }, note: 'N is in the thousands. The eavesdropper is slow, one division a second for at most 18, so you have time to try some numbers yourself.' },
    { label: 'Hard for you, easy for it', params: { size: 20, beat: 3, guesses: 6 }, note: 'N is around a million. By hand it is hopeless. At 64 divisions a second the eavesdropper needs under 3 seconds.' },
    { label: 'Listen to the scramble', params: { size: 8, beat: 4, cracker: false }, note: 'The eavesdropper is off. Turn Sound on: the tune on the left is the message, the notes on the right are what travels, and the tune comes back when it is received.' },
    { label: 'A real key', params: { size: 24, beat: 3, guesses: 8, real: 4096, cores: 9 }, note: `The biggest toy here falls in about 2 seconds. A real 4096-bit key, by the best method known and with a billion cores, would take about ${describeDuration(rsaLog10Seconds(4096, 9))}. Open “Scale it up” under the picture.` },
    { label: 'A size now retired', params: { size: 8, beat: 3, real: 1024, cores: 6 }, note: `1024 bits and a million cores: about ${describeDuration(rsaLog10Seconds(1024, 6))} by this estimate. No such key has been factored in public, but it is within reach of a very large effort, and NIST no longer approves the size.` },
  ],

  readouts: [
    { id: 'lock', label: 'Public key', primary: true },
    { id: 'spy', label: 'Eavesdropper' },
    { id: 'seen', label: 'What the eavesdropper sees' },
    { id: 'real', label: 'Real key would take' },
  ],
  readout(sim, params) {
    const { n, e, p, q } = sim.key;
    const { sent } = sim.progress;
    const seen = sent === 0 ? (sim.cracked ? 'reading along' : 'nothing sent yet')
      : sim.cracked ? `“${sim.puzzle.word.slice(0, sent)}”`
        : sim.puzzle.cipher.slice(0, sent).join(' ');
    return {
      lock: sim.lockStage < 2 ? 'not made yet' : sim.lockStage < 3 ? `N = ${group(n)}` : `N = ${group(n)}, e = ${e}`,
      spy: sim.cracked ? `${sim.solvedBy === 'you' ? 'you found' : 'found'} ${group(p)} × ${group(q)}` : !sim.cracker && sim.tried === 0 ? 'switched off' : `tried ${group(sim.tried)} of ${group(sim.most)} at most`,
      seen,
      real: realTime(params),
    };
  },

  describe: (p, seed) => `RSA · N of ${p.size} bits · seed ${seed}`,

  createSim: ({ seed, params }) => createRsa({ seed, params }),
  createView,
  music: rsaMusic,
  explore: tinyRsaExplore,
};

/** How many primes lie at or below the square root of the largest number with this many bits. */
const rootPrimes = new Map();
function primeCountBelowRoot(bits) {
  if (!rootPrimes.has(bits)) {
    const top = Math.floor(Math.sqrt(2 ** bits - 1));
    let count = 0;
    for (let v = 2; v <= top; v++) {
      let prime = true;
      for (let d = 2; d * d <= v && prime; d++) if (v % d === 0) prime = false;
      if (prime) count++;
    }
    rootPrimes.set(bits, count);
  }
  return rootPrimes.get(bits);
}
export { primeCountBelowRoot };
