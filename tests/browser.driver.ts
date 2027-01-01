import { chromeOptions, configureDebugGraphics, firstPatch } from './browser.chrome';
import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
const base = process.env.GAME_URL || 'http://localhost:4210';
const out = process.env.OUTPUT || '.artifacts/browser';
await mkdir(out, { recursive: true });
const [width, height] = (process.env.SIZE || '1280x720').split('x').map(Number);
const browser = await chromium.launch(chromeOptions());
const faults: string[] = [];
async function createPage(label: string, instance = browser) {
  const p = await instance.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(11000);
  await configureDebugGraphics(p);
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
async function start(p: Page, url: string, name: string, heroClass?: string) {
  const t = Date.now();
  await p.goto(url);
  await button(p, /Play as guest|Join as guest/).waitFor();
  if (name === 'Lumen') await shot(p, 'title');
  await button(p, /Play as guest|Join as guest/).click();
  const heroName = p.locator('.heroform input[maxlength]');
  await heroName.waitFor({ state: 'attached' });
  if (heroClass) {
    const choice = p
      .getByRole('group', { name: 'Hero class' })
      .getByRole('button', { name: heroClass, exact: true });
    await choice.click();
    assert.equal(await choice.getAttribute('aria-pressed'), 'true');
  }
  if (!(await heroName.isVisible())) await button(p, 'Customize').click();
  await heroName.waitFor();
  console.log('Creation visible in', Date.now() - t, 'ms');
  await heroName.fill(name);
  if (name === 'Lumen') {
    await shot(p, 'create', 850);
    await button(p, 'Portrait').click();
    await shot(p, 'portrait', 450);
    await button(p, 'Full body').click();
  }
  const invited = new URL(url).searchParams.has('party');
  await button(p, invited ? 'Join party' : 'Enter camp').click();
  if (!invited) {
    await p.locator('.campnav').waitFor();
    await firstPatch(p);
    await shot(p, 'camp', 560);
  }
}
export { base, out, width, height, browser, faults, createPage, shot, button, start };
