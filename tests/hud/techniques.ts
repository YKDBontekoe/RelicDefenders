import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { masterySteps, techniques, WeaponId, weapons } from '../../packages/content';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { config } from '../sim.fixture';

/** Photograph the mastery move beside the weapon in every state, then its unlocks in the Codex. */
export async function checkTechniques({ page, shot, width, mobile }: HudControls) {
  const { p: owner } = fixture(0);
  const scene = (practice: number, mode = 0) => {
    owner.practice = weapons.map(() => practice);
    const mission = new Mission(config({ mode }));
    mission.join(owner.id, owner.name, toLoadout(owner));
    const state = mission.roomSnapshot();
    const info = mission.privateState(owner.id);
    mission.dispose();
    const { deck, active } = state.players.find((p) => p.id === owner.id)!;
    return { state, info, seat: deck[active], player: state.players[0] };
  };
  const button = page.locator(mobile ? '[data-touch="technique"]' : '.weaponHud .move');
  const show = ({ state, info }: ReturnType<typeof scene>) =>
    page.evaluate((scene) => window.hudChecks.show('play', scene), { owner, state, info });

  const waiting = () => page.evaluate(() => window.hudChecks.tapMove());

  const locked = scene(150);
  await show(locked);
  if (mobile) assert.equal(await button.count(), 0, 'a locked move takes no room on a phone');
  else await button.getByText('Learning · 37%').waitFor();
  await shot('move-locked');
  assert.equal(await waiting(), false, 'a refused press must not act through the next weapon');

  const ready = scene(3400);
  const { name } = techniques[ready.seat.weapons[ready.seat.weapon]];
  await show(ready);
  if (mobile) assert.match((await button.getAttribute('aria-label')) ?? '', new RegExp(name));
  else await button.getByText(name).waitFor();
  const { width: across, height } = (await button.locator('.art').boundingBox())!;
  assert.ok(
    across >= 24 && Math.abs(across - height) < 1,
    `the icon must stay square, not ${across} × ${height}`,
  );
  await shot('move-ready');
  assert.equal(await waiting(), true);

  ready.seat.rest![ready.seat.weapon] = 150;
  await show(ready);
  await button.getByText('5', { exact: true }).waitFor();
  await shot('move-resting');
  // A mastered move shows the use that is left while the other rests.
  ready.seat.techniques![ready.seat.weapon] = masterySteps.length;
  await show(ready);
  await shot('move-uses');
  assert.equal(await button.locator('em').innerText(), '1');
  ready.seat.again = 60;
  await show(ready);
  await shot('move-again');
  await show(scene(3400, 1));
  await shot('move-survival');

  owner.collection = ['Weapons-' + WeaponId.Hammer];
  await page.evaluate((scene) => window.hudChecks.show('codex', scene), { owner, ...scene(3400) });
  await page
    .getByRole('group', { name: 'Codex category' })
    .getByRole('button', { name: 'Weapons · ' })
    .click();
  await page.locator('.buildItem').filter({ hasText: 'Hammer' }).click();
  await page.locator('.moveInfo').getByText('Hammer throw').waitFor();
  await shot('move-codex');

  // One mission with two weapons: a step reached with the first and plain progress with the second.
  const results = { owner, ...scene(3400), prior: structuredClone(owner) };
  results.prior.practice![WeaponId.Hammer] = 2940;
  owner.practice![WeaponId.Hammer] = 3020;
  owner.practice![WeaponId.Scythe] += 20;
  results.prior.practice![WeaponId.Scythe] = 3400;
  await page.evaluate((scene) => window.hudChecks.showResults(scene, 'solo'), results);
  await page.getByText('XP & Loot', { exact: true }).click();
  await page.locator('.rdXp').getByText('Hammer throw · Evolved').scrollIntoViewIfNeeded();
  await shot('move-results');
  console.log('Captured the mastery move in every state at', width);
}
