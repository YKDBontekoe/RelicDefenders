import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromeOptions, configureDebugGraphics } from '../browser.chrome';

const folder = process.env.VFX_RUN || 'art';
if (!/^[a-z0-9-]+$/.test(folder)) throw Error('Invalid capture directory');
const base = resolve('.artifacts/vfx', folder);
const port = Number(process.env.VFX_PORT || 5308);
const [width, height] = (process.env.ART_SIZE || '1280x720').split('x').map(Number);
const server = await createServer({
  configFile: false,
  root: resolve('tests/art'),
  publicDir: resolve('apps/client/public'),
  cacheDir: resolve('node_modules/.vite-art'),
  server: { hmr: false, host: '127.0.0.1', port, strictPort: true, fs: { allow: [resolve('.')] } },
});
await server.listen();
try {
  const browser = await chromium.launch(chromeOptions());
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await configureDebugGraphics(page, true);
    const errors: string[] = [];
    console.log('Chrome', browser.version(), width, height);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
      if (m.type() !== 'debug') console.log(m.text().slice(0, 360));
    });
    const url = new URL(`http://127.0.0.1:${port}/spells.html`);
    if (process.env.VFX_SINGLE) url.searchParams.set('single', '1');
    if (process.env.VFX_PROFILE) url.searchParams.set('profile', '1');
    const labels = !!process.env.VFX_LABELS;
    if (labels) url.searchParams.set('labels', '1');
    await page.goto(url.href);
    await page.waitForFunction(() => !!window.spells, undefined, {
      timeout: process.env.DEBUG_WEBGPU === 'swiftshader' ? 180000 : 60000,
    });
    for (const input of process.argv.slice(2)) {
      const [key, selection] = input.split('@');
      if (!/^[a-z0-9-]+$/.test(key)) throw Error('Invalid capture key');
      const size = key.match(/size(\d+)x(\d+)/);
      await page.setViewportSize(
        size ? { width: Number(size[1]), height: Number(size[2]) } : { width, height },
      );
      const length = await page.evaluate((key) => window.spells.start(key), key);
      const dir = resolve(base, key);
      await mkdir(dir, { recursive: true });
      const ticks =
        (selection ?? process.env.VFX_TICKS)?.split(',').map(Number) ??
        Array.from({ length }, (_, i) => i - 8);
      if (!ticks.every((t) => Number.isSafeInteger(t) && t >= -8 && t < length - 8))
        throw Error('Invalid capture tick');
      const metrics = [];
      for (const tick of [-8, -7, ...ticks]) {
        const save: boolean = !process.env.ART_METRICS_ONLY && metrics.length >= 2;
        const { image, ...stats } = await page.evaluate(
          ([t, capture]: [number, boolean]) => window.spells.render(t, capture),
          [tick, save] as [number, boolean],
        );
        if (errors.length) throw Error(errors.join('\n'));
        if (save)
          await writeFile(
            resolve(dir, String(8 + tick).padStart(3, '0') + '.png'),
            labels ? await page.screenshot({ timeout: 120000 }) : Buffer.from(image, 'base64'),
          );
        if (metrics.length === 2 || tick % 10 === 0) console.log(key, tick, JSON.stringify(stats));
        metrics.push({ tick, ...stats });
      }
      await writeFile(resolve(dir, 'metrics.json'), JSON.stringify(metrics.slice(2), null, 2));
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
