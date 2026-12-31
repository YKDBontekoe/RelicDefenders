import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { finds } from '../packages/content/frontier/finds';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { expedition } from './frontier.browser-fixture';
import { galleryEstate } from './frontier.gallery';

async function visit(table: boolean) {
  const label = table ? 'desk' : 'coffer';
  const p = await createPage(label);
  p.setDefaultTimeout(process.env.DEBUG_WEBGPU ? 180000 : 30000);
  const press = (key: string) => p.keyboard.press(key);
  const book = p.getByRole('complementary', { name: 'Castle management' });
  const all = (1 << finds.length) - 1;
  try {
    await start(p, base, table ? 'Astor' : 'Fenn');
    await expedition(p, base, async (store, profile) => {
      const { seed } = await store.frontier.land();
      await store.frontier.change({
        owner: profile.id,
        request: randomUUID(),
        revision: 0,
        kind: table ? 'claim' : 'discover',
        territory: table,
        apply: (owner, now) => {
          const estate = table ? galleryEstate(seed, owner.id, now - 24000, true) : emptyEstate();
          estate.seals = table ? all : all - 1;
          estate.position = table ? { x: 0, z: 12.62 } : { x: -28, z: 12.7 };
          return { estate };
        },
      });
    });
    await trailhead(p);
    if (table) {
      await button(p, /Find unopened treasure/).waitFor();
      await shot(p, 'treasure-desk', 1350);
      await press('f');
      await button(p, /Dismiss treasure trail/).waitFor();
      assert.equal(await p.getByRole('dialog').count(), 0);
      await shot(p, 'treasure-lights', 1150);
      await press('f');
      await button(p, /Find unopened treasure/).waitFor();
      console.log('The completed table lit and dismissed a treasure trail at the same prompt.');
    } else {
      const search = button(p, /Search/);
      await search.waitFor();
      await shot(p, 'treasure-closed', 1700);
      await press('f');
      await search.waitFor({ state: 'detached' });
      await shot(p, 'treasure-opened', 650);
      await press('Tab');
      const opened = button(p, 'Opened · Buried coffer');
      await opened.waitFor();
      assert.ok(await opened.isDisabled());
      await shot(p, 'treasure-map');
      await press('Tab');
      await opened.waitFor({ state: 'detached' });
      console.log('The last seal opened the starter chest and marked the local pin.');
    }
    await press('t');
    await book.getByLabel('Castle records').selectOption({ label: 'Travel' });
    await book.getByText('6/6 seals', { exact: true }).waitFor();
    await book.getByText(/Cartographer’s table unlocked/).waitFor();
    await shot(p, 'treasure-' + label + '-records');
    assert.deepEqual(faults, []);
  } catch (error) {
    await p.screenshot({ path: out + '/treasure-' + label + '-error.png' }).catch(() => {});
    throw error;
  } finally {
    await p.close();
  }
}

try {
  await visit(false);
  await visit(true);
} finally {
  await browser.close();
}
