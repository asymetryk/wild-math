# Wild Math

A gallery of playable mathematics: sixteen small labs where you can see, hear and poke at an idea, then read why it works.

**Try it: https://wild-math.asymetryk.workers.dev**

Every lab has the same frame: play, pause and step; sliders and presets; sound made from the simulation itself; saved pieces you can reopen, remix and export; and a "Math and proof" panel with a guided challenge, the equations, a worked example the browser recomputes, a proof or the evidence (labelled as which), and sources.

It is a static site. No dependencies, no build step, no network calls, no tracking. Saves stay in your browser.

## The labs

| Lab | What you do |
| --- | --- |
| Kuramoto fireflies | Orbiting lights that fall into step. Turn up the coupling and watch order appear. |
| Fibonacci and friends | Sequences where each term is the sum of the last few, as bars, ratios and rhythm. |
| Mandelbrot set | Zoom into the most famous boundary in mathematics and trace the orbit of any point. |
| Julia sets | Pick a point and see the fractal that belongs to it: connected, or shattered to dust. |
| Lorenz butterfly | Three simple equations, two starts a hair apart, and the moment they part company. |
| Clifford attractor | Four numbers and a million hops paint a field of dust. Nudge one and it reshapes. |
| Phyllotaxis | Seed heads from a single angle. Nudge it off the golden angle and the pattern breaks. |
| Superformula | One equation that draws circles, stars, petals and shells as you turn its six dials. |
| Harmonograph | Swinging pendulums draw looping figures that close, drift or slowly spiral in. |
| Gray–Scott patterns | Two chemicals that paint spots, stripes and coral. Stir them with a finger. |
| Cellular automata | Rule 30, Rule 110 and the Game of Life: draw cells, step the rule, watch gliders go. |
| Mandelbulb | A fractal in three dimensions, lit and turned by hand. |
| Hopf fibration | Circles that fill space, every one linked through every other. |
| Three-body problem | Three stars, one law of gravity, and a twin universe that shows how long a prediction lasts. |
| Crack the key | Every key is a square on a board. Race a machine that tries them all, then see why one more bit doubles the work. |
| RSA with tiny primes | A lock anyone may use and a key only one person holds. Send a message, then race an eavesdropper to factor the public number. |

All the mathematics is also on one page: https://wild-math.asymetryk.workers.dev/proofs.html

## Run it locally

You need nothing installed to use the site, and only [Node.js](https://nodejs.org) 20 or later to run the tests.

1. Clone the repository.
2. Serve the `site/` folder with any static file server. The pages use JavaScript modules, which browsers will not load from `file://`, so opening `index.html` directly does not work. For example:

   ```bash
   npx serve site
   ```

   or

   ```bash
   python3 -m http.server --directory site 8000
   ```

3. Open the address the server prints.

Run the unit tests (the mathematics of every lab, the saves, the music mapping and the frame) with:

```bash
npm test
```

## What is here

- **Gallery** (`site/index.html`): one card per lab from `site/js/core/registry.js`, plus the pieces saved in this browser. All sixteen labs are live.
- **Lab frame** (`site/js/core/lab-frame.js`): play, pause, step, reset, sliders, presets, seed, sound switch, local saves, restore after reload, keyboard shortcuts and a lesson panel. Later labs plug into it; see [docs/LAB_CONTRACT.md](docs/LAB_CONTRACT.md).
- **Math and proofs** (`site/proofs.html`, and the "Math and proof" card in each lab): for all sixteen labs a guided challenge, the equation with each letter defined and wired to the lab's controls, a worked example that the browser recomputes, a proof, derivation or evidence (labelled as such, with its assumptions), what is proved versus only simulated, prerequisites, related labs, a labelled application and sources. Content lives in `site/js/explore/`. Links of the form `labs/<id>.html#seed=…&p.<control>=…` open a lab with given settings.
- **Kuramoto lab** (`site/labs/kuramoto.html`): phases shown as lights orbiting a ring, the coherence R = |mean(exp(iθ))| as an arrow and as a plot over time, sliders for coupling, oscillator count and frequency spread, seven presets, and soft beats when lights pass the top of the ring (off until you tap Sound). A light can be dragged with a finger or the mouse. The lesson explains why aligned phases give R = 1 and equally spaced phases give R = 0, with buttons that set up each case.

- **Saved pieces** (`site/js/core/store.js`, `pieces.js`, `pieces-ui.js`): named snapshots with a thumbnail, parameters, version, seed, simulation state, palette, camera and sound settings. Remix copies a piece without touching the original. Pieces export to a `.wildmath.json` file and import in any other browser; the picture exports as a PNG. The page explains what browser storage cannot do, and a full store refuses the save without losing anything.
- **Music** (`site/js/core/music.js`, `synth.js`, `audio.js`): each lab maps its simulation data to notes (crossings to beats, sequence residues to notes, density to timbre). The Music card shows the mapping and offers scale, tempo, volume, mute and a WAV export of the last 15 seconds. Sound starts only when Sound is pressed; the same seed and state always give the same notes. On iPhone the audio engine is woken by the first tap on the page, and while sound is on the page plays through the ring/silent switch.

No dependencies, no build step, no network calls, no tracking. Saves stay in the browser's `localStorage`.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| . or → | Step forward 0.05 s |
| R | Reset to the start |
| S | Save with an automatic name |
| M | Sound on or off |
| 1–7 | Presets |

Shortcuts are ignored while typing in a text box, and a focused slider or button keeps its own Space and arrow keys.

## The Kuramoto model

dθᵢ/dt = ωᵢ + (K/N) Σⱼ sin(θⱼ − θᵢ), computed in the equivalent mean-field form ωᵢ + K·R·sin(ψ − θᵢ), which costs O(N) per step. Natural frequencies are normal with mean 0.75 turns per second and standard deviation σ. Integration is Heun's method at a fixed 1/120 s, so runs are identical on every device. Oscillator *i* always takes the *i*-th value from the seed's random streams, so changing N adds or removes lights without disturbing the others.

## Tests

`npm test` runs the unit tests with Node's own test runner; there is nothing to install.

The browser suites in `tests/browser/` drive headless Chromium over its debugging protocol, and WebKit through Playwright with an iPhone profile. They check touch, keyboard, reload, sound, saved pieces and each lab's own behaviour, and they expect the site to be served at the address in the `BASE` environment variable. The scripts in `deploy/k3s/` are how the maintainer runs them: each starts a throwaway pod on a home Kubernetes cluster, copies this checkout in, serves it there and runs the suites. They name that cluster's node and container images, so treat them as an example rather than something that runs anywhere.

What was tested for each lab, with actual results, is in [docs/CHECKLIST.md](docs/CHECKLIST.md). No physical device has been tested yet; see "Not tested, and known limits" there.

## Deploy

The live site is a Cloudflare Worker that only serves `site/` as static files ([wrangler.jsonc](wrangler.jsonc)); `deploy/cloudflare/deploy.sh` runs `wrangler deploy`. Any static host works just as well: upload the `site/` folder.

## Adding a lab

Read [docs/LAB_CONTRACT.md](docs/LAB_CONTRACT.md). A lab is a model with no DOM code (so it runs in Node tests), a lab object with its parameters, presets, view and lesson, and one line in the registry. Every lab must pass the shared rules in `tests/labs.test.js` and the generic browser suite.

## Licence

[MIT](LICENSE).
