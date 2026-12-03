// Playwright snippet: before (port 8766, last commit) vs after (port 8765, working tree), same poses and presets.
async (page) => {
  const browser = page.context().browser();
  const res = {};
  for (const [ver, port] of [['before', 8766], ['after', 8765]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p = await ctx.newPage(); await p.bringToFront();
    await p.goto(`http://localhost:${port}/?test`);
    await p.waitForFunction(() => window.__sr3dReady && window.__pose && window.__bench, null, { timeout: 120000 });
    const rows = [];
    for (const q of ['low', 'medium', 'high', 'ultra']) for (const place of ['chorsu', 'bunyodkor']) {
      const pose = await p.evaluate(([pl, q]) => window.__pose(pl, { quality: q, tod: 'day', weather: 'clear', secs: 3 }), [place, q]);
      const b = await p.evaluate(([x, z]) => window.__bench({ x, z, secs: 5, n: 60, noTeleport: true }), [pose.x, pose.z]);
      rows.push([q, place, b.realtime.fps, b.realtime.low1, b.realtime.stutters50ms, b.uncapped.frameMs, b.uncapped.cpuMs, b.uncapped.gpuMs, b.perFrame.drawCalls, b.perFrame.trianglesK, b.memory.heapMB, b.memory.geometries, b.memory.textures]);
    }
    res[ver] = rows;
    await ctx.close();
  }
  return res;
}
