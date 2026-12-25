# Delivery checklist

Actual results for every live lab, measured by `tests/browser/checklist.mjs` in Chromium on the k3s cluster against this checkout. Regenerate the table with `deploy/k3s/checklist.sh`; everything between the two markers is rewritten by that script, so edit only the text outside them.

<!-- checklist:start -->
| Lab | Rendering | Audio | Export | Restoration | Proof links | Application | Keyboard | Reduced motion | Phone and desktop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kuramoto fireflies | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Fibonacci and friends | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Mandelbrot set | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Julia sets | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Lorenz butterfly | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Clifford attractor | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Phyllotaxis | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Superformula | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Harmonograph | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Gray–Scott patterns | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Cellular automata | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Mandelbulb | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Hopf fibration | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Three-body problem | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| Crack the key | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| RSA with tiny primes | pass | pass | pass | pass | pass | pass | pass | pass | pass |

16 of 16 labs pass every column. The Crack the key and RSA with tiny primes rows were each measured on their own (`LABS=<id> deploy/k3s/try.sh checklist`) when those labs were added; the other rows are from the earlier full run.

### What was measured, lab by lab

**Kuramoto fireflies** (`labs/kuramoto.html`)

- Rendering: pass. 848 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 39 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 94518 bytes, WAV 937172 bytes, piece file 5313 bytes.
- Restoration: pass. saved at 10.38 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 4 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 3 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 52 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Fibonacci and friends** (`labs/recurrences.html`)

- Rendering: pass. 2198 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 12 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 63226 bytes, WAV 938640 bytes, piece file 8115 bytes.
- Restoration: pass. saved at 10.39 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 3 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 54 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Mandelbrot set** (`labs/mandelbrot.html`)

- Rendering: pass. 9055 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 16 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 428252 bytes, WAV 937172 bytes, piece file 8826 bytes.
- Restoration: pass. saved at 10.38 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Artistic use", 5 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 58 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Julia sets** (`labs/julia.html`)

- Rendering: pass. 7618 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 16 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 428007 bytes, WAV 937172 bytes, piece file 10151 bytes.
- Restoration: pass. saved at 10.38 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 4 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Artistic use", 4 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 63 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Lorenz butterfly** (`labs/lorenz.html`)

- Rendering: pass. 210 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 7 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 113725 bytes, WAV 931292 bytes, piece file 25127 bytes.
- Restoration: pass. saved at 10.31 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 4 sources cited, 1 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 55 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Clifford attractor** (`labs/clifford.html`)

- Rendering: pass. 2685 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 20 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 348863 bytes, WAV 940112 bytes, piece file 7504 bytes.
- Restoration: pass. saved at 10.41 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 3 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Artistic use", 3 sources cited, 1 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 55 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Phyllotaxis** (`labs/phyllotaxis.html`)

- Rendering: pass. 508 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 16 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 164912 bytes, WAV 940112 bytes, piece file 13225 bytes.
- Restoration: pass. saved at 10.41 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 4 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 5 sources cited, 1 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 61 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Superformula** (`labs/superformula.html`)

- Rendering: pass. 2436 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 16 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 91458 bytes, WAV 939376 bytes, piece file 6231 bytes.
- Restoration: pass. saved at 10.40 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 4 sources cited, 2 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 60 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Harmonograph** (`labs/harmonograph.html`)

- Rendering: pass. 1749 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 14 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 388022 bytes, WAV 937172 bytes, piece file 11610 bytes.
- Restoration: pass. saved at 10.38 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 4 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 56 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Gray–Scott patterns** (`labs/gray-scott.html`)

- Rendering: pass. 8968 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 48 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 740312 bytes, WAV 934968 bytes, piece file 187892 bytes.
- Restoration: pass. saved at 10.35 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Derivation with 6 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 4 sources cited, 1 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 61 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Cellular automata** (`labs/automata.html`)

- Rendering: pass. 316 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 96 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 35340 bytes, WAV 941580 bytes, piece file 26681 bytes.
- Restoration: pass. saved at 10.43 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 6 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 6 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 63 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Mandelbulb** (`labs/mandelbulb.html`)

- Rendering: pass. 5950 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 18 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 581731 bytes, WAV 939376 bytes, piece file 10320 bytes.
- Restoration: pass. saved at 10.40 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Artistic use", 3 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 57 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Hopf fibration** (`labs/hopf.html`)

- Rendering: pass. 1050 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 17 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 289620 bytes, WAV 941580 bytes, piece file 8422 bytes.
- Restoration: pass. saved at 10.43 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 4 sources cited, 0 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 57 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Three-body problem** (`labs/three-body.html`)

- Rendering: pass. 177 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 13 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 41064 bytes, WAV 934232 bytes, piece file 45013 bytes.
- Restoration: pass. saved at 10.34 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 4 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 6 sources cited, 5 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 68 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**Crack the key** (`labs/crack-the-key.html`)

- Rendering: pass. 4557 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 58 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 72755 bytes, WAV 942316 bytes, piece file 13652 bytes.
- Restoration: pass. saved at 10.43 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 4 steps; worked example recomputed and agrees; lab to proofs page and back both open; 3 related-lab links open.
- Application: pass. labelled "Documented use", 7 sources cited, 6 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 68 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

**RSA with tiny primes** (`labs/tiny-rsa.html`)

- Rendering: pass. 1342 of 9216 sample pixels differ from the background after 2.5 s.
- Audio: pass. no audio engine before the tap; 21 notes in 4 s after it; none after Sound off.
- Export: pass. PNG 267396 bytes, WAV 943784 bytes, piece file 9416 bytes.
- Restoration: pass. saved at 10.45 s; after reload and reopen the state, settings, palette and view are identical.
- Proof links: pass. Proof with 5 steps; worked example recomputed and agrees; lab to proofs page and back both open; 2 related-lab links open.
- Application: pass. labelled "Documented use", 9 sources cited, 8 outside links (well formed; not fetched).
- Keyboard: pass. Right arrow steps, Space plays and pauses; 67 controls, all reachable by Tab.
- Reduced motion: pass. starts paused with the picture drawn; runs only after Play.
- Phone and desktop: pass. no sideways scrolling at 390 px or 1280 px; picture drawn at both.
- Frame pacing in the test browser: 60 frames a second, longest gap 17 ms.

<!-- checklist:end -->

## Other runs for this delivery (k3s, 2026-12-22)

| Run | Result |
| --- | --- |
| Unit tests (`deploy/k3s/test.sh`) | 530 of 530, run after lab 16 (RSA with tiny primes) |
| Delivery checklist, Chromium (`deploy/k3s/checklist.sh`) | 143 of 143 checks; the table above |
| WebKit with an iPhone 15 profile, smoke (`deploy/k3s/webkit.sh`) | 29 of 29: the main Kuramoto flows, then each of the 14 labs loads, runs, paints, pauses and steps by touch, fits the screen and its worked example agrees |
| WebKit with an iPhone 15 profile, audio | 18 of 18: no audio before a tap, first-tap unlock, Sound plays notes, both ways of overriding the silent switch |
| All-labs and explorer suites, Chromium (`deploy/k3s/try.sh labs explore`) | 226 of 226 and 39 of 39, run after lab 12 with all 14 labs live. Not rerun in full for lab 15 (Crack the key), which was checked on its own: 18 of 18 in the all-labs suite. The WebKit run above also predates it |
| Lab 16 (RSA with tiny primes), Chromium (`deploy/k3s/try.sh`) | Its own suite `tiny-rsa`: 58 of 58. All-labs suite for this lab alone: 18 of 18. Checklist for this lab alone: 14 of 14. Explorer suite with all 16 labs: 39 of 39. End-to-end suite: 62 of 62 |

## Not tested, and known limits

- **No physical device was used.** Nothing here was run on a real iPhone, iPad, Android phone or desktop Safari. "WebKit" means Playwright's WebKit build on Linux with an iPhone profile: the same engine family as Safari, but not the device.
- **The iPhone silent switch.** The page now takes the steps iOS needs to play with the switch set to silent, and the tests prove it takes them. Whether sound then leaves the speaker can only be confirmed on a phone.
- **Sound by ear.** The tests count notes, voices and file contents. Nobody has listened to judge how the labs sound.
- **A real graphics chip.** The Mandelbulb shader ran only on Chromium's software WebGL. Speed, heat and driver quirks on phones are unknown; the lab falls back to its processor renderer if WebGL fails.
- **Performance.** Frame pacing in the table comes from a headless browser in a shared cluster pod with no graphics chip, so it is a floor, not what a phone will do.
- **Outside links.** Source links are checked for form only. They are not fetched, so a moved page would not be caught.
- **Firefox** was not run.
- **Screen readers.** Labels, live announcements and keyboard reach are checked by the tests; no screen reader was used.
- One chained run of the automata browser suite hung once during lab 09 and passed on every rerun. The cause was not found and it has not recurred.
