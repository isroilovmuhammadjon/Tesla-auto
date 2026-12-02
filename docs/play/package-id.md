# Android package ID: `uz.uzdrive.game` (prepared, NOT applied)

The app still uses `com.streetracing3d.game`. Nothing has been changed, because the change needs the owner's approval.

## Why approval is needed
- A package ID can never be changed after the first upload to Google Play. Choose it once.
- Android treats a new ID as a different app. A phone with the old debug APK keeps it next to the new one.
  The old app's saved progress (localStorage and the native Preferences copy) stays inside the old app.
  It does not move to the new ID by itself.
- Availability can only be checked in Play Console, when the app is created. No public lookup was done.
  Whoever owns the `uzdrive.uz` domain could object to `uz.uzdrive.*`. Check this before you decide.

## Files to change once approved
| File | Change |
|---|---|
| `capacitor.config.json` | `"appId": "uz.uzdrive.game"` |
| `android-template/MainActivity.java` | `package uz.uzdrive.game;` |
| `android-template/LanHostPlugin.java` | `package uz.uzdrive.game;` |
| `android-template/optional/PlayGamesSavesPlugin.java` | `package uz.uzdrive.game;` |
| `scripts/patch-android.mjs` | `src/main/java/uz/uzdrive/game` |
| `.github/workflows/ios-ipa.yml` | provisioning profile key (iOS only, if iOS is used) |
| `docs/play/android-build.md` | update the note |

The CI regenerates `android/` from these on every build, so no generated folder needs editing.

## Keeping progress for testers who already have the old APK
Use the in-game phone: **Statistika → Bulutga saqlash** (Play Games, when configured), then restore on the new app.
Without Play Games, export and import of the save would have to be added first (not built yet).
