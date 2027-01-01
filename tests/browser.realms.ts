import assert from 'node:assert/strict';
import type { CDPSession, Page } from 'playwright-core';

async function firstDiscovery(page: Page) {
  const notice = page.locator('.realmName');
  await notice.filter({ hasText: 'A new perspective...' }).waitFor({ state: 'attached' });
  // The notice mounts before the swipe settles. Chromium can consume the
  // next tap as part of that gesture. Wait until the discovery is readable.
  await page.waitForFunction(() => {
    const name = document.querySelector('.realmName');
    return name && getComputedStyle(name).opacity === '1';
  });
  assert.ok((await notice.innerText()).includes('The Ember Citadel'));
  assert.equal(await notice.locator('.realmDots i').count(), 6);
  assert.equal(await notice.locator('.realmDots i.current').count(), 1);
}

/** Drive the real camp after entering with a fresh guest. A drag
 * beginning on Play must neither switch menus nor reveal scenery. */
export async function desktopRealms(page: Page) {
  const play = page.locator('.journey.primary');
  const button = await play.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(button && viewport);
  const { width, height } = viewport;
  const drag = async (x: number, y: number, to: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(to, y, { steps: 4 });
    await page.mouse.up();
  };
  await drag(button.x + button.width / 2, button.y + button.height / 2, width * 0.59);
  assert.equal(await page.locator('.realmName').count(), 0);
  assert.ok(await play.isVisible());
  await drag(width * 0.64, height * 0.21, width * 0.35);
  await firstDiscovery(page);
  await page.mouse.wheel(-114, 3);
  await page.locator('.realmName').filter({ hasText: 'The Kingdom' }).waitFor({ state: 'attached' });
}

/** Mobile emulation runs in portrait with real safe areas. Measure the
 * open scenery cell so no part of the swipe lands on the sign-in form. */
export async function touchRealms(page: Page, cdp: CDPSession) {
  const cell = await page.locator('.login .sceneWindow').boundingBox();
  assert.ok(cell);
  const finger = (u: number) => [{ id: 1, x: cell.x + cell.width * u, y: cell.y + cell.height * 0.42 }];
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', u: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : finger(u) });
  await send('touchStart', 0.78);
  await send('touchMove', 0.55);
  await send('touchMove', 0.23);
  await send('touchEnd', 0.23);
  await firstDiscovery(page);
}

/** The enlarged hero hit areas used to swallow prop taps in compact
 * camp views. The open band and the selector must both be reachable. */
export async function compactCamp(page: Page) {
  const hero = page.locator('[data-pin=camp]').first();
  await hero.waitFor({ state: 'visible' });
  const hit = await hero.evaluate((pin) => {
    const area = document.querySelector('.campStage .sceneWindow')!.getBoundingClientRect();
    const button = pin.getBoundingClientRect();
    const x = button.x + button.width * 0.5;
    return {
      sky: !!document.elementFromPoint(x, area.y + area.height * 0.19)?.closest('button'),
      hero: document.elementFromPoint(x, area.y + area.height * 0.5) === pin,
    };
  });
  assert.deepEqual(hit, { sky: false, hero: true });
}
