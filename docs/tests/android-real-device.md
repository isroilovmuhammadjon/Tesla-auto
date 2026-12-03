# Android: testing on real phones

Package `uz.uzdrive.game`. Nothing here publishes to Google Play.

## 1. Get the APK
- Every push to `feature/toshkent-1to1` runs **Build Android APK** (`.github/workflows/android-apk.yml`). Open the run
  on GitHub → Artifacts → `UZDRIVE-apk` (needs a GitHub sign-in) → `UZDRIVE-debug.apk`.
- Use the **debug** APK for the scripts below: only debug builds open the WebView DevTools socket the scripts use.
  The signed release APK / AAB is built only when the signing secrets are set, and is for a final check of the
  release build (no scripts).

## 2. Install
1. Phone: Settings → About → tap "Build number" 7 times → Developer options → USB debugging on.
2. Computer: Android platform-tools (`adb`) — not installed on this MacBook; installing it needs the owner's OK.
3. `adb devices` must list the phone (accept the RSA prompt on the phone).
4. `adb install -r UZDRIVE-debug.apk` (`-r` keeps the existing save).

## 3. Automated checks
| script | what it does | changes the phone |
|---|---|---|
| `node scripts/tests/android-device-bench.mjs [low,medium,high,ultra] [60] [bunyodkor]` | 60 s per preset on the same route as the desktop tests: FPS, 1 % / 0.1 % lows, frame-time p99 / stdev, CPU / GPU ms, draw calls, triangles, JS heap, app memory (PSS), battery temperature before / after, frames over 25 ms with causes. Writes `android-device-bench-<model>-<date>.json` | No: the player's save is exported to a save code first (also written to `android-device-bench-savecode-<time>.txt` on the computer) and imported back at the end (3 tries); the player's preset is restored. If the game stops answering, import that code in the game's save-code menu |
| `node scripts/tests/android-saves.mjs UZDRIVE-debug.apk` | the 7-step save test that passes in CI (force-stop, WebView data loss, update, reboot, reinstall + save code) | **Yes: reboots the phone and, in step 6, uninstalls the app (its data is deleted, then restored from a save code).** Use a test phone or note your save code first |
Every adb call and every in-game step is bounded (2 min / evaluate timeouts, 40 min watchdog).
On the emulator in CI the device benchmark runs 10 s on LOW only, as a non-blocking check that the script works.
The emulator renders with a software GPU (SwiftShader): in CI run 47078682064 placing the car took over 120 s and
the page stopped answering, so emulator numbers say nothing about phones.

## 4. Manual checklist (per phone)
- Start: menu appears (time), first drive (time to playable), no "YUKLAB BO'LMADI".
- Touch: steering wheel / buttons, pedals, handbrake, camera, map, phone menu; left-hand layout; button size / opacity.
- 10 min drive on AUTO: does AUTO settle on a tier, any stutter, heat (battery temperature in the bench JSON).
- Home button → back after 1 min and after 10 min: same place, same money; also after the phone locks.
- Incoming call / notification shade during driving.
- Airplane mode: the city already visited still loads (service worker is web-only; the APK has the map inside).
- Settings: language uz / ru / en, graphics presets, FPS limit; LAN room host / join on Wi-Fi (two phones).
- Save code: copy, uninstall, reinstall, paste → same profile.

## 5. Phones to cover
- A mid-range Mali device (Helio G99 class) and a budget PowerVR GE8320 class device (the competitor's crashes
  were on PowerVR), plus one Adreno phone (Snapdragon 6/7 series). Android 10 or newer; the WebView is updated
  from Play.

## Status
- Emulator (Android 14, WebView Chrome 113): save test 7 / 7 passed in CI run 47053172995.
- No real phone has been tested yet.
