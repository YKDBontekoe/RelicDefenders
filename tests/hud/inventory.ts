import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { applyReward, dropId, capacity } from '../../packages/progression';
import { fixture, reward, drop } from '../progress.fixture';
import { checkGearDrag } from './gearDrag';
import { raidHud } from './fixture';
import { victoryFixture } from './resultFixture';

/** Mouse and keyboard open the card, a press closes it and touch never shows it. */
async function checkGearHover({ page, mobile, shot, press, button }: HudControls) {
  const tile = page.locator('.bagSlot[data-compare]').first();
  const card = page.locator('.compareCard');
  if (!mobile) {
    await tile.hover();
    await card.waitFor();
    assert.match(await card.innerText(), /Worn · [\s\S]+This item/);
    assert.equal(await tile.getAttribute('title'), null, 'A second tooltip would cover the card.');
    const box = (await card.boundingBox())!;
    const list = (await page.locator('.bagGrid').boundingBox())!;
    assert.ok(box.x >= list.x + list.width, 'The card must leave the other tiles visible.');
    assert.ok(box.y >= 0 && box.y + box.height <= 720, 'The card must fit the window.');
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.gameTip').count(), 0);
    await shot('inventory-hover');
    for (const other of (await page.locator('.bagSlot[data-compare]').all()).slice(0, 4)) {
      await other.hover();
      await page.waitForTimeout(260);
      const upgrade = (await card.locator('.compareVerdict > b').innerText()) === 'Upgrade';
      assert.equal(await other.locator('.upgradeMark').count(), +upgrade, 'The arrow must match the card.');
    }
    await page.mouse.move(640, 90);
    await card.waitFor({ state: 'detached' });
    await page.getByLabel('Storage', { exact: true }).focus();
    await page.keyboard.press('Tab');
    await card.waitFor();
    await page.keyboard.press('Shift+Tab');
    await card.waitFor({ state: 'detached' });
    await tile.hover();
    await card.waitFor();
  }
  await press(tile);
  await page.locator('.gearChanges').waitFor();
  await page.waitForTimeout(300);
  assert.equal(await card.count(), 0);
  await shot('inventory-changes');
  if (await button('Storage').isVisible()) await press(button('Storage'));
}

export async function checkInventory(controls: HudControls) {
  await checkGearDrag(controls);
  const { page, width, mobile, shot, press, button } = controls;
  const { p: owner, ctx, act } = fixture();
  act({ type: 'create', name: 'Pine', classId: 1 });
  const data = raidHud().prep;
  data.owner = owner;
  const grant = reward(owner);
  grant.loot = [1, 2, 3].map((n) => drop(owner, { seed: n * 133, id: dropId(grant.config.runId, n) }));
  applyReward(owner, grant, ctx);
  const items = owner.items.filter((i) => i.sourceDrop);
  assert.equal(items.length, 3);
  owner.items.push({ ...items[0], id: ctx.uuid(), sourceDrop: undefined, name: 'Trade delivery' });
  const inventory = () => page.evaluate((scene) => window.hudChecks.show('inventory', scene), data);
  await inventory();
  await checkGearHover(controls);
  assert.ok(
    await button('Settings').evaluate((node) => node.getBoundingClientRect().right <= innerWidth),
    'Inventory must leave room for Settings beside Defense cores and Train',
  );
  await press(button('Filter and sort'));
  await page.getByLabel('Sort gear').selectOption('2');
  await page.getByLabel('Storage', { exact: true }).selectOption('2');
  await page.reload();
  await page.waitForFunction(() => window.hudChecks);
  await inventory();
  assert.equal(await page.getByLabel('Storage', { exact: true }).inputValue(), '2');
  await press(button('Filter and sort'));
  assert.equal(await page.getByLabel('Sort gear').inputValue(), '2');
  await press(button('Reset'));
  await press(button('Recent'));
  assert.equal(await page.locator('.bagSlot').count(), 4);
  assert.match((await page.locator('.bagSlot').first().getAttribute('aria-label'))!, /Trade delivery/);
  const search = page.getByLabel('Search gear or stat');
  const source = page.getByLabel('Recently acquired');
  await search.fill('Trade delivery');
  await press(button('Filter and sort'));
  await page.getByLabel('Sort gear').selectOption('4');
  await source.selectOption('mission');
  assert.equal(await search.inputValue(), '');
  await page.reload();
  await page.waitForFunction(() => window.hudChecks);
  await inventory();
  assert.equal(await search.inputValue(), '');
  await press(button('Recent'));
  assert.equal(await source.inputValue(), 'mission');
  await source.selectOption('latest');
  assert.equal(await search.inputValue(), 'Trade delivery');
  assert.equal(await page.locator('.bagSlot').count(), 1);
  await press(button('Filter and sort'));
  assert.equal(await page.getByLabel('Sort gear').inputValue(), '4');
  await source.selectOption('mission');
  assert.equal(await page.locator('.bagSlot').count(), 3);
  assert.equal(await page.locator('.bagSlot').first().getAttribute('aria-pressed'), 'true');
  assert.ok(
    await page
      .locator('.bagSlot')
      .first()
      .evaluate((slot) => {
        const bounds = slot.getBoundingClientRect();
        const panel = slot.closest('.panel')!.getBoundingClientRect();
        return bounds.top >= panel.top && bounds.bottom <= panel.bottom + 1;
      }),
    'Show at least one complete row of recent equipment before scrolling.',
  );
  await shot('inventory-recent');
  await press(page.locator('.bagSlot').first());
  await press(button('Compare deck'));
  assert.equal(await page.locator('.deckDelta').count(), owner.deck.length);
  assert.ok(owner.deck.length > 1);
  await shot('inventory-comparison');
  if (await button('Storage').isVisible()) await press(button('Storage'));
  await press(button('Clear out gear'));
  assert.equal(await page.locator('.clearRow').count(), 3);
  await press(page.locator('.clearRow:enabled').first());
  if (await button('Storage').isVisible()) await press(button('Storage'));
  assert.match(await page.locator('.salvagePreview').innerText(), /→/);
  await shot('inventory-salvage');
  assert.ok(
    await button('Review salvage').evaluate(
      (node) =>
        node.getBoundingClientRect().bottom <= node.closest('.panel')!.getBoundingClientRect().bottom + 1,
    ),
  );
  const crowded = structuredClone(data);
  for (let n = 0; n < capacity(owner); n++)
    crowded.owner.items.push({ ...items[0], id: 'filler-' + n, location: 'bag' });
  await page.evaluate((scene) => window.hudChecks.showBriefing(scene, false), crowded);
  if (await button('Mission').isVisible()) await press(button('Mission'));
  await page.getByText(/Bag full/).waitFor({ state: 'attached' });
  await shot('inventory-capacity');
  await page.evaluate((scene) => window.hudChecks.show('play', scene), data);
  if (mobile) await press(button('Inspect'));
  const checkComparison = async (container: string, name: string, heroes: number) => {
    const pane = page.locator(container);
    const show = button('Compare deck');
    await show.scrollIntoViewIfNeeded();
    const before = await pane.evaluate((node) => node.scrollTop);
    await press(show);
    assert.equal(await pane.locator('.deckDelta').count(), heroes);
    assert.ok(
      await pane.evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const control = node.querySelector('.compareDrop')!.getBoundingClientRect();
        const hero = node.querySelector('.deckDelta > b')!.getBoundingClientRect();
        const stat = node.querySelector('.deckDelta .row')!.getBoundingClientRect();
        return (
          control.top >= Math.max(0, bounds.top) - 1 &&
          hero.top >= control.bottom &&
          stat.bottom <= Math.min(innerHeight, bounds.bottom) + 1
        );
      }),
      'Opening Compare deck should reveal the first hero and stat in ' + container,
    );
    await shot(name);
    await pane.evaluate((node) => {
      node.scrollTop += node.clientHeight / 2;
    });
    const hide = button('Hide comparison');
    assert.ok(
      await hide.evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }),
      'Hide comparison remains accessible after scrolling in ' + container,
    );
    await press(hide);
    assert.equal(await pane.locator('.deckDelta').count(), 0);
    assert.equal(await pane.evaluate((node) => node.scrollTop), before);
  };
  await checkComparison('.pickup .lootStats', 'pickup-comparison', owner.deck.length);
  const victory = victoryFixture();
  const keptItems = () => page.evaluate((scene) => window.hudChecks.show('inventory', scene), victory);
  await keptItems();
  await search.fill('No matches for this filter');
  assert.equal(await page.locator('.bagSlot').count(), 0);
  await page.evaluate((scene) => window.hudChecks.showResults(scene, 'member'), victory);
  await press(button('XP & Loot'));
  if (await button('Loot').isVisible()) await press(button('Loot'));
  await checkComparison('.rdItems', 'rewards-comparison', victory.owner.deck.length);
  await press(button('View inventory'));
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.locator('.bagSlot[aria-pressed=true]').count(), 1);
  await press(button('Back'));
  await keptItems();
  assert.equal(await search.inputValue(), 'No matches for this filter');
  await search.fill('');
  console.log('Verified inventory filters, storage, salvage and deck comparisons at', width);
}
