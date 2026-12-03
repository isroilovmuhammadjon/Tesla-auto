// Playwright snippet: benchmark the already-loaded page (4 presets x 2 places).
async (page) => {
  await page.bringToFront();
  const rows = [];
  for (const q of ['low', 'medium', 'high', 'ultra']) for (const place of ['chorsu', 'bunyodkor']) {
    const pose = await page.evaluate(([pl, q]) => window.__pose(pl, { quality: q, tod: 'day', weather: 'clear', secs: 2 }), [place, q]);
    await page.waitForTimeout(1000);
    const b = await page.evaluate(([x, z]) => window.__bench({ x, z, secs: 4, n: 40, noTeleport: true }), [pose.x, pose.z]);
    rows.push([q, place, b.realtime.fps, b.realtime.low1, b.realtime.stutters50ms, b.uncapped.cpuMs, b.uncapped.gpuMs, b.perFrame.drawCalls, b.perFrame.trianglesK, b.memory.heapMB]);
  }
  return { url: page.url(), rows };
}
