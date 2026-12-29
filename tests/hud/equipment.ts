import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { weapons } from '../../packages/content';
import { canonicalSlots, slotNames, tiers } from '../../packages/progression/catalog';
import { previewLoot, type Gear } from '../../packages/progression';
import { drop } from '../progress.fixture';
import type { raidHud } from './fixture';
import type {} from './preview';

type Scene = ReturnType<typeof raidHud>['prep'];

// Exercise all the families and stack a lock, an equipped check, a listing or
// a vault icon alongside different lengths of level and all eight rarities.
function inventory(fixture: Scene) {
  const scene = structuredClone(fixture);
  const p = scene.owner,
    h = p.heroes[0],
    starter = p.items[0];
  const items: Gear[] = [];
  h.level = 50;
  for (const slot of canonicalSlots) {
    for (const weapon of slot ? [-1] : weapons.keys()) {
      const i = items.length;
      const equipped = slot || weapon < 2;
      const gear: Gear = {
        ...starter,
        id: 'item-' + i,
        name: weapon < 0 ? slotNames[slot] : weapons[weapon].name,
        weapon,
        slot,
        tier: (i + 7) % tiers.length,
        level: i === 2 ? 100 : i % 4 === 0 ? 9 : 50 - i,
        starter: false,
        favorite: i % 6 === 2,
        location: equipped ? 'equipped' : i === 3 ? 'vault' : i === 4 ? 'escrow' : 'bag',
      };
      if (equipped) h.gear[slot || weapon] = gear.id;
      items.push(gear);
    }
  }
  p.items = items.reverse();
  return scene;
}

/** A spread of real seeded rolls with the pickup positioned beside the
 * hero, making the marker and all five grades legible from the chase view. */
async function fieldDrops(p: Page, fixture: Scene, out: string) {
  const scene = structuredClone(fixture);
  const { owner, info, state } = scene;
  const hero = state.players[0];
  state.players = [hero];
  state.config.difficulty = 6;
  const seeds = [54136, 216052, 3637, 521, 24]; // Hammer, scythe, bow, sword and shield, minigun
  info.drops = seeds.map((n, i) => ({
    x: hero.x + [1.65, -1.59, 3.08, -3.2, 4.76][i],
    y: hero.y,
    // Place the last roll a row back so it forms a separate two-metre pile.
    z: hero.z + (i === 4 ? 3.16 : 2.06),
    loot: drop(owner, {
      seed: n,
      source: 'enemy',
      id: 'field-' + n,
      bonus: 0,
      roll: { level: 97, target: 0, pity: 0, sense: 'seeker', strength: 97 },
    }),
  }));
  const items = info.drops.map((d) => previewLoot(owner, d.loot, state.config.difficulty));
  assert.deepEqual(
    items.map((g) => g.tier),
    [7, 6, 5, 4, 3],
  );
  assert.deepEqual(
    items.map((g) => g.weapon),
    [12, 11, 5, 13, 3],
  );
  info.pickupIds = info.drops.slice(0, 2).map((d) => d.loot.id);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate((data) => window.hudChecks.show('play', data), scene);
  assert.equal(await p.locator('.pickup h3').innerText(), items[0].name);
  await p.evaluate(() => window.hudChecks.paint(1, false, true));
  await p.screenshot({ path: out + '/field-drops.png', animations: 'disabled' });
}
async function inspectItems() {
  const sheets = new Set<string>(),
    errors: string[] = [];
  const slots = document.querySelectorAll<HTMLButtonElement>('.bagSlot');
  const tabs = document.querySelector<HTMLElement>('.inventoryTabs .tabs')!;
  if (tabs.scrollWidth > tabs.clientWidth + 1) errors.push('Storage tabs overflow');
  for (const slot of slots) {
    const art = slot.querySelector<HTMLElement>('.equipment')!;
    const b = slot.getBoundingClientRect(),
      a = art.getBoundingClientRect();
    if (slot === slots[0]) {
      const panel = slot.closest('.buildRail')!.getBoundingClientRect();
      const grid = slot.parentElement!.getBoundingClientRect();
      if (b.top < Math.max(panel.top, grid.top) || b.bottom > Math.min(panel.bottom, grid.bottom))
        errors.push('First row of inventory clipped at ' + b.bottom);
      if (innerWidth >= 1280 && slots[slots.length - 1].getBoundingClientRect().bottom > grid.bottom)
        errors.push('Last row of the equipment gallery clipped');
    }
    const status = slot.querySelectorAll('.rarityMark, .gearLevel, :scope > svg');
    const upgrade = slot.querySelector('.upgradeMark')?.getBoundingClientRect();
    if (upgrade && (upgrade.left < b.left || upgrade.top < b.top || upgrade.bottom > a.top + a.height / 2))
      errors.push(slot.ariaLabel + ' upgrade marker');
    if (a.width < b.width - 3 || a.width < 32 || Math.abs(a.width - a.height) > 1 || status.length < 2)
      errors.push(slot.ariaLabel + ' art ' + a.width + 'x' + a.height);
    let last = b.left;
    for (const node of status) {
      const r = node.getBoundingClientRect();
      if (
        r.left < last - 0.1 ||
        r.right > b.right + 0.1 ||
        r.top < a.bottom - 0.5 ||
        r.bottom > b.bottom + 0.5 ||
        r.height < 1
      )
        errors.push(
          slot.ariaLabel +
            ' ' +
            node.getAttribute('class') +
            ' ' +
            [r.left - last, r.top - a.bottom, b.bottom - r.bottom].join(' '),
        );
      last = r.right;
    }
    sheets.add(getComputedStyle(art).backgroundImage);
  }
  await Promise.all(
    [...sheets].map(async (url) => {
      const image = new Image();
      image.src = url.slice(5, -2);
      await image.decode();
    }),
  );
  return { count: slots.length, sheets: sheets.size, errors };
}

export async function checkEquipment(p: Page, fixture: Scene, out: string, mobile: boolean, render: boolean) {
  const scene = inventory(fixture);
  const resolutions = mobile
    ? [
        [320, 568],
        [390, 844],
        [844, 390],
        [768, 1024],
      ]
    : [
        [1280, 720],
        [1440, 900],
        [2560, 1080],
      ];
  for (const [width, height] of resolutions) {
    await p.setViewportSize({ width, height });
    await p.evaluate((data) => window.hudChecks.show('inventory', data), scene);
    await p.locator('.bagSlot').first().waitFor();
    const { count, sheets, errors } = await p.evaluate(inspectItems);
    if (render) {
      const stats = await p.evaluate((touch) => window.hudChecks.paint(1, false, !touch), mobile);
      assert.equal(stats.samples, mobile ? 1 : 4);
    }
    const name = 'equipment-' + width;
    await p.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' });
    console.log(name, count, sheets, errors.slice(0, 3));
    assert.equal(count, 25);
    assert.equal(sheets, 5);
    assert.deepEqual(errors, []);
  }
  const last = p.locator('.bagSlot').last();
  await p.locator('.bagSlot .upgradeMark').first().waitFor();
  await last.click();
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  if (render && !mobile) await fieldDrops(p, fixture, out);
}
