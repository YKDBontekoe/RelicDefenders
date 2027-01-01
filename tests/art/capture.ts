import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromeOptions, configureDebugGraphics } from '../browser.chrome';
const base = '.artifacts/art';
await mkdir(base, { recursive: true });
const server = await createServer({
  configFile: false,
  root: resolve('tests/art'),
  publicDir: resolve('apps/client/public'),
  cacheDir: resolve('node_modules/.vite-art'),
  server: { hmr: false, host: '127.0.0.1', port: 5308, strictPort: true, fs: { allow: [resolve('.')] } },
});
await server.listen();
const browser = await chromium.launch(chromeOptions());
try {
  const [w, h] = String(process.env.ART_SIZE || '1280x720')
    .split('x')
    .map(Number);
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await configureDebugGraphics(p, true);
  const errors: string[] = [];
  let metrics: Record<string, unknown> = {};
  p.on('console', (m) => {
    if (m.type() !== 'debug') {
      console.log(m.type() + ':', m.text().slice(0, 2000));
      if (m.text().startsWith('METRICS ')) metrics = JSON.parse(m.text().slice(8));
      if (m.type() === 'error') errors.push(m.text());
    }
  });
  p.on('pageerror', (err) => {
    errors.push(err.message);
    console.error(err.stack || err.message);
  });
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : ['preview']) {
    console.log('SCENE', name);
    metrics = {};
    if (name.includes('fallback'))
      await p.route('**/models/catalog.json', (route) => route.fulfill({ json: { version: 0 } }), {
        times: 1,
      });
    const viewport = name.match(/size(\d+)x(\d+)/);
    if (viewport) await p.setViewportSize({ width: Number(viewport[1]), height: Number(viewport[2]) });
    const ready = p
      .waitForEvent('console', {
        predicate: (m) => m.text().startsWith('READY'),
        timeout: process.env.DEBUG_WEBGPU === 'swiftshader' ? 180000 : 40000,
      })
      .catch(() => undefined);
    await p.goto('http://127.0.0.1:5308/?scene=' + encodeURIComponent(name));
    const result = await ready;
    if (process.env.ART_METRICS_ONLY !== '1') {
      const plate =
        process.env.DEBUG_WEBGPU === 'swiftshader'
          ? await p.evaluate(() => (window as { plate?: string }).plate)
          : undefined;
      if (plate) await writeFile(base + '/' + name + '.png', Buffer.from(plate, 'base64'));
      else if (process.env.ART_JPEG === '1')
        await p.screenshot({ path: base + '/' + name + '.jpg', type: 'jpeg', quality: 92 });
      else await p.screenshot({ path: base + '/' + name + '.png' });
    }
    if (!result) throw new Error('No rendered output in ' + name);
    if (name.includes('measure'))
      await writeFile(
        base + '/' + name + '.json',
        JSON.stringify({ name, ...JSON.parse(result.text().slice(6)), ...metrics }, null, 2) + '\n',
      );
  }
  if (errors.length) throw new Error(errors.length + ' page errors');
} finally {
  await browser.close();
  await server.close();
}
