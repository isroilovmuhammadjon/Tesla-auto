// Native Android save test (runs in CI on an Android emulator, .github/workflows/android-save-test.yml).
// Drives the real debug APK through adb and the WebView's DevTools socket (debug builds only):
//   1. new save: bank +12 345 (a test transaction), saved to localStorage and to native Preferences
//   2. force-stop and relaunch            -> same save
//   3. WebView data deleted (app_webview)  -> restored from the native Preferences copy
//   4. update install (adb install -r)     -> same save
//   5. emulator reboot                     -> same save
//   6. uninstall + install                 -> save gone (Android deletes app data), then restored from a save code
// Writes the results to android-save-test.json and exits 1 if a step that must keep the save loses it.
// Usage: node scripts/tests/android-saves.mjs <apk> [package]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const APK = process.argv[2], PKG = process.argv[3] || 'uz.uzdrive.game';
// every adb call is bounded (2 min) so a stuck device fails the step instead of hanging the job
const sh = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 120000 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
// GitHub annotations are readable without signing in, so each step is also printed as one
const gh = (level, title, msg) => console.log(`::${level} title=${title.replace(/[,:]/g, ' ')}::${String(msg).replace(/\r?\n/g, ' ').slice(0, 900)}`);
const note = (step, ok, info) => { log.push({ step, ok, ...info }); console.log(ok ? 'PASS' : 'FAIL', step, JSON.stringify(info)); gh(ok ? 'notice' : 'error', (ok ? 'PASS ' : 'FAIL ') + step, JSON.stringify(info)); };

async function launch() {
  sh('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
  for (let i = 0; i < 60; i++) { try { const pid = sh('shell', 'pidof', PKG); if (pid) return pid.split(/\s+/)[0]; } catch (e) { /* not yet */ } await sleep(1000); }
  throw new Error('app did not start');
}

// connect to the game's page in the WebView and evaluate an expression (awaits promises). After a force-stop the
// first connection can land on a page that never answers (seen in CI: step 2 hung), so each attempt takes the
// current pid again, every network call has a timeout, and the whole connection has a 3 min budget.
async function page(pid0) {
  const deadline = Date.now() + 180000;
  for (let attempt = 1; Date.now() < deadline; attempt++) {
    let pid = pid0; try { pid = sh('shell', 'pidof', PKG).split(/\s+/)[0] || pid0; } catch (e) { /* use the given pid */ }
    try { sh('forward', '--remove', 'tcp:9333'); } catch (e) { /* none */ }
    try { sh('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`); } catch (e) { await sleep(2000); continue; }
    let target = null;
    for (let i = 0; i < 20 && !target && Date.now() < deadline; i++) {
      try { const list = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(5000) })).json(); target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl); } catch (e) { /* not yet */ }
      if (!target) await sleep(1000);
    }
    if (!target) continue;
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const opened = await Promise.race([new Promise((r) => { ws.onopen = () => r(true); ws.onerror = () => r(false); }), sleep(10000).then(() => false)]);
    if (!opened) { try { ws.close(); } catch (e) { /* closed */ } continue; }
    let id = 0; const wait = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
    // bounded (30 s by default): a reloading page never answers an evaluate on the old socket
    const evaluate = (expr, ms = 30000) => Promise.race([new Promise((r) => { const k = ++id; wait.set(k, r); ws.send(JSON.stringify({ id: k, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); }), new Promise((_, j) => setTimeout(() => j(new Error('evaluate timeout: ' + expr.slice(0, 60))), ms))])
      .then((m) => { if (m.result && m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 300)); return m.result && m.result.result ? m.result.result.value : undefined; });
    const ua = await evaluate('navigator.userAgent', 10000).catch(() => null);
    if (!ua) { gh('notice', 'webview', `attempt ${attempt}: page did not answer, reconnecting`); ws.close(); await sleep(3000); continue; }
    gh('notice', 'webview', ua);
    // the game is ready when its debug handle and the profile exist and native storage has been checked
    let ready = false;
    while (!ready && Date.now() < deadline) { ready = await evaluate('!!(window.__sr3d && window.__sr3d.profile)', 10000).catch(() => false); if (!ready) await sleep(1000); }
    // native storage check finishes a moment later (profile.storage stays unset when the Preferences plugin is missing)
    for (let i = 0; i < 15 && ready; i++) { if (await evaluate('!!window.__sr3d.profile.storage', 10000).catch(() => false)) break; await sleep(1000); }
    if (!ready) { ws.close(); break; }
    return { evaluate, close: () => ws.close() };
  }
  throw new Error('game did not start in the WebView within 3 min');
}

const READ = `(async () => { const p = window.__sr3d.profile, d = p.get(); let nat = null;
  try { const { getPlugin } = await import('./js/lan.js'); const P = await getPlugin('Preferences'); if (P) { const r = await P.get({ key: 'uzdrive_profile' }); nat = r && r.value ? JSON.parse(r.value).seq : null; } else nat = 'no plugin'; } catch (e) { nat = 'error ' + e; }
  return { id: d.id, bank: d.bank, seq: p.seq, status: p.status, storage: JSON.stringify(p.storage || null), native: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()), nativeSeq: nat }; })()`;

async function readSave(label) {
  const pid = await launch(); await sleep(4000);
  const pg = await page(pid);
  const r = await pg.evaluate(READ); pg.close();
  return r;
}

// whole-test watchdog: report what finished instead of letting the CI job hit its limit
setTimeout(() => { gh('error', 'save test watchdog', 'stopped after 25 min, steps done: ' + log.length); writeFileSync('android-save-test.json', JSON.stringify({ error: 'watchdog', steps: log }, null, 1)); process.exit(1); }, 25 * 60 * 1000).unref();

(async () => {
  sh('install', '-r', APK);
  // 1. a fresh save with a recognisable test transaction
  let pid = await launch(); await sleep(5000);
  let pg = await page(pid);
  const first = await pg.evaluate(`(async () => { const p = window.__sr3d.profile; p.credit('bank', 12345, 'test', 'Android save test', 'android-save-test'); p.save('android-test'); await new Promise(r => setTimeout(r, 1500)); const m = await import('./js/profile.js'); window.__code = m.exportSaveCode(); return { code: window.__code, ...(await ${READ}) }; })()`);
  pg.close();
  const code = first.code; delete first.code;
  note('1 new save written (local + native)', first.bank >= 12345 && first.nativeSeq === first.seq, first);

  // 2. force-stop
  sh('shell', 'am', 'force-stop', PKG); await sleep(1500);
  const s2 = await readSave();
  note('2 force-stop and relaunch keeps the save', s2.id === first.id && s2.bank === first.bank, s2);

  // 3. WebView storage deleted: restored from native Preferences
  sh('shell', 'am', 'force-stop', PKG);
  let wiped = 'run-as ok';
  try { sh('shell', 'run-as', PKG, 'rm', '-rf', 'app_webview'); } catch (e) { wiped = 'run-as failed: ' + String(e).slice(0, 120); }
  const s3 = await readSave();
  note('3 WebView data deleted -> restored from native copy', s3.id === first.id && s3.bank === first.bank, { ...s3, wiped });

  // 4. update install over the top
  sh('install', '-r', APK); await sleep(1000);
  const s4 = await readSave();
  note('4 update install keeps the save', s4.id === first.id && s4.bank === first.bank, s4);

  // 5. reboot
  sh('reboot'); await sleep(5000); sh('wait-for-device');
  for (let i = 0; i < 120; i++) { try { if (sh('shell', 'getprop', 'sys.boot_completed') === '1') break; } catch (e) { /* booting */ } await sleep(2000); }
  await sleep(8000);
  const s5 = await readSave();
  note('5 reboot keeps the save', s5.id === first.id && s5.bank === first.bank, s5);

  // 6. uninstall + install: Android deletes app data (expected); the save code brings it back
  sh('uninstall', PKG); sh('install', APK);
  pid = await launch(); await sleep(5000);
  pg = await page(pid);
  const fresh = await pg.evaluate(READ);
  const restored = await pg.evaluate(`(async () => { const m = await import('./js/profile.js'); const r = m.importSaveCode(${JSON.stringify(code)}); return { r, ...(await ${READ}) }; })()`);
  pg.close();
  note('6a reinstall starts a new profile (Android removed the data)', fresh.id !== first.id, fresh);
  note('6b save code restores it after reinstall', restored.r === 'imported' && restored.id === first.id && restored.bank === first.bank && restored.nativeSeq === restored.seq, restored);

  writeFileSync('android-save-test.json', JSON.stringify({ package: PKG, date: new Date().toISOString(), device: sh('shell', 'getprop', 'ro.product.model') + ' / Android ' + sh('shell', 'getprop', 'ro.build.version.release'), steps: log }, null, 1));
  process.exit(log.every((s) => s.ok) ? 0 : 1);
})().catch((e) => { console.error(e); gh('error', 'save test crashed after ' + log.length + ' steps', (e && e.stack) || e); writeFileSync('android-save-test.json', JSON.stringify({ error: String(e), steps: log }, null, 1)); process.exit(1); });
