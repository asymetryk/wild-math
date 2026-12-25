# Wild Math: plan for the three-body lab and the cipher labs

Planning only: nothing was implemented or run. Marks used below:

- **[hand-checked]**: arithmetic worked through while writing this plan.
- **[verify]**: from memory, or an estimate. Confirm it by a unit test or against the source before it goes on a page.

## Summary

### Recommended build order

1. **Three-body problem** (`three-body`). Follows the Lorenz lab's pattern closely and was asked for first.
2. **Crack the key** (`crack-the-key`). A real published 16-bit toy cipher, a live brute-force race and the scale-up meter.
3. **RSA with tiny primes** (`tiny-rsa`). Factor N to read the message. The meter compares today's best factoring method with a 4096-bit key.
4. Later: **Secrets in the open** (`key-exchange`, Diffie–Hellman on a clock), then elliptic curves over a tiny field.

Items 2 and 3 share one small meter module, so build them in that order.

### The best idea in each

- **Three-body:** each time the three bodies line up, the middle one sings its note. The figure-eight should sing 1‑2‑3‑1‑2‑3 forever; chaos sings something that never settles.
- **Crack the key:** every key is a square on a grid. One more secret bit doubles the grid. Wrong keys give static; the right key gives back the tune.
- **RSA:** the message is a melody. Encrypting scrambles it, decrypting restores it, and the eavesdropper gets it only by finding the factors.

### Decisions for the owner

1. **Ciphers: separate labs or one lab with modes?** Recommend separate. The frame gives each lab one question, one challenge, one proof and at most nine presets.
2. **What happens when two bodies nearly collide?** Recommend unsoftened gravity: when the numbers can no longer be trusted, say so and relaunch. The alternative (softened gravity) never stops but quietly changes the physics.
3. **Does changing a mass or starting speed relaunch the run?** Recommend yes, so that a link or save always describes the whole experiment.
4. **Is "18 million years" a fixed line, or a landmark on a scale?** Recommend a landmark. At a billion guesses a second it is about an 80-bit symmetric key. A 4096-bit RSA key comes out far beyond it (section 2.4).
5. **Does the charter's design gate apply?** The global manifesto asks for image mockups and a human lock before front-end code, and a spec pack for full-gate features. Image generation is not available in Claude. Recommend waiving both, since these labs reuse the existing frame. I read only the first half of the manifesto, not its modules, so check its exceptions first.

### Things in the repo that shape both labs

- `tests/explore.test.js` hard-codes thirteen labs in a test title and in `assert.equal(labIds.length, 13)`. Each new lab must update it.
- Preset values must sit on a slider step (`tests/labs.test.js`). An orbit needing eight decimals therefore cannot be stored in sliders. It must live in the model and be chosen by a `select`.
- A preset is merged with the lab's **defaults**, not the current settings.
- Settings links carry only controls, seed, palette and camera. Anything a person sets by dragging must be written back to a control or the link will not reproduce it.
- `lab.stepSeconds` may be a function of the parameters, and `lab.stepLabel(sim)` sets what Step announces. Both exist in `lab-frame.js`; the contract documents neither the function form nor `stepLabel`.
- Snapshots may not contain `null`, `NaN` or `Infinity`. Use `-1` or leave the field out.
- The default run must yield at least 5 notes in 15 seconds, and preset 1 must sound within about 2.5 seconds.
- Labs have 3 to 9 presets and 1 to 4 readouts.
- I read the `10-3d` checkout. Branch from `main` once labs 10 and 11 are merged, and recheck these points there.

---

# 1. Three-body problem

**Pitch.** Three stars, one rule: everything pulls on everything else. Two bodies trace the same ellipse forever; add a third and there is no general formula simple enough to be useful for predicting it. Launch the figure-eight and watch three stars chase each other round one curve. Then nudge a mass, drag a speed arrow and see whether your system dances, collides or throws a star away. A twin universe that began a hair's breadth away shows how long your prediction would have lasted.

## 1.1 Ideas, ranked

1. **The eclipse melody.** When the three line up, the middle body plays its note. Mathematicians really do describe orbits by this "syzygy sequence", so the sound is the mathematics.
2. **Launch by hand.** Rewind, drag the arrowheads, let go. A dotted line previews the first moments of the path.
3. **Twin universe.** A ghost system starts 10⁻⁶ away, with the gap on a powers-of-ten plot. In the figure-eight the ghost stays close for a long time; in the 3‑4‑5 scramble it departs.
4. **Shape sphere.** Forget size and rotation, and every triangle is one point on a sphere: equilateral triangles at the poles, line-ups on the equator. The map from motion to sphere is the **Hopf map**, so this links directly to the Hopf lab.
5. **Keep all three.** A game: design a launch that lasts as long as possible before an escape or collision.

**Version 1:** ideas 1 to 3, with seven presets. **Later:** 4 (first follow-up), 5, more orbit families, and 3D.

## 1.2 Controls

| id | Label | Type and range | Default | Notes |
| --- | --- | --- | --- | --- |
| `scene` | Starting arrangement | select, 7 options | `eight` | Holds the exact positions and velocities |
| `m1` `m2` `m3` | Mass of body 1, 2, 3 | 0.01–5, step 0.01 | 1 | Relaunches |
| `speed` | Starting speed | 0–1.5, step 0.01 | 1 | Multiplies every starting velocity |
| `edit` | Fine-tune the launch of | select: none, body 1, 2, 3 | none | Shows that body's two sliders |
| `kx1` `ky1` … `kx3` `ky3` | Extra speed across / up | −1–1, step 0.01 | 0 | Six controls, at most two visible. Dragging an arrow writes to these |
| `pace` | Playback pace | 1–8, step 1 | 4 | Whole internal steps per frame step, so the path is identical at every pace |
| `trail` | Trail length | 50–1500, step 50 | 600 | View only |
| `twin` | Show the twin universe | toggle | off | |
| `gap` | Twin's starting nudge | −10 to −2, step 1 | −6 | Power of ten; visible when `twin` is on |

**Actions:** "Edit the launch" (rewinds, pauses, shows the arrows) and "Put the twin back beside it".

`usesSeed: false`. The scatter preset is a fixed hand-picked launch.

When a mass differs from the scene's own, the `scene` hint says so: "This orbit was found for equal masses. You have changed one."

## 1.3 Starting conditions

Units: G = 1. Every scene is shifted so the centre of mass is at rest at the origin. The sources below are named from memory, so check each citation too.

| Scene | Masses | Start | Status |
| --- | --- | --- | --- |
| `eight` | 1, 1, 1 | r₁ = (0.97000436, −0.24308753), r₂ = −r₁, r₃ = 0; v₃ = (−0.93240737, −0.86473146), v₁ = v₂ = −v₃/2. Period ≈ 6.32591398 | Chenciner & Montgomery 2000, digits by Simó. Energy −1.28714, angular momentum 0 [hand-checked]. Period [verify] |
| `lagrange` | any | Equilateral triangle, side s = √3, turning about the centre of mass at ω = √(M/s³) | Computed from the masses, exact. Equal masses: ω ≈ 0.7598, period ≈ 8.269 [hand-checked] |
| `euler` | any | On a line. Equal masses at −1, 0, 1 with ω = √(5/4), period ≈ 5.620 [hand-checked] | For unequal masses solve Euler's quintic by bisection in the model |
| `pythagoras` | 3, 4, 5 | (1, 3), (−2, −1), (1, −1), all at rest | Burrau 1913; Szebehely & Peters 1967. Centre of mass at 0 and energy −769/60 [hand-checked] |
| `butterfly` | 1, 1, 1 | (−1, 0), (1, 0), (0, 0); v₁ = v₂ = (0.30689, 0.12551), v₃ = −2v₁. Period ≈ 6.2356 | Šuvakov & Dmitrašinović 2013 [verify]. Only five digits, and close passes |
| `moon` | 5, 0.05, 0.01 | Planet at distance 3 from the star, moon 0.12 from the planet, both circular | Our own design. About 13.6 moon orbits per planet orbit from Kepler's law [hand-checked]; stability [verify] |
| `scatter` | 1, 1, 1 | A circular pair, and a third body falling in | Our own design. Choose the numbers by experiment |

Spare candidates, all [verify]:

- "Moth": same form as `butterfly`, v₁ = (0.46444, 0.39606), period ≈ 14.8939.
- "Broucke A1": x = (−0.9892620043, 2.2096177241, −1.2203557197), v_y = (1.9169244185, 0.1910268738, −2.1079512924), period ≈ 6.283213. Positions and velocities each sum to zero [hand-checked], as they should.
- I do not remember Hénon's values reliably, so none are listed.

**Rule:** a periodic scene ships only if the test in 1.9 shows it returns to its start. Otherwise drop it.

## 1.4 Presets

1. **Figure-eight**: "Three equal stars chasing each other round one curve. Listen for 1‑2‑3."
2. **Heavier by a twentieth**: figure-eight with `m3` = 1.05. How long does it hold? The note is written after watching it.
3. **Spinning triangle**: `lagrange`, equal masses. An exact solution that the smallest error breaks.
4. **Trojans**: `lagrange` with 1, 0.01, 0.01. The same triangle, now stable, as with Jupiter's Trojan asteroids. The condition is (m₁m₂+m₂m₃+m₃m₁)/M² < 1/27; here it is 0.0193 against 0.0370 [hand-checked].
5. **Breathing triangle**: `lagrange` with `speed` 0.8. Each body follows its own ellipse and the triangle stays equilateral.
6. **3‑4‑5 scramble**: `pythagoras`, twin on.
7. **Planet and moon**: `moon`. A calm hierarchy.
8. **Butterfly**: only if it passes the return test.
9. **Thrown out**: `scatter`, twin on.

Keep `euler` in the select only: it looks like a spinning rod until it breaks.

## 1.5 Model

**State:** `t`, `n` (internal steps), positions and velocities of three bodies (12 numbers), the same for the twin, starting energy, eclipse detector state, last 24 eclipses, `status` (`running`, `escaped`, `collided`), hold timer, trail ring.

**Integrator.** Fourth-order Yoshida composition of leapfrog with a fixed step H = 0.0025, and `pace` × H per frame step.

- *Why symplectic:* with a fixed step the energy error stays bounded instead of creeping, which is what periodic orbits need.
- *Close encounters:* halve the step to H/2ᵏ when τ = min √(r³/(mᵢ+mⱼ)) falls so low that H > 0.02·τ. Re-evaluate at each substep and return to the H grid. Calm scenes should stay at k = 0. During an encounter the strict symplectic property is lost, and the page says so.
- *Limit:* at most 4,000 substeps per H. Beyond that the status becomes `collided`.
- *Not chosen:* plain adaptive Runge–Kutta (energy drifts on long periodic runs), softening (changes the orbits), regularisation (accurate, but too much machinery to explain here).

The 0.02 and 4,000 are starting guesses [verify].

**`step(dt)` returns events:**

- `eclipse {middle, size}`: the signed area of the triangle changed sign. Use hysteresis: the scaled area must have exceeded a small threshold since the last eclipse. Without it, rounding noise in the `euler` scene, which is always in line, would fire constantly. The figure-eight also *starts* in line, so handle an initial area of zero.
- `approach {pair, distance, speed}`: a pair distance reached a local minimum.
- `cross {body, side}`: a body crossed the horizontal line through the centre of mass.
- `escape {body}`, `collision {pair}`, `relaunch`.

**Escape test:** the body is receding, is several times further out than the other two are from each other, and has positive energy relative to that pair. It is a practical test, not a theorem, and is described that way.

**After a collision** hold for 3 seconds, then relaunch. `time` keeps counting so the music grid never runs backwards; only `reset()` returns it to 0. Changing a mass or launch control relaunches in the same way. If the twin collides, only the twin freezes.

**Snapshot:** `{ t, n, a: [12], b: [12], e0, side, word, status, hold, trail }`. Positions are plain JSON numbers, which restore exactly. Trails are 16-bit integers in base64 as in Lorenz, scale 1000, clamped to ±32. Target under 60 kB.

**`restore`:** requires 12 finite numbers per system within ±10⁶ and a known status. A damaged trail is dropped, not fatal.

**Exports for tests:** `accelerations`, `energy`, `angularMomentum`, `integrate(state, masses, h, steps)`, `startOf(scene, masses)`, `createThreeBody`.

## 1.6 View

**Stage.** Centre-of-mass frame. Bodies are discs with radius proportional to the cube root of mass, labelled 1, 2, 3, so they are not told apart by colour alone. Trails fade with age. The twin is drawn as thin hollow rings and thin trails. An eclipse flashes a line through all three bodies. Captions: closest distance top left, last eclipses along the bottom.

**Camera.** Automatic fit by default, eased and following the bound bodies after an escape. Pinch, scroll or drag takes over; Reset view returns to automatic. `getCamera` gives `{ x, y, zoom, auto }`.

**Launch editing.**

- Arrows appear only at the start of a run while paused.
- Each arrowhead is a 44 px touch target. If two overlap, the body chosen in `edit` wins.
- A drag snaps to 0.01, writes `kx`/`ky` and beyond ±1 stops at the limit. Dragging elsewhere pans as usual.
- The dotted preview runs `integrate` for about 400 coarse steps, at most once per animation frame.

Dragged arrows show the final velocity after the centre-of-mass shift, so one body's change slightly alters the others' arrows. Say so in the hint.

**Aux.** The twin gap on a powers-of-ten plot when `twin` is on, otherwise the three pair distances over time. Below it, a text line of recent eclipses.

**Readouts:** Eclipses (primary, e.g. "1 2 3 1 2 3"), Closest pair, Energy drift, Twin gap ("–" when off).

## 1.7 Accessibility

- Everything draggable also has sliders. Arrow buttons for pan and zoom sit under the plot, as in Lorenz.
- Announce escapes, collisions and relaunches. Do **not** announce each eclipse; the readout holds them.
- Reduced motion: the frame starts paused; skip the flash and the camera easing.
- `stageLabel` describes the three bodies, the trails and the twin.

## 1.8 Music

| From | To |
| --- | --- |
| The three line up | One note chosen by the middle body: degree 5, 7 or 9. Wider line-ups sound longer |
| Two bodies make a close pass | A low note, degree 0 to 4: the closer the pass, the higher the note and the brighter the tone |
| A body crosses the centre line | A quiet tick, degree 10, 11 or 12 by body |
| Left or right of centre | Position left or right |
| A body escapes, or two collide | One long low chord of three notes |

Close passes count only below a set fraction of the average distance, and each pair may sound at most once per 0.12 s, so a tight pair purrs instead of drowning everything. A spinning triangle never lines up, which is why the centre-line ticks exist: they give it six quiet beats a turn. The sequencer's limit of four per sixteenth does the rest.

## 1.9 Explorer outline

- **Question:** If you know exactly how three stars pull on each other, why can't you say where they will be?
- **Challenge:** (1) run the figure-eight with the twin on and watch the gap; (2) set `m3` to 1.05; (3) return it to 1 and lower `speed` to 0.95; (4) switch to 3‑4‑5 with the same nudge. Success: the same tiny nudge matters little in one system and completely in another. Write exact times only after measuring them.
- **Equations:** acceleration of body i; total energy; angular momentum.
- **Variables with live controls:** `m1`, `m2`, `m3`, `speed`, `gap`.
- **Worked example:** the 3‑4‑5 start. The sides are 3, 4 and 5; everything is at rest; so E = −(3·4/5 + 3·5/4 + 4·5/3) = −(2.4 + 3.75 + 6.667) = −769/60 ≈ −12.817. `check()` recomputes this, checks that the centre of mass is 0, and checks the figure-eight's energy (−1.28714) and zero angular momentum.
- **Proof (kind `proof`):** *Lagrange's triangle works for any three masses.* With all sides equal to s, body i accelerates by Σ mⱼ(rⱼ−rᵢ)/s³ = (M/s³)(R−rᵢ), where R is the centre of mass. That points at R with strength proportional to distance: exactly what turning at ω² = M/s³ needs. Short, complete and surprising.
- **Proved:** energy, momentum and angular momentum are conserved by the exact equations; the triangle; the figure-eight exists (Chenciner & Montgomery 2000, cited, not reproduced).
- **Careful wording on "no formula":** Bruns and Poincaré showed there are no further conserved quantities of certain kinds. Sundman (1912) did find a convergent series when angular momentum is not zero, but it converges far too slowly to use. So write "no general formula of practical use", not "no solution".
- **Only simulated:** every trajectory on screen, the escape test, and the long life of the figure-eight. Its stability has computer-assisted support (Kapela & Simó 2007) [verify scope].
- **Application (documented):** Trojan asteroids share Jupiter's orbit near the triangle points.
- **Related:** `lorenz`, `hopf`, `harmonograph`.
- **Sources:** Chenciner & Montgomery 2000 (Annals of Mathematics 152); Moore 1993 (PRL 70); Szebehely & Peters 1967 (Astronomical Journal 72); Šuvakov & Dmitrašinović 2013 (PRL 110); a celestial mechanics textbook for Lagrange, Trojans and Sundman. Check page numbers.

## 1.10 Tests and acceptance

**Unit (`tests/three-body.test.js`)**

- Accelerations match a hand-worked case, and mass-weighted accelerations sum to zero.
- Halving the step cuts the error about sixteenfold on the figure-eight.
- The figure-eight returns to its start within 10⁻⁴ after one period (use h = period/2530), and its first twelve eclipses are a repeating cycle of all three bodies.
- The Lagrange triangle keeps equal sides to 10⁻⁸ for one turn, for masses (1, 1, 1) and (1, 0.01, 0.01).
- Euler's line for unequal masses satisfies the balance equation to 10⁻¹⁰ and fires no eclipses while in line.
- 3‑4‑5: energy drift is under 10⁻⁵ to t = 20, and the escaping body is the same at H and H/2. If it is not, the preset note must not name the escaper. (I recall body 3 escaping, leaving 4 and 5 as a pair [verify].)
- Every `pace` gives the same state after the same number of internal steps.
- `speed` = 0 in `eight` and `lagrange` ends in `collided`, with finite numbers and a later relaunch.
- Turning the twin on does not change the main system.
- Damaged snapshots are refused; a snapshot taken mid-encounter continues exactly.

**Browser (`tests/browser/three-body.mjs`)**

- "Edit the launch" rewinds and pauses. Dragging an arrowhead by touch changes `kx`/`ky`, and the link reproduces the launch.
- Dragging elsewhere pans; Reset view restores automatic fit.
- Turning on the twin draws a second system and the gap plot.
- A step costs under 1 ms on average and under 4 ms during the 3‑4‑5 close pass.
- After an escape the remaining pair is still on screen.
- Screenshots of each preset at phone and desktop size.

**Accepted when**

- [ ] All shared checks (`tests/labs.test.js`, `LABS=three-body try.sh labs`) pass.
- [ ] The figure-eight runs 10 minutes with energy drift under 10⁻⁶ and no visible change of shape.
- [ ] With sound logged, the figure-eight's eclipse notes repeat in threes.
- [ ] Every launch reachable by dragging is reachable by keyboard.
- [ ] No preset note claims something a test has not confirmed.

## 1.11 Files, size, risks

**Create:** `site/js/labs/three-body/{model,lab,main}.js`, `site/js/explore/three-body.js`, `site/labs/three-body.html`, `site/css/labs/three-body.css`, `tests/three-body.test.js`, `tests/browser/three-body.mjs`.
**Change:** `core/registry.js`, `labs/all.js`, `explore/all.js`, `tests/explore.test.js`.
**Size:** model ≈ 380 lines, lab ≈ 520, explorer ≈ 170, tests ≈ 400. Total about 1,500. The frame needs no change.

**Risks:** accuracy in the 3‑4‑5 close passes; five-digit orbits drifting; arrow dragging in a small square; a tight pair dominating the sound.

---

# 2. Cipher labs

**Pitch.** With a four-bit key you can watch a thief try all sixteen keys. Add one bit and the thief's job doubles. Keep adding and the race that took a second outlasts the Sun. These labs let you run real, tiny ciphers by hand, race a cracker, and slide the same lock up to real sizes, with honest numbers.

## 2.1 One lab or several

Recommend several. The frame's fixed parts (one question, one guided challenge, one proof) fit one idea each. The two ideas also scale differently, and that is the main thing to teach:

- **Symmetric key:** try every key. Each bit doubles the work.
- **Public key:** do not try keys at all; attack the underlying maths. Each bit adds much less, which is why RSA keys are so much longer.

| Lab | id | Question | When |
| --- | --- | --- | --- |
| Crack the key | `crack-the-key` | Why does one more bit double the thief's work? | Version 1 |
| RSA with tiny primes | `tiny-rsa` | How can a lock be public and its key still secret? | Version 1 |
| Secrets in the open | `key-exchange` | How can two people agree a secret while everyone listens? | Next |
| Points on a curve | `tiny-curve` | Why do small elliptic-curve keys match long RSA keys? | Later |

## 2.2 Ideas, ranked

1. **The doubling grid.** Every key is one square: 4 bits is 4 × 4, 16 bits is 256 × 256. Each added bit doubles the board. This is the picture that makes "2 to the n" felt.
2. **The encrypted melody.** Letters are notes. Encrypted, the tune is scrambled; a wrong key gives another scramble; the right one brings it back.
3. **The scale-up meter.** One ruler from a second to far past the age of the universe, marked with a day, a lifetime, 18 million years and the age of the universe. Your toy sits at one end and the real key at the other.
4. **The lock that cannot be picked.** With a one-time pad the cracker finishes, and finds *every possible message*. Brute force succeeds and learns nothing.
5. **Beat the cracker.** Tap squares to guess before the machine does. There is no "warmer" or "colder", which is the lesson.

**Version 1:** all five, in `crack-the-key` and `tiny-rsa`. **Later:** Diffie–Hellman, curves, a flip-one-bit avalanche view, Vigenère with frequency analysis.

## 2.3 How a step-through algorithm fits the frame

The frame assumes something that flows in time. Map it like this:

- `step(dt)` adds to a clock. When the clock passes the next beat, one discrete action happens (one key tried, one letter encrypted) and an event is returned. Fast rates do several actions per step.
- `stepSeconds` is a function returning one beat, so the **Step button performs exactly one action**. `stepLabel` says what it was: "Tried key 0110: wrong."
- `reset()` returns to the same puzzle with nothing tried. A new seed gives a new secret.
- `snapshot()` is tiny: the clock, the next key number and any keys tried by hand. Everything else is rebuilt from the seed and settings.
- Changing key size starts a new puzzle but `time` keeps counting.

**Where it strains:** there is no natural end. After the key is found the lab enters a `solved` state that repeats the recovered tune, so sound and picture stay alive. A win needs an announcement and a visible banner, both possible in the view with `api.announce`. No frame change is needed, but the contract should document `stepLabel` and function-valued `stepSeconds`.

## 2.4 The honest scale-up

Put this in `site/js/labs/shared/key-scale.js`. Work in logarithms throughout, because 2⁴⁰⁹⁶ overflows a JavaScript number.

**Symmetric keys.** Average time = 2ⁿ⁻¹ ÷ guesses per second.

| Key | 10⁹ guesses/s | 10¹⁸ guesses/s |
| --- | --- | --- |
| 16 bits | 33 microseconds | instant |
| 56 bits (old DES) | 1.1 years | 0.04 seconds |
| 80 bits | 19 million years | 7 days |
| 128 bits | 5 × 10²¹ years | 5 × 10¹² years |
| 256 bits | about 2 × 10⁶⁰ years | about 2 × 10⁵¹ years |

[hand-checked, rounded; the unit test recomputes them]

So the owner's "18 million years" is about an **80-bit** key at a billion guesses a second, or about **110 bits** at a billion billion. At 10¹⁸ guesses a second a 128-bit key still takes about 390 times the age of the universe. "10⁹ a second" means one fast machine and is a stated assumption, not a measurement; the slider lets people pick their own.

**RSA.** A 4096-bit RSA key is **not** 2⁴⁰⁹⁶ work. Nobody tries keys; they factor N. The best known method for large ordinary computers is the general number field sieve, whose cost grows roughly like

exp( (64/9)^(1/3) · (ln N)^(1/3) · (ln ln N)^(2/3) )

This is slower than exponential growth in the number of bits. Calibrate it to a real record instead of quoting it raw: RSA-250 (829 bits) was factored in 2020 using about 2,700 core-years [verify].

| RSA key | Work compared with 829 bits | Core-years | With a billion cores |
| --- | --- | --- | --- |
| 1024 | about 200 × | about 5 × 10⁵ | about 5 hours |
| 2048 | about 2 × 10¹¹ × | about 6 × 10¹⁴ | about 600,000 years |
| 4096 | about 2 × 10²³ × | about 5 × 10²⁶ | about 5 × 10¹⁷ years |

[formula hand-calculated; the unit test recomputes it]

The page must say: this drops a term the theory leaves open, ignores the enormous memory needed, and assumes no better method is found. Treat it as orders of magnitude only. Published strength tables put RSA-2048 at about 112 bits and RSA-3072 at about 128 [verify in NIST SP 800-57]; the raw formula gives somewhat higher figures, which is another reason not to show it as "bits of security".

**Show the gap between methods.** The toy cracker uses trial division, which for a 4096-bit key would mean up to about 2²⁰⁴⁸ candidate divisors. The meter shows both lines: "the way this toy does it" and "the best way known".

**Quantum, in three sentences.** A large, reliable quantum computer running Shor's algorithm would break RSA, Diffie–Hellman and elliptic curves of every practical size. No machine known today is near that; estimates of what is needed have been falling, and replacement standards were published in 2024 (FIPS 203, 204, 205) [verify current estimates when writing]. For symmetric keys the known quantum speed-up (Grover) at best halves the exponent, so 256-bit keys remain comfortable.

**Warning, always visible under the stage in both labs:** "These are toys for learning. They protect nothing. Real software should use well-tested libraries."

---

## 2A. Crack the key

### Controls

| id | Label | Type and range | Default |
| --- | --- | --- | --- |
| `cipher` | Lock | select: `caesar`, `saes`, `pad` | `saes` |
| `bits` | Secret key bits | 4–16, step 1 (only for `saes`) | 8 |
| `rate` | Cracker speed | 0–12, step 1, shown as 1 to 4,096 guesses a second | 4 (16 a second) |
| `cracker` | Cracker running | toggle | on |
| `real` | Real key size | 8–256, step 8 | 128 |
| `power` | Real attacker's speed | 3–21, step 1, shown as a power of ten per second | 9 |

The seed picks the secret key and the message. **Action:** "Try this key" (tests the highlighted square). The frame's New seed button gives a new message.

### The three locks

- **Caesar:** 26 shifts, one row of squares. Warm-up.
- **Simplified AES (`saes`):** a published teaching cipher (Musa, Schaefer & Wedig 2003) with a 16-bit block, a 16-bit key and two rounds that use the same kinds of steps as real AES. Using a published design means it can be tested against known answers. The `bits` slider sets how many key bits are secret; the page says plainly that the others are given away.
  - S-box, 0 to F: `9 4 A B D 1 8 5 6 2 0 3 C E F 7`.
  - Test vector: plaintext `6F6B`, key `A73B`, round keys `1C27` and `7651`, ciphertext `0738` [hand-checked end to end, so this S-box and vector agree].
- **One-time pad (`pad`):** two 5-bit letters and a 10-bit key: 1,024 squares. Five bits give 32 symbols: 26 letters and six punctuation marks. Every square is a readable pair, and every possible pair appears exactly once.

**How the cracker knows it has won:** the eavesdropper knows every message begins `msg:`. That is two 16-bit blocks, so a false match is rare (about 1 in 65,000 for a full 16-bit search). Knowing only one block would give false keys often. For `pad` there is no such clue, because the key is as long as the message.

### Presets

1. **Sixteen keys**: `saes`, 4 bits, slow. 2. **One more bit**: 5 bits. 3. **Eight bits**: the default. 4. **All sixteen bits**: 65,536 keys at full speed (16 seconds for a full sweep). 5. **Caesar's shift.** 6. **You against the machine**: 5 bits, 1 guess a second. 7. **The lock that can't be picked**: `pad`. 8. **Real size**: `real` 128, `power` 18.

### Model

- State: `t`, `phase`, `next`, `hand` (keys tried by hand, at most 256), `status` (`searching`, `solved`, `exhausted`), `solvedBy` (`you`, `machine`, `none`).
- Keys are tried in order from 0; the seed puts the secret anywhere, so the average is half the board.
- Exports: `saesEncrypt`, `saesDecrypt`, `saesRounds` (every intermediate state, for the aux view), `caesar`, `padDecrypt`, `createCracker`.
- At most 35 tries per frame step at top speed.
- `restore` rejects a key number beyond the board, an unknown status, or a stored `solved` that the seed's own key contradicts.

### View

- **Stage:** the grid. Untried squares are dark. Tried squares take a colour from the first byte they decrypt to, so the board fills with static and has no hot or cold regions. The winner glows. Above it: the intercepted ciphertext and the latest attempt. Moving the `bits` slider visibly doubles the board.
- **Hand guesses:** below 10 bits, tap a square to select it, then "Try this key". Above that, squares are too small to tap; the hint says so, and pinch zoom is left for later.
- **Aux:** (1) the latest key's trip through the cipher, one row of four hex tiles per stage; (2) the scale-up meter.
- **Readouts:** Keys tried (primary, "37 of 256"), Latest attempt, Real lock would take.

### Accessibility

- The grid has one tab stop. Arrow keys move the selection and Enter tries it. The view must call `preventDefault`, because the frame uses ArrowRight as Step and ignores keys whose default was prevented.
- Announce only the selection, hand results, the win and the end of the sweep. Never announce each machine guess.
- Tried, untried, selected and winning squares differ by outline or mark as well as colour.
- Reduced motion: no grow animation; the board simply appears at its new size.

### Music

| From | To |
| --- | --- |
| A wrong key | One short quiet note: the decrypted byte's remainder decides the pitch |
| Halfway, and each doubling of keys tried | A low beat |
| The right key | The message's own tune, letter by letter, repeated while solved |
| The pad's readable answers | Always in tune, every one, so the ear cannot pick a winner either |

At high speed only the last wrong key in each step makes a note, and the sequencer thins it further. At one guess a second the default 15 seconds must still yield five notes; only the default preset is tested, and it runs at 16 a second.

### Explorer

- **Question:** Why does one more bit double the thief's work?
- **Challenge:** crack 4 bits, then 5, then 8; compare the time; then slide the real size to 128. Success: each bit doubles the board, so 124 more bits multiply the work by 2¹²⁴.
- **Equations:** keys = 2ⁿ; average guesses = (2ⁿ + 1)/2; time = 2ⁿ⁻¹ ÷ rate.
- **Variables:** `bits`, `rate`, `real`, `power` all live.
- **Worked example:** 8 bits at 16 a second is 256 keys: 16 seconds at worst, about 8 on average. Then 56 bits at 10⁹ a second is about 1.1 years. `check()` recomputes both and the S-AES test vector.
- **Proof (kind `proof`):** *the one-time pad gives nothing away.* For any ciphertext c and any message m of the same length there is exactly one key, k = c XOR m, that turns one into the other. If keys are equally likely, every message is equally consistent with what was intercepted. Hypotheses: the key is random, as long as the message, secret, and used once.
- **Proved:** the count 2ⁿ; the average; the pad. **Not proved:** that real AES has no shortcut. Nobody has proved it; decades of public attempts have found nothing practical. This belongs on the page.
- **Application (documented):** the 56-bit DES standard was broken by brute force in 1998 by a purpose-built machine (EFF) [verify details].
- **Sources:** Shannon 1949; Musa, Schaefer & Wedig 2003 (Cryptologia); FIPS 197; EFF, *Cracking DES*, 1998.
- **Related:** `automata`, `recurrences`, `tiny-rsa`.

---

## 2B. RSA with tiny primes

### Controls

| id | Label | Type and range | Default |
| --- | --- | --- | --- |
| `size` | Size of the public number N | 6–24 bits, step 1 | 8 |
| `beat` | Letters per second | 1–8, step 1 | 3 |
| `cracker` | Eavesdropper running | toggle | on |
| `guesses` | Eavesdropper's speed | 0–8, step 1, shown as 1 to 256 divisions a second | 1 |
| `map` | Show every number's jump | toggle | on (N up to 255 only) |
| `real` | Real RSA size | 512–4096, step 512 | 4096 |
| `cores` | Real attacker's computers | 3–12, step 1, power of ten | 9 |

The seed picks the primes and the message. **Action:** "Guess a factor", using a small number field in the aux area.

### Choosing the toy keys

- N needs at least 6 bits so that letters 2 to 27 fit below it.
- Compute λ = lcm(p−1, q−1), e = the smallest odd number from 3 that shares no factor with λ, and d = the inverse of e.
- **Reject pairs where d = e.** For N = 35 and 39, λ = 12 and *every* allowed e is its own inverse, so the "private" key would equal the public one. N = 33, 51, 55 and 57 work [hand-checked].
- Some numbers never move: at least nine for any RSA key, including 0, 1 and N−1. The page explains this instead of hiding it.
- N below 2²⁴ keeps every product below 2⁴⁸, safely exact in a JavaScript number.

### What happens, one beat at a time

1. **Make the lock:** show p, q, N, e, and keep d hidden behind "secret".
2. **Send:** each letter m becomes c = mᵉ mod N, drawn as a jump across the ring.
3. **Receive:** the owner of d jumps each one back.
4. **Eavesdrop:** meanwhile the cracker divides N by 2, 3, 5, 7… When a division is exact it computes d and reads the message.

The person races step 4 by finding a factor first.

### View, readouts, sound

- **Stage:** a ring of N points with chords from m to mᵉ mod N; the current letter's jump is bright. Above 8 bits the ring is unlabelled and shows only the message's jumps.
- **Aux:** sent and received letters as a small table, the eavesdropper's latest division, and the scale-up meter with both lines from section 2.4.
- **Readouts:** Public key ("N = 187, e = 3"), Eavesdropper ("tried 7 of 13 at most"), Message seen by the eavesdropper, Real key would take.
- **Music:** letter → note; its encrypted number → note (remainder, further right and brighter); a failed division → quiet tick; a factor found → chord, then the true tune. Plain on the left, encrypted on the right: people hear the scramble and the return.
- **Accessibility:** the table carries everything the ring shows. Announce phase changes, hand guesses and the result, not each beat.

### Presets

1. **Tiny lock** (N of 6 bits). 2. **Eight bits** (default). 3. **Find the factors** (12 bits, slow cracker). 4. **Hard for you, easy for it** (20 bits, fast cracker). 5. **Listen to the scramble** (cracker off). 6. **A real key** (`real` 4096). 7. **A key already broken** (`real` 1024, `cores` 6; wording: "within reach of a very large effort", not "broken") [verify].

### Explorer

- **Question:** How can everyone have the lock while only one person has the key?
- **Challenge:** factor a 6-bit N by hand, then 12, then 20 bits; then slide the real size.
- **Equations:** N = p·q; c = mᵉ mod N; m = cᵈ mod N; e·d = 1 + k·λ.
- **Worked example:** p = 3, q = 11, N = 33, e = 3, d = 7. Take m = 4: 4³ = 64 = 31 mod 33. Then 31 = −2, and (−2)⁷ = −128 = 4 mod 33 [hand-checked]. `check()` repeats this for all 33 messages, plus the well-known N = 3233, e = 17, d = 2753, 65 → 2790 [verify].
- **Proof (kind `proof`):** *decrypting always undoes encrypting.* By Fermat's little theorem mᵉᵈ = m modulo p, including when p divides m (both sides are 0). The same holds modulo q. Since p and q are different primes, N divides the difference. Covering the case where p divides m is what makes it complete. State that Fermat's theorem is assumed.
- **Proved:** decryption works; knowing the factors gives d. **Not proved:** that factoring is hard, or that breaking RSA requires factoring.
- **Honesty note:** encrypting letter by letter is only a substitution cipher, because the same letter always gives the same number. Real RSA adds random padding, and usually protects just a short key for a symmetric cipher.
- **Application (documented):** RSA signatures on website certificates [cite the relevant standard].
- **Sources:** Rivest, Shamir & Adleman 1978; Boudot et al. 2020 (RSA-250); a number field sieve reference; NIST SP 800-57; Shor 1997.
- **Related:** `recurrences` (remainders), `crack-the-key`.

---

## 2C. Later: sketches

- **Secrets in the open.** Two hands on a clock of p hours. Classic numbers: p = 23, g = 5, secrets 6 and 15 give 8 and 19, shared secret 2 [hand-checked]. Proof: (gᵃ)ᵇ = (gᵇ)ᵃ. Use paint mixing only as an opening picture, labelled an analogy. Its meter uses number-field-sieve scaling too: 4096-bit Diffie–Hellman is not 2⁴⁰⁹⁶ work either. The proof does not cover an attacker who alters messages in transit.
- **Points on a curve.** y² = x³ + 2x + 2 modulo 17, starting point (5, 1), which is on the curve [hand-checked]; 19 points in all [verify]. The best known general attack takes about the square root of the group size, so 256-bit curves give about 128-bit strength.

## 2.5 Tests and acceptance for the cipher labs

**Unit**

- Scale module: the tables in 2.4 are reproduced; 4096 bits never yields `Infinity`; every added bit doubles the symmetric time; RSA time rises with size but by far less than doubling per bit.
- S-AES: the test vector, round keys included; decrypt undoes encrypt for all 65,536 blocks under several keys and for one block under all keys.
- Caesar has 26 distinct keys. The pad gives each of the 1,024 messages exactly once.
- For 200 seeds at 4 to 10 bits the cracker finds the true key and no earlier false one. One seed is swept at 16 bits.
- RSA: for every generated key up to 10 bits, all N messages survive the round trip; e ≠ d; p ≠ q; `size` is the exact bit length for every allowed value.
- One Step performs exactly one action at rates from 1 to 64 a second.
- A snapshot taken mid-search resumes on the same next key; forged "solved" snapshots are refused.

**Browser**

- Tapping a square and "Try this key" works by touch; arrows and Enter do the same without triggering the frame's Step.
- A hand win and a machine win show different banners and one announcement each.
- Moving `bits` from 4 to 5 doubles the number of squares.
- The `pad` preset ends `exhausted` and never claims a win.
- The 16-bit sweep finishes with no frame over 50 ms.
- The warning text is visible at phone size without opening anything.
- Letters and their notes match before encryption and after decryption.

**Accepted when**

- [ ] The shared lab checks pass for each new lab.
- [ ] Every figure in the scale meter comes from the tested module, with its assumptions on screen.
- [ ] No text says or implies that a 4096-bit RSA key needs 2⁴⁰⁹⁶ guesses.
- [ ] Each page separates what is proved from what is only believed to be hard.
- [ ] A person can follow one complete encryption with the Step button alone.

## 2.6 Files, size, risks

**Create, per lab:** `site/js/labs/<id>/{model,lab,main}.js`, `site/js/explore/<id>.js`, `site/labs/<id>.html`, `site/css/labs/<id>.css`, `tests/<id>.test.js`, `tests/browser/<id>.mjs`.
**Create once:** `site/js/labs/shared/key-scale.js` (numbers, no DOM), `site/js/labs/shared/scale-meter.js` (drawing), `tests/key-scale.test.js`.
**Change:** `core/registry.js`, `labs/all.js`, `explore/all.js`, `tests/explore.test.js`, and `docs/LAB_CONTRACT.md` (document `stepLabel` and function-valued `stepSeconds`).
**Size:** about 1,300 lines for `crack-the-key`, 1,300 for `tiny-rsa` and 250 for the shared parts.

**Risks**

- *Copy that overclaims.* Security numbers date quickly. Keep assumptions beside each number and the sources dated.
- *Too much on one small screen.* The grid is the stage; everything else goes in aux.
- *Luck.* A hand guess at 5 bits usually loses to the machine. That is the point, but the note must say so kindly.
- *Two extra labs.* If scope must shrink, ship `crack-the-key` alone. It carries the owner's original idea. Its meter should then include one RSA line, so the 4096-bit question is still answered correctly.
