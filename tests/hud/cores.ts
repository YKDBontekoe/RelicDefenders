import assert from 'node:assert/strict';
import { DefenseId } from '../../packages/content/ids';
import { FacilityId, TwistId, coreRules } from '../../packages/content';
import type { Core } from '../../packages/progression';
import { exhibitTower } from '../../apps/client/render/world/exhibits';
import { raidHud } from './fixture';
import { victoryFixture } from './resultFixture';
import type { HudControls } from './controls';
import type {} from './preview';

const core = (n: number, twist: number, grade: number, qualities?: number[]): Core => ({
  id: '0e6f6c5e-5b1c-4f0e-9d4d-1c8f5b0a7a0' + n,
  twist,
  grade,
  ...(qualities && { rolls: qualities.map((quality, kind) => ({ kind, quality })) }),
});

/** Exercise the cores screen, the fight status, the tower panel and the results with a stubbed route. */
export async function checkCores({ page, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const actions: Record<string, unknown>[] = [];
  const scene = raidHud().prep;
  const { owner, info, state } = scene;
  const sealed = core(1, TwistId.ScorchedEarth, 4);
  const perfect = core(2, TwistId.TwinLoad, 5, [96, 93, 100]);
  const spare = core(3, TwistId.ScorchedEarth, 1, [12]);
  const harpoon = core(4, TwistId.Harpoon, 3, [40, 62]);
  const teeth = core(5, TwistId.MawsTeeth, 5);
  owner.cores = {
    list: [sealed, perfect, spare, harpoon, teeth],
    fitted: { [DefenseId.Ballista]: harpoon.id },
    shards: 21,
  };
  await page.route('**/api/act', async (route) => {
    const { action } = route.request().postDataJSON() as { action: Record<string, unknown> };
    actions.push(action);
    const vault = owner.cores!;
    const found = vault.list.find((c) => c.id === action.id);
    if (action.type === 'openCore')
      found!.rolls = [
        { kind: 0, quality: 71 },
        { kind: 2, quality: 44 },
        { kind: 3, quality: 90 },
      ];
    if (action.type === 'rerollCore') {
      found!.rolls![action.roll as number].quality = 83;
      vault.shards -= 8;
    }
    if (action.type === 'fitCore') vault.fitted[action.defense as number] = action.id as string;
    if (action.type === 'breakCores') {
      vault.list = vault.list.filter((c) => !(action.ids as string[]).includes(c.id));
      vault.shards += 2;
    }
    return route.fulfill({ json: owner });
  });
  info.talkingTo = FacilityId.DefenseWorkshop;
  const pane = async (name: string) => {
    if (mobile) await press(button(name));
  };
  const fits = async () =>
    assert.ok(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.coreCard, .coreCard .btn, .coreRolls li, .coreDefense, .coreRow, .coreStatus',
          ),
        ]
          .filter((node) => node.getClientRects().length)
          .every((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
          }),
      ),
      'Cores fit the screen',
    );
  const row = (c: Core) => page.locator('.coreRow[data-core="' + c.id + '"]');
  await page.evaluate((data) => window.hudChecks.show('cores', data), scene);
  await pane('Defenses');
  assert.match(await page.locator('.coreDefense', { hasText: 'Mortar' }).innerText(), /1 to open/);
  await fits();
  await shot('cores-defenses');
  await press(page.locator('.coreDefense', { hasText: 'Mortar' }));
  await row(sealed).waitFor();
  assert.match(await row(sealed).innerText(), /Sealed core[\s\S]*Blaze/);
  await press(row(sealed));
  // Nothing on the screen gives away what a sealed core holds.
  assert.equal(await page.getByText('Scorched earth').filter({ visible: true }).count(), mobile ? 0 : 1);
  await fits();
  await shot('cores-sealed');
  await press(button('Open this core'));
  await page.locator('.coreCard[data-state="open"]').waitFor();
  await page.waitForTimeout(1700);
  await fits();
  await shot('cores-opened');
  await press(button('Reroll Sturdy for 8 shards'));
  await page.getByLabel('Quality 83 of 100').waitFor();
  await press(button('Equip core'));
  await button('Remove core').waitFor();
  assert.deepEqual(actions, [
    { type: 'openCore', id: sealed.id },
    { type: 'rerollCore', id: sealed.id, roll: 1 },
    { type: 'fitCore', defense: DefenseId.Mortar, id: sealed.id },
  ]);
  await pane('Cores');
  await press(row(perfect));
  await page.waitForTimeout(1700);
  await fits();
  await shot('cores-perfect');
  await pane('Cores');
  await button('Break down spare Sparks and Embers (1)').waitFor();
  await fits();

  // A named core shows its name before it is opened and can never be broken down.
  await pane('Defenses');
  await press(page.locator('.coreDefense', { hasText: 'Spectral blades' }));
  assert.match(await row(teeth).innerText(), /Maw's Teeth[\s\S]*Named core/);
  await press(row(teeth));
  await page.getByText('Quartz Maw left it behind', { exact: false }).waitFor();
  await fits();
  await shot('cores-named');
  await press(button('Open this core'));
  await page.locator('.coreCard[data-state="open"]').waitFor();
  await page.waitForTimeout(1700);
  assert.equal(
    await page
      .locator('.coreCard')
      .getByRole('button', { name: /Break down/ })
      .count(),
    0,
  );
  await fits();
  await shot('cores-named-open');

  // Away from the workshop only equipping is left.
  delete info.talkingTo;
  await page.evaluate((data) => window.hudChecks.show('cores', data), scene);
  await pane('Defenses');
  await press(page.locator('.coreDefense', { hasText: 'Ballista' }));
  await press(row(harpoon));
  assert.equal(await page.getByRole('button', { name: /^Reroll Steady/ }).count(), 0);
  await button('Remove core').waitFor();
  await pane('Defenses');
  await press(page.locator('.coreDefense', { hasText: 'Decoy' }));
  await pane('Details');
  await fits();
  await shot('cores-guide');
  const named = page.locator('.corePower.named');
  assert.equal(await named.count(), 10);
  assert.equal(await page.locator('.corePower.named.found').count(), 1);
  await named.first().scrollIntoViewIfNeeded();
  await fits();
  await shot('cores-named-list');

  // The fight status follows the core from the ground into a working defense.
  const player = state.players.find((q) => q.id === owner.id)!;
  const tower = {
    ...exhibitTower(DefenseId.Mortar, 0.6),
    owner: owner.id,
    id: 900,
    x: player.x,
    z: player.z - 5,
  };
  state.phase = 'prep';
  info.core = { kind: tower.kind, charge: 0, at: { x: player.x + 12, y: player.y, z: player.z } };
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  const status = page.locator('.coreStatus');
  await status.waitFor();
  assert.match(await status.innerText(), /12 m away/);
  await shot('cores-dropped');
  delete info.core;
  Object.assign(tower, { core: 41, twist: TwistId.ScorchedEarth, hp: Math.round(tower.maxHp * 0.6) });
  state.towers.push(tower);
  state.config.difficulty = 3;
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  await page.getByText('Flame core', { exact: false }).first().waitFor();
  assert.match(await status.innerText(), /Next · /);
  await fits();
  await shot('cores-charging');
  state.phase = 'combat';
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  await status.waitFor();
  assert.equal(await button('Seal it now').count(), 0);

  // The whole party sees what a boss left behind, whoever found it.
  delete tower.core;
  state.relic = {
    twist: TwistId.MawsTeeth,
    finders: [player, { id: 'ally', name: 'Rook' }].map(({ id, name }) => ({ id, name })),
    at: { x: player.x, y: player.y, z: player.z - 8 },
    start: state.tick,
    end: state.tick + coreRules.reveal,
  };
  await page.evaluate((data) => window.hudChecks.show('play', data), scene);
  const reveal = page.locator('.relicReveal');
  await reveal.waitFor();
  assert.match(await reveal.innerText(), /You and Rook found the named core of Quartz Maw[\s\S]*Maw's Teeth/);
  await page.waitForTimeout(1400);
  assert.ok(
    await reveal.evaluate((node) => {
      const r = node.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    }),
    'The reveal fits the screen',
  );
  await shot('cores-reveal');
  const size = page.viewportSize();
  if (mobile && size) {
    await page.setViewportSize({ width: 740, height: 360 });
    await page.waitForTimeout(300);
    await shot('cores-reveal-landscape');
    await page.setViewportSize(size);
  }
  delete state.relic;

  const report = victoryFixture();
  report.prior.cores = { list: [spare], fitted: {}, shards: 0 };
  report.owner.cores = { list: [spare, sealed, teeth], fitted: {}, shards: 0 };
  delete sealed.rolls;
  await page.evaluate((data) => window.hudChecks.showResults(data, 'solo'), report);
  await press(button('XP & Loot'));
  await pane('Loot');
  const strip = page.locator('.rdCores');
  await strip.waitFor({ state: 'attached' });
  assert.match(await strip.innerText(), /Blaze core · Mortar/);
  assert.match(await strip.innerText(), /Maw's Teeth · Spectral blades/);
  assert.equal(await strip.locator('button').count(), 2);
  await strip.scrollIntoViewIfNeeded();
  await shot('cores-results');
  console.log('Verified opening, rerolling and equipping cores, the fight status and the results strip');
}
