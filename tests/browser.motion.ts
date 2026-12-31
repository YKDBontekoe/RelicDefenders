/** Measure the exact local pose submitted to the WebGPU camera and HUD at display cadence. */
import assert from 'node:assert/strict';
import { base, browser, button, createPage, faults, start } from './browser.driver';

const page = await createPage('motion');
try {
  await start(page, base, 'Vale');
  await button(page, 'Headquarters').click();
  await page.locator('.hud').waitFor();
  // The HUD can mount while the terrain is still loading and labels are suppressed.
  await page.locator('.scrim.busy:visible').first().waitFor({ state: 'hidden' });
  // Observe the position passed to the minimap without a production debug hook.
  // drawMini draws the local arrow last, then puts north on the rim.
  const recorder = await page.evaluateHandle(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#floating')!;
    const ctx = canvas.getContext('2d')!;
    const points: { x: number; z: number; time: number }[] = [];
    const translate = ctx.translate.bind(ctx),
      text = ctx.fillText.bind(ctx);
    let x = 0,
      z = 0;
    ctx.translate = (u, v) => {
      x = u;
      z = -v;
      translate(u, v);
    };
    ctx.fillText = (...args) => {
      if (args[0] === 'N') points.push({ x, z, time: Number(document.timeline.currentTime) });
      text(...args);
    };
    return points;
  });
  // Start walking only once the minimap has actually painted a pair of poses.
  await page.waitForFunction(
    (points) => points.length >= 2 && points.at(-1)!.time > points[0].time,
    recorder,
  );
  for (const [mode, key] of [
    ['walk', 'w'],
    ['sprint', 's'],
  ]) {
    if (mode === 'sprint') await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    await page.waitForTimeout(220);
    const started = await recorder.evaluate((points) => {
      points.length = 0;
      return performance.now();
    });
    await page.waitForTimeout(1040);
    const { points, ended, visibility, busy, hud } = await recorder.evaluate((points) => ({
      points,
      ended: performance.now(),
      visibility: document.visibilityState,
      busy: !!document.querySelector('.scrim.busy'),
      hud: !!document.querySelector('.hud'),
    }));
    await page.keyboard.up(key);
    if (mode === 'sprint') await page.keyboard.up('Shift');
    await page.waitForTimeout(250);
    const strides = points
      .slice(1)
      .map((b, i) => {
        const a = points[i],
          ms = b.time - a.time;
        return { ms, speed: Math.hypot(b.x - a.x, b.z - a.z) / ms };
      })
      .filter((row) => row.ms > 0);
    const speeds = strides.map((row) => row.speed);
    const n = speeds.length;
    if (n <= 12)
      console.error(mode, {
        elapsedMs: Math.round(ended - started),
        raw: points.length,
        frameOffsetsMs: points.slice(0, 14).map((p) => Math.round(p.time - started)),
        visibility,
        busy,
        hud,
      });
    assert.ok(n > 12, mode + ' needs at least 13 moving frame pairs in 1040 ms. Recorded ' + n + '.');
    const dup = speeds.filter((v) => v < 0.00001).length;
    const average = speeds.reduce((a, b) => a + b, 0) / n;
    const variation = Math.sqrt(speeds.reduce((s, v) => s + (v - average) ** 2, 0) / n) / average;
    const times = strides.map((v) => v.ms).sort((a, b) => a - b);
    console.log(mode, {
      frames: n,
      duplicates: dup,
      speedCV: +variation.toFixed(3),
      p95ms: +times[Math.floor(0.95 * n)].toFixed(2),
      maxMs: +times[n - 1].toFixed(2),
    });
    assert.ok(average > 0, 'Need sustained unobstructed motion');
    assert.ok(dup / n < 0.09, mode + ' reuses too many positions between simulation ticks');
    assert.ok(variation < 0.35, mode + ' stride varies excessively between frames');
  }
  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
