import { trailhead } from './browser.trailhead';
import assert from 'node:assert/strict';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { chromium, type Page, type Browser } from 'playwright-core';
import { chromeOptions } from './browser.chrome';

async function explore(p: Page, name: string) {
  if (process.env.DEBUG_WEBGPU) p.setDefaultTimeout(180000);
  await start(p, base, name);
  await trailhead(p, name === 'Bracken');
}
const a = await createPage('founder');
let other: Browser | undefined;
let traveler: Page | undefined;
try {
  await explore(a, 'Bracken');
  await shot(a, 'frontier-meadow', 3800);
  assert.deepEqual(faults, []);
  if (process.env.GUIDE_ONLY === '1') {
    console.log('Reached Greenvale through Rowan in Headquarters.');
    await a.close();
  } else {
    await a.keyboard.down('w');
    try {
      await a.waitForFunction(
        () => Number(document.querySelector<HTMLElement>('.fieldScene')?.dataset.z) > 3,
      );
    } finally {
      await a.keyboard.up('w');
    }
    await a.keyboard.press('Tab');
    await a.getByRole('region', { name: 'Local map' }).waitFor();
    await a.locator('.fieldChart .lucide-archive').first().waitFor();
    await a.locator('.fieldChart .lucide-landmark').first().waitFor();
    await a.locator('.fieldChart .lucide-tent').first().waitFor();
    const chart = await a.locator('.fieldChart').evaluate((root) => {
      const arrow = root.querySelector('.fieldArrow')!.getBoundingClientRect();
      const names = Array.from(root.querySelectorAll('small'), (el) => el.getBoundingClientRect()).filter(
        (b) => b.height > 0,
      );
      return {
        count: names.length,
        clear: names.every(
          (b) =>
            b.bottom <= arrow.top || b.top >= arrow.bottom || b.right <= arrow.left || b.left >= arrow.right,
        ),
      };
    });
    const size = a.viewportSize()!;
    if (size.width > 800 && size.height > 550) assert.ok(chart.count >= 2);
    assert.ok(chart.clear, 'Local names conceal the player arrow');
    await shot(a, 'frontier-atlas');
    await button(a, 'Guide to Buried coffer').click();
    await a.getByRole('region', { name: 'Local map' }).waitFor({ state: 'hidden' });
    await a.keyboard.press('Tab');
    await button(a, 'Dismiss guide to Buried coffer').click();
    await a.locator('.fieldScene').waitFor();
    // Give each software player a separate GPU queue, as in the main party scenario.
    if (process.env.DEBUG_WEBGPU === 'swiftshader') other = await chromium.launch(chromeOptions());
    const b = await createPage('traveler', other);
    traveler = b;
    await explore(b, 'Windrush');
    await b.locator('.fieldScene[data-nearby="1"]').first().waitFor();
    await a.locator('.fieldScene[data-nearby="1"]').first().waitFor();
    await shot(b, 'frontier-travelers', 900);
    await b.keyboard.press('b');
    await b.locator('.fieldPlacement[data-placement="valid"]').waitFor();
    await b.keyboard.press('Enter');
    await button(b, /Prepare siege/).waitFor();
    await a.keyboard.press('b');
    await a
      .locator('.fieldPlacement[data-placement="invalid"]')
      .filter({ hasText: 'already reserved' })
      .waitFor();
    await a.keyboard.press('Escape');
    await a.keyboard.press('t');
    await a.getByLabel('Castle records').selectOption({ label: 'Travel' });
    await button(a, 'Find open land').click();
    await a.locator('.fieldScene').waitFor();
    await shot(a, 'frontier-open-land', 1200);
    await a.keyboard.press('t');
    await a.getByLabel('Castle records').selectOption({ label: 'Travel' });
    await button(a, 'Dismiss land guide').click();
    await a.locator('.fieldScene').waitFor();
    console.log('The second party saw the claim, requested a private land survey and dismissed the guide.');
    await b.keyboard.press('p');
    await b.locator('.playerCard').first().waitFor();
    assert.equal(await b.locator('.playerCard').count(), 1);
    await b.keyboard.press('Escape');
    await b.keyboard.press('Escape');
    await button(b, 'Return to camp').click();
    await b.locator('.campnav').waitFor();
    await a.locator('.fieldScene[data-nearby="1"]').first().waitFor({ state: 'detached' });
    await b.close();
    await a.keyboard.press('Escape');
    await button(a, 'Return to camp').click();
    await a.locator('.campnav').waitFor();
    await trailhead(a);
    assert.ok(Number(await a.locator('.fieldScene').getAttribute('data-z')) > 3);
    assert.deepEqual(faults, []);
    console.log('Two parties explored the same meadow and retained position on return.');
  }
} catch (error) {
  if (traveler && !traveler.isClosed())
    await traveler.screenshot({ path: out + '/frontier-visitor-error.png' }).catch(() => {});
  await a.screenshot({ path: out + '/frontier-error.png' }).catch(() => {});
  throw error;
} finally {
  await other?.close();
  await browser.close();
}
