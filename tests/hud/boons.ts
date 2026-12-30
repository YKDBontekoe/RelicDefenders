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
  const dialog = page.getByRole('dialog', { name: 'Choose a boon' });
  const shown = () =>
    dialog
      .locator('.boonCard')
      .first()
      .evaluate((card) =>
        Promise.all(
          card
            .closest('.boonDraft')!
            .getAnimations({ subtree: true })
            .filter((x) => x.effect?.getTiming().iterations === 1)
            .map((x) => x.finished),
        ).then(() => undefined),
      );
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
    await press(open);
    await dialog.waitFor();
    const fits = async (name: string) => {
      await shown();
      for (const id of info.boonOffer!) await dialog.getByText(boons[id].description).waitFor();
      assert.deepEqual(
        await dialog.locator('button, .boonText').evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const r = node.getBoundingClientRect();
              const card = node.closest('button')!.getBoundingClientRect();
              return (
                r.left < 0 ||
                r.top < 0 ||
                r.right > innerWidth ||
                r.bottom > innerHeight ||
                r.bottom > card.bottom ||
                (node.matches('.boonText') && node.scrollWidth > node.clientWidth + 1)
              );
            })
            .map((node) => node.textContent),
        ),
        [],
        'Every choice should fit on screen: ' + name,
      );
      assert.ok(
        await dialog.locator('.boonCard').evaluateAll((cards) => {
          const notice = document.querySelector('.notices')?.getBoundingClientRect();
          return cards.every((card) => {
            const relic = card.querySelector('.boonEmblem')!.getBoundingClientRect();
            const text = card.querySelector('.boonText')!.getBoundingClientRect();
            const clear = relic.bottom <= text.top + 1 || relic.right <= text.left + 1;
            return clear && (!notice || notice.bottom <= card.getBoundingClientRect().top + 1);
          });
        }),
        'Emblems and messages should leave the text readable: ' + name,
      );
      await shot(name);
    };
    const first = info.boonOffer;
    const size = page.viewportSize()!;
    await fits('boon-draft');
    if (width < 600) {
      await page.setViewportSize({ width: 667, height: 320 });
      await fits('boon-draft-landscape');
      await page.setViewportSize(size);
    }
    for (const [i, offer] of [
      [BoonId.QuickWinding, BoonId.KeenEdge, BoonId.SkippingStones],
      [BoonId.BattleRhythm, BoonId.CompoundInterest],
    ].entries()) {
      await press(button('Decide later'));
      await dialog.waitFor({ state: 'detached' });
      info.boonOffer = offer;
      await show();
      await press(open);
      await fits('boon-draft-' + (i + 2));
    }
    info.boonOffer = first;
    await show();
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
    // With motion on, the pick plays out before the panel closes. Read it in the same page task.
    const outcome = await page.evaluate(
      async ([key, desktop]) => {
        if (desktop) window.hudChecks.menuKey(key);
        else document.querySelector<HTMLElement>('.boonCard')!.click();
        await new Promise((done) => setTimeout(done, 40));
        return Array.from(document.querySelectorAll<HTMLElement>('.boonCard'), (card) => card.dataset.picked);
      },
      [slotKeys[0], width > 600] as const,
    );
    assert.deepEqual(outcome, ['true', 'false', 'false']);
    await dialog.waitFor({ state: 'detached' });
    if (width > 600) {
      info.boons = [BoonId.QuickWinding, BoonId.SkippingStones, BoonId.SecondWind];
      await show();
      await press(page.getByRole('button', { name: 'Tactical map', exact: true }));
      await page.locator('.heldBoon').last().scrollIntoViewIfNeeded();
      assert.equal(await page.locator('.heldBoon').count(), 3);
      await shot('boon-held');
      await press(page.getByRole('button', { name: /Return to hero/ }));
    }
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
