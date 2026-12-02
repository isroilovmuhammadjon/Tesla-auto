# Optional cloud save (Google Play Games Saved Games) — design, not implemented

Status: NOT implemented, NOT tested. Needs a Play Console app, OAuth client, the Play Games plugin.

Design:
- Off by default; the phone's Statistika screen will offer "Bulutga saqlash (Google)". Offline play never waits for it.
- Snapshot = the profile save string from `profile.js` (already versioned, checksummed, with `seq` and time).
- Sync: on start and every few minutes when signed in. If cloud.seq > local.seq and cloud.time > local.time:
  offer to load the cloud copy (show both balances / dates); never overwrite a newer copy silently.
- Duplicate rewards: every reward is a transaction with a unique `ref`; merging keeps one copy per ref.
- Uninstall without cloud save = progress lost (the phone's Statistika screen says so).
