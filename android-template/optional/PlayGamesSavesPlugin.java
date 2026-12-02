package com.streetracing3d.game;

// Optional Google Play Games cloud save (Saved Games / Snapshots API, Play Games Services v2).
// Only compiled into the app when the build has PLAY_GAMES_APP_ID set (scripts/patch-android.mjs copies this
// file, adds the play-services-games-v2 dependency and the APP_ID meta-data). Without it the game has no cloud
// save and plays fully offline. Methods: status(), signIn(), save({ name, data, description }), load({ name }).
// The JS side (www/js/profile.js) decides about conflicts; this plugin only moves one string to / from the cloud.

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;

import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "PlayGamesSaves")
public class PlayGamesSavesPlugin extends Plugin {
    private boolean ready = false;

    @Override
    public void load() {
        try { PlayGamesSdk.initialize(getContext()); ready = true; } catch (Exception e) { ready = false; }
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("configured", ready);
        if (!ready) { r.put("signedIn", false); call.resolve(r); return; }
        GamesSignInClient c = PlayGames.getGamesSignInClient(getActivity());
        c.isAuthenticated().addOnCompleteListener(t -> {
            r.put("signedIn", t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (!ready) { call.reject("not-configured"); return; }
        PlayGames.getGamesSignInClient(getActivity()).signIn().addOnCompleteListener(t -> {
            JSObject r = new JSObject();
            r.put("signedIn", t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (!ready) { call.reject("not-configured"); return; }
        String name = call.getString("name", "uzdrive-profile"), data = call.getString("data", ""), desc = call.getString("description", "UZDRIVE");
        SnapshotsClient sc = PlayGames.getSnapshotsClient(getActivity());
        sc.open(name, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).addOnCompleteListener(t -> {
            if (!t.isSuccessful() || t.getResult() == null || t.getResult().getData() == null) { call.reject("open-failed"); return; }
            Snapshot snap = t.getResult().getData();
            snap.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8));
            SnapshotMetadataChange meta = new SnapshotMetadataChange.Builder().setDescription(desc).build();
            sc.commitAndClose(snap, meta).addOnCompleteListener(c -> { JSObject r = new JSObject(); r.put("saved", c.isSuccessful()); call.resolve(r); });
        });
    }

    @PluginMethod
    public void load(PluginCall call) {
        if (!ready) { call.reject("not-configured"); return; }
        String name = call.getString("name", "uzdrive-profile");
        SnapshotsClient sc = PlayGames.getSnapshotsClient(getActivity());
        sc.open(name, false, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).addOnCompleteListener(t -> {
            JSObject r = new JSObject();
            try {
                if (!t.isSuccessful() || t.getResult() == null || t.getResult().getData() == null) { r.put("data", null); call.resolve(r); return; }
                Snapshot snap = t.getResult().getData();
                byte[] b = snap.getSnapshotContents().readFully();
                r.put("data", new String(b, StandardCharsets.UTF_8));
                sc.discardAndClose(snap);
                call.resolve(r);
            } catch (Exception e) { call.reject("read-failed"); }
        });
    }
}
