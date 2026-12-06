# math3d-next vs math3d-react: slider animation

Production: `next.math3d.org` at release `v2026.12.05.2` (`be981963`) vs `math3d.org`, measured 2026-12-05. Each scene animates a slider `T` on load, so the surface, its colors or the field change every frame.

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

math3d-react vs math3d-next (three.js). Frames per second, and main-thread task time per frame (ms). Medians of 9 runs, 5 s each, interleaved between the apps. 60 fps is the display cap, so where both hit it, main-thread time shows the headroom. Result compares frame rates: 🟢 math3d-next more than 10% higher, 🟢🟢 at least twice as high, 🔵 within 10% (with math3d-next's main-thread time against math3d-react's when it differs by more than 15%), 🟠 more than 10% lower. Run-to-run spread ((max − min) / median of ms per frame): math3d-next 1–20%, math3d-react 0–155%. The widest are math3d-react's moving sphere at 20 samples, which got faster round by round (40 → 14 ms per frame; we don't know why), and math3d-next's 500 arrows (4.0–4.8 ms).

| Scene                                                                                         | math3d-react fps | math3d-next fps | math3d-react ms | math3d-next ms | Result                                |
| --------------------------------------------------------------------------------------------- | ---------------: | --------------: | --------------: | -------------: | ------------------------------------- |
| **Sphere, color map**<br>Parametric surface · 128 × 128, color map moves, geometry fixed      |               56 |              60 |            17.4 |            8.5 | 🔵 even; math3d-next main thread -51% |
| **Ripple**<br>Explicit surface · 64 × 64, solid color                                         |               60 |              60 |             4.9 |            4.4 | 🔵 even                               |
| **Ripple, color map**<br>Explicit surface · 128 × 128, rainbow color map                      |               58 |              60 |            16.7 |            9.6 | 🔵 even; math3d-next main thread -42% |
| **Ripple, color map**<br>Explicit surface · 256 × 256, rainbow color map                      |               19 |              35 |            50.2 |           28.4 | 🟢 math3d-next ahead                  |
| **Wavy torus, color map**<br>Parametric surface · 96 × 96, temperature color map              |               60 |              60 |            15.6 |            7.1 | 🔵 even; math3d-next main thread -55% |
| **Shell, user function**<br>Parametric surface · 128 × 128, solid color, f and A user-defined |               60 |              60 |            16.1 |            6.6 | 🔵 even; math3d-next main thread -59% |
| **Moving sphere**<br>Implicit surface · 20 samples per axis                                   |               52 |              60 |            17.4 |            4.3 | 🟢 math3d-next ahead                  |
| **Moving sphere**<br>Implicit surface · 40 samples per axis                                   |               11 |              60 |            89.3 |            5.8 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Gyroid**<br>Implicit surface · 20 samples per axis                                          |               28 |              60 |            36.2 |            4.4 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Gyroid**<br>Implicit surface · 40 samples per axis                                          |              4.1 |              60 |           250.1 |            6.4 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Vector field**<br>Vector field · 10 × 10 × 5 = 500 arrows                                   |               60 |              60 |             4.4 |            4.3 | 🔵 even                               |
| **Vector field**<br>Vector field · 20 × 20 × 10 = 4,000 arrows                                |               60 |              60 |             5.0 |            4.5 | 🔵 even                               |

## CPU slowed 4×

Chrome's CPU throttling, as a stand-in for a slower machine (roughly a low-end laptop against this M1 Pro). Medians of 6 runs. Run-to-run spread: math3d-next 1–5%, math3d-react 0–19%.

| Scene                                                                                         | math3d-react fps | math3d-next fps | math3d-react ms | math3d-next ms | Result                                |
| --------------------------------------------------------------------------------------------- | ---------------: | --------------: | --------------: | -------------: | ------------------------------------- |
| **Sphere, color map**<br>Parametric surface · 128 × 128, color map moves, geometry fixed      |               16 |              31 |            61.0 |           32.5 | 🟢 math3d-next ahead                  |
| **Ripple**<br>Explicit surface · 64 × 64, solid color                                         |               60 |              60 |            13.5 |           13.0 | 🔵 even                               |
| **Ripple, color map**<br>Explicit surface · 128 × 128, rainbow color map                      |               16 |              27 |            60.5 |           37.6 | 🟢 math3d-next ahead                  |
| **Ripple, color map**<br>Explicit surface · 256 × 256, rainbow color map                      |              5.3 |             8.8 |           188.4 |          114.9 | 🟢 math3d-next ahead                  |
| **Wavy torus, color map**<br>Parametric surface · 96 × 96, temperature color map              |               19 |              39 |            53.2 |           25.7 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Shell, user function**<br>Parametric surface · 128 × 128, solid color, f and A user-defined |               17 |              41 |            58.4 |           24.2 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Moving sphere**<br>Implicit surface · 20 samples per axis                                   |               19 |              60 |            53.7 |           11.4 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Moving sphere**<br>Implicit surface · 40 samples per axis                                   |              2.8 |              51 |           357.4 |           19.5 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Gyroid**<br>Implicit surface · 20 samples per axis                                          |              6.7 |              60 |           151.5 |           11.4 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Gyroid**<br>Implicit surface · 40 samples per axis                                          |              1.0 |              44 |          1000.4 |           22.9 | 🟢🟢 math3d-next ahead, 2× or more    |
| **Vector field**<br>Vector field · 10 × 10 × 5 = 500 arrows                                   |               60 |              60 |             9.1 |           11.0 | 🔵 even; math3d-next main thread +20% |
| **Vector field**<br>Vector field · 20 × 20 × 10 = 4,000 arrows                                |               60 |              60 |            14.5 |           13.3 | 🔵 even                               |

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

### Sphere, color map

Parametric surface · 128 × 128, color map moves, geometry fixed · `3f(u,v), color g(u − T, v)`

| math3d-react                                                                                                     | math3d-next                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| ![math3d-react: Sphere, color map, 128 × 128, color map moves, geometry fixed](images/react.sphere_colormap.jpg) | ![math3d-next: Sphere, color map, 128 × 128, color map moves, geometry fixed](images/next.sphere_colormap.jpg) |
| 56 fps · 17.4 ms/frame                                                                                           | 60 fps · 8.5 ms/frame                                                                                          |

### Ripple

Explicit surface · 64 × 64, solid color · `sin(2√(x²+y²) − T) / (1 + 0.3(x²+y²))`

| math3d-react                                                              | math3d-next                                                             |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![math3d-react: Ripple, 64 × 64, solid color](images/react.ripple_64.jpg) | ![math3d-next: Ripple, 64 × 64, solid color](images/next.ripple_64.jpg) |
| 60 fps · 4.9 ms/frame                                                     | 60 fps · 4.4 ms/frame                                                   |

### Ripple, color map

Explicit surface · 128 × 128, rainbow color map · `same surface; color (1 + sin(2√(x²+y²) − T)) / 2`

| math3d-react                                                                                       | math3d-next                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![math3d-react: Ripple, color map, 128 × 128, rainbow color map](images/react.ripple_128_cmap.jpg) | ![math3d-next: Ripple, color map, 128 × 128, rainbow color map](images/next.ripple_128_cmap.jpg) |
| 58 fps · 16.7 ms/frame                                                                             | 60 fps · 9.6 ms/frame                                                                            |

### Ripple, color map

Explicit surface · 256 × 256, rainbow color map · `same as above`

| math3d-react                                                                                       | math3d-next                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![math3d-react: Ripple, color map, 256 × 256, rainbow color map](images/react.ripple_256_cmap.jpg) | ![math3d-next: Ripple, color map, 256 × 256, rainbow color map](images/next.ripple_256_cmap.jpg) |
| 19 fps · 50.2 ms/frame                                                                             | 35 fps · 28.4 ms/frame                                                                           |

### Wavy torus, color map

Parametric surface · 96 × 96, temperature color map · `[(2+cos v) cos u, (2+cos v) sin u, sin v + 0.4 sin(3u+T)]`

| math3d-react                                                                                           | math3d-next                                                                                          |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| ![math3d-react: Wavy torus, color map, 96 × 96, temperature color map](images/react.torus_96_cmap.jpg) | ![math3d-next: Wavy torus, color map, 96 × 96, temperature color map](images/next.torus_96_cmap.jpg) |
| 60 fps · 15.6 ms/frame                                                                                 | 60 fps · 7.1 ms/frame                                                                                |

### Shell, user function

Parametric surface · 128 × 128, solid color, f and A user-defined · `f(u,v) = e^{0.12u}[(1+A cos v) cos u, …], A = 0.6 + 0.3 sin T`

| math3d-react                                                                                                    | math3d-next                                                                                                   |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ![math3d-react: Shell, user function, 128 × 128, solid color, f and A user-defined](images/react.shell_128.jpg) | ![math3d-next: Shell, user function, 128 × 128, solid color, f and A user-defined](images/next.shell_128.jpg) |
| 60 fps · 16.1 ms/frame                                                                                          | 60 fps · 6.6 ms/frame                                                                                         |

### Moving sphere

Implicit surface · 20 samples per axis · `(x − T)² + y² + z² = 4`

| math3d-react                                                                             | math3d-next                                                                            |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ![math3d-react: Moving sphere, 20 samples per axis](images/react.implicit_sphere_20.jpg) | ![math3d-next: Moving sphere, 20 samples per axis](images/next.implicit_sphere_20.jpg) |
| 52 fps · 17.4 ms/frame                                                                   | 60 fps · 4.3 ms/frame                                                                  |

### Moving sphere

Implicit surface · 40 samples per axis · `(x − T)² + y² + z² = 4`

| math3d-react                                                                             | math3d-next                                                                            |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ![math3d-react: Moving sphere, 40 samples per axis](images/react.implicit_sphere_40.jpg) | ![math3d-next: Moving sphere, 40 samples per axis](images/next.implicit_sphere_40.jpg) |
| 11 fps · 89.3 ms/frame                                                                   | 60 fps · 5.8 ms/frame                                                                  |

### Gyroid

Implicit surface · 20 samples per axis · `sin(T x) cos y + sin y cos z + sin z cos x = 0`

| math3d-react                                                             | math3d-next                                                            |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| ![math3d-react: Gyroid, 20 samples per axis](images/react.gyroid_20.jpg) | ![math3d-next: Gyroid, 20 samples per axis](images/next.gyroid_20.jpg) |
| 28 fps · 36.2 ms/frame                                                   | 60 fps · 4.4 ms/frame                                                  |

### Gyroid

Implicit surface · 40 samples per axis · `sin(T x) cos y + sin y cos z + sin z cos x = 0`

| math3d-react                                                             | math3d-next                                                            |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| ![math3d-react: Gyroid, 40 samples per axis](images/react.gyroid_40.jpg) | ![math3d-next: Gyroid, 40 samples per axis](images/next.gyroid_40.jpg) |
| 4.1 fps · 250.1 ms/frame                                                 | 60 fps · 6.4 ms/frame                                                  |

### Vector field

Vector field · 10 × 10 × 5 = 500 arrows · `[−y + 0.5 sin(z+T), x, 0.5 cos(x+T)]`

| math3d-react                                                                       | math3d-next                                                                      |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| ![math3d-react: Vector field, 10 × 10 × 5 = 500 arrows](images/react.field_10.jpg) | ![math3d-next: Vector field, 10 × 10 × 5 = 500 arrows](images/next.field_10.jpg) |
| 60 fps · 4.4 ms/frame                                                              | 60 fps · 4.3 ms/frame                                                            |

### Vector field

Vector field · 20 × 20 × 10 = 4,000 arrows · `[−y + 0.5 sin(z+T), x, 0.5 cos(x+T)]`

| math3d-react                                                                          | math3d-next                                                                         |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| ![math3d-react: Vector field, 20 × 20 × 10 = 4,000 arrows](images/react.field_20.jpg) | ![math3d-next: Vector field, 20 × 20 × 10 = 4,000 arrows](images/next.field_20.jpg) |
| 60 fps · 5.0 ms/frame                                                                 | 60 fps · 4.5 ms/frame                                                               |

## Method

- The scenes are saved on production in math3d-react's format, so both apps load the same ones; math3d-next translates each on load and draws with three.js (WebGPU). Scene keys (URL ids): `scripts/scene_keys.json`; definitions: `scripts/scenes.py`.
- Playwright with the full Chromium (real GPU) on an M1 Pro, on AC power (one native round began on battery; leaving it out moves no math3d-next median by more than 1%), 1400 × 900 window at device pixel ratio 1, fresh page per run. Wait for the canvas, settle 5 s, then record 5 s of `requestAnimationFrame` intervals and the change in Chrome's `TaskDuration` metric.
- Main-thread ms per frame counts both apps' editor UI too (the slider readout updates each frame).
- Every round loaded the same build of each site: `next.math3d.org` `assets/index-Bfjtbi19.js` (production release of `be981963` finished about two hours before the run), `math3d.org` `static/js/main.04e00dbb.chunk.js`, as on 2026-11-24.
- 1-minute load average during the run: 1.3–4.7, median 2.0, counting the measuring browser itself.
- Raw results: `results/{x1,x4}/results.jsonl`, `results/run.log` (one line per run, power source per round), and `results/load.log` (load average each minute).
- To re-run: make a new folder `docs/reports/<date>-<name>/` holding only a copy of `scripts/` and `.gitignore`; from it run `scripts/run.sh`, edit the per-run text in `scripts/report_template.md` (listed in its leading comment), then run `python3 scripts/build_report.py <release>`.
