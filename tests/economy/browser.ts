import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright-core';
import type { GameStore } from '../../packages/db';
import {
  previewLoot,
  type Profile,
  regions,
  wouldSalvage,
  possibleUpgrade,
} from '../../packages/progression';
import { drop, reward } from '../progress.fixture';

interface Check {
  a: { page: Page; id: string };
  home: string;
  base: string;
  logs: string[];
  store: GameStore;
  screenshot: (page: Page, name: string) => Promise<void>;
}

// Secure real, rolled duplicates, including a full stack that does not beat
// either worn weapon. Keep the profile under the same ledger as live grants.
function incoming(p: Profile) {
  const grant = reward(p, {
    key: randomUUID(),
    config: { ...reward(p).config, runId: randomUUID(), difficulty: 0 },
    loot: [],
    result: 'checkpoint',
    gold: 10000,
    xp: 0,
    bosses: [],
  });
  for (let seed = 1; grant.loot.length < 100; seed++) {
    const loot = drop(p, {
      id: randomUUID(),
      seed,
      source: 'enemy',
      secondarySeed: seed * 13,
      wave: 1,
      bonus: 0,
      roll: { sense: 'keen', strength: 1, pity: 0, target: 0, level: 1 },
    });
    const g = previewLoot(p, loot, 0);
    if (!possibleUpgrade(p, g) && g.tier === 0) grant.loot.push(loot);
  }
  return grant;
}

function controls(c: Check) {
  const {
    a: { page: p, id },
    store,
    home,
  } = c;
  const open = async (page: string) => {
    await p.goto(home + '?view=' + page + '#' + page);
    await p.locator('header').first().waitFor();
  };
  const button = (name: string | RegExp) =>
    p.getByRole('button', { name, exact: typeof name === 'string' }).first();
  const click = (name: string | RegExp) => button(name).click();
  const save = async (press: () => Promise<unknown>) => {
    const [res] = await Promise.all([p.waitForResponse('**/api/act'), press()]);
    assert.ok(res.ok());
    await p.locator('.saving').waitFor({ state: 'hidden' });
    return store.profile(id, 'eternal');
  };
  const accept = () => save(() => p.locator('.modal .btn.gold,.modal .btn.red').last().click());
  const shot = async (name: string, width = 1280, height = 720) => {
    await p.setViewportSize({ width, height });
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await c.screenshot(p, 'economy-' + name + '-' + width);
  };
  return { p, open, button, click, save, accept, shot };
}

async function inventory(c: Check) {
  const { p, open, click, button, save, accept, shot } = controls(c);
  const player = await c.store.profile(c.a.id, 'eternal');
  const before = await c.store.settle(player.id, player.realm, incoming(player));
  assert.equal(before.items.length, 102);
  await open('inventory');
  await click('Resources');
  assert.equal(await p.locator('.resourceLine').count(), regions.length + 5);
  await p.locator('.resourceLine button').filter({ hasText: 'Crown Shards' }).click();
  await button('Display case').waitFor();
  await shot('resources');
  await click('Loot rules');
  const toggles = p.getByRole('checkbox');
  assert.equal(await toggles.count(), 8);
  const target = await save(() => click(/Seeker/));
  assert.equal(target.sense, 'seeker');
  await save(() => toggles.first().click());
  await toggles.nth(4).click();
  await p.getByRole('dialog', { name: /Salvage incoming Legendary/ }).waitFor();
  await click('Cancel');
  assert.equal(await toggles.nth(4).getAttribute('aria-checked'), 'false');
  await toggles.nth(4).click();
  const saved = await accept();
  assert.deepEqual(saved.lootRules?.tiers, [0, 4]);
  assert.ok(wouldSalvage(saved, saved.items.at(-1)!));
  assert.equal(saved.items.length, before.items.length);
  await shot('rules', 2560, 1080);
  await shot('rules', 390, 844);
  await p.setViewportSize({ width: 1280, height: 720 });
  await click('Equipment');
  await click('Clear out gear');
  await click('Salvage');
  const spare = p.locator('.clearRow:not(:disabled)');
  assert.equal(await spare.count(), 100);
  const start = performance.now();
  for (let n = 0; n < 10; n++) await spare.nth(n).click();
  const clicks = performance.now() - start;
  assert.equal(await p.locator('.clearRow[aria-pressed=true]').count(), 10);
  await click('Deselect all');
  await click('Select spare');
  await p.getByText('100 / 200 selected').waitFor();
  await shot('batch');
  await shot('batch', 390, 844);
  await p.setViewportSize({ width: 1280, height: 720 });
  await click('Deselect all');
  const batch = performance.now();
  await click('Select spare');
  await click('Review salvage');
  await p.getByRole('dialog', { name: 'Salvage 100 items?' }).waitFor();
  const after = await accept();
  const sec = performance.now() - batch;
  assert.equal(after.items.length, 2);
  assert.equal(after.money.gold, before.money.gold);
  assert.equal(after.money.essence, before.money.essence + 100);
  console.log('Timed inventory, 10 individual selections and one 100-item confirmed batch in ms', {
    clicks,
    batch: sec,
  });
}

async function market(c: Check) {
  const { p, open, click, button, save, accept, shot } = controls(c);
  await open('market');
  await p.locator('.marketCards').waitFor();
  assert.equal(await p.locator('.marketCard').count(), 8);
  assert.ok(await button('New listing').isDisabled());
  await click('Price breakdown');
  await p.getByText('Appraisal', { exact: true }).waitFor();
  await shot('stock');
  await click(/Refresh stock/);
  const refreshed = await accept();
  assert.equal(refreshed.mira?.stock.length, 8);
  const affordable = refreshed.mira.stock.findIndex((g) => g.tier === 2);
  await p.locator('.marketCard').nth(Math.max(0, affordable)).click();
  await click(/Buy for/);
  const bought = await accept();
  assert.equal(bought.mira?.stock.length, 7);
  const gear = bought.items.at(-1)!;
  await click('Sell to Mira');
  await p.locator('.clearRow').filter({ hasText: gear.name }).last().click();
  await click('Review sale');
  const sold = await accept();
  assert.equal(sold.items.length, 2);
  assert.ok(sold.money.gold > bought.money.gold);
  await click('Swap materials');
  await shot('swap');
  await click(/Swap for 1/);
  const swapped = await accept();
  assert.equal(swapped.materials[0], sold.materials[0] - 3);
  assert.equal(swapped.materials[1], 1);
  await click('Display case');
  await click(/Divine/);
  await p.getByLabel('Equipment slot').selectOption('2');
  const held = await save(() => click('Reserve item'));
  assert.equal(held.display?.item.tier, 7);
  assert.equal(held.display?.item.slot, 2);
  const pin = await save(() => click('Pin to results'));
  assert.ok(pin.display?.pinned);
  assert.ok(await button(/Buy for/).isDisabled());
  await shot('case', 1920, 1080);
  await shot('case', 2560, 1080);
  await p.setViewportSize({ width: 1280, height: 720 });
  await open('world');
  await click('Loot');
  await p.locator('.lootForecast').waitFor();
  await shot('forecast');
}

export async function checkEconomyPanels(c: Check) {
  try {
    await inventory(c);
    await market(c);
    assert.deepEqual(c.logs, []);
  } catch (e) {
    await c.a.page.screenshot({ path: c.base + '/failure-economy.png' }).catch(() => {});
    throw e;
  }
}
