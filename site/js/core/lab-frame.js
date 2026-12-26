// The reusable lab frame. A lab supplies a definition (see docs/LAB_CONTRACT.md) and the
// frame supplies everything around it: play, pause, step, reset, sliders, presets, seed,
// sound switch, local saves, restore after reload, keyboard shortcuts and the lesson panel.

import { createStore, browserStorage } from './store.js';
import { createAudio } from './audio.js';
import { createClock, normalizeParams, clampParam, makeSession, readSession, cleanSound } from './session.js';
import { normalizeSeed, randomSeed } from './rng.js';
import { h } from './dom.js';
import { PALETTES, DEFAULT_PALETTE, paletteById } from './palettes.js';
import { captureThumb, canvasToPng, downloadBlob } from './capture.js';
import { createPiecesPanel, saveMessage } from './pieces-ui.js';
import { createSequencer, createNoteLog, SCALE_LIST, noteName } from './music.js';
import { clipToWav } from './synth.js';
import { decodeLink, encodeLink } from './explore.js';
import { renderExplore } from './explorer.js';
import { LABS } from './registry.js';
import { createGuide } from './guide.js';

export { h };

const DT = 1 / 120; // seconds per simulation step
const AUTOSAVE_MS = 2000;
const AWAY_MS = 30 * 60 * 1000; // a hidden tab counts as left after half an hour
const READOUT_MS = 100;

export function mountLab(root, lab) {
  const { storage, persistent } = browserStorage();
  const store = createStore(storage);
  const audio = createAudio();
  const clock = createClock({ dt: DT });
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let seed = normalizeSeed(lab.defaultSeed);
  let params = normalizeParams(lab.params);
  let palette = paletteById(lab.defaultPalette ?? DEFAULT_PALETTE);
  let sound = cleanSound(lab.defaultSound);
  let paused = reducedMotion;
  let sim = null;
  let view = null;
  let dirty = true; // the picture needs redrawing
  let changed = false; // the session needs saving
  let lastFrame = 0;
  let lastReadout = 0;
  let lastAutosave = 0;

  // ---------- what to open: a named save from the URL, a remix of one, the last session, or defaults
  let restoredState = null;
  let restoredCamera = null;
  let openedMessage = null;
  const query = new URLSearchParams(location.search);
  const openId = query.get('open');
  const remixId = query.get('remix');
  let fromSave = null;
  let remixing = false;
  if (remixId) {
    // Copy first, then open the copy: the original is never touched.
    const copy = store.remix(remixId);
    fromSave = copy.entry;
    remixing = Boolean(fromSave);
    if (!fromSave) openedMessage = copy.reason === 'missing' ? 'That piece is no longer saved here.' : saveMessage(copy);
  } else if (openId) {
    fromSave = store.getSave(openId);
    if (!fromSave) openedMessage = 'That piece is no longer saved here.';
  }
  // A lab opened from the gallery starts from the beginning: nobody was watching while it
  // was closed. The last visit's run is kept and offered as "Continue where you left off".
  // A reload of the page is different: that restores the run in progress.
  const arrivedBy = globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type ?? 'navigate';
  const lastRun = fromSave ? null : store.loadSession(lab.id);
  const lastRunReadable = Boolean(lastRun && readSession(lastRun, { labId: lab.id, specs: lab.params }));
  let earlierRun = !fromSave && arrivedBy !== 'reload' && lastRunReadable ? lastRun : null;
  let keepEarlier = Boolean(earlierRun);
  const stored = earlierRun ? null : readSession(fromSave ? fromSave.session : lastRun, {
    labId: lab.id,
    specs: lab.params,
  });
  if (stored) {
    seed = normalizeSeed(stored.seed, lab.defaultSeed);
    params = stored.params;
    paused = fromSave ? !remixing || reducedMotion : stored.paused;
    restoredState = stored.state;
    restoredCamera = stored.camera;
    if (stored.palette) palette = paletteById(stored.palette);
    sound = stored.sound;
    if (fromSave) {
      openedMessage = remixing
        ? `Remixing “${fromSave.name}”. Change anything: the original stays as it was.`
        : `Opened “${fromSave.name}”. Paused: press Play to continue.`;
    }
  }
  if (openId || remixId) {
    // Drop ?open=… so a reload restores the session in progress instead of reopening the save.
    history.replaceState(null, '', location.pathname + location.hash);
  }
  // A settings link (#seed=…&p.name=…) wins over the stored session: it starts a fresh run
  // from its seed. The hash is then dropped so a reload continues that run.
  const linked = fromSave ? null : decodeLink(location.hash, { specs: lab.params });
  if (linked) {
    seed = normalizeSeed(linked.seed ?? lab.defaultSeed, lab.defaultSeed);
    params = linked.params ?? normalizeParams(lab.params);
    if (linked.palette) palette = paletteById(linked.palette);
    earlierRun = null;
    restoredState = null;
    restoredCamera = linked.camera;
    paused = reducedMotion;
    openedMessage = 'Opened from a link with its settings. The run starts from its seed.';
    history.replaceState(null, '', location.pathname + location.search);
  }

  // ---------- DOM
  const status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  let announceTimer = 0;
  /** Tell screen readers, and (unless quiet) show a short toast. Quiet is for changes already visible on screen. */
  function announce(message, { quiet = false } = {}) {
    // Clear first so the same message twice in a row is still read out.
    status.textContent = '';
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { status.textContent = message; }, 30);
    if (quiet) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(announce.hide);
    announce.hide = setTimeout(() => toast.classList.remove('show'), 2200);
  }
  const toast = h('p', { class: 'toast', 'aria-hidden': 'true' });

  const stage = h('div', { class: 'stage', role: 'img', 'aria-label': lab.stageLabel ?? lab.title });
  const aux = h('div', { class: 'aux' });

  const readoutEls = {};
  const readouts = h('dl', { class: 'readouts' },
    (lab.readouts ?? []).map((r) => {
      readoutEls[r.id] = h('dd', { class: r.primary ? 'primary' : '' }, '–');
      return h('div', {}, h('dt', {}, r.label), readoutEls[r.id]);
    }));

  const playButton = h('button', { type: 'button', class: 'btn primary', onclick: () => togglePause() });
  const stepButton = h('button', { type: 'button', class: 'btn', onclick: () => stepOnce() }, 'Step');
  const resetButton = h('button', { type: 'button', class: 'btn', onclick: () => reset() }, 'Reset');
  // The speaker picture says the state at a glance: crossed out while off, with waves while on.
  // The words beside it are the button's name, so the picture itself is hidden from screen readers.
  const SPEAKER = '<path d="M3 9.5v5h3.6l4.9 4.2V5.3L6.6 9.5H3z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>';
  const SOUND_ICONS = {
    off: `${SPEAKER}<path d="M15.5 9.2l5.6 5.6M21.1 9.2l-5.6 5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
    on: `${SPEAKER}<path d="M15 9.2a4 4 0 0 1 0 5.6M17.8 6.4a8 8 0 0 1 0 11.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  };
  const soundIcon = h('span', { class: 'sound-icon', 'aria-hidden': 'true' });
  const soundLabel = h('span', { class: 'sound-label' });
  const soundButton = h('button', {
    type: 'button', class: 'btn sound', 'aria-pressed': 'false', onclick: () => toggleSound(),
  }, soundIcon, soundLabel);
  function showSound(on) {
    soundButton.setAttribute('aria-pressed', String(on));
    soundButton.dataset.sound = on ? 'on' : 'off';
    soundButton.title = on ? 'Sound is on. Press to turn it off.' : 'Sound is off. Press to turn it on.';
    soundIcon.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" focusable="false">${SOUND_ICONS[on ? 'on' : 'off']}</svg>`;
    soundLabel.textContent = on ? 'Sound on' : 'Sound off';
  }
  showSound(false);
  const transport = h('div', { class: 'transport', role: 'group', 'aria-label': 'Playback' },
    playButton, stepButton, resetButton, lab.music ? soundButton : null);
  const soundHint = h('p', { class: 'hint', hidden: true }, lab.music?.hint ?? lab.soundHint ?? '');

  // controls: sliders, choices and switches, then any extra buttons the lab defines
  const fields = {};
  function buildField(spec) {
    const id = `param-${spec.id}`;
    const hint = spec.hint ? h('p', { class: 'hint', id: `${id}-hint` }) : null;
    const describedBy = hint ? `${id}-hint` : null;
    if (spec.type === 'select') {
      const input = h('select', { id, 'aria-describedby': describedBy, onchange: () => setParams({ [spec.id]: input.value }) },
        spec.options.map((o) => h('option', { value: String(o.value) }, o.label)));
      fields[spec.id] = { input, hint, spec };
      return h('div', { class: 'field', 'data-param': spec.id }, h('div', { class: 'field-head' }, h('label', { for: id }, spec.label)), input, hint);
    }
    if (spec.type === 'toggle') {
      const input = h('input', { type: 'checkbox', id, 'aria-describedby': describedBy, onchange: () => setParams({ [spec.id]: input.checked }) });
      fields[spec.id] = { input, hint, spec };
      return h('div', { class: 'field', 'data-param': spec.id }, h('label', { class: 'switch', for: id }, input, h('span', {}, spec.label)), hint);
    }
    const output = h('output', { for: id });
    const input = h('input', {
      type: 'range', id, min: spec.min, max: spec.max, step: spec.step, 'aria-describedby': describedBy,
      oninput: () => setParams({ [spec.id]: input.value }),
    });
    fields[spec.id] = { input, output, hint, spec };
    return h('div', { class: 'field', 'data-param': spec.id },
      h('div', { class: 'field-head' }, h('label', { for: id }, spec.label), output), input, hint);
  }
  const actionButtons = (lab.actions ?? []).map((action) =>
    h('button', { type: 'button', class: 'btn', 'data-action': action.id, title: action.hint ?? null, onclick: () => { action.run(api); api.markChanged(); } }, action.label));
  // The first few controls are on show; the rest wait behind "More controls".
  const mainIds = lab.basic ?? lab.params.slice(0, 3).map((spec) => spec.id);
  const mainFields = lab.params.filter((spec) => mainIds.includes(spec.id)).map(buildField);
  const otherFields = lab.params.filter((spec) => !mainIds.includes(spec.id)).map(buildField);
  const moreControls = otherFields.length
    ? h('details', { class: 'more-controls' }, h('summary', {}, `More controls (${otherFields.length})`), h('div', { class: 'fold-body' }, otherFields))
    : null;
  const controls = h('section', { class: 'card controls-card' }, h('h2', {}, 'Controls'),
    mainFields,
    actionButtons.length ? h('div', { class: 'row wrap' }, actionButtons) : null,
    moreControls);
  /** A card that starts folded to its title: the optional parts of the page. */
  const fold = (title, cls, ...children) =>
    h('details', { class: `card fold ${cls}`.trim() }, h('summary', {}, title), h('div', { class: 'fold-body' }, children));

  // presets
  const presetButtons = (lab.presets ?? []).map((preset, index) =>
    h('button', {
      type: 'button', class: 'chip', 'aria-pressed': 'false', title: preset.note ?? null,
      onclick: () => applyPreset(preset),
    }, h('kbd', { 'aria-hidden': 'true' }, String(index + 1)), preset.label));
  const presetNote = h('p', { class: 'hint' });
  const presets = presetButtons.length
    ? h('section', { class: 'card presets-card' }, h('h2', {}, 'Presets'), h('div', { class: 'chips' }, presetButtons), presetNote)
    : null;

  // seed
  const seedInput = h('input', {
    type: 'text', id: 'seed-input', maxlength: 32, autocomplete: 'off', autocapitalize: 'off',
    spellcheck: 'false', inputmode: 'text', 'aria-describedby': 'seed-hint',
  });
  const seedForm = h('form', {
    class: 'row',
    onsubmit: (e) => { e.preventDefault(); setSeed(seedInput.value, { announce: true }); },
  },
    h('label', { for: 'seed-input', class: 'sr-only' }, 'Seed'),
    seedInput,
    h('button', { type: 'submit', class: 'btn' }, 'Use seed'),
    h('button', { type: 'button', class: 'btn', onclick: () => setSeed(randomSeed(), { announce: true }) }, 'New seed'));
  const seedCard = fold('Seed', 'seed', seedForm,
    h('p', { class: 'hint', id: 'seed-hint' },
      lab.seedHint ?? 'The seed fixes every random choice. The same seed and settings always replay the same run.'));

  // saves
  const saveName = h('input', {
    type: 'text', id: 'save-name', maxlength: 60, autocomplete: 'off', placeholder: 'Name this piece',
  });
  const saveForm = h('form', {
    class: 'row',
    onsubmit: (e) => { e.preventDefault(); saveNamed(saveName.value); },
  },
    h('label', { for: 'save-name', class: 'sr-only' }, 'Name for this save'),
    saveName,
    h('button', { type: 'submit', class: 'btn' }, 'Save'));
  const pieces = createPiecesPanel({
    store, persistent, labId: lab.id, announce,
    onOpen: (entry) => openSave(entry.id),
    onRemix: (entry) => remixSave(entry.id),
    emptyText: 'Nothing saved yet. Find a moment you like and press Save.',
  });
  const savesCard = fold('Saved pieces', 'saves-card', saveForm, pieces.list, pieces.tools,
    h('p', { class: 'hint' }, persistent
      ? 'Saves stay in this browser on this device. Your current run is also kept automatically and comes back after a reload.'
      : 'This browser is blocking storage, so saves last only until you close or reload this page.'),
    pieces.about);

  // look: palette, view and picture export
  const paletteButtons = lab.palettes === false ? [] : PALETTES.map((p) =>
    h('button', {
      type: 'button', class: 'swatch', 'aria-pressed': 'false', 'aria-label': `${p.name} palette`, title: p.name, 'data-palette': p.id,
      style: `background: linear-gradient(90deg, ${p.stops.join(', ')})`,
      onclick: () => setPalette(p.id, { announce: true }),
    }));
  const resetViewButton = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => resetCamera() }, 'Reset view');
  const pngButton = h('button', { type: 'button', class: 'btn', onclick: () => exportPng() }, 'Download PNG');
  const linkButton = h('button', { type: 'button', class: 'btn', id: 'copy-link', onclick: () => copyLink() }, 'Copy link');
  const linkField = h('input', { type: 'text', id: 'share-link', readonly: true, hidden: true, 'aria-label': 'Link to this lab with its current settings', onfocus: () => linkField.select() });
  const lookCard = fold('Colours, picture and link', 'look',
    paletteButtons.length ? h('div', { class: 'swatches', role: 'group', 'aria-label': 'Palette' }, paletteButtons) : null,
    h('div', { class: 'row wrap' }, resetViewButton, pngButton, linkButton),
    linkField,
    lab.viewHint ? h('p', { class: 'hint' }, lab.viewHint) : null);

  // music: the lab turns simulation events into notes, the sequencer puts them on a tempo grid
  const sequencer = createSequencer(sound);
  const noteLog = createNoteLog();
  let lastNote = null;
  let clipUrl = null;
  const scaleSelect = h('select', { id: 'music-scale', onchange: () => setSound({ scale: scaleSelect.value }) },
    SCALE_LIST.map((sc) => h('option', { value: sc.id }, sc.name)));
  const tempoOut = h('output', { for: 'music-tempo' });
  const tempoInput = h('input', { type: 'range', id: 'music-tempo', min: 40, max: 240, step: 1, oninput: () => setSound({ tempo: tempoInput.value }) });
  const volumeOut = h('output', { for: 'music-volume' });
  const volumeInput = h('input', { type: 'range', id: 'music-volume', min: 0, max: 1, step: 0.01, oninput: () => setSound({ volume: volumeInput.value }) });
  const muteButton = h('button', { type: 'button', class: 'btn', id: 'music-mute', 'aria-pressed': 'false', onclick: () => setSound({ muted: !sound.muted }) }, 'Mute');
  const noteReadout = h('output', { class: 'note-readout', id: 'music-note' }, 'No notes yet');
  // The player is only created once there is a clip: an empty <audio> costs a media engine on phones.
  const clipSlot = h('div', { class: 'clip-slot' });
  let clipPlayer = null;
  const clipButton = h('button', { type: 'button', class: 'btn', id: 'music-export', onclick: () => exportClip() }, 'Export last 15 s as WAV');
  const musicCard = lab.music
    ? fold('Music', 'music',
      h('p', { class: 'hint' }, 'The sound is made from the simulation itself. Press the speaker button to hear it: nothing plays until you do.'),
      h('dl', { class: 'mappings' }, lab.music.mappings.map((m) => h('div', {}, h('dt', {}, m.from), h('dd', {}, m.to)))),
      h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('label', { for: 'music-scale' }, 'Scale')), scaleSelect),
      h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('label', { for: 'music-tempo' }, 'Tempo'), tempoOut), tempoInput,
        h('p', { class: 'hint' }, 'Notes land on a grid of sixteenths at this tempo. Faster lets more of them through.')),
      h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('label', { for: 'music-volume' }, 'Volume'), volumeOut), volumeInput),
      h('div', { class: 'row wrap' }, muteButton, clipButton),
      h('p', { class: 'hint' }, 'Now playing: ', noteReadout),
      clipSlot)
    : null;

  function renderSound() {
    scaleSelect.value = sound.scale;
    tempoInput.value = sound.tempo;
    tempoOut.textContent = `${sound.tempo} BPM`;
    tempoInput.setAttribute('aria-valuetext', `${sound.tempo} beats per minute`);
    volumeInput.value = sound.volume;
    volumeOut.textContent = `${Math.round(sound.volume * 100)}%`;
    volumeInput.setAttribute('aria-valuetext', `${Math.round(sound.volume * 100)} percent`);
    muteButton.setAttribute('aria-pressed', String(sound.muted));
    muteButton.textContent = sound.muted ? 'Muted' : 'Mute';
  }

  /** Apply the sound settings everywhere they matter: the grid, the pitch table and the speakers. */
  function soundChanged() {
    sequencer.setSettings(sound, sim ? sim.time : 0);
    audio.setVolume(sound.volume);
    audio.setMuted(sound.muted);
    renderSound();
  }

  function setSound(partial) {
    sound = cleanSound({ ...sound, ...partial });
    soundChanged();
    api.markChanged();
  }

  /** A new run or a jump in time: drop queued notes and the recording. */
  function resetMusic() {
    sequencer.reset(sim ? sim.time : 0);
    noteLog.clear();
    lastNote = null;
  }

  function exportClip() {
    const { events, duration } = noteLog.clip(sim.time, 15);
    if (events.length === 0) {
      announce('No notes in the last 15 seconds yet. Let it play a little, then export.');
      return;
    }
    const blob = new Blob([clipToWav(events, { duration, volume: Math.max(0.2, sound.volume) })], { type: 'audio/wav' });
    downloadBlob(blob, `wild-math-${lab.id}-clip.wav`);
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    clipUrl = URL.createObjectURL(blob);
    if (!clipPlayer) {
      clipPlayer = h('audio', { controls: true, class: 'clip-player', 'aria-label': 'Exported clip' });
      clipSlot.append(clipPlayer);
    }
    clipPlayer.src = clipUrl;
    announce(`Exported ${Math.max(1, Math.round(duration))} s of music as a WAV file. Press play on the clip to hear it again.`);
  }

  // lesson and shortcuts
  const lessonBody = h('div', { class: 'lesson-body' });
  const lessonCard = lab.explore || lab.lesson
    ? h('details', { class: 'card lesson' },
      h('summary', {}, h('span', { class: 'eyebrow' }, lab.explore ? 'Math and proof' : 'Lesson'), ' ',
        lab.lesson?.title ?? lab.explore.proof.title), lessonBody)
    : null;

  const shortcuts = [
    ['Space', 'Play or pause'],
    ['. or →', 'Step forward'],
    ['R', 'Reset'],
    ['S', 'Save'],
    ...(lab.music ? [['M', 'Sound on or off']] : []),
    ...(presetButtons.length ? [[`1–${presetButtons.length}`, 'Presets']] : []),
  ];
  const keysCard = h('details', { class: 'card keys-card' },
    h('summary', {}, 'Keyboard shortcuts'),
    h('dl', { class: 'keys' }, shortcuts.map(([k, what]) => h('div', {}, h('dt', {}, h('kbd', {}, k)), h('dd', {}, what)))));

  const guideSlot = lab.explore ? h('div', { class: 'guide-slot' }) : null;
  const stageWrap = h('div', { class: 'stage-wrap' }, stage);
  const mainColumn = h('div', { class: 'lab-main' }, stageWrap, readouts, aux, transport, soundHint);
  root.replaceChildren(h('div', { class: 'lab' },
    // On narrow screens .lab-main dissolves (display: contents) so the stage can stay pinned
    // to the top while the controls scroll underneath it.
    mainColumn,
    h('div', { class: 'lab-panel' }, guideSlot, controls, presets, musicCard, lab.usesSeed === false ? null : seedCard, lookCard, savesCard, lessonCard, keysCard),
    status, toast));

  // On wide screens the picture's column stays in view while the settings scroll. The picture
  // is sized to the height the window has left after everything under it, so the height of
  // that "rest" is measured here and handed to the stylesheet. If the column still cannot fit
  // (a lab with long panels under the picture, or a very short window) the column scrolls with
  // the page and only the picture stays pinned. Either way the whole picture stays on screen.
  let mainRest = 0;
  const placeMainColumn = (event) => {
    const others = [...mainColumn.children].filter((el) => el !== stageWrap && el.offsetHeight > 0);
    const gap = parseFloat(getComputedStyle(mainColumn).rowGap) || 0;
    // Counted from the top of the page, so that with the page scrolled to the top the header,
    // the picture and the buttons under it are all in the window together.
    const above = mainColumn.parentElement.getBoundingClientRect().top + globalThis.scrollY;
    const rest = others.reduce((sum, el) => sum + el.offsetHeight, 0) + gap * others.length + above + 12;
    // A line of text wrapping or unwrapping under the picture must not make the picture
    // twitch: follow the rest when it grows, when a panel closes, or when the window changes.
    if (event?.type === 'resize' || rest > mainRest || rest < mainRest - 48) {
      mainRest = rest;
      mainColumn.style.setProperty('--main-rest', `${rest}px`);
    }
    mainColumn.dataset.fit = stage.offsetHeight + mainRest <= globalThis.innerHeight ? 'pin' : 'scroll';
  };
  if (typeof ResizeObserver === 'function') {
    const watcher = new ResizeObserver(() => placeMainColumn());
    for (const el of mainColumn.children) watcher.observe(el);
  }
  globalThis.addEventListener('resize', placeMainColumn);
  placeMainColumn();

  // ---------- the API handed to the lab's view and lesson
  const api = {
    pause: () => { if (!paused) togglePause(); },
    play: () => { if (paused) togglePause(); },
    requestDraw: () => { dirty = true; },
    markChanged: () => { changed = true; dirty = true; },
    announce,
    getSim: () => sim,
    getParams: () => ({ ...params }),
    getSeed: () => seed,
    getPalette: () => palette,
    setPalette: (id) => setPalette(id),
    getCamera: () => view?.getCamera?.() ?? null,
    getSound: () => ({ ...sound }),
    setSound: (partial) => setSound(partial),
    /** For tests and the curious: what the music is doing right now. */
    music: { get status() { return audio.status; }, get voices() { return audio.voices; }, get on() { return audio.on; }, get volume() { return audio.volume; }, get muted() { return audio.muted; }, get logged() { return noteLog.length; }, clip: (seconds = 15) => noteLog.clip(sim.time, seconds) },
    persist: () => persist(),
    reducedMotion,
    setParams: (partial) => setParams(partial),
    /** Call fn whenever the settings or the seed change. */
    onChange: (fn) => { changeListeners.add(fn); },
    link: () => shareLink(),
    get paused() { return paused; },
  };
  const changeListeners = new Set();

  // ---------- state changes
  function renderParams() {
    for (const { input, output, hint, spec } of Object.values(fields)) {
      const value = params[spec.id];
      if (spec.type === 'toggle') {
        input.checked = value;
      } else if (spec.type === 'select') {
        input.value = String(value);
      } else {
        input.value = value;
        const text = spec.format ? spec.format(value, params) : String(value);
        output.textContent = text;
        input.setAttribute('aria-valuetext', text);
      }
      if (hint) hint.textContent = spec.hint(params);
      if (spec.visible) input.closest('.field').hidden = !spec.visible(params);
    }
    const active = (lab.presets ?? []).findIndex((p) =>
      normalizeSeed(p.seed ?? lab.defaultSeed) === seed &&
      Object.entries(normalizeParams(lab.params, p.params)).every(([k, v]) => params[k] === v));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === active)));
    presetNote.textContent = active >= 0 ? (lab.presets[active].note ?? '') : '';
    changeListeners.forEach((fn) => fn());
  }

  function renderPlay() {
    playButton.textContent = paused ? 'Play' : 'Pause';
    playButton.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  }

  function buildSim() {
    sim = lab.createSim({ seed, params });
    clock.reset();
    resetMusic();
    view?.simChanged?.(sim);
    api.markChanged();
  }

  function setParams(partial) {
    keepEarlier = false;
    const next = { ...params };
    for (const [id, value] of Object.entries(partial)) {
      const field = fields[id];
      if (field) next[id] = clampParam(field.spec, value);
    }
    params = next;
    sim.setParams(params);
    renderParams();
    api.markChanged();
  }

  function setPalette(id, { announce: say = false } = {}) {
    palette = paletteById(id);
    paletteButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.palette === palette.id)));
    view?.paletteChanged?.(palette);
    api.markChanged();
    if (say) announce(`${palette.name} palette.`, { quiet: true });
  }

  function resetCamera() {
    view?.resetCamera?.();
    api.markChanged();
    announce('View reset.', { quiet: true });
  }

  /** The canvas to photograph: the view may hand over a freshly painted one (WebGL needs that). */
  const pictureSource = () => view?.capture?.() ?? stage.querySelector('canvas');

  async function exportPng() {
    view.draw(sim);
    const blob = await canvasToPng(pictureSource());
    if (!blob) {
      announce('This browser could not make a PNG of the picture.');
      return;
    }
    downloadBlob(blob, `wild-math-${lab.id}-${seed.replace(/[^a-zA-Z0-9_-]+/g, '-') || 'piece'}.png`);
    announce('PNG downloaded.');
  }

  /** The address of this lab with the current settings, seed, palette and view attached. */
  function shareLink() {
    const state = { seed: lab.usesSeed === false ? undefined : seed, params, palette: palette.id, camera: view?.getCamera?.() ?? null };
    return `${location.origin}${location.pathname}#${encodeLink(state)}`;
  }

  async function copyLink() {
    const url = shareLink();
    linkField.value = url;
    linkField.hidden = false;
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      // Clipboard access can be refused; the link is on screen to copy by hand.
    }
    announce(copied
      ? 'Link copied. It opens this lab with the same settings, seed, colours and view.'
      : 'The link is shown below the buttons. Copy it from there.');
  }

  /** Apply a settings link while the lab is already open. */
  function applyLink(link) {
    seed = normalizeSeed(link.seed ?? lab.defaultSeed, lab.defaultSeed);
    seedInput.value = seed;
    params = link.params ?? normalizeParams(lab.params);
    buildSim();
    if (link.camera) view?.setCamera?.(link.camera); else view?.resetCamera?.();
    if (link.palette) setPalette(link.palette);
    renderParams();
    announce('Settings from the link applied. The run starts from its seed.');
  }
  globalThis.addEventListener('hashchange', () => {
    const link = decodeLink(location.hash, { specs: lab.params });
    if (!link) return;
    history.replaceState(null, '', location.pathname + location.search);
    applyLink(link);
  });

  function setSeed(input, { announce: say = false } = {}) {
    keepEarlier = false;
    seed = normalizeSeed(input, lab.defaultSeed);
    seedInput.value = seed;
    buildSim();
    renderParams();
    if (say) announce(`Seed ${seed}. Run restarted.`);
  }

  function reset() {
    sim.reset();
    clock.reset();
    resetMusic();
    view?.simChanged?.(sim);
    api.markChanged();
    announce('Reset to the start.', { quiet: true });
  }

  function applyPreset(preset) {
    keepEarlier = false;
    seed = normalizeSeed(preset.seed ?? lab.defaultSeed);
    seedInput.value = seed;
    params = normalizeParams(lab.params, preset.params);
    buildSim();
    if (preset.camera) view?.setCamera?.(preset.camera); else view?.resetCamera?.();
    if (preset.palette) setPalette(preset.palette);
    renderParams();
    if (paused && !reducedMotion) togglePause();
    announce(`Preset: ${preset.label}.`, { quiet: true });
  }

  function togglePause() {
    paused = !paused;
    lastFrame = 0;
    clock.reset();
    renderPlay();
    api.markChanged();
    announce(paused ? 'Paused.' : 'Playing.', { quiet: true });
  }

  function run(steps) {
    for (let i = 0; i < steps; i++) {
      const events = sim.step(DT);
      view?.afterStep?.(sim, events);
      if (lab.music) {
        sequencer.push(lab.music.notes(events, sim, params));
        for (const note of sequencer.advance(sim.time)) {
          noteLog.add(note);
          lastNote = note;
          if (audio.on) audio.play(note);
        }
      }
    }
    if (lab.music && steps > 0) noteLog.trim(sim.time);
    if (steps > 0) api.markChanged();
  }

  function stepOnce() {
    if (!paused) togglePause();
    const seconds = typeof lab.stepSeconds === 'function' ? lab.stepSeconds(params) : (lab.stepSeconds ?? 0.05);
    run(Math.max(1, Math.round(seconds / DT)));
    announce(lab.stepLabel?.(sim) ?? `Stepped to ${sim.time.toFixed(2)} seconds.`, { quiet: true });
  }

  // iPhone Safari only starts an audio context inside a tap. Start it on the first tap or key
  // press anywhere on the page, so the Sound button works however the person got to it, and
  // wake it again if the phone put it to sleep (a call, another app) while sound was on.
  if (lab.music) {
    const firstGesture = () => { audio.unlock(); audio.wake(); };
    for (const type of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(type, firstGesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) audio.wake(); });
  }

  async function toggleSound() {
    if (audio.on) {
      await audio.stop();
    } else if (!(await audio.start())) {
      announce('Sound is not available in this browser.');
    }
    showSound(audio.on);
    soundHint.hidden = !audio.on || !soundHint.textContent;
    if (audio.on) { audio.setVolume(sound.volume); audio.setMuted(sound.muted); }
    if (audio.on) announce('Sound on.', { quiet: true });
  }

  // ---------- saving
  const currentSession = () => makeSession({
    labId: lab.id, seed, params, paused, state: sim.snapshot(),
    palette: palette.id, camera: view?.getCamera?.() ?? null, sound,
  });

  function persist() {
    // Merely watching a fresh run must not write over the earlier one that is on offer.
    if (keepEarlier) return;
    if (!changed) return;
    changed = false;
    store.saveSession(lab.id, currentSession());
  }

  function saveNamed(name) {
    keepEarlier = false;
    const label = String(name ?? '').trim() || lab.describe?.(params, seed) || lab.title;
    view.draw(sim);
    const result = store.saveDetailed(lab.id, label, currentSession(), {
      thumb: captureThumb(pictureSource(), { background: palette.bg }),
    });
    if (result.entry) saveName.value = '';
    pieces.render();
    announce(saveMessage(result));
  }

  /** Put a stored state back. One too damaged to read must not take the page down: start from the seed. */
  function restoreSim(state) {
    try {
      sim.restore(state);
    } catch {
      sim = lab.createSim({ seed, params });
    }
  }

  /** Load a stored piece into the running lab. */
  function load(entry, { play }) {
    const session = entry && readSession(entry.session, { labId: lab.id, specs: lab.params });
    if (!session) return false;
    keepEarlier = false;
    seed = normalizeSeed(session.seed, lab.defaultSeed);
    seedInput.value = seed;
    params = session.params;
    sound = session.sound;
    buildSim();
    restoreSim(session.state);
    resetMusic();
    if (session.palette) setPalette(session.palette);
    if (session.camera) view?.setCamera?.(session.camera); else view?.resetCamera?.();
    view?.simChanged?.(sim);
    renderParams();
    soundChanged();
    if (paused === play && !(play && reducedMotion)) togglePause();
    api.markChanged();
    return true;
  }

  function openSave(id) {
    const entry = store.getSave(id);
    if (!load(entry, { play: false })) {
      announce('That save could not be opened.');
      pieces.render();
      return;
    }
    announce(`Opened “${entry.name}”. Paused: press Play to continue.`);
  }

  /** Copy a piece and open the copy, so the original stays exactly as it was. */
  function remixSave(id) {
    const original = store.getSave(id);
    const copy = store.remix(id);
    pieces.render();
    if (!copy.entry || !load(copy.entry, { play: true })) {
      announce(copy.entry ? 'That save could not be opened.' : saveMessage(copy));
      return;
    }
    announce(`Remixing “${original.name}”. Change anything: the original stays as it was.`);
  }

  // ---------- keyboard
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('input:not([type=range]), textarea, select, [contenteditable]')) return;
    const onControl = Boolean(target?.closest('button, a, summary, input[type=range]'));
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === ' ' || key === 'ArrowRight') {
      if (onControl) return; // let the focused control keep its own Space and arrow keys
      e.preventDefault();
      if (key === ' ') togglePause(); else stepOnce();
    } else if (key === '.') {
      stepOnce();
    } else if (e.repeat) {
      // Holding a key may keep stepping, but must not pile up saves, resets or toggles.
    } else if (key === 'r') {
      reset();
    } else if (key === 's') {
      saveNamed('');
    } else if (key === 'm' && lab.music) {
      toggleSound();
    } else if (/^[1-9]$/.test(key) && lab.presets?.[Number(key) - 1]) {
      applyPreset(lab.presets[Number(key) - 1]);
    }
  });

  // ---------- start
  seedInput.value = seed;
  sim = lab.createSim({ seed, params });
  if (restoredState) restoreSim(restoredState);
  soundChanged();
  resetMusic();
  view = lab.createView({ stage, aux, api });
  if (restoredCamera) view.setCamera?.(restoredCamera);
  view.simChanged?.(sim);
  resetViewButton.hidden = !view.resetCamera;
  paletteButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.palette === palette.id)));
  if (lab.explore) {
    renderExplore(lessonBody, lab.explore, {
      api, specs: lab.params, labs: LABS, root: '../',
      experiment: lab.lesson ? (slot) => lab.lesson.render(slot, api) : null,
    });
  } else {
    lab.lesson?.render(lessonBody, api);
  }
  renderParams();
  renderPlay();

  /** Offer the earlier run on the Start here card. Taking it up loads it as it was left. */
  const earlierOffer = (session) => ({
    resume: () => {
      const wasPaused = Boolean(session.paused);
      if (load({ session }, { play: !wasPaused })) announce('Back where you left off.');
      else announce('That earlier run could not be opened.');
    },
  });
  // A lab with levels holds back everything a level does not need: the frame hides the
  // optional cards and the controls the level does not name, and the lab's own stylesheet
  // rules hide its advanced parts by the same data-level attribute.
  const levelled = Boolean(lab.explore?.challenge.levels);
  function showLevel(level) {
    if (!levelled) return;
    const page = root.querySelector('.lab');
    page.dataset.level = level ? String(level.index) : 'all';
    page.toggleAttribute('data-level-last', Boolean(level?.last));
    for (const [id, { input }] of Object.entries(fields)) {
      input.closest('.field').classList.toggle('level-off', Boolean(level?.basic) && !level.basic.includes(id));
    }
  }
  const guide = guideSlot
    ? createGuide({
      labId: lab.id, content: lab.explore, api, storage,
      previous: earlierRun ? earlierOffer(earlierRun) : null,
      arrival: fromSave || linked ? 'opened' : stored ? 'reload' : 'fresh',
      onLevel: showLevel,
    })
    : null;
  if (guide) guideSlot.replaceWith(guide.node);
  api.guide = guide;
  if (guide?.opening) {
    // A newcomer's first level: set the lab up for it without counting that as a change.
    const keep = keepEarlier;
    setParams(guide.opening);
    keepEarlier = keep;
  }

  // Coming back with the browser's Back button can show the page exactly as it was left,
  // still mid-run. Start it from the beginning then too, and offer the old run.
  function startAfresh() {
    const left = currentSession();
    seed = normalizeSeed(lab.defaultSeed);
    seedInput.value = seed;
    params = normalizeParams(lab.params);
    sound = cleanSound(lab.defaultSound);
    buildSim();
    view?.resetCamera?.();
    setPalette(lab.defaultPalette ?? DEFAULT_PALETTE);
    renderParams();
    soundChanged();
    guide?.reapply();
    if (paused !== reducedMotion) togglePause();
    keepEarlier = true;
    changed = false;
    store.saveSession(lab.id, left);
    guide?.offer(earlierOffer(left));
  }
  globalThis.addEventListener('pageshow', (event) => { if (event.persisted) startAfresh(); });

  if (openedMessage) announce(openedMessage);
  else if (reducedMotion && !stored) announce('Paused because your device asks for reduced motion. Press Play to start.');
  changed = Boolean(fromSave || linked);

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    if (!paused) run(clock.advance(elapsed));
    if (dirty) {
      dirty = false;
      view.draw(sim);
      if (now - lastReadout > READOUT_MS || paused) {
        lastReadout = now;
        if (lab.music) {
          const text = lastNote ? `${noteName(sequencer.scale, lastNote.degree)} at ${lastNote.t.toFixed(2)} s` : 'No notes yet';
          if (noteReadout.textContent !== text) noteReadout.textContent = text;
        }
        const values = lab.readout?.(sim, params) ?? {};
        for (const [id, el] of Object.entries(readoutEls)) {
          if (values[id] !== undefined && el.textContent !== values[id]) el.textContent = values[id];
        }
      }
    }
    if (now - lastAutosave > AUTOSAVE_MS) {
      lastAutosave = now;
      persist();
    }
  }
  requestAnimationFrame(frame);

  // Save when the page is hidden or closed; phones often give no other warning.
  // A tab left alone for a long while is treated like a lab that was closed: coming back to
  // it starts from the beginning, with the old run on offer.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persist();
      hiddenAt = Date.now();
      return;
    }
    lastFrame = 0;
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (away >= (globalThis.wildMathAwayMs ?? AWAY_MS)) {
      startAfresh();
      announce('You were away a while, so this lab has started again. “Continue where you left off” brings the old run back.');
    }
  });
  globalThis.addEventListener('pagehide', persist);

  return api;
}
