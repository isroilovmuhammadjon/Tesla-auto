# Android package ID: `uz.uzdrive.game` (applied 2026-12-03, approved by the owner)

The app id changed from the old test id `com.streetracing3d.game` to `uz.uzdrive.game`.

## What changed
| File | Change |
|---|---|
| `capacitor.config.json` | `"appId": "uz.uzdrive.game"` |
| `android-template/*.java` | `package uz.uzdrive.game;` (the build script also rewrites it from `appId`) |
| `scripts/patch-android.mjs` | Java files go to the folder named by `appId`; debug builds use a fixed debug key |
| `android-template/debug.keystore` | public debug key (password `android`), NOT a release key |
| `.github/workflows/ios-ipa.yml` | provisioning profile key follows the same id (iOS only) |

A package ID can never change after the first upload to Google Play. Play Console checks the id is free only
when the app is created there (not done: nothing was published).

## Saves
- **Browser / web preview:** not affected. Saves live in the browser's storage for the site, not under a package id.
- **Android test players with the old APK (`com.streetracing3d.game`):** Android treats `uz.uzdrive.game` as a
  different app. Both can be installed side by side; the old app keeps its own saves.
  The old app's private storage cannot be read by the new app, and the old test APKs were signed with a
  different, random CI debug key each build, so a "bridge" update of the old app is refused by Android
  (signature mismatch). Options for those testers:
  1. Keep the old app installed and continue there, or
  2. Play in the web preview, use **Telefon → Statistika → Saqlashni ko'chirish → Kodni olish**, and paste the
     code in the new app (**Koddan tiklash**). This works for any two installs that have the save-code screen.
  Progress made only inside an old APK without the save-code screen cannot be exported automatically.
- **From now on:** every CI debug APK is signed with the same `android-template/debug.keystore`, so a newer test
  build installs over the previous one and keeps its saves (the save also has a native copy in Preferences).
- **Before uninstalling** any build: Statistika → Saqlashni ko'chirish → Faylga saqlash / Nusxalash.

## Save code format
`UZD1.` + base64 of the checksummed save (the same record that is stored on the device). It holds the fictional
money, cars, homes, fines, level and last position, no personal data. Import checks the checksum, keeps the
current save in the backup slot, and sets the sequence number ahead so native storage and cloud treat it as newest.
