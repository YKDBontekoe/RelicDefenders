import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { techniques, WeaponId } from '../../packages/content';
import { proficiencyXP, toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { config } from '../sim.fixture';

/** Photograph the mastery move beside the weapon in every state, then its unlocks in the Codex. */
export async function checkTechniques({ page, shot, width, mobile }: HudControls) {
  const { p: owner } = fixture(0);
  const scene = (rank: number, mode = 0) => {
    owner.weapons.fill(proficiencyXP(rank));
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

  const locked = scene(4);
  await show(locked);
  if (mobile) assert.equal(await button.count(), 0, 'a locked move takes no room on a phone');
  else await button.getByText('Proficiency 4 / 10').waitFor();
  await shot('move-locked');
  assert.equal(await waiting(), false, 'a refused press must not act through the next weapon');

  const ready = scene(30);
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
  ready.seat.again = 60;
  await show(ready);
  await shot('move-again');
  await show(scene(30, 1));
  await shot('move-survival');

  owner.collection = ['Weapons-' + WeaponId.Hammer];
  await page.evaluate((scene) => window.hudChecks.show('codex', scene), { owner, ...scene(12) });
  await page.getByLabel('Codex category', { exact: true }).selectOption('Weapons');
  await page.locator('.buildItem').filter({ hasText: 'Hammer' }).click();
  await page.locator('.moveInfo').getByText('Hammer throw').waitFor();
  await shot('move-codex');
  console.log('Captured the mastery move in every state at', width);
}
