import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { applyReward, economy } from '../../packages/progression';
import { drop, fixture, reward } from '../progress.fixture';
import { raidHud } from './fixture';
import type {} from './preview';

function earned() {
  const { state, info } = raidHud().postmatch;
  const { p: owner, act, ctx } = fixture();
  owner.money.gold = 104800;
  owner.money.shards = 16;
  act({ type: 'options', target: 0 });
  act({ type: 'lootRules', rules: { tiers: [0, 1] } });
  act({ type: 'display', tier: 7, level: 1, slot: 2, revision: owner.revision });
  act({ type: 'pin', item: owner.display!.item.id, pinned: true });
  const loot = Array.from({ length: 40 }, (_, n) =>
    drop(owner, {
      id: ctx.uuid(),
      seed: n * 117 + 1,
      wave: 1,
      source: 'enemy',
      secondarySeed: n * 73,
      bonus: 0,
      roll: { sense: 'keen', strength: 1, target: 0, pity: 0, level: 1 },
    }),
  );
  const grant = reward(owner, { config: state.config, wave: state.waves, loot, partySize: 8 });
  const prior = structuredClone(owner);
  applyReward(owner, grant, ctx);
  assert.ok(owner.recycled?.items.length);
  info.banked = loot;
  info.drops = [];
  info.secured = {
    count: loot.length,
    lost: 0,
    xp: grant.xp,
    gold: grant.gold,
    essence: grant.essence,
    crystals: grant.crystals,
    valor: grant.valor,
  };
  return { owner, state, info, prior };
}

// Use the same Preact views with or without the actual WebGPU preview. Leave
// writes to the PostgreSQL-backed panel suite. No network or test account here.
export async function economyScreens(p: Page, out: string, render: boolean) {
  const data = earned();
  const button = (name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
  for (const [width, height] of [
    [1280, 720],
    [2560, 1080],
    [390, 844],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height });
    const capture = async (label: string, preview = false) => {
      if (render && preview) await p.evaluate(() => window.hudChecks.paint(0.65, true));
      const path = out + '/economy-' + (render ? 'gpu-' : '') + label + '-' + width + '.png';
      await p.screenshot({ path, animations: 'disabled' });
    };
    await p.evaluate((state) => window.hudChecks.showBriefing(state, false), data);
    await p.getByLabel('Difficulty', { exact: true }).selectOption('5');
    await button('Loot').click();
    const forecast = p.locator('.lootForecast');
    await forecast.waitFor();
    assert.match(await forecast.innerText(), /2 Crown Shards/);
    await capture('loot', true);
    await p.evaluate((state) => window.hudChecks.show('inventory', state), data);
    await button('Loot rules').click();
    await p.getByRole('checkbox', { name: 'Common', exact: true }).waitFor();
    await capture('rules', true);
    await button('Resources').click();
    await p.locator('.resourceLine button').filter({ hasText: 'Crown Shards' }).click();
    await capture('resources', true);
    await p.evaluate((state) => window.hudChecks.show('forge', state), data);
    if (await button('Services').isVisible()) await button('Services').click();
    const menu = p.locator('.forgeMenu');
    assert.equal(await menu.locator('button').count(), 11);
    await menu.getByRole('button', { name: 'Ascend' }).click();
    await p.locator('.forgeAction .costRow').first().waitFor();
    await capture('forge');
    await p.evaluate((state) => window.hudChecks.showResults(state, 'member'), data);
    await button('XP & Loot').click();
    if (await button('Loot').isVisible()) await button('Loot').click();
    await p.locator('.caseGoal').waitFor();
    const clear = button('Clear out gear');
    assert.ok(
      await clear.evaluate((node) => {
        const r = node.getBoundingClientRect();
        const panel = node.closest('.rdLoot')!.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.bottom <= panel.bottom && r.top >= panel.top && node.contains(hit);
      }),
      'Clear out gear must be directly tappable at ' + width,
    );
    await capture('report');
    await button(/Salvaged \(/).click();
    const items = data.owner.recycled!.items;
    assert.equal(await p.locator('.recycled').count(), items.length);
    await capture('salvage');
    await button(/Kept \(/).click();
    await button('Clear out gear').click();
    await p.locator('.clearRow').first().waitFor();
    assert.match(await p.locator('.rdLoot').innerText(), new RegExp('0 / ' + economy.storage.batch));
    await capture('clear');
    console.log('Verified equipment, forecast, pinned goal and salvage summary at', width, height);
  }
}
