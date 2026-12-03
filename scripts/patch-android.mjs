// Runs after `npx cap add android`. Applies game-specific Android tweaks:
//  - immersive full-screen MainActivity (hides system bars, keeps screen on)
//  - neon adaptive launcher icon
//  - hardware acceleration
//  - optional release signing driven by environment variables (used by CI)
import { cpSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const app = join(root, 'android', 'app');
if (!existsSync(app)) {
  console.error('android/ not found — run `npx cap add android` first');
  process.exit(1);
}

// 1. MainActivity, in the package named by capacitor.config.json (uz.uzdrive.game; the CI also builds a
//    one-off "save transfer" APK under the old test id com.streetracing3d.game, see docs/play/package-id.md)
const appId = JSON.parse(readFileSync(join(root, 'capacitor.config.json'), 'utf8')).appId;
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(appId)) { console.error('bad appId', appId); process.exit(1); }
const pkgDir = join(app, 'src/main/java', ...appId.split('.'));
mkdirSync(pkgDir, { recursive: true });
const copyJava = (src, name) => writeFileSync(join(pkgDir, name), readFileSync(src, 'utf8').replace(/^package [\w.]+;/m, `package ${appId};`));
copyJava(join(root, 'android-template/MainActivity.java'), 'MainActivity.java');
copyJava(join(root, 'android-template/LanHostPlugin.java'), 'LanHostPlugin.java');

// 2. Icon resources (overwrites the default adaptive icon definitions)
cpSync(join(root, 'android-template/res'), join(app, 'src/main/res'), { recursive: true });

// 3. Manifest: hardware acceleration on the application
const manifestPath = join(app, 'src/main/AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android:hardwareAccelerated')) {
  manifest = manifest.replace('<application', '<application\n        android:hardwareAccelerated="true"');
}
// Racing game: the activity always runs sideways (either landscape direction, follows the sensor)
if (!manifest.includes('android:screenOrientation')) {
  manifest = manifest.replace('<activity', '<activity\n            android:screenOrientation="sensorLandscape"');
}
// Wi-Fi multiplayer talks to a server on the local network over plain ws://
if (!manifest.includes('android:usesCleartextTraffic')) {
  manifest = manifest.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
}
writeFileSync(manifestPath, manifest);

// 4. Release signing from env vars (KEYSTORE_PATH, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD)
const gradlePath = join(app, 'build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
if (!gradle.includes('streetRacingRelease')) {
  gradle += `
// --- added by scripts/patch-android.mjs ---
android {
    signingConfigs {
        // a fixed, public debug key (android-template/debug.keystore, password "android"): every test APK from
        // the CI is signed the same way, so a newer test build installs over the old one and keeps its saves.
        // It is NOT a release key; Google Play builds use the owner's keystore below.
        uzdriveDebug {
            storeFile file("\${rootDir}/../android-template/debug.keystore")
            storePassword "android"
            keyAlias "androiddebugkey"
            keyPassword "android"
        }
        streetRacingRelease {
            if (System.getenv("KEYSTORE_PATH")) {
                storeFile file(System.getenv("KEYSTORE_PATH"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.uzdriveDebug }
        release {
            if (System.getenv("KEYSTORE_PATH")) {
                signingConfig signingConfigs.streetRacingRelease
            }
        }
    }
}
`;
  writeFileSync(gradlePath, gradle);
}
// 5. Optional Google Play Games cloud save: only when PLAY_GAMES_APP_ID is set for the build (the numeric
//    Play Games Services project id from the Play Console). Without it nothing is added and the app works offline.
const playId = process.env.PLAY_GAMES_APP_ID;
if (playId && /^\d+$/.test(playId)) {
  copyJava(join(root, 'android-template/optional/PlayGamesSavesPlugin.java'), 'PlayGamesSavesPlugin.java');
  let g = readFileSync(gradlePath, 'utf8');
  if (!g.includes('play-services-games-v2')) { g += `\ndependencies { implementation "com.google.android.gms:play-services-games-v2:20.1.2" }\n`; writeFileSync(gradlePath, g); }
  let m = readFileSync(manifestPath, 'utf8');
  if (!m.includes('com.google.android.gms.games.APP_ID')) m = m.replace('</application>', `    <meta-data android:name="com.google.android.gms.games.APP_ID" android:value="\\ ${playId}" />\n    </application>`);
  writeFileSync(manifestPath, m);
  const main = join(pkgDir, 'MainActivity.java');
  let ma = readFileSync(main, 'utf8');
  if (!ma.includes('PlayGamesSavesPlugin')) ma = ma.replace('registerPlugin(LanHostPlugin.class);', 'registerPlugin(LanHostPlugin.class);\n        registerPlugin(PlayGamesSavesPlugin.class);');
  writeFileSync(main, ma);
  console.log('Play Games cloud save enabled for app id', playId);
} else console.log('Play Games cloud save not configured (set PLAY_GAMES_APP_ID to enable)');

console.log('Android project patched for UZDRIVE (' + appId + ')');
