# Google Play Data Safety — answers prepared for UZDRIVE (verify before submitting)

- Data collected: **none** sent off the device by the offline game.
- Data shared with third parties: **none**.
- Online multiplayer (optional): in-game position / speed and the chosen nickname go to the other players in
  the room through the relay; nothing is stored on a server by the game. Declare as "App activity — other
  user-generated content: nickname", ephemeral, not shared for ads, if multiplayer stays in the release.
- Optional Google Play Games cloud save (not implemented yet): game progress only, user-initiated.
- Encryption in transit: multiplayer over Wi-Fi uses plain ws:// on the local network (declare "no" or remove
  LAN play before release).
- Account creation: not required. Data deletion: uninstalling removes all local data.
- Permissions: INTERNET (online rooms), ACCESS_NETWORK_STATE / Wi-Fi state (LAN rooms). No location, camera,
  microphone, contacts or storage permission.
