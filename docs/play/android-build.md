# UZDRIVE — Android build

Status (2026-12-03): no Android SDK on the development Mac, so no local APK. The GitHub Actions workflow
`.github/workflows/android-apk.yml` builds on the `feature/toshkent-1to1` branch too:
a debug APK (`dist/UZDRIVE-debug.apk`) and a release AAB (unsigned unless the signing secrets exist), uploaded
as the run artifact `UZDRIVE-apk`. Check the run's result before using it: an APK only exists if the run passed.

## Architecture
Capacitor 6 wraps `www/` (the same game as the browser preview) in a native Android WebView. Chosen because the
game is already WebGL + ES modules and the preview measured 120 fps on a desktop GPU; a phone needs the LOW /
MEDIUM presets (AUTO picks them). The whole map (`www/map`, ~40 MB) ships inside the APK, so the game starts and
plays without internet; only online multiplayer needs a network.

## Local build (when an Android SDK and JDK 17 are installed)
```
npm install
npx cap add android
node scripts/patch-android.mjs
npx cap sync android
cd android && ./gradlew assembleDebug          # APK: android/app/build/outputs/apk/debug/
cd android && ./gradlew bundleRelease          # AAB for Google Play: android/app/build/outputs/bundle/release/
```

## Save data on Android
`www/js/profile.js` keeps the profile in WebView localStorage and a second copy in native storage
(`@capacitor/preferences`, `initNativeStorage` in main.js). At start the newer valid copy wins. Players can also move
a save by code (phone → Statistika → Saqlashni ko'chirish). Device behaviour (force-close, reboot, update,
reinstall) has not been tested on a real phone: see docs/tests/android-saves.md.

## Package id
`uz.uzdrive.game` since 2026-12-03 (approved by the owner). See docs/play/package-id.md.

## Signing
Release signing reads `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD` from repository secrets. Never commit a release keystore or its passwords. The only committed key is `android-template/debug.keystore`, a public debug key (password `android`) so test builds update each other; Google Play rejects debug-signed bundles.
