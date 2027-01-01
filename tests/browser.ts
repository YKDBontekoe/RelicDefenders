import { type Page } from 'playwright-core';
import assert from 'node:assert/strict';
import { base, out, width, height, browser, faults, createPage, shot, button, start } from './browser.driver';
async function unsupported() {
  const p = await createPage('fallback');
  await p.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }));
  await p.goto(base);
  await p.getByText('WebGPU required').waitFor();
  assert.equal(await button(p, 'Play as guest').count(), 0);
  await shot(p, 'unavailable');
  await p.close();
}
let p: Page | undefined;
try {
  if (!process.env.QUICK) await unsupported();
  p = await createPage('host');
  await start(p, base, 'Lumen');
  await button(p, 'Play').click();
  await button(p, 'World map').click();
  await button(p, 'Start mission').waitFor();
  await shot(p, 'world', 550);
  await button(p, 'Start mission').click();
  await p.locator('.waveTitle').waitFor();
  await shot(p, 'prep', 1200);
  await p.keyboard.press('Tab');
  await button(p, /Remote build/).click();
  await p.mouse.move(width * 0.58, height * 0.55, { steps: 10 });
  await shot(p, 'build');
  await p.locator('.buildInfo').getByText('Valid placement').waitFor();
  await p.mouse.click(width * 0.58, height * 0.55);
  await p.locator('.buildInfo h3').filter({ hasText: '1/5' }).waitFor();
  await shot(p, 'placed', 550);
  await p.keyboard.press('u');
  await p.locator('.buildInfo h3').filter({ hasText: '2/5' }).waitFor();
  await p.keyboard.press('b');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  await p.locator('.waveTitle').getByText(/left/).waitFor();
  await shot(p, 'combat', 1800);
  await p.keyboard.press('Escape');
  await button(p, 'Resume').waitFor();
  await shot(p, 'menu');
  await button(p, 'Return to camp').click();
  await button(p, 'Leave party').click();
  await p.locator('.campnav').waitFor();
  assert.deepEqual(faults, []);
} catch (e) {
  if (p && !p.isClosed()) {
    console.log((await p.locator('body').innerText()).slice(0, 1500));
    await p.screenshot({ path: out + '/error.png' });
  }
  throw e;
} finally {
  await browser.close();
}
