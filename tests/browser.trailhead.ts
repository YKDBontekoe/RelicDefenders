import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { button, shot } from './browser.driver';

async function visitChamber(p: Page) {
  const pins = p.locator('.residentPins');
  const rowan = pins.getByRole('button', { name: 'Visit Rowan' });
  const vaelor = pins.getByRole('button', { name: 'Visit Vaelor' });
  await p.keyboard.press('Tab');
  await vaelor.waitFor();
  await rowan.waitFor();
  await shot(p, 'portal-chamber-map', 700);
  const [left, right] = await Promise.all([rowan.boundingBox(), vaelor.boundingBox()]);
  assert.ok(left && right && left.x + left.width <= right.x, 'Both guides need separate map targets');
  await vaelor.click();
  await button(p, 'Talk to Vaelor').waitFor();
  await p.keyboard.press('f');
  const talk = p.getByRole('dialog', { name: 'Vaelor' });
  await talk.getByRole('button', { name: 'Choose a destination' }).waitFor();
  await talk.getByRole('button', { name: 'Farewell' }).click();
  await talk.waitFor({ state: 'hidden' });
  await button(p, 'Residents & rooms').waitFor();
  await p.keyboard.press('Tab');
  await rowan.click();
  await button(p, 'Talk to Rowan').waitFor();
}

export async function trailhead(p: Page, pictures = false) {
  assert.equal(await button(p, 'Open World').count(), 0);
  await button(p, 'Headquarters').click();
  await button(p, 'Residents & rooms').click();
  const wide = (p.viewportSize()?.width ?? 0) >= 1100;
  if (pictures && wide) {
    const guides = p.locator('.roomsList .listrow').filter({ hasText: 'Portal Chamber' });
    await guides.first().waitFor();
    assert.deepEqual(await guides.locator('h3').allTextContents(), ['Vaelor', 'Rowan']);
    await guides.filter({ hasText: 'Vaelor' }).click();
    await p.locator('.roomTitle .lucide-door-open').waitFor();
    const residents = p.locator('.paneSwitch').getByText('Residents', { exact: true });
    if (await residents.isVisible()) await residents.click();
  }
  await p.locator('.roomsList .listrow').filter({ hasText: 'Rowan' }).click();
  await p.locator('.roomTitle .lucide-compass').waitFor();
  const portrait = await p.locator('.roomTitle .art').evaluate((el) => getComputedStyle(el).backgroundImage);
  assert.match(portrait, /\/art\/rowan\.webp/);
  if (pictures && process.env.ROWAN_ONLY !== '1') await shot(p, 'trailhead-directory', 1000);
  await button(p, 'Visit Rowan').click();
  await button(p, 'Talk to Rowan').waitFor();
  console.log('Arrived at Rowan in the Portal Chamber');
  if (pictures && process.env.ROWAN_ONLY !== '1') await shot(p, 'trailhead-sign', 1900);
  if (pictures && wide && process.env.GUIDE_ONLY === '1') await visitChamber(p);
  await p.keyboard.press('f');
  const talk = p.getByRole('dialog', { name: 'Rowan' });
  await talk.waitFor();
  await talk.locator('.speakerTitle h1').filter({ hasText: 'Rowan' }).waitFor();
  assert.equal(await talk.locator('.answers button').count(), 4);
  if (pictures) await shot(p, 'trailhead-rowan', 2900);
  assert.equal(
    await talk.evaluate(() => document.pointerLockElement === null),
    true,
    'The resident must release the cursor',
  );
  await button(p, 'Enter Open World').click();
  console.log('Chose Enter Open World');
  await p.locator('.fieldScene').waitFor();
}
