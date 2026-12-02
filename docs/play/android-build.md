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
`www/js/profile.js` keeps the profile (money, cars, homes, fines, position) in WebView localStorage, which
Android keeps in the app's private storage until the app is uninstalled or its data cleared. For a
native-file backend install `@capacitor/preferences` and call `setStorageBackend({ get, set })` at start
(the profile API is synchronous: load the Preferences values into memory first, write through asynchronously).
Not done yet: needs the plugin and a device test.

## Package id
`capacitor.config.json` keeps `appId: com.streetracing3d.game` (the existing id). Before the first Play upload,
decide the final id (for example `uz.uzdrive.game`): it can never change after publication. Left for the owner.

## Signing
Release signing reads `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD` from repository secrets. Never commit a keystore or passwords.
