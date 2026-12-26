// Local saves. Everything stays in this browser's localStorage; nothing is sent anywhere.
// Two kinds of record:
//   session — one per lab, written automatically, restored when the page reloads
//   saves   — named pieces the person chose to keep, listed in the lab and in the gallery
//
// Browser storage is small (about 5 MB per site, shared by every lab) and the browser may
// clear it. Pieces worth keeping should also be exported to a file: see pieces.js.

import { isShallow } from './session.js';

export const MAX_SAVES = 60;
const SAVE_ID = /^[\w-]+$/; // ids go into links
const MAX_THUMB_CHARS = 60000;

/** A stand-in used when localStorage is blocked (private mode, embedded frames). */
export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

/** The browser's localStorage if it really works, otherwise memory that lasts until reload. */
export function browserStorage() {
  try {
    const probe = 'wildmath:probe';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return { storage: globalThis.localStorage, persistent: true };
  } catch {
    return { storage: memoryStorage(), persistent: false };
  }
}

/** Only small inline pictures are kept as thumbnails. Anything else is dropped. */
export function cleanThumb(thumb) {
  if (typeof thumb !== 'string' || thumb.length > MAX_THUMB_CHARS) return null;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(thumb) ? thumb : null;
}

export function createStore(storage, { namespace = 'wildmath:v1', now = () => Date.now() } = {}) {
  const key = (name) => `${namespace}:${name}`;
  const cleanName = (name) => String(name ?? '').trim().slice(0, 60) || 'Untitled';

  function read(name, fallback) {
    try {
      const text = storage.getItem(key(name));
      return text == null ? fallback : JSON.parse(text);
    } catch {
      return fallback; // unreadable or corrupt: behave as if nothing was stored
    }
  }

  function write(name, value) {
    try {
      storage.setItem(key(name), JSON.stringify(value));
      return true;
    } catch {
      return false; // storage full or blocked
    }
  }

  /** Names, dates and pictures are checked on the way out too: storage may have been changed by hand. */
  function allSaves() {
    const list = read('saves', []);
    if (!Array.isArray(list)) return [];
    return list.filter((s) => s && typeof s.id === 'string' && SAVE_ID.test(s.id) && typeof s.lab === 'string' && isShallow(s)).map((s) => ({
      ...s,
      name: cleanName(typeof s.name === 'string' ? s.name : ''),
      savedAt: Number.isFinite(s.savedAt) ? s.savedAt : 0,
      thumb: cleanThumb(s.thumb),
    }));
  }

  /** Add an entry at the top. If storage refuses it with a thumbnail, try once more without. */
  function add(list, entry) {
    if (list.length >= MAX_SAVES) return { entry: null, reason: 'limit' };
    if (write('saves', [entry, ...list])) return { entry, reason: null };
    if (entry.thumb) {
      const bare = { ...entry, thumb: null };
      if (write('saves', [bare, ...list])) return { entry: bare, reason: 'no-thumb' };
    }
    return { entry: null, reason: 'full' };
  }

  function freshId(list, labId, stamp) {
    let id = `${labId}-${stamp.toString(36)}`;
    for (let n = 2; list.some((s) => s.id === id); n++) id = `${labId}-${stamp.toString(36)}-${n}`;
    return id;
  }

  const api = {
    saveSession: (labId, session) => write(`session:${labId}`, session),
    loadSession: (labId) => read(`session:${labId}`, null),
    clearSession(labId) {
      try { storage.removeItem(key(`session:${labId}`)); } catch { /* nothing to clear */ }
    },

    /** Named saves, newest first. Pass a lab id to list one lab only. */
    listSaves(labId) {
      const list = allSaves();
      return labId ? list.filter((s) => s.lab === labId) : list;
    },

    /**
     * Keep a named piece. Always adds a new entry; nothing is ever overwritten.
     * Returns { entry, reason }. entry is null when it could not be stored; reason is then
     * 'full' (storage refused it) or 'limit' (the list is at MAX_SAVES). reason 'no-thumb'
     * means it was stored, but only after dropping the thumbnail to make it fit.
     */
    saveDetailed(labId, name, session, { thumb = null, remixOf = null } = {}) {
      const list = allSaves();
      const stamp = now();
      return add(list, {
        id: freshId(list, labId, stamp),
        lab: labId,
        name: cleanName(name),
        savedAt: stamp,
        thumb: cleanThumb(thumb),
        remixOf: typeof remixOf === 'string' ? remixOf : null,
        session,
      });
    },

    /** As saveDetailed, returning just the stored entry or null. */
    save(labId, name, session, extra) {
      return api.saveDetailed(labId, name, session, extra).entry;
    },

    /** Copy a piece under a new id so it can be changed while the original stays as it was. */
    remix(id) {
      const original = allSaves().find((s) => s.id === id);
      if (!original) return { entry: null, reason: 'missing' };
      const base = original.name.replace(/ \(remix(?: \d+)?\)$/, '');
      return api.saveDetailed(original.lab, `${base.slice(0, 50)} (remix)`, structuredClone(original.session), {
        thumb: original.thumb, remixOf: original.id,
      });
    },

    /** Store a piece that came from a file. It always gets a new id. */
    importPiece(piece) {
      return api.saveDetailed(piece.lab, piece.name, piece.session, { thumb: piece.thumb, remixOf: null });
    },

    getSave(id) {
      return allSaves().find((s) => s.id === id) ?? null;
    },

    deleteSave(id) {
      const list = allSaves();
      const next = list.filter((s) => s.id !== id);
      if (next.length === list.length) return false;
      return write('saves', next);
    },

    /** Roughly how much of the browser's allowance the saved pieces use. */
    usage() {
      let chars = 0;
      try {
        chars = (storage.getItem(key('saves')) ?? '').length;
      } catch { /* blocked storage counts as empty */ }
      return { pieces: allSaves().length, bytes: chars * 2, limit: MAX_SAVES };
    },
  };
  return api;
}
