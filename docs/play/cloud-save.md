# Optional cloud save (Google Play Games Saved Games)

Status (2026-12-03): **code ready, not switched on, not tested with a Google account.** The plugin is compiled
in CI with a placeholder id ("Compile check of the optional Play Games plugin" step) so it is known to build.
It is not in the normal APK until the owner sets it up, because it needs a Play Console app.

## What exists
- `android-template/optional/PlayGamesSavesPlugin.java`: `status()`, `signIn()`, `save({name, data, description})`,
  `load({name})` on the Snapshots API (Play Games Services v2, `play-services-games-v2:20.1.2`).
- `scripts/patch-android.mjs`: when `PLAY_GAMES_APP_ID` is set, copies the plugin, adds the dependency and the
  `com.google.android.gms.games.APP_ID` meta-data, and registers the plugin.
- `.github/workflows/android-apk.yml`: reads the repository **variable** `PLAY_GAMES_APP_ID`.
- `www/js/profile.js` `cloud`: upload refuses when the cloud copy is newer; restore only after the player sees
  both copies; the current save goes to the backup slot first.
- Phone → Statistika → "Bulutli saqlash": Kirish / Bulutga saqlash / Bulutdan tiklash. Without the plugin it says
  cloud save is not set up; the game stays fully offline.
- Without any account: Statistika → "Saqlashni ko'chirish" (save code / file), works everywhere.

## What the owner has to do (needs a Google Play developer account; nothing is published by these steps)
1. Play Console → create the app with package `uz.uzdrive.game`.
2. Play Console → Grow → Play Games Services → Setup → create a Games project, turn on **Saved Games**.
3. Credentials: an Android OAuth client for `uz.uzdrive.game` with the SHA-1 of the signing key
   (upload key and Play App Signing key; for test builds also the public debug key in `android-template/debug.keystore`).
4. Add testers (Play Games Services → Testers) while the project is unpublished.
5. GitHub → repository Settings → Secrets and variables → Actions → **Variables** → `PLAY_GAMES_APP_ID` = the numeric
   project id. The next CI build includes the plugin.
6. Test on a phone: Statistika → Kirish → Bulutga saqlash; reinstall; Bulutdan tiklash.

## Rules kept
- No mandatory sign-in, phone number, password or SMS. Cloud save is optional.
- A save holds fictional game money, cars, homes, fines and position only: no personal data.
