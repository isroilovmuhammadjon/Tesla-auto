// Playwright snippet: one 60 s run (one preset, one place) in the already-loaded foreground tab (?test).
// Same route each time (__bench drives the longest street edge near the place back and forth at 40 km/h),
// 1280 x 720, day, clear. Set Q / PLACE / RUN before running. Returns real-time FPS, 1% / 0.1% lows,
// frame-time stability, uncapped CPU / GPU per frame, draw calls, triangles, JS heap and spike causes.
async (page) => {
  const Q = 'high', PLACE = 'bunyodkor', SECS = 60;
  await page.bringToFront();
  const pose = await page.evaluate(([pl, q]) => window.__pose(pl, { quality: q, tod: 'day', weather: 'clear', secs: 3 }), [PLACE, Q]);
  await page.waitForTimeout(2000);
  const b = await page.evaluate(([x, z, s]) => window.__bench({ x, z, secs: s, n: 120, noTeleport: true }), [pose.x, pose.z, SECS]);
  return { q: Q, place: PLACE, ...b };
}
