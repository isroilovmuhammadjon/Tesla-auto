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
