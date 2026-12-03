// Real-device benchmark for the Android debug APK (USB debugging on, one device connected, `adb devices` shows it).
// Drives the game's own WebView through its DevTools socket (debug builds only) and, for each preset, runs the same
// 60 s route as the desktop benchmark (__bench: the longest street edge near Bunyodkor, back and forth at 40 km/h):
// real-time FPS, 1 % / 0.1 % lows, frame-time p99 / stdev, uncapped CPU / GPU time per frame, draw calls, triangles,
// JS heap, frames over 25 ms with their causes. Also records the device model, Android / WebView version, GPU name,
// app memory (dumpsys meminfo, PSS) and the battery temperature before / after each run.
//
// The player's progress is kept: the save is exported to a save code first and imported back at the end (the
// benchmark moves the car and changes the graphics preset); the preset the player had is restored too.
// Nothing is uninstalled and no data is cleared (unlike scripts/tests/android-saves.mjs, whose step 6 uninstalls).
//
// Usage: node scripts/tests/android-device-bench.mjs [presets=low,medium,high,ultra] [seconds=60] [place=bunyodkor]
// Results: android-device-bench-<model>-<date>.json in the current folder. Every adb call / evaluate is bounded.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PRESETS = (process.argv[2] || 'low,medium,high,ultra').split(','), SECS = Number(process.argv[3] || 60), PLACE = process.argv[4] || 'bunyodkor';
const PKG = 'uz.uzdrive.game';
const sh = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 120000 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('watchdog: stopped after 40 min'); process.exit(1); }, 40 * 60 * 1000).unref();

function pid() { try { return sh('shell', 'pidof', PKG).split(/\s+/)[0]; } catch (e) { return ''; } }
async function launch() {
  if (!pid()) sh('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);
  for (let i = 0; i < 60; i++) { const p = pid(); if (p) return p; await sleep(1000); }
  throw new Error('app did not start (is the debug APK installed?)');
}
// connect to the game's WebView page; like android-saves.mjs, each attempt re-reads the pid and every call is bounded
// (after a force-stop or reinstall the first page found can be one that never answers)
async function connect(p0) {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const p = pid() || p0;
    try { sh('forward', '--remove', 'tcp:9334'); } catch (e) { /* none */ }
    try { sh('forward', 'tcp:9334', `localabstract:webview_devtools_remote_${p}`); } catch (e) { await sleep(2000); continue; }
    let target = null;
    for (let i = 0; i < 20 && !target; i++) {
      try { target = (await (await fetch('http://127.0.0.1:9334/json', { signal: AbortSignal.timeout(5000) })).json()).find((t) => t.type === 'page' && t.webSocketDebuggerUrl); } catch (e) { /* not yet */ }
      if (!target) await sleep(1000);
    }
    if (!target) continue;
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const opened = await Promise.race([new Promise((r) => { ws.onopen = () => r(true); ws.onerror = () => r(false); }), sleep(10000).then(() => false)]);
    if (!opened) { try { ws.close(); } catch (e) { /* closed */ } continue; }
    let id = 0; const wait = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
    const evaluate = (expr, ms = 30000) => Promise.race([
      new Promise((r) => { const k = ++id; wait.set(k, r); ws.send(JSON.stringify({ id: k, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); }),
      new Promise((_, j) => setTimeout(() => j(new Error('evaluate timeout: ' + expr.slice(0, 60))), ms)),
    ]).then((m) => { if (m.result && m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 300)); return m.result && m.result.result ? m.result.result.value : undefined; });
    if (!(await evaluate('1', 10000).catch(() => null))) { ws.close(); await sleep(3000); continue; }
    while (Date.now() < deadline) { if (await evaluate('!!(window.__sr3d && window.__sr3d.profile && window.__sr3d.GFX)', 10000).catch(() => false)) return { evaluate, close: () => ws.close() }; await sleep(1000); }
    ws.close();
  }
  throw new Error('game did not start in the WebView within 3 min (release builds have no DevTools socket: use the debug APK)');
}
const temp = () => { try { const m = sh('shell', 'dumpsys', 'battery').match(/temperature: (\d+)/); return m ? Number(m[1]) / 10 : null; } catch (e) { return null; } };
const pss = () => { try { const m = sh('shell', 'dumpsys', 'meminfo', PKG).match(/TOTAL PSS:\s+(\d+)/) || sh('shell', 'dumpsys', 'meminfo', PKG).match(/TOTAL\s+(\d+)/); return m ? Math.round(Number(m[1]) / 1024) : null; } catch (e) { return null; } };

(async () => {
  const device = { model: sh('shell', 'getprop', 'ro.product.model'), android: sh('shell', 'getprop', 'ro.build.version.release'), soc: sh('shell', 'getprop', 'ro.soc.model') || sh('shell', 'getprop', 'ro.board.platform') };
  const pg = await connect(await launch());
  device.webview = await pg.evaluate('navigator.userAgent');
  device.gpu = await pg.evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : (gl ? gl.getParameter(gl.RENDERER) : 'no WebGL2'); })()`);
  device.screen = await pg.evaluate('[screen.width, screen.height, devicePixelRatio]');
  console.log(JSON.stringify(device)); if (process.env.GITHUB_ACTIONS) console.log(`::warning title=device bench device::${JSON.stringify(device).slice(0, 800)}`);
  // keep the player's progress: save code + preset, restored at the end whatever happens
  const keep = await pg.evaluate(`(async () => { const m = await import('./js/profile.js'); return { code: m.exportSaveCode(), quality: localStorage.getItem('sr3d_quality') }; })()`);
  // a copy of the save code on this computer before anything changes (if the game stops answering, import it in the
  // game's save-code menu to get the progress back)
  const codeFile = `android-device-bench-savecode-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
  writeFileSync(codeFile, keep.code || '');
  console.log('player save code kept in', codeFile);
  const POSE_MS = Number(process.env.UZ_POSE_TIMEOUT || 120) * 1000;
  const runs = [];
  try {
    await pg.evaluate(`import('./js/devtest.js').then(() => true)`);
    for (const q of PRESETS) {
      const t0 = temp();
      const pose = await pg.evaluate(`window.__pose(${JSON.stringify(PLACE)}, { quality: ${JSON.stringify(q)}, tod: 'day', weather: 'clear', secs: 4 })`, POSE_MS);
      await sleep(3000);
      const b = await pg.evaluate(`window.__bench({ x: ${pose.x}, z: ${pose.z}, secs: ${SECS}, n: ${SECS >= 60 ? 120 : 20}, noTeleport: true })`, (SECS + 240) * 1000);
      const r = { preset: q, place: PLACE, tempBefore: t0, tempAfter: temp(), appPssMB: pss(), pr: b.pr, ...b.realtime, ...Object.fromEntries(Object.entries(b.uncapped).map(([k, v]) => ['uncapped_' + k, v])), drawCalls: b.perFrame.drawCalls, trianglesK: b.perFrame.trianglesK, heapMB: b.memory.heapMB, spikes: b.spikes };
      runs.push(r);
      const line = `${q}: ${r.fps} FPS, 1% low ${r.low1}, p99 ${r.frameMsP99} ms, GPU ${r.uncapped_gpuMs} ms, CPU ${r.uncapped_cpuMs} ms, ${r.drawCalls} draws, PSS ${r.appPssMB} MB, ${r.tempBefore}->${r.tempAfter} C, driven ${r.drivenM} m, hits ${r.hits}`;
      console.log(line); if (process.env.GITHUB_ACTIONS) console.log(`::warning title=device bench ${q}::${line}`);
    }
  } finally {
    const restoreExpr = `(async () => { const m = await import('./js/profile.js'); const r = m.importSaveCode(${JSON.stringify(keep.code)}); if (${JSON.stringify(keep.quality)} !== null) localStorage.setItem('sr3d_quality', ${JSON.stringify(keep.quality)}); return r; })()`;
    let back = 'not tried';
    for (let k = 1; k <= 3; k++) {
      back = await pg.evaluate(restoreExpr, 120000).catch((e) => 'restore failed: ' + e.message);
      if (!String(back).startsWith('restore failed')) break;
      console.log(`restore attempt ${k} failed, retrying`); await sleep(5000);
    }
    if (String(back).startsWith('restore failed')) console.log(`THE SAVE WAS NOT RESTORED AUTOMATICALLY: import the code in ${codeFile} in the game (save code menu)`);
    console.log('player save restored:', back); if (process.env.GITHUB_ACTIONS) console.log(`::warning title=device bench save restored::${JSON.stringify(back)}`);
    const file = `android-device-bench-${device.model.replace(/\W+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
    writeFileSync(file, JSON.stringify({ device, date: new Date().toISOString(), seconds: SECS, runs, saveRestored: back }, null, 1));
    console.log('results:', file);
    pg.close();
  }
  process.exit(0);
})().catch((e) => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log(`::error title=device bench failed::${String((e && e.stack) || e).replace(/\r?\n/g, ' ').slice(0, 900)}`); process.exit(1); });
