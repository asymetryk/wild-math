// Portable piece files: a saved piece written out as JSON so it can move to another browser
// or device, and read back in with every field checked. No DOM, so this is tested in Node.

import { cleanThumb } from './store.js';
import { cleanCamera, cleanSound, isShallow } from './session.js';

export const PIECE_FORMAT = 'wildmath-pieces';
export const PIECE_FORMAT_VERSION = 1;
export const APP_VERSION = '0.2.0';
export const MAX_FILE_CHARS = 4_000_000;
export const MAX_PIECES_PER_FILE = 200;
const MAX_STATE_CHARS = 1_500_000;

/** The object written to a .wildmath.json file. */
export function exportPieces(entries, { now = Date.now() } = {}) {
  return {
    format: PIECE_FORMAT,
    formatVersion: PIECE_FORMAT_VERSION,
    app: `wild-math ${APP_VERSION}`,
    exportedAt: new Date(now).toISOString(),
    pieces: entries.map((entry) => ({
      name: entry.name,
      lab: entry.lab,
      savedAt: entry.savedAt,
      thumb: entry.thumb ?? null,
      session: entry.session,
    })),
  };
}

/** A safe file name for one piece or a whole collection. */
export function pieceFileName(entries) {
  const slug = (text) => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const stem = entries.length === 1 ? slug(entries[0].name) || 'piece' : `${entries.length}-pieces`;
  return `wild-math-${stem}.wildmath.json`;
}

function cleanParams(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
  const out = {};
  for (const [id, value] of Object.entries(params)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(id)) continue;
    const type = typeof value;
    if ((type === 'number' && Number.isFinite(value)) || type === 'boolean') out[id] = value;
    else if (type === 'string') out[id] = value.slice(0, 64);
  }
  return out;
}

function readPiece(raw, isKnownLab) {
  if (!raw || typeof raw !== 'object') return null;
  const session = raw.session;
  if (!session || typeof session !== 'object') return null;
  if (typeof raw.lab !== 'string' || !isKnownLab(raw.lab) || session.lab !== raw.lab) return null;
  if (session.v !== 1 && session.v !== 2) return null;
  if (typeof session.seed !== 'string' || session.seed === '') return null;
  const params = cleanParams(session.params);
  if (!params) return null;
  let state = session.state ?? null;
  if (!isShallow(state)) return null;
  try {
    const text = JSON.stringify(state);
    if (text.length > MAX_STATE_CHARS) return null;
    state = JSON.parse(text); // a plain copy: nothing but data comes through
  } catch {
    return null;
  }
  const savedAt = Number(raw.savedAt);
  return {
    name: String(raw.name ?? '').trim().slice(0, 60) || 'Untitled',
    lab: raw.lab,
    savedAt: Number.isFinite(savedAt) ? savedAt : null,
    thumb: cleanThumb(raw.thumb),
    session: {
      v: 2,
      lab: raw.lab,
      seed: session.seed.slice(0, 32),
      params,
      paused: true,
      state,
      palette: typeof session.palette === 'string' ? session.palette.slice(0, 32) : null,
      camera: cleanCamera(session.camera),
      sound: cleanSound(session.sound),
    },
  };
}

/** Values that cannot even be turned into text or a number count as a damaged piece. */
function cleanPiece(raw, isKnownLab) {
  try {
    return readPiece(raw, isKnownLab);
  } catch {
    return null;
  }
}

/**
 * Read the text of a piece file. Never throws.
 * Returns { ok: true, pieces, skipped } or { ok: false, error } with a message for the person.
 * Each lab checks the parameters and state again against its own ranges when a piece is opened.
 */
export function parsePieces(text, { isKnownLab }) {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, error: 'That file is empty.' };
  if (text.length > MAX_FILE_CHARS) return { ok: false, error: 'That file is too large to be a Wild Math piece.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not a Wild Math piece: it could not be read as JSON.' };
  }
  if (!data || typeof data !== 'object' || data.format !== PIECE_FORMAT) {
    return { ok: false, error: 'That file is not a Wild Math piece.' };
  }
  if (!Number.isInteger(data.formatVersion) || data.formatVersion < 1) {
    return { ok: false, error: 'That file is not a Wild Math piece.' };
  }
  if (data.formatVersion > PIECE_FORMAT_VERSION) {
    return { ok: false, error: 'That file was made by a newer version of Wild Math and cannot be opened here.' };
  }
  if (!Array.isArray(data.pieces) || data.pieces.length === 0) {
    return { ok: false, error: 'That file holds no pieces.' };
  }
  if (data.pieces.length > MAX_PIECES_PER_FILE) {
    return { ok: false, error: `That file holds more than ${MAX_PIECES_PER_FILE} pieces.` };
  }
  const pieces = data.pieces.map((p) => cleanPiece(p, isKnownLab)).filter(Boolean);
  const skipped = data.pieces.length - pieces.length;
  if (pieces.length === 0) {
    return { ok: false, error: 'None of the pieces in that file could be read. They may be damaged or from a lab that is not here yet.' };
  }
  return { ok: true, pieces, skipped };
}

/** Store every piece from a parsed file. Returns counts for the message shown afterwards. */
export function importPieces(store, pieces) {
  let added = 0;
  let withoutThumb = 0;
  let stopped = null;
  const entries = [];
  // Oldest first, so the newest piece in the file ends up at the top of the list.
  for (const piece of [...pieces].reverse()) {
    const { entry, reason } = store.importPiece(piece);
    if (!entry) { stopped = reason; break; }
    added++;
    entries.push(entry);
    if (reason === 'no-thumb') withoutThumb++;
  }
  return { added, withoutThumb, stopped, entries };
}

/** One sentence describing what an import did. */
export function importMessage({ added, withoutThumb, stopped }, skipped = 0) {
  const parts = [];
  if (added > 0) parts.push(`Imported ${added} ${added === 1 ? 'piece' : 'pieces'}.`);
  if (skipped > 0) parts.push(`${skipped} could not be read and ${skipped === 1 ? 'was' : 'were'} skipped.`);
  if (withoutThumb > 0) parts.push('Storage is nearly full, so some came in without a thumbnail.');
  if (stopped === 'full') parts.push(added > 0 ? 'Then this browser ran out of storage. Delete some pieces and import the file again for the rest.' : 'Nothing was imported: this browser\u2019s storage is full. Delete some pieces first.');
  if (stopped === 'limit') parts.push('The list is full (60 pieces). Delete some and import again for the rest.');
  return parts.join(' ');
}
