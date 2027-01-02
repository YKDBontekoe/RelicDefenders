import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { abilities, classes, defenses, pets } from '../../packages/content';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { config } from '../sim.fixture';

/** Photograph every hero's starting hotbar and build bar, then the same art in the Codex. */
export async function checkAbilities({ page, shot, width }: HudControls) {
  for (const [classId, hero] of classes.entries()) {
    const { p: owner } = fixture(classId);
    const mission = new Mission(config());
    mission.join(owner.id, owner.name, toLoadout(owner));
    const state = mission.roomSnapshot();
    const info = mission.privateState(owner.id);
    const { deck, active } = state.players.find((p) => p.id === owner.id)!;
    const seat = deck[active];
    Object.assign(seat, { charge: 100, resource: 100 });
    const show = (panel: 'play' | 'build' = 'play') =>
      page.evaluate(([panel, scene]) => window.hudChecks.show(panel, scene), [
        panel,
        { owner, state, info },
      ] as const);
    const square = async (name: string) => {
      const art = page.locator('.tray').getByRole('button', { name, exact: true }).locator('.art');
      const { width: across, height } = (await art.boundingBox())!;
      assert.ok(
        across >= 24 && Math.abs(across - height) < 1,
        name + ' must stay square, not ' + across + ' × ' + height,
      );
    };
    await show('build');
    for (const id of seat.defenses) {
      assert.equal(defenses[id].classId, classId);
      await square(defenses[id].name);
    }
    await shot('defenses-' + hero.name.toLowerCase());
    await show();
    for (const id of [...seat.abilities, seat.ultimate]) {
      assert.equal(abilities[id].classId, classId);
      await square(abilities[id].name);
    }
    await square(pets[seat.pet].name);
    await shot('abilities-' + hero.name.toLowerCase());
    if (classId) continue;
    seat.cooldowns[1] = 90;
    seat.charge = 40;
    await show();
    await shot('abilities-recharging');
  }
  const { p: owner } = fixture();
  const mission = new Mission(config());
  mission.join(owner.id, owner.name, toLoadout(owner));
  const scene = { owner, state: mission.roomSnapshot(), info: mission.privateState(owner.id) };
  for (const [category, entries] of [
    ['Pets', pets],
    ['Defenses', defenses],
  ] as const) {
    owner.collection = entries.map((_, n) => category + '-' + n);
    await page.evaluate((scene) => window.hudChecks.show('codex', scene), scene);
    await page
      .getByRole('group', { name: 'Codex category' })
      .getByRole('button', { name: category + ' · ' })
      .click();
    assert.equal(await page.locator('.buildItem .art.' + category.toLowerCase()).count(), entries.length);
    await shot('codex-' + category.toLowerCase());
  }
  console.log('Captured the hotbar and build bar of every hero at', width);
}
