import assert from 'node:assert/strict';
import type { Locator } from 'playwright-core';
import type { Action } from '../../packages/progression';
import { fixture } from '../progress.fixture';
import type { HudControls } from './controls';
import { raidHud } from './fixture';
import type {} from './preview';

async function center(node: Locator) {
  const box = await node.boundingBox();
  assert.ok(box);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function checkGearDrag({ page, mobile, shot, button, press }: HudControls) {
  const { p, h, ctx, act } = fixture();
  act({ type: 'create', name: 'Pine', classId: 1 });
  const scene = raidHud().prep;
  scene.owner = p;
  const ring = {
    ...p.items[0],
    id: ctx.uuid(),
    slot: 8,
    weapon: -1,
    starter: false,
    name: 'Test ring',
    location: 'bag' as const,
  };
  p.items.push(ring);
  const actions: Action[] = [];
  await page.route('**/api/act', async (route) => {
    const { action } = route.request().postDataJSON();
    actions.push(action);
    act(action);
    await route.fulfill({ json: p });
  });
  const show = () => page.evaluate((data) => window.hudChecks.show('inventory', data), scene);
  await show();
  const source = page.locator('.bagSlot').first();
  const slots = page.locator('.rackSlot');
  const session = await page.context().newCDPSession(page);
  async function drag(index: number, capture = '', cancel = false, remove = false) {
    const from = await center(remove ? slots.nth(index) : source);
    const to = await center(remove ? page.locator('.bagGrid') : slots.nth(index));
    if (mobile) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      await page.locator('.gearDrag').waitFor({ timeout: 3000 });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 4 });
    }
    if (capture) {
      await shot(capture);
      assert.equal(await page.locator('.rackSlot[data-drop]').count(), 2);
      assert.equal(await slots.nth(index).getAttribute('data-drop'), 'target');
    }
    if (mobile) {
      await session.send('Input.dispatchTouchEvent', {
        type: cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: [],
      });
    } else {
      if (cancel) await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await page.mouse.up();
    }
    await page.locator('.gearDrag').waitFor({ state: 'detached' });
  }
  const initial = page.viewportSize()!;
  await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 2560, height: 1080 });
  await drag(8, 'inventory-drag-wide', true);
  await page.setViewportSize(initial);
  const oldControls = page.getByRole('button', { name: /^(Equip|Unequip)$/ });
  assert.equal(await oldControls.count(), 0);
  await drag(0);
  assert.equal(await source.getAttribute('aria-pressed'), 'false');
  await drag(9, 'inventory-drag');
  await slots.nth(9).locator('.itemart').waitFor({ timeout: 3000 });
  assert.deepEqual(actions, [{ type: 'equip', item: ring.id, hero: h.id, slot: 9 }]);
  assert.ok(await source.isVisible());
  await drag(9);
  assert.equal(actions.length, 1);
  assert.equal(await oldControls.count(), 0);
  await drag(9, '', false, true);
  await slots.nth(9).locator('.itemart').waitFor({ state: 'detached' });
  assert.deepEqual(actions[1], { type: 'equip', item: null, hero: h.id, slot: 9 });
  const other = p.heroes[1];
  act({ type: 'equip', hero: other.id, slot: 8, item: ring.id });
  Object.assign(ring, { tier: 5, bound: false });
  await show();
  await press(button('Recent'));
  await drag(8);
  const prompt = page.getByRole('dialog');
  assert.match(await prompt.innerText(), /Remove this item from Pine.*permanently bind/);
  await press(prompt.locator('button').filter({ hasText: 'Cancel' }));
  assert.equal(actions.length, 2);
  await press(source);
  await press(slots.nth(8));
  await press(prompt.getByRole('button', { name: 'Confirm' }));
  await slots.nth(8).locator('.itemart').waitFor();
  assert.equal(actions.length, 3);
  await slots.nth(8).press('Enter');
  await slots.nth(8).press('Enter');
  await slots.nth(8).locator('.itemart').waitFor({ state: 'detached' });
  assert.deepEqual(actions[3], { type: 'equip', item: null, hero: h.id, slot: 8 });
  await page.unroute('**/api/act');
  await session.detach();
  await page.reload();
  await page.waitForFunction(() => window.hudChecks);
}
