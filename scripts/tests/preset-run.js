// Playwright snippet: one version, one foreground tab, 4 presets x 2 places. Edit PORT before running.
async (page) => {
  const PORT = Number(process.env.UZ_PORT || 0) || 8765;
  for (const p of page.context().pages()) if (p !== page) await p.close();
  await page.setViewportSize({ width: 1280, height: 720 }); await page.bringToFront();
  await page.goto(`http://localhost:${PORT}/?test`);
  await page.waitForFunction(() => window.__sr3dReady && window.__pose && window.__bench, null, { timeout: 120000 });
  const rows = [];
  for (const q of ['low', 'medium', 'high', 'ultra']) for (const place of ['chorsu', 'bunyodkor']) {
    const pose = await page.evaluate(([pl, q]) => window.__pose(pl, { quality: q, tod: 'day', weather: 'clear', secs: 2 }), [place, q]);
    await page.waitForTimeout(1000);
    const b = await page.evaluate(([x, z]) => window.__bench({ x, z, secs: 4, n: 40, noTeleport: true }), [pose.x, pose.z]);
    rows.push([q, place, b.realtime.fps, b.realtime.low1, b.realtime.stutters50ms, b.uncapped.cpuMs, b.uncapped.gpuMs, b.perFrame.drawCalls, b.perFrame.trianglesK, b.memory.heapMB]);
  }
  return { port: PORT, rows };
}
