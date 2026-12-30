import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { slotKeys } from '../../apps/client/play/inputPriority';
import { boons, BoonId, maps, ModeId } from '../../packages/content';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { config } from '../sim.fixture';

/** Render a late Rift preparation with the longest descriptions on offer. */
export async function checkBoons({ page, width, press, shot, button }: HudControls) {
  const { p: owner } = fixture();
  const mission = new Mission(config({ mode: ModeId.EndlessRift }));
  try {
    mission.join(owner.id, owner.name, toLoadout(owner));
    const state = mission.roomSnapshot();
    const info = mission.privateState(owner.id);
    Object.assign(state, { wave: 10, bossCount: 1, waveBoss: 4 });
    info.boonOffer = [BoonId.DoubleTrigger, BoonId.SecondWind, BoonId.LiveWire];
    info.boons = [BoonId.QuickWinding];
    const show = () => page.evaluate((scene) => window.hudChecks.show('play', scene), { owner, state, info });
    await show();
    await shot('boon-ready');
    const open = button('Choose a boon');
    const dialog = page.getByRole('dialog', { name: 'Choose a boon' });
    await press(open);
    await dialog.waitFor();
    for (const id of info.boonOffer) await dialog.getByText(boons[id].description).waitFor();
    assert.deepEqual(
      await dialog.locator('button').evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const r = node.getBoundingClientRect();
            return (
              r.left < 0 ||
              r.right > innerWidth ||
              r.bottom > innerHeight ||
              node.scrollWidth > node.clientWidth + 1
            );
          })
          .map((node) => node.textContent),
      ),
      [],
      'Every choice should fit on screen',
    );
    await shot('boon-draft');
    await press(button('Decide later'));
    await dialog.waitFor({ state: 'detached' });
    // Deferring once lets the next vote through instead of reopening the offer.
    const start = page.getByRole('button', { name: /Start wave/ });
    await press(start);
    await page.waitForTimeout(150);
    assert.equal(await dialog.count(), 0);
    state.wave++;
    await show();
    await press(start);
    await dialog.waitFor();
    if (width > 600) await page.evaluate((key) => window.hudChecks.menuKey(key), slotKeys[0]);
    else await press(dialog.getByRole('button', { name: /Double Trigger/ }));
    await dialog.waitFor({ state: 'detached' });
    await press(open);
    await dialog.waitFor();
    // A teammate starting the wave must hand the controls back.
    state.phase = 'combat';
    await show();
    await dialog.waitFor({ state: 'detached' });
    if (width > 600) {
      state.phase = 'prep';
      await show();
      await page.getByText(maps[4].boss + ' incoming').waitFor();
    }
  } finally {
    mission.dispose();
  }
  console.log('Verified the boon draft at', width);
}
