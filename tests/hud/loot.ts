import assert from 'node:assert/strict';
import { TwistId } from '../../packages/content';
import { victoryFixture } from './resultFixture';
import type { HudControls } from './controls';
import type {} from './preview';

/** A mission with two cores and seven kept items, the best of them Divine. */
function haul(run: string) {
  const data = victoryFixture();
  data.state.config.runId = run;
  data.owner.records[0].runId = run;
  if (data.owner.recycled) data.owner.recycled.run = run;
  const had = new Set(data.prior.items.map((g) => g.id));
  const finds = data.owner.items.filter((g) => !had.has(g.id));
  for (const [i, tier] of [7, 4, 3].entries()) finds[i].tier = tier;
  data.prior.cores = { list: [], fitted: {}, shards: 0 };
  data.owner.cores = {
    list: [TwistId.ScorchedEarth, TwistId.MawsTeeth].map((twist, i) => ({
      id: '0e6f6c5e-5b1c-4f0e-9d4d-1c8f5b0a7a0' + i,
      twist,
      grade: 4 + i,
    })),
    fitted: {},
    shards: 0,
  };
  return { data, best: finds[0].name };
}

/** Play the loot reveal at full speed, then skip it, leave it and switch it off. */
export async function checkLoot({ page, mobile, button, press }: HudControls, out: string) {
  page.setDefaultTimeout(12000);
  const spot = page.locator('.rdSpotlight');
  const skip = button('Skip loot reveal');
  const details = page.locator('.rdFind');
  const open = async (run: string, reduced = false) => {
    const { data, best } = haul(run);
    await page.evaluate(([fixture, still]) => window.hudChecks.showResults(fixture, 'solo', still), [
      data,
      reduced,
    ] as const);
    if (!reduced) await press(button('View report'));
    await press(button('XP & Loot'));
    return best;
  };
  const openLoot = async () => {
    if (!mobile) return;
    // The reveal waits for the tab that shows it.
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.rdTurned').count(), 0);
    await press(button('Loot'));
  };
  const capture = (name: string) =>
    page.screenshot({ path: out + '/loot-' + name + '-' + page.viewportSize()!.width + '.png' });
  const fits = async () =>
    assert.ok(
      await page.locator('.rdLoot').evaluate((panel) => {
        const box = panel.getBoundingClientRect();
        return [...panel.querySelectorAll('.rdSpotName h3, .rdSkip, .lootTools .btn')]
          .filter((node) => node.getClientRects().length)
          .every((node) => {
            const r = node.getBoundingClientRect();
            return r.left >= box.left - 1 && r.right <= box.right + 1 && r.bottom <= box.bottom + 1;
          });
      }),
      'The reveal fits its column',
    );
  await page.evaluate(() => {
    const log: { name: string; sealed: number; details: number }[] = [];
    Object.assign(window, { lootLog: log });
    new MutationObserver(() => {
      const name = document.querySelector('.rdSpotName h3')?.textContent;
      if (name && log.at(-1)?.name !== name)
        log.push({
          name,
          sealed: document.querySelectorAll('.rdSealed').length,
          details: document.querySelectorAll('.rdFind').length,
        });
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });

  const best = await open('loot-play');
  await openLoot();
  await skip.waitFor();
  assert.equal(await page.locator('.rdSealed').count(), 7);
  assert.equal(await details.count(), 0);
  await capture('sealed');
  await page.waitForFunction(() => document.querySelectorAll('.rdSealed').length === 3);
  await fits();
  await capture('middle');
  await page.locator('.rdSpotlight.best').waitFor();
  await page.waitForTimeout(750);
  assert.match(await spot.innerText(), new RegExp('Best find[\\s\\S]*' + best, 'i'));
  await fits();
  await capture('best');
  await details.waitFor();
  assert.match(await details.innerText(), new RegExp(best));
  assert.equal(await skip.count(), 0);
  await page.waitForTimeout(400);
  await capture('settled');
  const log = await page.evaluate(
    () => (window as unknown as { lootLog: { name: string; sealed: number; details: number }[] }).lootLog,
  );
  assert.deepEqual(
    log.map((entry) => entry.sealed),
    [6, 5, 4, 3, 2, 1, 0],
  );
  assert.equal(log[6].name, best);
  assert.ok(log.every((entry) => !entry.details));

  if (mobile) {
    const portrait = page.viewportSize()!;
    for (const [width, height] of [
      [740, 360],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await open('loot-' + width);
      await openLoot();
      await page.locator('.rdSpotlight.best').waitFor();
      await page.waitForTimeout(750);
      await capture('best');
      await fits();
      await press(skip);
    }
    await page.setViewportSize(portrait);
  }

  // The same report opens settled from then on.
  await press(button('Overview'));
  await press(button('XP & Loot'));
  if (mobile) await press(button('Loot'));
  assert.equal(await spot.count(), 0);
  assert.ok(await details.isVisible());

  await open('loot-skip');
  await openLoot();
  await press(skip);
  await details.waitFor();
  assert.equal(await page.locator('.rdSealed').count(), 0);

  // Pressing anything else settles the reveal without swallowing the press.
  await open('loot-press');
  await openLoot();
  await skip.waitFor();
  await press(button('Materials'));
  await page.locator('.rdMaterials').waitFor();
  assert.equal(await skip.count(), 0);

  await open('loot-leave');
  await openLoot();
  await skip.waitFor();
  await press(button('Overview'));
  await page.waitForTimeout(200);
  await press(button('XP & Loot'));
  if (mobile) await press(button('Loot'));
  assert.equal(await spot.count(), 0);

  await open('loot-still', true);
  if (mobile) await press(button('Loot'));
  assert.equal(await skip.count(), 0);
  assert.ok(await details.isVisible());
  console.log(
    'Verified the loot reveal order, skip, interruption and reduced motion at',
    mobile ? 320 : 1280,
  );
}
