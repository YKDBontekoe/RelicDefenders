import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { expedition } from './frontier.browser-fixture';
import { courtyard } from './frontier.courtyard';

const p = await createPage('keeper');
p.setDefaultTimeout(process.env.DEBUG_WEBGPU ? 180000 : 30000);
const press = (key: string) => p.keyboard.press(key);
const book = p.getByRole('complementary', { name: 'Castle management' });
const page = (label: string) => book.getByLabel('Castle records').selectOption({ label });
const field = p.locator('.fieldScene');
async function maintain() {
  const mode = (name: string) => p.getByRole('group', { name: name + ' mode' });
  const remove = p.getByText('Dismantle Equipment stand?', { exact: true });
  const count = Number(await field.getAttribute('data-pieces'));
  await press('b');
  await p.locator('.fieldPlacement').waitFor();
  await press('u');
  const repairs = mode('Repair');
  await repairs.getByText(/Restore 54 HP · 1s · 2 gold/).waitFor();
  const gold = Number((await repairs.locator('small').innerText()).match(/(\d+) gold/)![1]);
  await shot(p, 'estate-repair');
  await press('f');
  await repairs.getByText('No damage.').waitFor();
  assert.match(await repairs.innerText(), new RegExp(gold - 2 + ' gold'));
  await press('Delete');
  const demolish = mode('Demolish');
  await demolish.getByText(/Dismantle for 20 gold/).waitFor();
  await press('f');
  await remove.waitFor();
  await shot(p, 'estate-quote');
  await press('Escape');
  await demolish.waitFor();
  assert.equal(Number(await field.getAttribute('data-pieces')), count);
  await press('f');
  await remove.waitFor();
  await press('Enter');
  await p.locator('.fieldScene[data-pieces="' + (count - 1) + '"]').waitFor();
  await press('Escape');
  await demolish.waitFor({ state: 'detached' });
  await press('t');
  await book
    .locator('header')
    .filter({ hasText: String(gold + 18) })
    .waitFor();
  await button(p, 'Close castle').click();
  console.log(
    'Repaired 54 HP for two gold, cancelled a demolition, then recovered 20 gold for dismantling one stand.',
  );
}
try {
  await start(p, base, 'Hollis');
  await expedition(p, base, async (store, profile) => {
    const land = await store.frontier.land();
    await store.frontier.change({
      owner: profile.id,
      request: randomUUID(),
      revision: 0,
      kind: 'claim',
      territory: true,
      apply: (owner, now) => {
        const estate = courtyard(land.seed, owner.id, now, 'raised');
        delete estate.castle!.parts.find((q) => q.kind === 'gatehouse')!.open;
        const rack = estate.castle!.parts.find((q) => q.kind === 'rack')!;
        rack.hp -= 54;
        return { estate };
      },
    });
  });
  await trailhead(p);
  await button(p, /Lower drawbridge/).waitFor();
  await shot(p, 'estate-raised', 2000);
  await press('f');
  await button(p, /Raise drawbridge/).waitFor();
  await shot(p, 'estate-lowered', 1600);
  await p.keyboard.down('w');
  try {
    await p.waitForFunction(
      () => Number(document.querySelector<HTMLElement>('.fieldScene')?.dataset.z) >= -11,
    );
  } finally {
    await p.keyboard.up('w');
  }
  await field.getByText('Gatehouse', { exact: true }).waitFor();
  console.log('Lowered the drawbridge and walked up to the closed gatehouse doors.');
  await shot(p, 'estate-gatehouse', 3000);
  await press('f');
  await p.locator('.trailPrimary').filter({ hasText: 'Close' }).waitFor();
  await shot(p, 'estate-open', 1900);
  await p.keyboard.down('w');
  try {
    await p.waitForFunction(
      () => Number(document.querySelector<HTMLElement>('.fieldScene')?.dataset.z) >= -1,
    );
  } finally {
    await p.keyboard.up('w');
  }
  await button(p, /Display /).waitFor();
  await shot(p, 'estate-interior', 1200);
  await press('f');
  await button(p, /Clear display/).waitFor();
  await shot(p, 'estate-rack', 1400);
  await press('t');
  await page('Production');
  await book.getByText('Uncollected stock').waitFor();
  await shot(p, 'estate-production');
  const collect = button(p, 'Collect all');
  await collect.click();
  await book
    .locator('header')
    .filter({ hasText: /41[34]/ })
    .waitFor();
  assert.equal(await collect.isDisabled(), true);
  await page('Blueprints');
  await p.getByLabel('Design name').fill('Pine Hollow');
  await button(p, 'Save layout').click();
  await button(p, 'Pine Hollow').waitFor();
  await button(p, 'Close castle').click();
  await field.waitFor();
  await maintain();
  assert.deepEqual(faults, []);
  console.log(
    'Opened a gatehouse, crossed its threshold, put a weapon on display, collected one day of production and saved the layout.',
  );
} catch (error) {
  console.error(
    await p
      .locator('.notices')
      .innerText({ timeout: 1500 })
      .catch(() => ''),
    faults,
  );
  await p.screenshot({ path: out + '/estate-error.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
