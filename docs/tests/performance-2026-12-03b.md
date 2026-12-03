# Performance and stability pass (2026-12-03) — before / after

Automated tests on a MacBook (Apple M5, 16 GB), Chromium via Playwright, foreground tab, 1280 × 720. "Before" is
commit 33fbf01 served from a separate worktree; "after" is this commit. Same car position and camera, daytime,
clear weather. Real-time FPS is capped by the 120 Hz display. Each figure is one 4 s run, so expect ±10 % noise
(1% lows vary more). Not human playtesting; not measured on a phone.

## Infinite loading (fixed)
Cause, reproduced: the game is ~60 ES modules. When one module request was dropped (seen with
`ShaderPass.js` → `ERR_CONNECTION_RESET`), the whole module graph failed and the loading screen stayed on
"STILL LOADING…" for ever. Also, the 2.6 MB Malibu model was a top-level `await`: nothing started until it had
downloaded, and a stalled download never timed out.
Fix:
- `www/sw.js` service worker (web only, not in the Android / iOS app): every same-origin request is retried up
  to 4 times, good responses are cached for offline fallback.
- `index.html` starts the game with `import()`; on failure the page reloads itself up to 3 times, then shows
  "YUKLAB BO'LMADI" with a retry button; 45 s watchdog. Browsers without import maps go through es-module-shims.
- The Malibu model loads in the background (20 s timeout); the player's car is rebuilt once it arrives.

Tests:
| test | before | after |
|---|---|---|
| cold start, local server dropping connections | stuck at "STILL LOADING…" (> 60 s, 2 of 3 attempts) | menu in 4.0–5.2 s, 6 of 6 cold starts |
| one module request dropped on purpose | stuck | menu in 4.2 s, no reload needed |
| the same module dropped twice | stuck | menu in 4.8 s |
| menu → playable city (4+ cells) | — | 5.7 s |

## CPU: scene matrix updates
Profile (Chorsu, HIGH, driving): `updateMatrixWorld` took 314 ms of 6 s; main thread busy 36 %. Map cells
never move, but every render (main view, two mirrors, a reflection cube face) recomputed thousands of static
matrices. After: cell groups are frozen after building; the extra renders skip the whole-scene update.
`updateMatrixWorld` 102 ms of 6 s; main thread busy 30 %.

## FPS by preset (real-time FPS / 1% low, CPU ms, GPU ms per uncapped frame, draw calls, triangles)
| preset | place | before | after |
|---|---|---|---|
| LOW | Chorsu | 117.5 / 33.7, CPU 1.9, GPU 1.8, 736, 1.61 M | 118 / 38.8, CPU 1.8, GPU 1.9, 665, 1.52 M |
| LOW | Bunyodkor | 120 / 108, CPU 2.4, GPU 1.7, 720, 1.71 M | 120 / 107, CPU 2.2, GPU 1.8, 787, 1.68 M |
| MEDIUM | Chorsu | 120 / 108, CPU 2.3, GPU 2.9, 759, 2.37 M | 120 / 107, CPU 2.3, GPU 3.4, 776, 2.31 M |
| MEDIUM | Bunyodkor | 120 / 107, CPU 2.8, GPU 2.9, 1054, 3.34 M | 120 / 107, CPU 2.3, GPU 3.2, 1002, 3.08 M |
| HIGH | Chorsu | 120 / 107, CPU 3.0, GPU 3.7, 809, 2.87 M | 119.5 / 75.5, CPU 2.7, GPU 4.0, 821, 2.84 M |
| HIGH | Bunyodkor | 105 / 58, CPU 4.3, GPU 4.2, 1112, 3.77 M | 111.5 / 57, CPU 4.5, GPU 5.9, 1113, 3.73 M |
| ULTRA | Chorsu | 103.5 / 58.8, CPU 5.4, GPU 10.0, 1105, 3.71 M | 115.8 / 43.4, CPU 4.3, GPU 4.7, 1003, 3.43 M |
| ULTRA | Bunyodkor | 96.3 / 57.7, CPU 5.2, GPU 5.8, 1251, 4.52 M | 96 / 44.6, CPU 4.7, GPU 5.6, 1253, 4.39 M |
JS heap during the runs: 235–640 MB before, 264–765 MB after (garbage collection swings; no growth trend).
Reading: frame cost is about the same or a little lower; ULTRA CPU time is 10–20 % lower. The 1% lows are within
run-to-run noise (the first LOW Chorsu run includes the map arriving after the teleport). The real gain of this
pass is reliable loading.

## Gameplay checks after the changes
- Bunyodkor, HIGH, real keyboard: W 4 s → 31 m, 56 km/h (identical to before); S reverses.
- 25 cells, 3 928 buildings, 22 AI cars, 80 walkers, the detailed Malibu loaded, reflection cube present,
  save writes (sequence +1), 1 517 cell objects frozen and still drawn correctly (screenshots
  `docs/screens/after/perf-check-*.jpg`).

## Not verified
- Safari / iOS: not tested (no WebKit browser available to the tools; Safari automation needs a system setting).
  The import-map polyfill path for old Safari is written but untested.
- Android: the emulator save test timed out after 45 min in CI (a step hung); inconclusive.
- Real phones: not measured.

## Unreal Engine
- Startup after shaders are compiled: about 12 s to the game, map load 1.6 s (log). The very first start took
  about 7 minutes at ~2 FPS: one-time shader compilation, cached afterwards.
- Presets in `Config/DefaultScalability.ini`; measured earlier: LOW 86.6, MEDIUM 82.5, HIGH 31.7, ULTRA 24–37 FPS
  at the spawn. Nanite is not enabled (an earlier report said it was; that was wrong).
- Not done: World Partition, HLOD, texture streaming tuning; the Malibu Chaos vehicle still does not drive.

## 60 s benchmarks (later the same day, commit after ac29bd2)
Same MacBook (Apple M5, ANGLE Metal), Chromium via Playwright, one foreground tab, 1280 × 720, day, clear, 120 Hz
display. Each run: `__pose` at the place, then `__bench` for 60 s real time, driving the same route every time (the
longest street edge near the place, back and forth at 40 km/h), then 120 uncapped frames for CPU / GPU time. New in
`__bench`: 0.1 % low, frame-time p99 / stdev, and a cause for each frame over 25 ms (cell build, shader compile,
garbage collection > 4 MB, cell added / removed, texture / geometry upload). Not human playtesting; no phone.

| preset | place | run | FPS | 1% low | 0.1% low | frame ms avg / p99 / max | stdev | CPU ms | GPU ms | draw calls | triangles | JS heap | frames > 25 ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| LOW | Chorsu | 1 | 120.0 | 98.1 | 80.5 | 8.34 / 9.5 / 25.0 | 0.32 | 1.8 | 1.8 | 762 | 1.57 M | 346 MB | 0 |
| LOW | Chorsu | 2 | 119.9 | 105.0 | 77.0 | 8.34 / 9.0 / 33.7 | 0.34 | 1.6 | 1.6 | 642 | 1.41 M | 345 MB | 1 |
| LOW | Bunyodkor | 1 | 119.9 | 90.1 | 50.5 | 8.34 / 9.8 / 42.8 | 0.55 | 2.2 | 1.6 | 657 | 1.81 M | 282 MB | 1 |
| LOW | Bunyodkor | 2 | 119.9 | 102.6 | 71.4 | 8.34 / 9.2 / 41.7 | 0.47 | 1.8 | 1.7 | 677 | 1.68 M | 205 MB | 1 |
| MEDIUM | Chorsu | 1 | 120.0 | 105.0 | 85.0 | 8.33 / 9.2 / 17.5 | 0.25 | 2.4 | 2.3 | 766 | 2.29 M | 224 MB | 0 |
| MEDIUM | Chorsu | 2 | 120.0 | 98.5 | 75.1 | 8.34 / 9.3 / 24.9 | 0.33 | 1.9 | 2.1 | 710 | 2.22 M | 234 MB | 0 |
| MEDIUM | Bunyodkor | 1 | 120.0 | 107.8 | 95.9 | 8.33 / 8.9 / 16.6 | 0.18 | 1.9 | 2.7 | 767 | 2.89 M | 217 MB | 0 |
| MEDIUM | Bunyodkor | 2 | 120.0 | 96.7 | 79.2 | 8.34 / 9.7 / 25.0 | 0.34 | 2.3 | 2.6 | 890 | 2.98 M | 212 MB | 0 |
| HIGH | Chorsu | 1 | 120.2 | 105.7 | 93.1 | 8.32 / 9.3 / 16.6 | 0.30 | 2.5 | 3.8 | 794 | 2.76 M | 213 MB | 0 |
| HIGH | Bunyodkor | 1 | 119.8 | 86.4 | 40.6 | 8.35 / 9.9 / 83.4 | 0.99 | 4.2 | 4.3 | 1148 | 4.14 M | 227 MB | 1 (first frame) |
| HIGH | Bunyodkor | 2 | 120.0 | 103.7 | 78.0 | 8.34 / 9.2 / 33.4 | 0.34 | 2.4 | 3.9 | 923 | 3.55 M | 337 MB | 1 |
| ULTRA | Chorsu | 1 | 113.9 | 59.4 | 57.1 | 8.78 / 16.7 / 17.6 | 1.88 | 3.9 | 5.4 | 1069 | 3.58 M | 317 MB | 0 |
| ULTRA | Bunyodkor | 1 | 100.6 | 56.4 | 41.5 | 9.94 / 16.8 / 32.0 | 3.31 | 5.8 | 6.3 | 1191 | 4.58 M | 285 MB | 2 |
| ULTRA | Bunyodkor | 2 | 119.0 | 63.3 | 46.5 | 8.41 / 9.4 / 41.7 | 0.87 | 3.0 | 8.7 | 996 | 4.10 M | 282 MB | 1 (first frame) |

### HIGH / ULTRA frame-time spikes: what they are
- Over 60 s, real spikes are rare: 0–2 frames over 25 ms per minute in every preset. Of the 8 such frames in 14 runs, 1 was a
  map cell being built (25.3 ms, ULTRA), 2 were the first frame of a run (pose change), and 5 had none of the
  recorded causes (no cell build, shader compile, GC over 4 MB or upload): isolated 32–43 ms frames; the cause is
  not identified (possibly a smaller GC or a browser / compositor pause). No shader compilation happened during driving in any run.
- The low 1 % on ULTRA (56–63 FPS) is not stutter but vsync quantisation: ULTRA's GPU time per frame (5.4–8.7 ms,
  p95 up to 10 ms) is close to the 8.33 ms budget of a 120 Hz screen, and every frame that misses it is shown for
  16.7 ms (p99 16.7–16.8 ms). On a 60 Hz screen ULTRA would hold 60. HIGH stays inside the budget (p99 ≤ 9.9 ms).
- The earlier 4 s measurements (1 % low 43–58 on ULTRA, 57 on HIGH Bunyodkor) were dominated by one or two frames
  each; with 60 s runs HIGH's 1 % low is 86–106.
- Not changed: no fix was needed for HIGH; ULTRA's GPU cost could be lowered (shadow map 4096, 8 real lights,
  5 × 5 cells), but that trades ULTRA's look, so it is left as a choice for the owner.

### Checks after the benchmarks
Fresh reload, real keyboard (W 4 s): Bunyodkor 56 km/h, 31 m (identical to before); Chorsu 61 km/h, 34 m.
(Straight after the 14 benchmark runs, without a reload, W did not move the car (2 km/h, gear N shown). The cause
was not found; after a reload it did not happen again. The benchmark helper takes over the car's input, so it is
probably a test-helper leftover, but this is not proven.) Screenshots: `docs/screens/after/bench60-high-chorsu-driving.jpg`,
`bench60-medium-bunyodkor.jpg`.
