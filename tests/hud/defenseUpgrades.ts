import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { ModeId, RegionId } from '../../packages/content/ids';
import { fixture } from '../progress.fixture';
import { commands, config } from '../sim.fixture';

export async function checkDefenseUpgrades({ page, width, press, shot }: HudControls) {
  const { p: owner } = fixture();
  const mission = new Mission(config({ map: RegionId.Headquarters, mode: ModeId.Headquarters }));
  try {
    mission.join(owner.id, owner.name, toLoadout(owner));
    const send = commands(mission);
    assert.equal(
      send(owner.id, { type: 'place', slot: 0, x: 0, y: 0, z: -6, yaw: 0, surface: 'ground' }),
      null,
    );
    const id = mission.snapshot().towers[0].id;
    const build = async () => {
      await page.evaluate(
        async (scene) => {
          await window.hudChecks.show('build', scene);
          window.hudChecks.inspectTower(scene.state.towers[0].id);
        },
        { owner, state: mission.roomSnapshot(), info: mission.privateState(owner.id) },
      );
    };
    await build();
    await page.locator('.upgradeStats').waitFor();
    await shot('defense-upgrade');
    for (let tier = 1; tier < 4; tier++)
      assert.equal(send(owner.id, { type: 'upgrade', tier, id, branch: tier === 2 ? 0 : undefined }), null);
    await build();
    await press(page.locator('.towerActions button').filter({ hasText: 'Upgrade' }));
    await page.locator('.upgradeChoice').first().waitFor();
    assert.equal(await page.locator('.upgradeChoice .upgradeStats').count(), 4);
    await shot('defense-evolution');
  } finally {
    mission.dispose();
  }
  console.log('Verified defense upgrades and evolution choices at', width);
}
