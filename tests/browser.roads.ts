import assert from 'node:assert/strict';
import { siteAt } from '../packages/content/frontier/land';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { expedition } from './frontier.browser-fixture';

const p = await createPage('rider');
p.setDefaultTimeout(process.env.DEBUG_WEBGPU ? 180000 : 22000);
const field = p.locator('.fieldScene');
const key = (name: string) => p.keyboard.press(name);
const book = p.getByRole('complementary', { name: 'Castle management' });
async function finishSummon() {
  await p.evaluate(async () => {
    for (let i = 0; i < 8; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}
async function travel() {
  await key('t');
  await book.getByLabel('Castle records').selectOption({ label: 'Travel' });
  await book.getByText('Fast travel', { exact: true }).waitFor();
}
try {
  await start(p, base, 'Kestrel');
  await expedition(p, base, async (store, profile) => {
    const land = await store.frontier.land();
    const q = siteAt(land.seed, { x: 0, z: -4 })!;
    await store.frontier.position(profile.id, { x: q.x, z: q.z - 4 });
  });
  await trailhead(p);
  await button(p, /Unlock fast travel/).waitFor();
  await shot(p, 'roads-hearthcross', 1200);
  await key('f');
  await button(p, /Buy .* material/).waitFor();
  await key('f');
  await p.locator('.fieldScene .trailPrimary:enabled').waitFor();
  await key('m');
  await p.locator('.fieldScene[data-mount="0"]').waitFor();
  await finishSummon();
  await shot(p, 'roads-courser', 400);
  await p.keyboard.down('d');
  try {
    await p.waitForFunction(() => Number(document.querySelector<HTMLElement>('.fieldScene')?.dataset.x) > 19);
    await shot(p, 'roads-riding', 90);
  } finally {
    await p.keyboard.up('d');
  }
  await key('m');
  await p.locator('.fieldScene:not([data-mount])').waitFor();
  await travel();
  await book.locator('header').filter({ hasText: '364' }).waitFor();
  await shot(p, 'roads-travel');
  await button(p, /Greenvale crossroads/).click();
  await p.locator('.fieldScene[data-z="-6"]').waitFor();
  await travel();
  await button(p, 'Frost elk').click();
  await p.locator('.fieldScene[data-mount="1"]').waitFor();
  await finishSummon();
  await shot(p, 'roads-elk', 400);
  await key('m');
  await p.locator('.fieldScene:not([data-mount])').waitFor();
  await travel();
  await p.waitForTimeout(3300);
  await button(p, /Hearthcross/).click();
  await field.waitFor();
  await button(p, /Buy .* material/).waitFor();
  assert.equal(Number(await field.getAttribute('data-z')), -171);
  assert.deepEqual(faults, []);
  console.log(
    'Discovered Hearthcross, traded with the merchant, rode two mounts and returned by fast travel.',
  );
} catch (error) {
  console.error(
    await p
      .locator('.notices')
      .innerText({ timeout: 1500 })
      .catch(() => ''),
    faults,
  );
  await p.screenshot({ path: out + '/roads-error.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
