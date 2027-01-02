import assert from 'node:assert/strict';
import type { Locator } from 'playwright-core';
import type { HudControls } from './controls';
import type {} from './preview';
import { raidHud } from './fixture';

/** Lists and tooltips belong to the game, while fields keep their ordinary values and events. */
export async function checkPickers({ page, mobile, shot, press, button }: HudControls) {
  const data = raidHud().prep;
  const list = page.getByRole('listbox');
  const row = (name: string) => list.getByRole('option', { name, exact: true });
  const onScreen = async (node: Locator) => {
    const box = (await node.boundingBox())!;
    const { width, height } = page.viewportSize()!;
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
  };
  await page.evaluate((scene) => window.hudChecks.show('settings', scene), data);
  await press(button('Camera & controls'));
  const shoulder = page.getByLabel('Shoulder', { exact: true });
  await shoulder.scrollIntoViewIfNeeded();
  await press(shoulder);
  await onScreen(list);
  assert.equal(await list.getAttribute('aria-label'), 'Shoulder');
  await shot('picker-settings');
  await press(row('Left'));
  await list.waitFor({ state: 'detached' });
  assert.equal(await shoulder.inputValue(), '-1');
  // A press outside closes the list and reaches nothing else.
  await press(shoulder);
  await (mobile ? page.touchscreen.tap(4, 4) : page.mouse.click(4, 4));
  await list.waitFor({ state: 'detached' });
  assert.equal(await shoulder.inputValue(), '-1');

  if (!mobile) {
    await page.evaluate(() => {
      const keys: string[] = [];
      Object.assign(window, { leakedKeys: keys });
      window.addEventListener('keydown', (e) => keys.push(e.key));
    });
    await shoulder.focus();
    for (const key of ['Enter', 'End', 'Enter']) await page.keyboard.press(key);
    assert.equal(await shoulder.inputValue(), '1');
    assert.ok(await shoulder.evaluate((node) => node === document.activeElement));
    for (const key of ['Space', 'c', 'Escape']) await page.keyboard.press(key);
    assert.equal(await shoulder.inputValue(), '1');
    for (const key of ['Space', 'c', 'Enter']) await page.keyboard.press(key);
    assert.equal(await shoulder.inputValue(), '0');
    assert.equal(await list.count(), 0);
    assert.deepEqual(await page.evaluate(() => Reflect.get(window, 'leakedKeys')), []);
    const pad = async (...buttons: number[]) => {
      for (const i of buttons) await page.evaluate((button) => window.hudChecks.pad(button), i);
    };
    await pad(0);
    assert.equal(await list.count(), 1);
    await pad(13, 0);
    assert.equal(await shoulder.inputValue(), '1', 'Down then confirm picks the next choice');
    await pad(0, 12, 1);
    assert.equal(await list.count(), 0);
    assert.equal(await shoulder.inputValue(), '1', 'Going back keeps the old choice');
    await pad(14);
    assert.equal(await shoulder.inputValue(), '0');
  }

  await page.evaluate((scene) => window.hudChecks.show('inventory', scene), data);
  await press(button('Filter and sort'));
  await press(page.getByLabel('Filter by rarity'));
  await onScreen(list);
  await shot('picker-rarity');
  // The screen behind can change while a list is open.
  await page.evaluate((scene) => window.hudChecks.show('settings', scene), data);
  await list.waitFor({ state: 'detached' });
  if (!mobile) await checkTips(page, data);
  console.log('Verified game lists', mobile ? 'with touch' : 'and tooltips with mouse and keyboard');
}

async function checkTips(page: HudControls['page'], data: ReturnType<typeof raidHud>['prep']) {
  const tip = page.locator('.gameTip');
  await page.evaluate((scene) => window.hudChecks.show('inventory', scene), data);
  const filter = page.getByRole('button', { name: 'Filter and sort' });
  await filter.hover();
  await tip.waitFor();
  assert.equal(await tip.innerText(), 'Filter and sort');
  assert.equal(await filter.getAttribute('title'), '', 'The browser must not add a second tooltip');
  await page.screenshot({ path: '.artifacts/hud/tip.png', animations: 'disabled' });
  await page.mouse.move(640, 700);
  await tip.waitFor({ state: 'detached' });
  assert.equal(await filter.getAttribute('title'), 'Filter and sort');

  // Disabled buttons explain themselves, and a title can change or clear under a resting pointer.
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.title = 'Outer';
    host.style.cssText = 'position:fixed;left:0;top:300px;z-index:99;pointer-events:auto';
    host.innerHTML = '<button id="tipCheck" disabled title="Not enough mana">Build</button>';
    document.body.append(host);
  });
  const probe = page.locator('#tipCheck');
  const box = (await probe.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tip.waitFor();
  assert.equal(await tip.innerText(), 'Not enough mana');
  await probe.evaluate((node) => ((node as HTMLElement).title = 'Already built'));
  await page.waitForFunction(() => document.querySelector('.gameTip')?.textContent === 'Already built');
  await probe.evaluate((node) => ((node as HTMLElement).title = ''));
  await tip.waitFor({ state: 'detached' });
  await page.mouse.move(640, 700);
  assert.equal(await probe.getAttribute('title'), '');
  // Leaving the screen takes its tooltip along.
  await filter.hover();
  await tip.waitFor();
  await page.evaluate((scene) => window.hudChecks.show('settings', scene), data);
  await tip.waitFor({ state: 'detached' });
  await page.locator('#tipCheck').evaluate((node) => node.parentElement!.remove());
}
