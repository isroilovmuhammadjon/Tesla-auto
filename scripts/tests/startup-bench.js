// Playwright snippet (browser_run_code_unsafe): cold-cache startup on a throttled network, then entering the city.
// Returns ms to the menu (__sr3dReady), ms to a playable city (4+ cells built), JS heap, and errors.
async (page) => {
  const out = {};
  for (const [name, net] of [['fast', null], ['4g', { offline: false, latency: 70, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 }]]) {
    const p = await page.context().newPage();
    const c = await page.context().newCDPSession(p);
    await c.send('Network.enable'); await c.send('Network.clearBrowserCache'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (net) await c.send('Network.emulateNetworkConditions', net);
    const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    const t0 = Date.now();
    await p.goto('http://localhost:8765/', { waitUntil: 'commit', timeout: 120000 });
    let menu = null;
    for (let i = 0; i < 240 && menu === null; i++) { if (await p.evaluate(() => !!window.__sr3dReady).catch(() => false)) menu = Date.now() - t0; else await p.waitForTimeout(250); }
    const t1 = Date.now();
    await p.evaluate(() => window.__sr3d && window.__sr3d.startCity('osm')).catch((e) => errs.push(String(e)));
    let city = null;
    for (let i = 0; i < 480 && city === null && menu !== null; i++) { if (await p.evaluate(() => { const C = window.__sr3d.city; return !!(C && C.everLoaded && C.cells && [...C.cells.values()].filter(Boolean).length >= 4); }).catch(() => false)) city = Date.now() - t1; else await p.waitForTimeout(250); }
    const heap = await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null).catch(() => null);
    const bytes = await p.evaluate(() => Math.round(performance.getEntriesByType('resource').reduce((a, e) => a + (e.transferSize || 0), 0) / 1e6 * 10) / 10).catch(() => null);
    out[name] = { menuMs: menu, cityMs: city, heapMB: heap, downloadedMB: bytes, errs: errs.slice(0, 4) };
    await p.close();
  }
  return out;
}
