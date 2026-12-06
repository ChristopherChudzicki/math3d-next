<!--
Template for README.md (scripts/build_report.py fills the {{…}} placeholders and drops this comment).
Hand-written per run: the date in the first paragraph, the Summary, the note after the native spread,
the "Since" section, the Screenshots caption, and the machine, load and math3d-react build in Method.
-->

# math3d-next vs math3d-react: slider animation

Production: `next.math3d.org` at release `{{RELEASE}}` (`{{COMMIT}}`) vs `math3d.org`, measured 2026-12-05. Each scene animates a slider `T` on load, so the surface, its colors or the field change every frame.

## Summary

- **Native CPU (M1 Pro): math3d-next is ahead on the 256 × 256 ripple and the implicit surfaces, and even on the rest, with less main-thread time on every color map and the shell.**
  - Solid-color surfaces and vector fields: on the shell math3d-next uses 59% less main-thread time per frame; on the 64 × 64 ripple and both vector fields it uses 2–10% less; all at 60 fps in both apps.
  - Color maps: math3d-next uses 42–55% less main-thread time on all four color-mapped scenes; the 256 × 256 ripple runs at 35 fps vs 19, and the other three at 60 vs 56–60.
  - Implicit surfaces: math3d-next holds 60 fps at 20 and 40 samples; math3d-react falls to 4.1 fps (gyroid, 40), using 4–39× more main-thread time.
- **With the CPU slowed 4×, math3d-next is ahead or even on every scene but the 500 arrows**, where it uses 1.2× math3d-react's main-thread time (11.0 vs 9.1 ms) and both hold 60 fps.
  - Solid-color surfaces and vector fields: the shell runs at 41 fps vs 17; on the 64 × 64 ripple and the 4,000 arrows math3d-next uses 4–8% less main-thread time, at 60 fps in both.
  - Color maps: math3d-next uses 38–52% less main-thread time, with 1.6–2.1× the frame rate.
  - Implicit surfaces: math3d-next runs at 44–60 fps; math3d-react at 1.0–19.
- **Since the [2026-11-24 report](../2026-11-24-slider-animation-perf/README.md)** (release `v2026.11.24.1`), math3d-next moved no more than math3d-react, which hasn't changed: −10% to +2% in main-thread time natively, against math3d-react's −14% to 0% on 11 of 12 scenes. Nothing here shows the effect of a code change, including the two-draw transparency pass ([#1617](https://github.com/ChristopherChudzicki/math3d-next/pull/1617)); see [below](#since-the-2026-11-24-report).
- _Likely cause of the remaining gap on the 500 arrows, from profiling for the 2026-11-20 report, not repeated here:_ the store update and React re-render on each slider step.

## Native CPU speed

math3d-react vs math3d-next (three.js). Frames per second, and main-thread task time per frame (ms). Medians of {{N_X1}} runs, 5 s each, interleaved between the apps. 60 fps is the display cap, so where both hit it, main-thread time shows the headroom. Result compares frame rates: 🟢 math3d-next more than 10% higher, 🟢🟢 at least twice as high, 🔵 within 10% (with math3d-next's main-thread time against math3d-react's when it differs by more than 15%), 🟠 more than 10% lower. Run-to-run spread ((max − min) / median of ms per frame): {{SPREAD_X1}}. The widest are math3d-react's moving sphere at 20 samples, which got faster round by round (40 → 14 ms per frame; we don't know why), and math3d-next's 500 arrows (4.0–4.8 ms).

{{TABLE_X1}}

## CPU slowed 4×

Chrome's CPU throttling, as a stand-in for a slower machine (roughly a low-end laptop against this M1 Pro). Medians of {{N_X4}} runs. Run-to-run spread: {{SPREAD_X4}}.

{{TABLE_X4}}

## Since the 2026-11-24 report

Main-thread ms per frame, medians, the [2026-11-24 report](../2026-11-24-slider-animation-perf/README.md) (`next.math3d.org` at `v2026.11.24.1`, `28e55f9d`) → this one. math3d.org served the same build on both days, so math3d-react is the control: its movement is the browser's and the machine's.

- math3d-react moved 0–14% lower natively on 11 of 12 scenes (the twelfth is the moving sphere above), and 1–20% lower at 4×.
- math3d-next moved −10% to +2% natively and −7% to +2% at 4×: the same size and direction as the control, so no difference here is attributable to a code change.
- _Possible, not established:_ the common shift is the browser; this run used Playwright 1.65.2's Chromium, the last one 1.64.1's.
- Changes since `v2026.11.24.1` that reach these scenes: the two-draw transparency pass ([#1617](https://github.com/ChristopherChudzicki/math3d-next/pull/1617)), under which 11 of the 12 scenes, having nothing translucent, draw straight to the canvas; mathscope's dependency graph ([#1605](https://github.com/ChristopherChudzicki/math3d-next/pull/1605), [#1608](https://github.com/ChristopherChudzicki/math3d-next/pull/1608)–[#1612](https://github.com/ChristopherChudzicki/math3d-next/pull/1612)); the parser and stored functions ([#1613](https://github.com/ChristopherChudzicki/math3d-next/pull/1613), [#1616](https://github.com/ChristopherChudzicki/math3d-next/pull/1616)); TanStack Router ([#1578](https://github.com/ChristopherChudzicki/math3d-next/pull/1578)); Vite 8 ([#1603](https://github.com/ChristopherChudzicki/math3d-next/pull/1603)).
- The frame rate drops if the GPU falls behind, but the ms columns are main-thread time only, so a scene at 60 fps shows nothing of its GPU headroom. #1617's cost is GPU work, for translucent scenes only (`sphere_colormap` here, at 60 fps natively); [its description](https://github.com/ChristopherChudzicki/math3d-next/pull/1617) has GPU frame times with the frame rate uncapped.

| Scene                              |         math3d-react |       math3d-next |       math3d-react, 4× |     math3d-next, 4× |
| ---------------------------------- | -------------------: | ----------------: | ---------------------: | ------------------: |
| Sphere, color map, 128 × 128       |    18.7 → 17.4 (−7%) |    8.5 → 8.5 (0%) |     68.3 → 61.0 (−11%) |   32.0 → 32.5 (+2%) |
| Ripple, 64 × 64                    |      5.2 → 4.9 (−6%) |   4.9 → 4.4 (−9%) |      13.7 → 13.5 (−2%) |   13.7 → 13.0 (−5%) |
| Ripple, color map, 128 × 128       |    17.5 → 16.7 (−5%) |   9.9 → 9.6 (−3%) |      64.2 → 60.5 (−6%) |   38.4 → 37.6 (−2%) |
| Ripple, color map, 256 × 256       |    50.8 → 50.2 (−1%) | 27.8 → 28.4 (+2%) |    200.0 → 188.4 (−6%) | 113.6 → 114.9 (+1%) |
| Wavy torus, color map, 96 × 96     |    16.4 → 15.6 (−5%) |   7.4 → 7.1 (−5%) |      56.5 → 53.2 (−6%) |   26.5 → 25.7 (−3%) |
| Shell, user function, 128 × 128    |    17.5 → 16.1 (−8%) |  7.4 → 6.6 (−10%) |      60.6 → 58.4 (−4%) |   25.9 → 24.2 (−6%) |
| Moving sphere, 20 samples per axis |   14.5 → 17.4 (+20%) |   4.7 → 4.3 (−7%) |      55.2 → 53.7 (−3%) |   12.0 → 11.4 (−4%) |
| Moving sphere, 40 samples per axis |     89.3 → 89.3 (0%) |   6.0 → 5.8 (−4%) |    384.8 → 357.4 (−7%) |   20.1 → 19.5 (−3%) |
| Gyroid, 20 samples per axis        |   42.0 → 36.2 (−14%) |   4.7 → 4.4 (−7%) |   172.4 → 151.5 (−12%) |   12.1 → 11.4 (−6%) |
| Gyroid, 40 samples per axis        | 277.9 → 250.1 (−10%) |   6.6 → 6.4 (−4%) | 1250.7 → 1000.4 (−20%) |   23.9 → 22.9 (−4%) |
| Vector field, 500 arrows           |      4.8 → 4.4 (−9%) |   4.8 → 4.3 (−9%) |        9.2 → 9.1 (−1%) |   11.1 → 11.0 (−1%) |
| Vector field, 4,000 arrows         |      5.4 → 5.0 (−6%) |   4.9 → 4.5 (−8%) |      15.1 → 14.5 (−4%) |   14.3 → 13.3 (−7%) |

## Screenshots

Taken mid-animation at the end of the last native-speed run, so `T` differs between the two. math3d-react shows MathBox's loading spinner when it falls behind. At 40 samples its gyroid draws nothing and its fields show red underlines; we haven't looked into why.

{{SHOTS}}

## Method

- The scenes are saved on production in math3d-react's format, so both apps load the same ones; math3d-next translates each on load and draws with three.js (WebGPU). Scene keys (URL ids): `scripts/scene_keys.json`; definitions: `scripts/scenes.py`.
- Playwright with the full Chromium (real GPU) on an M1 Pro, on AC power (one native round began on battery; leaving it out moves no math3d-next median by more than 1%), 1400 × 900 window at device pixel ratio 1, fresh page per run. Wait for the canvas, settle 5 s, then record 5 s of `requestAnimationFrame` intervals and the change in Chrome's `TaskDuration` metric.
- Main-thread ms per frame counts both apps' editor UI too (the slider readout updates each frame).
- Every round loaded the same build of each site: `next.math3d.org` `assets/index-Bfjtbi19.js` (production release of `{{COMMIT}}` finished about two hours before the run), `math3d.org` `static/js/main.04e00dbb.chunk.js`, as on 2026-11-24.
- 1-minute load average during the run: 1.3–4.7, median 2.0, counting the measuring browser itself.
- Raw results: `results/{x1,x4}/results.jsonl`, `results/run.log` (one line per run, power source per round), and `results/load.log` (load average each minute).
- To re-run: make a new folder `docs/reports/<date>-<name>/` holding only a copy of `scripts/` and `.gitignore`; from it run `scripts/run.sh`, edit the per-run text in `scripts/report_template.md` (listed in its leading comment), then run `python3 scripts/build_report.py <release>`.
