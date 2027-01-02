import assert from 'node:assert/strict';
import { powers, BossId } from '../../packages/content';
import { random } from '../../packages/content/random';
import { rollItem, uniques } from '../../packages/progression';
import { drop } from '../progress.fixture';
import { raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** Photograph boss powers on the battle display, in the moment one drops, on an item and in the Codex. */
export async function checkPowers({ page, mobile, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const scene = raidHud().prep;
  const { state, info, owner } = scene;
  info.pickupIds = [];
  info.prompt = '';
  delete info.promptKind;
  info.drops = [];
  info.powers = [
    { id: BossId.CinderMarshal, ready: 0, stacks: 5 },
    { id: BossId.ThornRegent, ready: state.tick + 130 },
    { id: BossId.RimeMatron, ready: 0 },
    { id: BossId.TempestRoc, ready: 0 },
    { id: BossId.PaleAstronomer, ready: 0 },
  ];
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  const chips = page.locator('.powerHud .powerChip');
  assert.equal(await chips.count(), 5);
  await page.getByLabel('Thornburst, ready in 5 seconds').waitFor();
  const { width, height } = (await chips.first().boundingBox())!;
  assert.ok(width >= 20 && Math.abs(width - height) < 1, `chips must stay square, not ${width} × ${height}`);
  await shot('powers');

  const found = structuredClone(info);
  const loot = drop(owner, { boss: BossId.PaleAstronomer, map: BossId.PaleAstronomer });
  loot.roll = { level: 40, target: -1, pity: 99, signature: true };
  found.drops = [{ ...state.players[0], loot }];
  await page.evaluate((next) => window.hudChecks.deliverPocket(next), found);
  const banner = page.locator('.powerReveal');
  await banner.getByText(uniques[BossId.PaleAstronomer].name).waitFor();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: '.artifacts/hud/power-drop' + (mobile ? '-phone' : '') + '.png' });
  const box = (await banner.boundingBox())!;
  const view = page.viewportSize()!;
  assert.ok(box.x >= 0 && box.x + box.width <= view.width && box.y + box.height < view.height * 0.62);

  owner.collection = ['Uniques-' + BossId.ChainSovereign];
  await page.evaluate((data) => window.hudChecks.show('codex', data), scene);
  await page
    .getByRole('group', { name: 'Codex category' })
    .getByRole('button', { name: 'Uniques · ' })
    .click();
  await page.locator('.buildItem').filter({ hasText: uniques[BossId.ChainSovereign].name }).click();
  await page.locator('.powerInfo').getByText(powers[BossId.ChainSovereign].name).first().waitFor();
  await shot('power-codex');

  const item = rollItem('power-item', random(8), 4, 0, 5, 40, BossId.RimeMatron, BossId.RimeMatron);
  owner.items.push(item);
  await page.evaluate((data) => window.hudChecks.show('inventory', data), scene);
  await page.locator(`.bagSlot[aria-label*="${item.name}"]`).click();
  await page.locator('.powerInfo').getByText('Whiteout').first().waitFor();
  await shot('power-item');
}
