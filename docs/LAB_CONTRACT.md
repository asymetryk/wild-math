# Lab contract

A lab is one object handed to `mountLab(root, lab)` from `site/js/core/lab-frame.js`. The frame builds the page around it: play, pause, step, reset, sliders, presets, seed, sound switch, local saves, restore after reload, keyboard shortcuts, the lesson panel and screen-reader announcements. A lab supplies only what is particular to it.

## Files for a new lab

| File | Purpose |
| --- | --- |
| `site/js/labs/<id>/model.js` | The mathematics. No DOM, so it runs in Node tests. |
| `site/js/labs/<id>/lab.js` | The lab object: parameters, presets, view, lesson. |
| `site/js/labs/<id>/main.js` | Two lines: import the lab and set `globalThis.wildMath = mountLab(root, lab)` (the browser checks read it). |
| `site/labs/<id>.html` | Copy `kuramoto.html`; change the title, tagline and script path. |
| `site/js/core/registry.js` | Set the lab's entry to `status: 'live'` and add `href`. |
| `site/js/labs/all.js` | Add the lab to `ALL_LABS` so the shared tests cover it. |
| `tests/<id>.test.js` | Unit tests for the model. |
| `site/js/explore/<id>.js` | Already written: the lab's maths. Set `explore:` on the lab to it and use its control ids. |

Check a new lab with `deploy/k3s/test.sh` (unit tests, including the shared ones in `tests/labs.test.js`) and `LABS=<id> deploy/k3s/try.sh labs` (the shared browser checks every lab must pass).

## The lab object

```js
export const myLab = {
  id: 'my-lab',                 // used in storage keys and save ids; never change it once shipped
  title: 'My lab',
  stageLabel: 'What the picture shows, for screen readers.',
  defaultSeed: '1729',
  stepSeconds: 0.05,            // how far the Step button advances
                                // or a function of the params, e.g. (p) => 1 / p.rate, so Step is exactly one action
  stepLabel: (sim) => 'Tried key 0110: wrong.', // optional: what Step announces, instead of the time

  params: [                     // one control each: a slider unless `type` says otherwise
    { id: 'gain', label: 'Gain', min: 0, max: 1, step: 0.01, value: 0.5,
      format: (v) => v.toFixed(2),          // optional: text shown beside the slider
      hint: (params) => 'One line of help.', // optional: may depend on the other values
      visible: (params) => true,            // optional: hide the control when it does not apply
    },
    { id: 'rule', label: 'Rule', type: 'select', value: 'life',
      options: [{ value: 'life', label: 'Life' }, { value: 30, label: 'Rule 30' }] },
    { id: 'wrap', label: 'Wrap the edges', type: 'toggle', value: true },
  ],
  basic: ['gain', 'rule'],       // optional: the controls on show when the page opens. Without it, the first three.
                                // The rest wait behind “More controls”.
  actions: [                    // optional extra buttons under the controls
    { id: 'clear', label: 'Clear', run: (api) => api.getSim().clear() },
  ],
  usesSeed: true,               // false hides the seed card for labs with no randomness
  seedHint: 'What the seed decides in this lab.',
  viewHint: 'Drag to pan, pinch or scroll to zoom.',  // optional, shown in the Look card
  defaultPalette: 'aurora',     // optional; `palettes: false` hides the palette picker
  presets: [                    // keys 1–9 select them; each one also resets the seed
    { label: 'Calm', params: { gain: 0.2 }, note: 'Shown when this preset is active.', seed: '7' /* optional */ },
  ],
  readouts: [{ id: 'energy', label: 'Energy', primary: true }],
  readout: (sim, params) => ({ energy: sim.energy().toFixed(3) }),
  describe: (params, seed) => `Gain ${params.gain}`,   // default name for a save

  createSim: ({ seed, params }) => sim,
  createView: ({ stage, aux, api }) => view,
  music: { mappings, notes, hint },                    // see Music below
  lesson: { title: 'Why …', render: (el, api) => {} }, // optional
};
```

## The gallery

Each registry entry has `level` (1 easy, 2 medium, 3 harder), shown as a tag on its card. `STARTERS` in the registry names the labs in the “Start with these” row. Every card is a still line sketch from `sketches` in `site/js/gallery.js`: add one for a new lab. No card animates.

## How the page opens

A first-time visitor sees the picture, the playback buttons, a **Start here** card, the main controls and the presets. Everything else (the other controls, music, seed, colours and export, saved pieces, the maths, keyboard shortcuts) is folded to one line each.

- **Start here** is the lab's explorer challenge (`challenge` in its `explore/<id>.js`) told one step at a time. Arriving at a step applies that step's `set`. Write each step so it makes sense on its own, in order.
- **Levels.** A challenge with `levels: true` is a ladder for labs that are a lot to take in (the two cipher labs). The page opens on level 1 with the lab set up for it, and holds back the presets, the optional cards and every control the level does not list. Each step may add `title`, `basic` (the control ids on show at that level, all of them from the lab's own `basic`), and `done(sim)` with `won` text for a level that can be won. The page carries `data-level` (`1`…`n`, or `all`) and `data-level-last`, so a lab's stylesheet rules can hide its advanced parts. The level reached is remembered; a link or a saved piece opens the whole lab.
- A lab left in a hidden tab for half an hour starts from the beginning when you come back, with the old run on offer.
- A lab opened from the gallery **starts from the beginning**. The last visit's run is offered as “Continue where you left off”. A reload restores the run in progress; saved pieces and settings links open exactly as before.
- Browser suites call `labReady()`, which unfolds the optional cards so every control can be reached; pass `{ unfold: false }` to test the page as it opens.

## The simulation (`createSim`)

| Member | Meaning |
| --- | --- |
| `step(dt)` | Advance by `dt` seconds (the frame always passes 1/120). Returns events for `sonify` and `view.afterStep`; any value. |
| `setParams(params)` | Apply new slider values without restarting. |
| `reset()` | Back to the seed's starting state at time 0. |
| `snapshot()` | Plain JSON holding everything needed to continue this run. |
| `restore(snapshot)` | Load a snapshot. Return `false` if it is damaged; never throw. |
| `time` | Seconds simulated so far. |

The same seed and parameters must always give the same run. Use `stream(seed, label)` from `core/rng.js` for every random number.

## The view (`createView`)

Put the main canvas in `stage` (a square that stays pinned to the top of the screen on phones) and anything secondary, such as a plot, in `aux`.

| Member | Meaning |
| --- | --- |
| `draw(sim)` | Paint the current state. Called once per animation frame when something changed. |
| `afterStep(sim, events)` | Optional. Called after every simulation step, for history buffers. |
| `simChanged(sim)` | Optional. The run was replaced or rewound: clear any history. |
| `paletteChanged(palette)` | Optional. The person picked another palette (see `core/palettes.js`): rebuild colours and repaint. |
| `getCamera()` / `setCamera(camera)` | Optional. The view's pan, zoom or rotation as a small plain object. It is saved with every piece and handed back on reopen; `setCamera` must tolerate missing or odd fields. |
| `resetCamera()` | Optional. Back to the default view. Its presence shows the Reset view button. |
| `capture()` | Optional. Return the canvas to photograph for thumbnails and PNG export, freshly painted. WebGL views need this; others can leave it out and the first canvas in the stage is used. |

## The frame API (`api`)

Given to `createView` and `lesson.render`.

| Member | Meaning |
| --- | --- |
| `getSim()` | The current simulation. Fetch it each time; it is replaced when the seed changes. |
| `getParams()`, `setParams(partial)`, `getSeed()` | Read or change the settings. |
| `getPalette()` | The current palette object: `bg`, `accent`, `stops`. Use `colourAt(palette, t)` or `lookupTable(palette)`. |
| `getCamera()` | The view's current camera, or null. |
| `reducedMotion` | True when the device asks for reduced motion. The frame starts paused; views should also skip decorative animation. |
| `pause()`, `play()`, `paused` | Playback. |
| `requestDraw()` | Repaint on the next frame. |
| `markChanged()` | Repaint and include the change in the next autosave. Call it after changing the simulation directly. |
| `announce(text, { quiet })` | Tell screen readers; shows a toast unless `quiet`. |

## Music

Every lab makes its sound from its own data. The lab supplies a mapping; the frame supplies the Music card (scale, tempo, volume, mute, clip export), the tempo grid and the instrument.

```js
music: {
  hint: 'Shown under the buttons while sound is on.',
  mappings: [                       // shown to the person as "this → that"
    { from: 'A light passes the top of the ring', to: 'One beat' },
  ],
  // Called after every simulation step with whatever step() returned.
  // Return null or a few notes. Must depend only on its arguments: no randomness, no clock.
  notes: (events, sim, params) => [{ degree: 3, gain: 0.2, pan: 0, timbre: 0.4, length: 0.3 }],
}
```

`degree` is a step of the chosen scale (0 is the root; `unitToDegree` and `residueToDegree` in `core/music.js` cover the usual cases), `gain` and `timbre` run 0 to 1 (timbre 0 is a pure tone, 1 is bright), `pan` runs −1 to 1 and `length` is in seconds. The house mappings are: crossings and other events to beats, sequence residues to notes, density to timbre.

The sequencer holds notes until the next sixteenth at the chosen tempo and lets through at most four per tick, so the same seed and state always give the same note events. Those events are logged whether or not sound is on, and the last 15 seconds can be exported as a WAV file rendered by `core/synth.js`, the same instrument `core/audio.js` plays live.

The audio engine is created only when the person taps Sound (or presses M), because browsers, iPhone Safari above all, refuse sound that does not start from a gesture. Sound is never restored on reload; scale, tempo, volume and mute are. Turning sound off cuts every sounding note at once.

`lab.js` must be importable without a browser (no DOM access at the top level), so the tests can run every lab's simulation and music in Node. Add the lab to `site/js/labs/all.js`; `tests/labs.test.js` then checks it automatically.

## Math and proof explorer

Every lab has an explorer file, `site/js/explore/<id>.js`, written before the lab itself and listed in `site/js/explore/all.js`. The lab sets `explore: <its content>` and the frame renders it in the "Math and proof" card; the same content appears on `site/proofs.html`. If the lab also has `lesson.render`, that hands-on part is placed under "Try it", before the proof.

The content is plain data (shape and checker in `core/explore.js`; `explore/kuramoto.js` is the model to copy): a question, a guided challenge whose steps may `set` controls, the picture in words, equations, variables (those with `control: '<param id>'` get a live copy of that control beside the equation), a worked example with a `check()` that recomputes its numbers, a proof labelled `proof`, `derivation` or `evidence` with its hypotheses, what is proved and what is only simulated, prerequisites, related labs, an application labelled `documented`, `artistic` or `analogy`, and sources.

Rules the tests enforce: all mathematics goes through `m(html, say)` so it has a spoken form; plain strings carry no markup; `check()` must pass in Node and is run again in the reader's browser; a lab's `control` ids and challenge settings must be real controls with values in range. When you build a lab, use the control ids its explorer file already names, or change the file to match.

## Links that carry settings

`labs/<id>.html#seed=…&p.<param>=…&pal=<palette>&cam=<json>` opens a lab with those settings (`encodeLink`, `decodeLink`, `labLink` in `core/explore.js`). Values are clamped to the lab's controls and anything unknown is dropped. A link starts a fresh run from its seed; it does not carry the moving state, which is what saved pieces are for. The frame removes the hash after applying it, so a reload continues the run. "Copy link" in the Look card and `api.link()` produce such a link, including the view's camera.

`api.onChange(fn)` calls `fn` whenever the settings or the seed change.

## Storage

`core/store.js` keeps two kinds of record in `localStorage` under `wildmath:v1:`. `session:<lab id>` is the automatic save, written every two seconds while something is changing and when the page is hidden. `saves` is the list of named pieces across all labs, which the gallery also reads. Each named piece is `{ id, lab, name, savedAt, thumb, remixOf, session }`.

A session (version 2) is `{ v, lab, seed, params, paused, state, palette, camera, sound }`: `state` is the simulation's snapshot, `palette` a palette id, `camera` whatever the view's `getCamera()` returned and `sound` the music settings. Version 1 sessions (no palette, camera or sound) still open. Stored parameters are clamped to the current control ranges when read, so tightening a range later does not break old saves. If you change the shape of a snapshot, keep `restore` able to read the old one.

Keep snapshots small: storage is about 5 MB for the whole site. Encode grids with `core/codec.js` (`unitFloatsToBase64` for pictures, `floatsToBase64` when the state must restore exactly) instead of JSON arrays of numbers.

Saving never overwrites. Remix copies a piece under a new id (`remixOf` points at the source) and opens the copy. When storage is full the save is refused, or stored without its thumbnail if that is enough to fit, and the person is told which.

## Piece files

`core/pieces.js` writes pieces to a `.wildmath.json` file (`format: "wildmath-pieces"`, `formatVersion: 1`) and reads them back. `parsePieces` checks every field, drops anything it does not recognise, skips damaged pieces and never throws. A file is trusted no further than that: the lab's `restore` must still return `false` for a snapshot it cannot use.
