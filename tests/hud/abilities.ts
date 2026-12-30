import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { abilities, classes } from '../../packages/content';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { config } from '../sim.fixture';

/** Photograph every hero's starting hotbar, ready and recharging. */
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
    const show = () => page.evaluate((scene) => window.hudChecks.show('play', scene), { owner, state, info });
    await show();
    for (const id of [...seat.abilities, seat.ultimate]) {
      assert.equal(abilities[id].classId, classId);
      const art = page
        .locator('.tray')
        .getByRole('button', { name: abilities[id].name, exact: true })
        .locator('.art');
      const { width: across, height } = (await art.boundingBox())!;
      assert.ok(across >= 24 && Math.abs(across - height) < 1, abilities[id].name + ' must stay square');
    }
    await shot('abilities-' + hero.name.toLowerCase());
    if (classId) continue;
    seat.cooldowns[1] = 90;
    seat.charge = 40;
    await show();
    await shot('abilities-recharging');
  }
  console.log('Captured the hotbar of every hero at', width);
}
