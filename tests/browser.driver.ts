import { chromium, type Page } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
const base = process.env.GAME_URL || 'http://localhost:4210';
const out = process.env.OUTPUT || '.artifacts/browser';
await mkdir(out, { recursive: true });
const [width, height] = (process.env.SIZE || '1280x720').split('x').map(Number);
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ...(process.env.DEBUG_WEBGPU ? ['--enable-unsafe-webgpu'] : []),
  ],
});
const faults: string[] = [];
async function createPage(label: string) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(11000);
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(label, m.type(), m.text().slice(0, 320));
  });
  p.on('pageerror', (err) => {
    faults.push(err.message);
    console.error(label, err.stack || err.message);
  });
  p.on('response', (r) => {
    if (r.status() >= 400) console.error(new URL(r.url()).pathname, r.status());
  });
  return p;
}
async function shot(p: Page, name: string, wait = 320) {
  await p.waitForTimeout(wait);
  await p.screenshot({ path: out + '/' + name + '.png' });
  console.log(
    'Captured',
    name,
    await p
      .locator('.notices')
      .innerText({ timeout: 1000 })
      .catch(() => ''),
  );
}
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' }).first();
async function start(p: Page, url: string, name: string) {
  const t = Date.now();
  await p.goto(url);
  await button(p, /Play as guest|Join as guest/).waitFor();
  if (name === 'Lumen') await shot(p, 'title');
  await button(p, /Play as guest|Join as guest/).click();
  await p.getByPlaceholder('Engineer').or(p.locator('.heroform input[maxlength]')).first().waitFor();
  console.log('Creation visible in', Date.now() - t, 'ms');
  await p.locator('.heroform input[maxlength]').fill(name);
  if (name === 'Lumen') {
    await shot(p, 'create', 850);
    await button(p, 'Portrait').click();
    await shot(p, 'portrait', 450);
    await button(p, 'Full body').click();
  }
  await button(p, 'Enter camp').click();
  if (!url.includes('party=')) {
    await p.locator('.campnav').waitFor();
    await shot(p, 'camp', 560);
  }
}
export { base, out, width, height, browser, faults, createPage, shot, button, start };
