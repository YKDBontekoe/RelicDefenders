import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field, sitesNear, villageTrail, type Site } from '../packages/content/frontier/land';
import { rite, wardenAt } from '../packages/content/frontier/trails';
import { tales } from '../packages/content/frontier/tales';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';
import { expedition } from './frontier.browser-fixture';

const p = await createPage('scout');
p.setDefaultTimeout(process.env.DEBUG_WEBGPU ? 180000 : 26000);
const fieldView = p.locator('.fieldScene');
const key = (name: string) => p.keyboard.press(name);
const book = p.getByRole('complementary', { name: 'Castle management' });
const position = async (axis: 'x' | 'z') => Number(await fieldView.getAttribute('data-' + axis));

async function moveTo(axis: 'x' | 'z', target: number, tolerance = 1) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = await position(axis);
    if (Math.abs(current - target) <= tolerance) return;
    const d = Math.sign(target - current);
    const code = axis === 'x' ? (d > 0 ? 'd' : 'a') : d > 0 ? 'w' : 's';
    await p.keyboard.down(code);
    try {
      await p.waitForFunction(
        ({ axis, target, d }) =>
          (Number(document.querySelector<HTMLElement>('.fieldScene')?.dataset[axis]) - target) * d >= -0.73,
        { axis, target, d },
        { timeout: process.env.DEBUG_WEBGPU ? 210000 : 14000 },
      );
    } finally {
      await p.keyboard.up(code);
    }
    await p.waitForTimeout(380);
  }
  assert.ok(Math.abs((await position(axis)) - target) <= tolerance, 'approaching ' + target + ' on ' + axis);
}

async function tour(q: Site) {
  await key('t');
  await book.getByLabel('Castle records').selectOption({ label: 'Travel' });
  await book.getByText('Fast travel', { exact: true }).waitFor();
  await p.waitForTimeout(3180);
  await button(p, new RegExp(q.name)).click();
  await fieldView.waitFor();
  await button(p, /Buy .* material/).waitFor();
  await moveTo('z', q.z - 18, 2);
  await shot(p, 'village-' + q.name.toLowerCase(), 1400);
}

try {
  await start(p, base, 'Hazel');
  let seed = 0;
  const villages: Site[] = [];
  await expedition(p, base, async (store, profile) => {
    seed = (await store.frontier.land()).seed;
    const places = sitesNear(seed, field.spawn, 950).filter((q) => q.kind === 'settlement');
    for (const t of tales) villages.push(places.find((q) => q.name === t.home)!);
    const v = villages[0],
      npc = wardenAt(seed, v);
    const estate = emptyEstate();
    estate.position = { x: npc.x, z: npc.z - 3 };
    estate.waypoints = villages;
    await store.frontier.change({
      owner: profile.id,
      request: randomUUID(),
      revision: 0,
      kind: 'discover',
      territory: false,
      apply: () => ({ estate }),
    });
  });
  await trailhead(p);
  await button(p, /Last Chime/).waitFor();
  await shot(p, 'hearthcross-tamsin', 1800);
  await key('f');
  await button(p, /Light the runes/).waitFor();
  assert.equal(await p.getByRole('dialog').count(), 0);
  await shot(p, 'hearthcross-trail', 1250);
  const v = villages[0],
    q = villageTrail(seed, v).shrine;
  await moveTo('z', v.z - 0.65);
  await key('m');
  await p.locator('.fieldScene[data-mount="0"]').waitFor();
  await moveTo('x', q.x + 5.6, 3);
  await key('m');
  await p.locator('.fieldScene:not([data-mount])').waitFor();
  await shot(p, 'chapel', 1400);
  const stones = rite(seed, q);
  for (const [i, r] of stones.entries()) {
    if (i < 2) await moveTo('x', r.x);
    await moveTo('z', r.z);
    await moveTo('x', r.x);
    await button(p, new RegExp('Light ' + r.name)).waitFor();
    await shot(p, 'chapel-' + r.name.toLowerCase(), 560);
    await key('f');
    await button(p, new RegExp('Light ' + r.name)).waitFor({ state: 'detached' });
  }
  await shot(p, 'chapel-awake', 1400);
  assert.equal(await p.getByRole('complementary').count(), 0);
  await tour(v);
  if (process.env.ALL_VILLAGES === '1') for (const q of villages.slice(1)) await tour(q);
  assert.deepEqual(faults, []);
  console.log(
    'Accepted a village story, walked to the chapel, lit all three runes, and returned by an earned road.',
  );
} catch (error) {
  console.log(
    'Last step',
    await fieldView.getAttribute('data-x', { timeout: 1500 }).catch(() => ''),
    await fieldView.getAttribute('data-z', { timeout: 1500 }).catch(() => ''),
  );
  console.error(
    await p
      .locator('.notices')
      .innerText({ timeout: 1500 })
      .catch(() => ''),
    faults,
  );
  await p.screenshot({ path: out + '/expedition-error.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
