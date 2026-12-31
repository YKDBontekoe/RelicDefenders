import assert from 'node:assert/strict';
import { CompanionId } from '../../packages/content/ids';
import type { Pet } from '../../packages/progression';
import { raidHud } from './fixture';
import type { HudControls } from './controls';
import type {} from './preview';

const companion = (n: number, kind: number, stage: Pet['stage'], xp: number): Pet => ({
  id: '1c7b2c6e-5b1c-4f0e-9d4d-1c8f5b0a7a0' + n,
  kind,
  stage,
  xp,
  rare: false,
  skills: [],
  gear: 0,
  accessory: 0,
});

/** Compare, choose and change a form in the Pet Sanctuary with a stubbed route. */
export async function checkCompanions({ page, mobile, button, press, shot }: HudControls) {
  page.setDefaultTimeout(9000);
  const scene = raidHud().prep;
  const { owner } = scene;
  const dragon = companion(1, CompanionId.BabyDragon, 2, 4100);
  const wolf = companion(2, CompanionId.ThunderWolf, 1, 1300);
  owner.pets = [dragon, wolf];
  owner.heroes[0].pet = dragon.id;
  const actions: unknown[] = [];
  await page.route('**/api/act', async (route) => {
    const { action } = route.request().postDataJSON() as { action: { form: Pet['form'] } };
    actions.push(action);
    dragon.form = action.form;
    return route.fulfill({ json: owner });
  });
  const pane = async (name: string) => {
    if (mobile) await press(button(name));
  };
  const choice = (name: string) => page.locator('.petForm', { hasText: name });
  const fits = async () =>
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll('.petForm, .petForm small, .buildSide .tabs button, .buildSide .btn')]
          .filter((node) => node.getClientRects().length)
          .every((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
          }),
      ),
      'Forms fit the screen',
    );
  await page.evaluate((data) => window.hudChecks.show('pets', data), scene);
  assert.match(await page.locator('.buildRail').innerText(), /Baby Dragon[\s\S]*Ready to evolve/);
  // A grown companion that has not chosen opens on its forms.
  await pane('Training');
  await choice('Hearthdrake').waitFor();
  await fits();
  await shot('companions-choose');
  await press(choice('Cloudscourge'));
  assert.deepEqual(actions, []);
  assert.match(await page.locator('.buildSide h2').innerText(), /Cloudscourge/);
  await shot('companions-preview');
  await press(button('Evolve into Cloudscourge'));
  await button('Current form').waitFor();
  assert.deepEqual(actions, [{ type: 'petForm', pet: dragon.id, form: 1 }]);
  await press(choice('Hearthdrake'));
  await press(button('Change to Hearthdrake'));
  await button('Current form').waitFor();
  assert.equal(actions.length, 2);
  await pane('Sanctuary');
  assert.match(await page.locator('.buildRail').innerText(), /Hearthdrake[\s\S]*Mature/);
  // A young companion shows what is coming, without a way to take it yet.
  await press(page.locator('.buildRail .buildItem', { hasText: 'Thunder Wolf' }));
  await pane('Training');
  await press(button('Forms'));
  await press(choice('Packrunner'));
  assert.ok(await button('Evolve into Packrunner').isDisabled());
  await fits();
  await shot('companions-young');
}
