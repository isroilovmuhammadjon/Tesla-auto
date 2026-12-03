# UZDRIVE technical audit against the "Taxi Tashkent texnik tahlili" report (2026-12-03)

Source: the owner's PDF (16 pages, Uzbek). It describes a closed-source Unity game; its code is not available and
nothing from it was copied. Personal details of its developers in the PDF are not used here. Facts below about
UZDRIVE come from the code and from measurements in `docs/tests/performance-2026-12-03b.md`.

Legend: ✅ in place · 🟡 partial · ❌ missing · — not applicable

## 1. Performance and stability techniques
| Technique (from the report or the brief) | WebGL (three.js) | Unreal Engine 5.8 |
|---|---|---|
| World streaming, sector load / unload | ✅ 500 m cells, 3 × 3 (ULTRA 5 × 5) around the car, unload beyond +1 ring, one cell built per frame, fetch retries | 🟡 `L_Toshkent_WP` World Partition copy made and loads in the game; the original map is unchanged and still used. Little gain until the 3 km sectors are re-exported as smaller tiles |
| Distance LOD | ✅ building LOD per cell (one untextured mesh beyond 160–650 m), small detail only in near cells, AI car detail off beyond 110 m | ✅ Nanite on the 92 sectors and their materials (verified in the renderer) |
| Hierarchical LOD | 🟡 the per-cell building LOD mesh acts as HLOD for buildings; no HLOD for trees / props | ❌ HLOD layers created by the conversion, not built (little value with 3 km Nanite sectors) |
| Static batching | ✅ walls / roofs / roads merged per material per cell | 🟡 each sector is already one merged mesh (coarse: 3 km) |
| GPU instancing | ✅ trees, balconies, AC units, people, lamps | ❌ not used (trees are inside the merged sector mesh) |
| Frustum culling | ✅ per object (three.js); merged cell meshes are coarse units | ✅ engine default |
| Occlusion culling | ❌ none (buildings could hide cells behind them) | ✅ engine hardware occlusion queries by default |
| Object pooling (vehicles, pedestrians) | ✅ AI car pool; fixed instanced pool of 80 / 36 people | — no AI yet |
| Spatial indexing | ✅ building buckets, road graph, pedestrian network grid, taxi graph | — |
| Waypoint AI (no navmesh) | ✅ AI cars on road segments with lanes, signals, yielding; pedestrian graph | — |
| Lower AI update rate when far | ❌ all AI updates every frame. Measured cost: `updateTraffic` ≈ 0.4 % of the main thread at Chorsu, so not needed now | — |
| Texture compression | ❌ textures are generated on canvases at start (RGBA, mipmapped, anisotropic); no KTX2 / Basis. Only 4.5 MB of model textures ship | 🟡 engine default compression; virtual textures on |
| Mipmaps | ✅ power-of-two canvas textures with mipmaps | ✅ |
| Memory management | ✅ cells disposed on unload; GPU objects did not grow over 3 laps (earlier test); JS heap swings with GC (≈ 220–770 MB) | peak process memory 2.2–3.2 GB in 60 s runs |
| Adaptive render resolution | ✅ AUTO tier adjusts resolution and tier; manual presets stay fixed (the competitor's users complained that theirs drops to 50 % without a manual option) | ✅ configured (60 FPS budget, 60–100 %), off by default like WebGL; forced on: ULTRA 41 → 51 FPS |
| Graphics presets | ✅ LOW / MEDIUM / HIGH / ULTRA + AUTO, resolution, FPS limit | ✅ `Config/DefaultScalability.ini` maps LOW–ULTRA to scalability 0–3 |
| Reflection budget | ✅ cube map one face per frame (every 2nd on phones), mirrors every 2nd–4th frame by preset | 🟡 Lumen reflections; not budgeted per preset |
| Shadow budget | ✅ shadow map 0 / 1024 / 2048 / 4096 by preset | 🟡 cascaded shadow maps on all presets: a project setting blocks the VSM that the presets ask for (found today) |
| Light budget | ✅ 2 / 4 / 8 real lights by preset, nearest lamps only | — |
| Bloom NaN / black frames (competitor's v1.3.1 bug) | ✅ bloom is off in the city | not checked |
| Non-blocking loading, retries, timeouts | ✅ fixed today: service worker retries, module start with auto-reload and a retry screen, 45 s watchdog, Malibu model in the background with a 20 s timeout | 🟡 first start compiles shaders for ~7 min (one time) |
| Large-world precision / camera stability | ✅ the map is in metres around the centre (±~15 km): float32 precision ≈ 1 mm there, so no floating origin is needed for Tashkent alone. Needed if other cities / highways are added in one world | ✅ UE5 large world coordinates (double precision) |
| Teleport / respawn onto the right level (the competitor fell under bridges) | ✅ placement uses the road level surface (bridges, ramps, underpasses), Novza ramp tested | — |
| Android asset delivery / city packages | 🟡 APK 43 MB with the whole Tashkent map inside (49 MB map data). Play Asset Delivery is not needed under the 200 MB base limit; needed if more cities are added | — |

## 2. What was changed in this stage (WebGL, commit d0ae333, pushed with approval)
- Infinite loading fixed (one dropped module request used to stop the game for ever): service worker retries,
  auto-reload with a retry screen, import-map polyfill path, watchdog, Malibu model off the start path.
- Static map cells frozen; extra renders (mirrors, reflection) skip the scene matrix update:
  `updateMatrixWorld` 314 → 102 ms per 6 s, main thread busy 36 % → 30 %.

## 3. Unreal Engine in this stage (details: the Unreal project's `Docs/realism-2026-12-03.md`)
- Nanite: enabled on the 92 sectors and the Nanite usage flag set on their materials; verified with the Nanite
  triangle visualisation and 0 material warnings.
- Malibu Chaos vehicle now drives. Root causes fixed: 1 cm physics body, rotated root bone, bone scale 100 (huge
  inertia, no steering), empty steering curve, spawn 3.8 m in the air. Automated test: 3 s throttle → 29.8 km/h;
  3 s left turn → −89° yaw; brake from 63.7 km/h → 15.1 m, 1.85 s; pull away → 18.2 km/h in 3 s. Tyres on the
  ground at normal ride height (side screenshot). Not yet driven by a human; licence of the model undocumented
  (development only).
- Crash fixed: the LOW preset crashed the renderer (`ShadowRendering.cpp:693`) in 2 of 3 runs; LOW now keeps the
  cheapest real shadows; 3 / 3 runs and a preset-switching run passed.
- 60 s benchmarks, 3 runs per preset, same start and inputs, dynamic resolution off: LOW 119.7–119.8 FPS
  (1 % low 86–96), MEDIUM 117.8–119.8 (42–96), HIGH 63.0–78.9 (45–63), ULTRA 32.6–40.8 (22–28). HIGH / ULTRA are
  GPU-bound and got slower in each round (machine heat / other apps): ±10–20 % between runs.
- World Partition: a converted copy `L_Toshkent_WP` exists and runs; real streaming needs smaller tiles (new export).
  Dynamic resolution configured, opt-in. HLOD not built.

## 3b. WebGL 60 s benchmarks and HIGH / ULTRA spikes
Details: `docs/tests/performance-2026-12-03b.md`. 14 runs of 60 s, 4 presets, Chorsu and Bunyodkor, same route.
LOW / MEDIUM / HIGH hold the 120 Hz cap (1 % low 86–108). ULTRA 100.6–119 FPS, 1 % low 56–63. Frames over 25 ms:
0–2 per minute (one cell build, two first frames, five unexplained 32–43 ms frames); no shader compiles while driving.
ULTRA's low 1 % comes from GPU time near the 8.33 ms budget of a 120 Hz screen (missed frames show for 16.7 ms), not
from stalls. No change was needed for HIGH.

## 4. Remaining problems
- Safari / iOS: untested. No iOS Simulator runtime is installed (`simctl list runtimes` is empty; installing one
  needs the owner's approval), and Safari automation (`safaridriver`) needs a system setting that is not allowed.
  The import-map polyfill path for old Safari is written but untested.
- Android: fixed and passing. The real bug: Capacitor plugin proxies answer every property, including `then`, so
  `await getPlugin(...)` never finished; native save storage (and phone LAN hosting) never started. Fixed in
  `lan.js` (commit ac29bd2). CI run 47053172995 (commit 3486cd7, Android 14 emulator, WebView Chrome 113) passed all
  7 steps: new save written to local + native, force-stop, WebView data deleted → restored from the native copy,
  update install, reboot, reinstall + save code. Real phones still untested.
- No measurements on real phones.
- WebGL has no occlusion culling and no compressed textures; neither is the bottleneck on the M5 today.

## 5. Recommendations (performance first)
1. Measure on two real Android phones (a Helio G99-class and a budget PowerVR GE8320-class device) with the AUTO
   preset; the competitor's crashes were on PowerVR.
2. Unreal: re-export the map as ~500 m tiles (separate buildings / roads / trees) so World Partition can stream
   it, then build HLODs; decide whether to allow virtual shadow maps on HIGH / ULTRA (costs GPU time).
3. WebGL: cell-level occlusion (skip cells fully hidden behind near buildings) only if phone measurements show
   GPU limits; KTX2 textures only if model textures grow.
4. Floating origin only when the world grows beyond Tashkent.

## 6. Feature backlog (NOT started; needs the owner's approval)
From the competitor report, adapted; each needs official / open data and licences checked first.
| Feature | Data / licence to check | Notes |
|---|---|---|
| Realistic traffic (more density, buses on real routes, trucks) | OSM routes; Tashkent bus route data | pooled AI, schedules |
| Fuel stations and methane (CNG) queues | OSM `amenity=fuel` + `fuel:cng=yes` (ODbL) | FIFO queue at pumps; fuel use per km already exists |
| Driving licence exam (theory + practice) | official YHQ exam questions: licence / permission needed before use | categories A1–DE |
| Houses and businesses (car wash, tuning) | OSM building footprints; prices are game values | 6 homes exist today |
| City buses and intercity buses | official route lists | schedule |
| Trucks and semitrailers | own or licensed models only | |
| Intercity highways (Tashkent–Samarkand, Kamchik) | OSM + open DEM | separate zones, floating origin, PAD |
| Walking out of the car | pedestrian network exists (walknet.js) | character model needed |
| Haptics, in-car music from the phone | Android permissions | privacy review |

## 7. Second round (same day, later)
WebGL (commits 052b0bf, ac310ce, b02fe9d, e123bac; pushed to the development branch, not merged):
- "W does nothing after a benchmark": not a game input bug. The benchmark helper started at the pose and steered
  towards its route; at Chorsu that ran the car into a building for the whole run (41 hits in 15 s, 0 m driven), so
  the earlier Chorsu "driving" figures were a car standing against a wall. The helper now starts on its route,
  puts the car back afterwards and reports metres driven and hits (Chorsu / Bunyodkor: ~145 m, 0 hits in 15 s);
  W works after it (46 / 38 km/h in 3 s).
- Found while testing it: the service worker fetched through the browser's HTTP cache, so after an update an old
  module could load next to new ones. Every request is now revalidated (tested: a changed file is served at once).
- ULTRA: 4× instead of 8× MSAA when the render pixel ratio is ≥ 1.5 (Retina at native resolution). GPU time per
  frame at pixel ratio 2, Bunyodkor, 3 alternating runs each: 35.6 → 23.0 ms; edges look the same. Unchanged at
  pixel ratio 1 (where 8× is visible). Single-change GPU costs on ULTRA (pixel ratio 1): 8× → 4× MSAA −27 %,
  soft → hard shadows −18 %, 5 × 5 → 3 × 3 cells −15 %; only the MSAA change was made.
Android:
- Save test: the WebView connection now re-reads the pid and has time limits (a page that never answered after a
  force-stop hung step 2). Run 47070174014 passed all save steps with reconnects.
- Real phones: `scripts/tests/android-device-bench.mjs` (60 s per preset, FPS / lows / CPU / GPU / memory /
  temperature, keeps the player's save and writes the save code to a file first) and
  `docs/tests/android-real-device.md`. On the CI emulator (software GPU) placing the car took over 120 s, so the
  emulator cannot measure performance; it is now a non-blocking check. No real phone has been tested.
- Run 47081137902 (e123bac) failed in its own "Build debug APK" step after 1 min 52 s, while the separate Build
  Android APK workflow passed on the same commit; the log needs a GitHub sign-in to read, so the cause is not known.
Unreal: details in the Unreal project's `Docs/realism-2026-12-03.md`:
- Terrain / grass / water elevation bug found (surfaces draped only at their vertices) and fixed in 500 m pilot
  tiles: asphalt faces more than 0.3 m off the ground 58 % → 0.3 %; the car no longer stands in a lake up to its roof.
- World Partition test map with the 144 pilot tiles (768 m cells, 2 km range: 72–81 tiles loaded while driving),
  HLOD built (64 actors). Same FPS as the original map within noise, ~5 % less memory, but the pilot covers
  6 × 6 km only: not comparable yet and NOT adopted; the original map stays the game map.
- Malibu driven with real key events through Enhanced Input: W / A / D / S / Space / L all work (numbers in the
  Unreal report).

## 8. Unreal: whole city in tiles (same day, night)
- The terrain fix was corrected: surfaces are now placed on the ground TRIANGLES the game draws (the first version used
  a bilinear surface, 0.63 m off on average; the Malibu got stuck on a river bank on the first whole-city drive).
  Whole city: 2.73 M road / park / water / rail faces, all within 1 mm of the ground + offset.
- 725 tiles (288 × 500 m in the city, 437 × 2 km in the outskirts), `L_Toshkent_City_WP` with World Partition
  (768 m cells, 2 km range) and 275 HLODs. HLOD fixes: the approximation builder baked our materials black; now
  Instancing, and the materials are flagged for instanced meshes. The city renders to the horizon.
- HIGH, 60 s × 2: same average FPS as the original map (56 vs 54–60), steadier frames (frame-time spread 2.6 vs
  3.4–5.0 ms, 1 % low 36 vs 30–37), but 0.6–1.5 GB more memory (instanced HLODs keep all tile meshes loaded).
- Driving with real key events works on the new map (W / A / D / S / Space / L; brake from 53 km/h in 11 m).
- NOT adopted; the game still opens `L_Toshkent` until the owner decides.
