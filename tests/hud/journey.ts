import assert from 'node:assert/strict';
import type { HudControls } from './controls';
import type {} from './preview';
import { slotKeys } from '../../apps/client/play/inputPriority';
import { BoonId, ModeId } from '../../packages/content';
import { BurdenId, StopId, WareId } from '../../packages/content/journey';
import { toLoadout } from '../../packages/progression';
import { Mission } from '../../packages/sim';
import { fixture } from '../progress.fixture';
import { basicHero, config } from '../sim.fixture';

/** Everything a player can press or read must stay on screen, clear of its neighbors. */
function inspect(selector: string) {
  const nodes = Array.from(document.querySelectorAll(selector));
  const boxes = nodes.map((node) => ({ name: node.textContent, box: node.getBoundingClientRect() }));
  const problems = boxes
    .filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
    .map(({ name }) => name + ' is cut off');
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) {
      const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (width > 2 && height > 2) problems.push(a.name + ' covers ' + b.name);
    }
  return problems;
}

/** Walk one Expedition from the first vote to Vesper, an encounter and the last gate. */
export async function checkJourney({ page, width, press, shot, button }: HudControls) {
  const { p: owner } = fixture();
  const mission = new Mission(config({ mode: ModeId.Expedition, map: 0 }));
  const map = page.getByRole('dialog', { name: 'Choose your route' });
  const roadside = page.locator('.roadside');
  try {
    mission.join(owner.id, owner.name, toLoadout(owner));
    for (const [i, name] of ['Finn', 'Rose', 'Sky'].entries())
      mission.join('peer-' + i, name, [basicHero(i)]);
    const state = mission.roomSnapshot();
    const info = mission.privateState(owner.id);
    const journey = state.journey!;
    const kinds = [
      StopId.Warband,
      StopId.Supplies,
      StopId.Encounter,
      StopId.Shrine,
      StopId.Merchant,
      StopId.Warband,
      StopId.Encounter,
    ];
    kinds.forEach((kind, id) => (journey.stops[id].kind = kind));
    Object.assign(journey.stops[7], { map: 6 });
    Object.assign(journey.stops[8], { map: 7 });
    const show = () => page.evaluate((scene) => window.hudChecks.show('play', scene), { owner, state, info });
    const size = page.viewportSize()!;
    const settle = () => page.waitForTimeout(900);
    const check = async (name: string, selector: string) => {
      await settle();
      await shot(name);
      assert.deepEqual(await page.evaluate(inspect, selector), [], name);
      if (width > 600) return;
      await page.setViewportSize({ width: 667, height: 320 });
      await settle();
      await shot(name + '-landscape');
      assert.deepEqual(await page.evaluate(inspect, selector), [], name + ' in landscape');
      await page.setViewportSize(size);
    };
    await show();
    await shot('journey-ready');
    // Ready opens the map first. Putting it off lets the next press through.
    const ready = page.locator('.ready');
    await press(ready);
    await map.waitFor();
    journey.votes = { 'peer-0': 2, 'peer-1': 0, 'peer-2': 2 };
    journey.closes = state.tick + 17 * 30;
    await show();
    await check('journey-map', '.place .face, .placeName, .stopDetails .btn, .routeMap > .btn');
    assert.equal(await page.locator('.place.open').count(), 3);
    assert.equal(await page.locator('.voters .art').count(), 3);
    await press(page.locator('.place.gate').last());
    await page.getByText('stronger for the rest of the run').waitFor();
    assert.equal(await page.getByText('Not reachable yet').count(), 1);
    if (width > 600) await page.evaluate((key) => window.hudChecks.menuKey(key), slotKeys[1]);
    else await press(page.locator('.place').nth(1));
    assert.equal(await page.locator('.place').nth(1).getAttribute('aria-pressed'), 'true');
    await press(button('Decide later'));
    await map.waitFor({ state: 'detached' });
    await press(ready);
    await page.waitForTimeout(150);
    assert.equal(await map.count(), 0);

    // The party moves on, and Vesper's goods open by themselves.
    await press(button('Choose your route'));
    await map.waitFor();
    journey.path = [1, 4];
    state.wave = 2;
    journey.votes = {};
    delete journey.closes;
    info.stop = {
      wares: [
        { ware: WareId.Boon, boon: BoonId.LoadedShot, price: 150 },
        { ware: WareId.Boon, boon: BoonId.DoubleTrigger, price: 150, sold: true },
        { ware: WareId.Balm, price: 90 },
        { ware: WareId.Storm, price: 60 },
      ],
    };
    state.objectives[0].hp /= 2;
    await show();
    await roadside.waitFor();
    await check('journey-vesper', '.good, .roadsideTalk > .btn');
    assert.equal(await page.locator('.good:disabled').count(), 1);
    await press(button('Back to the battlefield'));
    await roadside.waitFor({ state: 'detached' });

    for (const encounter of [0, 1, 4]) {
      journey.path = [2, 6];
      info.stop = { encounter };
      await show();
      await press(page.locator('.journeyButtons .btn').first());
      await roadside.waitFor();
      await check('journey-encounter-' + encounter, '.offer, .roadsideTalk > .btn');
      await press(button('Decide later'));
    }
    info.stop = { encounter: 0, taken: 0, boon: BoonId.Spelltide, burden: BurdenId.FoggedMind };
    info.boons = [BoonId.Spelltide];
    info.burdens = [BurdenId.FoggedMind];
    await show();
    await press(page.locator('.journeyButtons .btn').first());
    await check('journey-outcome', '.outcome, .roadsideTalk > .btn');
    await press(button('Back to the battlefield'));

    info.boonOffer = [BoonId.MasonsBargain, BoonId.TrophyHunter, BoonId.HeavyHand];
    await show();
    await press(button('Choose a boon'));
    await settle();
    await shot('journey-boons');
    await press(button('Decide later'));
    info.boonOffer = [BoonId.RedHarvest, BoonId.LoadedShot, BoonId.Spelltide];
    await show();
    await press(button('Choose a boon'));
    await settle();
    await shot('journey-boons-2');
    await press(button('Decide later'));
    delete info.boonOffer;

    // The last region has a single gate and two finished ones behind it.
    Object.assign(state, { wave: 8, map: 5 });
    journey.log = [
      { map: 0, kinds: [StopId.Warband, StopId.Merchant, StopId.Gate] },
      { map: 7, kinds: [StopId.Supplies, StopId.Encounter, StopId.Gate] },
    ];
    journey.stops.pop();
    delete journey.stops[7].map;
    for (const id of [3, 4, 5, 6]) journey.stops[id].next = [7];
    journey.path = [0];
    delete info.stop;
    await show();
    await press(button('Choose your route'));
    await map.waitFor();
    await check('journey-last-region', '.place .face, .placeName, .stopDetails .btn, .routeMap > .btn');
    // A teammate starting the wave must hand the controls back.
    state.phase = 'combat';
    await show();
    await map.waitFor({ state: 'detached' });
  } finally {
    mission.dispose();
  }
  console.log('Verified the expedition route at', width);
}
