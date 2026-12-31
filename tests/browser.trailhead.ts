import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { button, shot } from './browser.driver';

export async function trailhead(p: Page, pictures = false) {
  assert.equal(await button(p, 'Open World').count(), 0);
  await button(p, 'Headquarters').click();
  await button(p, 'Residents & rooms').click();
  if (pictures && (p.viewportSize()?.width ?? 0) >= 1100) {
    await p.locator('.roomsList .listrow').filter({ hasText: 'Portal Chamber' }).click();
    await p.locator('.roomTitle .lucide-door-open').waitFor();
    const residents = p.locator('.paneSwitch').getByText('Residents', { exact: true });
    if (await residents.isVisible()) await residents.click();
  }
  await p.locator('.roomsList .listrow').filter({ hasText: 'Rowan' }).click();
  await p.locator('.roomTitle .lucide-compass').waitFor();
  if (pictures && process.env.GUIDE_ONLY !== '1' && process.env.ROWAN_ONLY !== '1')
    await shot(p, 'trailhead-directory', 1000);
  await button(p, 'Visit Rowan').click();
  await button(p, 'Talk to Rowan').waitFor();
  console.log('Arrived at the Outskirts');
  if (pictures && process.env.ROWAN_ONLY !== '1') await shot(p, 'trailhead-sign', 1900);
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
