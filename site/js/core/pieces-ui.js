// The list of saved pieces with its tools, shared by every lab page and the gallery:
// thumbnails, open, remix, export to a file, import from a file, delete, and a plain
// explanation of what browser storage can and cannot do.

import { h, formatDate, confirmButton } from './dom.js';
import { exportPieces, pieceFileName, parsePieces, importPieces, importMessage, MAX_FILE_CHARS } from './pieces.js';
import { downloadText, readFileText } from './capture.js';
import { labById } from './registry.js';

const isKnownLab = (id) => Boolean(labById(id));

/**
 * @param {object} options
 * @param {object} options.store        from createStore
 * @param {boolean} options.persistent  false when the browser is blocking storage
 * @param {string} [options.labId]      list one lab's pieces only (lab pages); omit for all (gallery)
 * @param {(entry) => string} [options.openHref]  link target for opening a piece (gallery)
 * @param {(entry) => void} [options.onOpen]      or a handler that opens it in place (lab pages)
 * @param {(entry) => string} [options.remixHref]
 * @param {(entry) => void} [options.onRemix]
 * @param {(text: string) => void} options.announce
 * @param {string} options.emptyText
 */
export function createPiecesPanel({ store, persistent, labId, openHref, onOpen, remixHref, onRemix, announce, emptyText }) {
  const list = h('ul', { class: 'saves' });
  const usage = h('p', { class: 'hint', 'data-role': 'usage' });
  const fileInput = h('input', {
    type: 'file', accept: '.json,.wildmath.json,application/json', hidden: true,
    onchange: async () => {
      const file = fileInput.files?.[0];
      fileInput.value = ''; // so picking the same file again still fires
      if (file) announce(await importFile(file));
    },
  });
  const exportAll = h('button', {
    type: 'button', class: 'btn', onclick: () => {
      const entries = store.listSaves(labId);
      if (entries.length) exportEntries(entries);
    },
  }, labId ? 'Export these' : 'Export all');
  const tools = h('div', { class: 'row wrap piece-tools' },
    h('button', { type: 'button', class: 'btn', onclick: () => fileInput.click() }, 'Import file'),
    exportAll, fileInput);

  const about = h('details', { class: 'about-storage' },
    h('summary', {}, 'Where saved pieces live, and the limits'),
    h('div', { class: 'about-body' },
      h('p', {}, persistent
        ? 'Saved pieces are kept in this browser, on this device only. Nothing is uploaded and there is no account.'
        : 'This browser is blocking storage (private browsing does this), so pieces last only until this page is closed or reloaded. Export anything you want to keep.'),
      h('ul', {},
        h('li', {}, 'They do not follow you to another browser, phone or computer. To move a piece, export it to a file and import that file there.'),
        h('li', {}, 'Clearing site data or browsing history deletes them. Private windows forget them when closed, and Safari on iPhone may clear a site you have not opened for a few weeks.'),
        h('li', {}, 'Space is small: about 5 MB for the whole site, and the list holds at most 60 pieces. If it fills up, a save is refused and nothing already saved is lost.'),
        h('li', {}, 'An exported file is the durable copy. It holds the settings, seed, exact state, palette, view and sound settings, and a small thumbnail.')),
      usage));

  function exportEntries(entries) {
    const text = JSON.stringify(exportPieces(entries));
    downloadText(text, pieceFileName(entries));
    announce(entries.length === 1 ? `Exported “${entries[0].name}” to a file.` : `Exported ${entries.length} pieces to one file.`);
  }

  /** Read one picked file into storage. Returns the sentence to show. */
  async function importFile(file) {
    const { text, error } = await readFileText(file, MAX_FILE_CHARS);
    if (error === 'too-large') return 'That file is too large to be a Wild Math piece.';
    if (error) return 'That file could not be read.';
    return importText(text);
  }

  function importText(text) {
    const parsed = parsePieces(text, { isKnownLab });
    if (!parsed.ok) return `Nothing imported. ${parsed.error}`;
    const result = importPieces(store, parsed.pieces);
    render();
    return importMessage(result, parsed.skipped) || 'Nothing imported.';
  }

  function row(entry) {
    const lab = labById(entry.lab);
    const picture = entry.thumb
      ? h('img', { class: 'thumb', src: entry.thumb, alt: '', width: 56, height: 56, loading: 'lazy' })
      : h('span', { class: 'thumb blank', 'aria-hidden': 'true' });
    const label = h('span', { class: 'save-text' },
      h('span', { class: 'save-name' }, entry.name),
      h('span', { class: 'save-date' }, labId ? formatDate(entry.savedAt) : `${lab?.title ?? entry.lab} · ${formatDate(entry.savedAt)}`));
    const open = openHref
      ? h('a', { class: 'save-open', href: openHref(entry) }, picture, label)
      : h('button', { type: 'button', class: 'save-open', onclick: () => onOpen(entry) }, picture, label);
    const remix = remixHref
      ? h('a', { class: 'btn quiet', href: remixHref(entry), 'aria-label': `Remix ${entry.name}` }, 'Remix')
      : h('button', { type: 'button', class: 'btn quiet', 'aria-label': `Remix ${entry.name}`, onclick: () => onRemix(entry) }, 'Remix');
    return h('li', { class: 'piece', 'data-id': entry.id },
      open,
      h('div', { class: 'piece-actions' },
        remix,
        h('button', { type: 'button', class: 'btn quiet', 'aria-label': `Export ${entry.name} to a file`, onclick: () => exportEntries([entry]) }, 'Export'),
        confirmButton('Delete', {
          ariaLabel: `Delete ${entry.name}`,
          onconfirm: () => {
            store.deleteSave(entry.id);
            render();
            announce(`Deleted “${entry.name}”.`);
          },
        })));
  }

  function render() {
    const entries = store.listSaves(labId).filter((entry) => labById(entry.lab)?.status === 'live');
    exportAll.disabled = entries.length === 0;
    list.replaceChildren(...(entries.length
      ? entries.map(row)
      : [h('li', { class: 'empty' }, emptyText)]));
    const { pieces, bytes, limit } = store.usage();
    const kb = bytes / 1024;
    usage.textContent = `Right now: ${pieces} of ${limit} pieces, using about ${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB.`;
  }

  render();
  return { list, tools, about, render, importText, importFile, exportEntries };
}

/** The sentence to show after a save attempt, from the store's { entry, reason }. */
export function saveMessage({ entry, reason }) {
  if (entry && reason === 'no-thumb') return `Saved “${entry.name}” without a thumbnail, because this browser’s storage is nearly full. Export and delete some pieces to make room.`;
  if (entry) return `Saved “${entry.name}”.`;
  if (reason === 'limit') return 'Not saved: the list is full at 60 pieces. Export the ones you want to keep, delete some, then save again.';
  return 'Not saved: this browser’s storage is full or blocked. Export the pieces you want to keep, delete some, then save again. Nothing already saved was lost.';
}
