import assert from 'node:assert/strict';
import { applyAction, type Action } from '../../packages/progression';
import { source } from '../progress.fixture';
import { merchantHud, raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** Choose attributes, prestige with a stubbed route and photograph every place a crest shows. */
export async function checkPrestige({ page, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const scene = merchantHud().approach;
  const { owner } = scene;
  const [hero] = owner.heroes;
  Object.assign(hero, { level: 100, xp: 0, prestige: 2, attributes: [0] });
  const actions: Action[] = [];
  await page.route('**/api/act', async (route) => {
    const { action } = route.request().postDataJSON() as { action: Action };
    actions.push(action);
    applyAction(owner, action, source());
    owner.revision++;
    return route.fulfill({ json: owner });
  });
  const pane = async (name: string) => {
    if (mobile) await press(button(name));
  };
  const attribute = (name: string) => page.locator('.attribute', { hasText: name });
  const confirm = (name: string) =>
    press(page.getByRole('dialog').getByRole('button', { name, exact: true }));
  const fits = async () =>
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll('.prestigePage :is(.attribute, .btn, .crestLadder button, li, h2)')]
          .filter((node) => node.getClientRects().length)
          .filter((node) => {
            const r = node.getBoundingClientRect();
            return r.left < 0 || r.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 2;
          })
          .map((node) => node.textContent),
      ),
      [],
    );
  await page.evaluate((data) => window.hudChecks.show('prestige', data), scene);
  await fits();
  await shot('prestige-rank');
  await pane('Attributes');
  // A rank from before attributes existed is claimed first.
  await press(attribute('Vitality'));
  await fits();
  await shot('prestige-claim');
  await press(page.locator('.buildSide').getByRole('button', { name: 'Choose Vitality', exact: true }));
  await confirm('Choose Vitality');
  await page.locator('.attribute[data-owned]', { hasText: 'Vitality' }).waitFor();
  await press(attribute('Strength'));
  await shot('prestige-choose');
  await press(button('Prestige with Strength').filter({ visible: true }).first());
  await confirm('Prestige');
  await page.locator('.ascension').waitFor();
  await page.waitForTimeout(2600);
  await shot('prestige-moment');
  await press(button('Continue'));
  await page.locator('.ascension').waitFor({ state: 'detached' });
  assert.deepEqual(actions, [
    { type: 'attribute', hero: hero.id, attribute: 1 },
    { type: 'prestige', hero: hero.id, confirm: true, attribute: 0 },
  ]);
  assert.deepEqual([hero.prestige, hero.level, hero.attributes], [3, 1, [0, 1, 0]]);
  await pane('Prestige');
  assert.ok(await button('Reach level 100').isDisabled());
  await shot('prestige-after');

  const { prep, postmatch } = raidHud();
  for (const { state } of [prep, postmatch])
    state.players.forEach((p, i) => p.deck.forEach((h) => (h.prestige = i || 2)));
  await page.evaluate((data) => window.hudChecks.show('play', data), prep);
  assert.equal(await page.locator('.ally .prestigeMark').count(), 7);
  await page.evaluate(() =>
    window.hudChecks.herald({ player: 'peer-2', name: 'Sky', hero: 'Fern', rank: 4 }),
  );
  await page.locator('.ascentBanner').waitFor();
  await shot('prestige-party');
  if (!mobile) {
    await page.evaluate((data) => window.hudChecks.showResults(data, 'leader'), postmatch);
    await page.locator('.prestigeMark').first().waitFor();
    await shot('prestige-results');
  }
  owner.heroes[0].level = 100;
  await page.evaluate((data) => window.hudChecks.show('camp', data), scene);
  await shot('prestige-camp');
  await page.getByRole('button', { name: /Ready to prestige/ }).waitFor();
}
