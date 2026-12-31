import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { siteAt } from '../packages/content/frontier/land';
import { circuitPost } from '../packages/content/frontier/circuits';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { expedition } from './frontier.browser-fixture';

const p = await createPage('rider');
p.setDefaultTimeout(process.env.DEBUG_WEBGPU ? 180000 : 26000);
try {
  await start(p, base, 'Laurel');
  await expedition(p, base, async (store, profile) => {
    const { seed } = await store.frontier.land();
    const town = siteAt(seed, { x: -10, z: -14 })!;
    assert.equal(town.name, 'Thornmere');
    const { x, z } = circuitPost(seed, town);
    const estate = emptyEstate();
    estate.position = { x, z };
    await store.frontier.change({
      owner: profile.id,
      request: randomUUID(),
      revision: 0,
      kind: 'discover',
      apply: () => ({ estate }),
    });
  });
  await trailhead(p);
  await button(p, /Ride the course/).waitFor();
  await shot(p, 'trial-stable', 700);
  await p.keyboard.press('f');
  const timer = p.getByRole('timer', { name: 'Riding trial' });
  await timer.filter({ hasText: 'Bough Circuit' }).waitFor();
  await p.locator('.fieldScene[data-mount="0"]').waitFor();
  // A slow software compositor can spend the entire start window saving a
  // screenshot. Keep the first timed input next to the ride request.
  console.log('Mounted at the stable flag.');
  assert.equal(await p.getByRole('dialog').count(), 0);
  await p.keyboard.down('w');
  try {
    const turn = timer.filter({ hasText: /Gate 2\s*\// });
    await turn.or(p.locator('.fieldScene:not(:has(.circuitClock))')).first().waitFor();
    assert.ok(await turn.isVisible(), 'The rider missed the first arch.');
  } finally {
    await p.keyboard.up('w');
  }
  console.log('Passed the first arch.');
  await shot(p, 'trial-turn', 600);
  await p.keyboard.press('m');
  await p.locator('.fieldScene:not([data-mount])').waitFor();
  await timer.waitFor({ state: 'hidden' });
  await p.keyboard.press('t');
  const book = p.getByRole('complementary', { name: 'Castle management' });
  await book.getByLabel('Castle records').selectOption({ label: 'Travel' });
  const reward = button(p, /Starlight unicorn/);
  assert.ok(await reward.isDisabled());
  assert.match(await reward.innerText(), /0 \/ 6 trials/);
  assert.deepEqual(faults, []);
  console.log(
    'Started at Thornmere, crossed a gold gate, dismounted and verified that an incomplete lap earns no unlock.',
  );
} catch (error) {
  await p.screenshot({ path: out + '/trial-error.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
