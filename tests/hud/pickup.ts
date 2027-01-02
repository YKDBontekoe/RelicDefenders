import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type { HudControls } from './controls';
import type {} from './preview';
import { raidHud } from './fixture';

declare global {
  interface Window {
    claims?: { type: string; id: string }[];
  }
}

/** Keep the claim a tap would send to the room. The HUD fixture has no server. */
export async function recordClaims(page: Page) {
  await page.addInitScript(() => (window.claims = []));
  await page.route('**/play/lootAim.ts*', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const body = source.replace(/\bsend\(\{/g, 'window.claims.push({');
    assert.notEqual(body, source, 'The claim call moved');
    await route.fulfill({ response, body });
  });
}

/** Choose loot with real pointer input: aim, wheel and the list on desktop, a tap on the item on touch. */
export async function checkPickup({ page, mobile, shot }: HudControls) {
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const { prep } = raidHud();
  const ids = prep.info.pickupIds!;
  const title = page.locator('.pickup h3');
  await page.evaluate((scene) => window.hudChecks.show('play', scene), prep);
  const spots = await page.evaluate(() => window.hudChecks.layOutLoot());
  const aim = () => page.evaluate(() => window.hudChecks.aimLoot());
  await aim();
  const first = await title.innerText();
  const claims = () => page.evaluate(() => window.claims!.splice(0).map((c) => c.id));
  if (mobile) {
    for (const i of [2, 0]) {
      await page.touchscreen.tap(spots[i].x + 12, spots[i].y - 9);
      assert.deepEqual(await claims(), [ids[i]]);
    }
    await page.touchscreen.tap(spots[0].x, spots[0].y - 90);
    assert.deepEqual(await claims(), [], 'A tap on empty ground collects nothing');
    await page.locator('[data-touch="inspect"]:visible').tap();
  } else {
    await page.mouse.move(spots[0].x, spots[0].y);
    await page.mouse.wheel(0, 100);
    await page.waitForFunction((name) => document.querySelector('.pickup h3')!.textContent !== name, first);
    const scrolled = await title.innerText();
    await aim();
    await page.evaluate(() => window.hudChecks.turn(0.05));
    await aim();
    assert.equal(await title.innerText(), scrolled, 'Small motion keeps the scrolled choice');
    await page.evaluate(() => window.hudChecks.turn(0.2));
    await aim();
    assert.equal(await title.innerText(), first, 'Turning returns to the crosshair');
  }
  const rows = page.locator('.reachList button');
  await rows.first().waitFor();
  assert.equal(await rows.count(), ids.length);
  for (let i = 0; i < ids.length; i++) {
    await (mobile ? rows.nth(i).tap() : rows.nth(i).click());
    assert.equal(await rows.nth(i).getAttribute('aria-pressed'), 'true');
    assert.equal(await title.innerText(), await rows.nth(i).locator('span').innerText());
  }
  await shot('pickup');
  // Raw touches come last. Chromium stops turning later taps into clicks after them.
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const point = (x: number) => [{ x, y: spots[0].y }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(spots[0].x) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(spots[0].x + 60) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(spots[0].x) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.deepEqual(await claims(), [], 'Looking around collects nothing');
  }
  console.log('Verified loot choice by', mobile ? 'tap and list' : 'crosshair, wheel and list');
}
