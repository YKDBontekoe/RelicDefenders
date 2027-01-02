import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import type { Page } from 'playwright-core';
import { maps, npcs } from '../packages/content';
import { GameStore } from '../packages/db';
import { runeTypes, type Profile, type Realm } from '../packages/progression';
import { unlockCampaign } from './campaign.fixture';
import { drop, reward } from './progress.fixture';
import { account, button, camp, click, field, guest, hero, origin, scenario, text } from './browser.session';

type Step = (label: string) => void;

async function profile(p: Page, realm: Realm = 'eternal') {
  const res = await p.request.post(origin + '/api/session', { headers: { Origin: origin }, data: { realm } });
  assert.ok(res.ok());
  return ((await res.json()) as { profile: Profile }).profile;
}

// All player actions go through the rendered controls. Check the acknowledged
// save as well as the UI. Never log the body or persist a browser profile.
async function save(p: Page, press: () => Promise<unknown>, social = false) {
  const [res] = await Promise.all([
    p.waitForResponse(origin + (social ? '/api/social' : '/api/act')),
    press(),
  ]);
  assert.ok(res.ok());
  const body = await res.json();
  await p.locator('.saving').waitFor({ state: 'hidden' });
  return (social ? body.profile : body) as Profile;
}
const accept = (p: Page, social = false) => save(p, () => p.locator('.modal .btn.gold').click(), social);
// The header includes its hover label in the same element as the balance.
const gold = (p: Page, amount: number) =>
  p
    .locator('header .money')
    .getByRole('group', { name: 'Gold', exact: true })
    .filter({ hasText: new RegExp('^Gold\\s*' + amount.toLocaleString('en-US') + '$') })
    .waitFor();
const refresh = async (p: Page) => {
  await p.reload();
  await p.locator('.campnav').waitFor();
};
const service = async (p: Page, n: number) => {
  const npc = npcs[n];
  await click(p, 'Talk to ' + npc.name);
  const dialogue = p.getByRole('dialog', { name: npc.name });
  await text(dialogue, npc.greeting);
  await click(dialogue, npc.action);
};
async function visit(p: Page, n: number) {
  await click(p, 'Residents & rooms');
  await p.locator('.roomsList .listrow').filter({ hasText: npcs[n].name }).click();
  await click(p, 'Visit ' + npcs[n].name);
  await service(p, n);
}
async function farewell(p: Page) {
  await click(p, 'Back');
  await click(p, 'Farewell');
  await button(p, 'Residents & rooms').waitFor();
}
async function leave(p: Page) {
  await click(p, 'Leave party');
  await click(p.locator('.modal'), 'Leave');
  await p.locator('.campnav').waitFor();
}
async function returnHome(p: Page) {
  await click(p, 'Menu');
  await click(p, 'Return to camp');
  await p.locator('.campnav').waitFor();
}
async function pets(p: Page, step: Step) {
  step('hatching a companion and buying gear and an accessory');
  await click(p, 'Companions');
  await click(p, 'Eggs');
  await click(p, /Spirit Fox/);
  const hatched = await save(p, () => click(p, 'Hatch egg'));
  assert.equal(hatched.pets.length, 2);
  assert.equal(hatched.eggs[2], 0);
  await save(p, () => click(p, 'Assign to Dawn'));
  await save(p, () => click(p, /Bond/));
  await click(p, 'Gear');
  await click(p, /Steel collar/);
  await accept(p);
  await click(p, 'Accessories');
  await text(p.locator('.costRow'), '8 / 4');
  await click(p, 'Scarf');
  const ready = await accept(p);
  assert.equal(ready.heroes[0].pet, ready.pets[1].id);
  assert.deepEqual(ready.pets[1].skills, [0]);
  assert.equal(ready.pets[1].gear, 1);
  assert.equal(ready.pets[1].accessory, 1);
  assert.deepEqual(ready.money, { gold: 345, essence: 55, crystals: 2, valor: 4, shards: 0 });
  await camp(p);
  step('purchasing a selected egg from Mira and returning to the same egg');
  await click(p, 'Companions');
  await click(p, 'Eggs');
  await click(p, /Frost Finch/);
  await click(p, 'Visit Mira for eggs');
  await service(p, 9);
  assert.ok(await button(p, 'New listing').isDisabled());
  assert.ok(await button(p, 'Player exchange').isDisabled());
  await text(p.locator('.marketCard[aria-pressed=true]'), 'Frost Finch');
  await text(p.locator('.costRow'), '345 / 90');
  await text(p.locator('.costRow'), '✓ Enough');
  await click(p, 'Valor styles');
  await text(p.locator('.costRow'), 'Need 21 more Valor Tokens');
  assert.ok(await button(p, 'Insufficient funds').isDisabled());
  await click(p, 'Pet eggs');
  await click(p, /Frost Finch/);
  await click(p, 'Purchase');
  await accept(p);
  await click(p, 'Pet Sanctuary');
  await text(p.locator('.buildSide'), 'Frost Finch');
  const third = await save(p, () => click(p, 'Hatch egg'));
  assert.equal(third.pets[2].kind, 13);
  await click(p, 'Back');
  await farewell(p);
  await returnHome(p);
  await refresh(p);
  await click(p, 'Companions');
  await text(p.locator('.buildSide'), 'Spirit Fox');
  assert.equal(await button(p, /Bond/).getAttribute('aria-pressed'), 'true');
  await click(p, 'Gear');
  assert.equal(await button(p, /Steel collar/).getAttribute('aria-pressed'), 'true');
  await click(p, 'Accessories');
  assert.equal(await button(p, 'Scarf').getAttribute('aria-pressed'), 'true');
  await camp(p);
  step('abandoning a recipe visit without carrying it into the pet catalogue');
  await click(p, 'Codex');
  await p.getByRole('group', { name: 'Codex category' }).getByRole('button', { name: 'Recipes · ' }).click();
  await click(p, /Masterwork/);
  await click(p, 'Open Blacksmith');
  await click(p, 'Talk to ' + npcs[1].name);
  await click(p, 'Farewell');
  await visit(p, 5);
  await text(p.locator('.buildSide'), 'Spirit Fox');
  await farewell(p);
  await returnHome(p);
}

async function starterForge(p: Page, step: Step) {
  step('using the inventory, vault, favorites and saved builds');
  await click(p, 'Inventory');
  await p.locator('.rackSlot').first().waitFor();
  assert.equal(await p.locator('.rackSlot').count(), 16);
  await save(p, () => click(p, 'Lock item'));
  await field(p, 'Storage').selectOption('5');
  assert.equal(await p.locator('.bagSlot').count(), 1);
  await save(p, () => click(p, 'Unlock item'));
  await field(p, 'Storage').selectOption('0');
  await click(p, 'Loadouts');
  await field(p, 'Loadout name').fill('Vanguard');
  const preset = await save(p, () => click(p, 'Save current build'));
  const weapon = preset.heroes[0].gear[0]!;
  assert.equal(preset.heroes[0].loadouts[0].gear[0], weapon);
  await click(p, 'Equipment');
  await save(p, () => p.locator('.rackSlot').first().dragTo(p.locator('.bagGrid')));
  await save(p, () => click(p, 'Store'));
  await field(p, 'Storage').selectOption('3');
  assert.equal(await p.locator('.bagSlot').count(), 1);
  await save(p, () => click(p, 'To bag'));
  await click(p, 'Loadouts');
  await click(p, 'Apply');
  const restored = await accept(p);
  assert.equal(restored.heroes[0].gear[0], weapon);
  await click(p, 'Equipment');
  step('paying for a smith upgrade, protecting a roll and enchanting the weapon');
  await click(p, 'Forge');
  await service(p, 1);
  const forge = async (name: string) => {
    await click(p.locator('.forgeMenu'), name);
    await click(p.locator('.forgeAction'), name);
    return accept(p);
  };
  const raised = await forge('Upgrade');
  assert.equal(raised.items[0].level, 2);
  assert.deepEqual(raised.items[0].affixes, restored.items[0].affixes);
  const lock = p.locator('.buildColumns>.panel:nth-child(2) .buildItem').first();
  const locked = await save(p, () => lock.click());
  const rolled = await forge('Reforge');
  assert.deepEqual(rolled.items[0].affixes[0], locked.items[0].affixes[0]);
  assert.ok(rolled.items[0].affixes[0].locked);
  const enchanted = await forge('Enchant');
  assert.equal(enchanted.items[0].element, 1);
  const styled = await forge('Transmog');
  assert.notEqual(styled.items[0].skin, enchanted.items[0].skin);
  step('socketing a rune, crafting a duplicate, fusing and returning the rune');
  await click(p, 'Rune Lab');
  await save(p, () => click(p, 'Socket'));
  await save(p, () => click(p, 'Remove rune 1'));
  await click(p, 'Craft a rune');
  await click(p, 'Craft Spark');
  await accept(p);
  await click(p, 'Fuse');
  const fused = await accept(p);
  const spark = fused.runes.find((r) => r.level === 2)!;
  assert.ok(spark);
  const fitted = await save(p, () => click(p, 'Socket'));
  assert.ok(fitted.items[0].sockets.includes(spark.id));
  await click(p, 'Back');
  await farewell(p);
  await returnHome(p);
}

async function source(p: Page, step: Step) {
  step('tracing an undiscovered weapon from its Codex entry to the correct mission and merchant');
  await click(p, 'Codex');
  await p.getByRole('group', { name: 'Codex category' }).getByRole('button', { name: 'Weapons · ' }).click();
  await field(p, 'Search names, sources or maps').fill('Sniper rifle');
  await text(p.locator('.buildSide'), 'Undiscovered');
  await click(p, 'Preview model');
  const finish = field(p, 'Model variant');
  await finish.selectOption({ label: 'Divine' });
  await text(p.locator('.buildSide'), 'Undiscovered');
  await save(p, () => click(p, 'Track entry'));
  const tracked = await save(p, () => click(p, 'Target Weapon drops'));
  assert.ok(tracked.tracked.includes('Weapons-2'));
  assert.equal(tracked.target, 0);
  await click(p, maps[2].name);
  await p.getByRole('heading', { name: maps[2].name, exact: true }).waitFor();
  await click(p, 'Back');
  await click(p, /Tracked 1/);
  await text(p.locator('.buildSide'), 'Sniper rifle');
  await click(p, 'Find in Marketplace');
  await service(p, 9);
  await text(p.locator('.marketCard[aria-pressed=true]'), 'Sniper rifle');
  await click(p, 'Purchase');
  const bought = await accept(p);
  assert.ok(bought.discovered.includes('Weapons-2'));
  assert.equal(bought.items.filter((g) => g.weapon === 2).length, 1);
  return bought;
}

async function equipSecondWeapon(page: Page, id: string, step: Step) {
  const weapon = page.locator('.bagSlot[aria-pressed=true]');
  const slot = page.locator('.rackSlot').nth(1);
  await weapon.waitFor();
  assert.ok(
    (await weapon.getAttribute('data-gear')) === id,
    'Open inventory lost the newly purchased weapon',
  );
  await slot.scrollIntoViewIfNeeded();
  await weapon.hover();
  const box = await slot.boundingBox();
  assert.ok(box);
  step('dragging the purchased weapon onto the second weapon slot');
  await page.mouse.down();
  try {
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 6 });
    await page.locator('.rackSlot[data-gear-slot="1"][data-drop="target"]').waitFor();
  } catch (err) {
    await page.mouse.up();
    throw err;
  }
  step('confirming the highlighted drop and checking the saved weapon');
  const next = await save(page, () => page.mouse.up());
  assert.ok(next.items.some((q) => q.id === id && q.location === 'equipped'));
}

async function offerWonWeapon(page: Page, id: string, step: Step) {
  step('selecting the winning rifle for a counteroffer');
  await click(page, 'Edit offer');
  const editor = page.locator('.tradeEdit');
  const equipment = editor.getByRole('combobox', { name: 'Equipment', exact: true });
  await equipment.selectOption(id);
  const update = button(editor, 'Update offer');
  await update.waitFor();
  assert.ok(await update.isEnabled());
  // Focus the rendered button before arming the save wait. Keyboard activation
  // avoids waiting on two stable GPU frames in both players' headquarters.
  const keyboard = process.env.DEBUG_WEBGPU === 'swiftshader';
  if (keyboard) {
    await update.focus();
    assert.ok(await update.evaluate((el) => el === document.activeElement));
  }
  assert.ok((await equipment.inputValue()) === id, 'The winning rifle must stay selected');
  step('submitting the rifle counteroffer');
  return save(
    page,
    async () => {
      if (keyboard) await page.keyboard.press('Enter');
      else await update.click();
      step('checking that the edited offer reserves the rifle and clears both confirmations');
    },
    true,
  );
}

async function exchange(a: Page, b: Page, bought: Profile, step: Step) {
  const rifle = bought.items.find((g) => g.weapon === 2)!;
  step('saving a build with the weapon and restoring the original build');
  await click(a, 'Open inventory');
  assert.equal(await field(a, 'Storage').inputValue(), '0', 'Show purchases outside the saved Vault view');
  await equipSecondWeapon(a, rifle.id, step);
  await click(a, 'Loadouts');
  await field(a, 'Loadout name').fill('Sharpshooter');
  await save(a, () => click(a, 'Save current build'));
  await click(a, 'Apply');
  const reset = await accept(a);
  assert.equal(reset.items.find((g) => g.id === rifle.id)?.location, 'bag');
  await click(a, 'Back');
  step('listing the weapon for auction and opening a private headquarters visit');
  await click(a, 'New listing');
  await click(a, 'Timed auction');
  await click(a, /Sniper rifle/);
  await click(a, 'Publish listing');
  await a.locator('.modal').filter({ hasText: '1 saved loadout' }).waitFor();
  const deposited = await accept(a, true);
  assert.equal(deposited.items.find((g) => g.id === rifle.id)?.location, 'escrow');
  await field(a, 'Personal shop name').waitFor();
  await click(a, 'Quartermaster');
  await click(a, 'Open inventory');
  assert.equal(
    await field(a, 'Storage').inputValue(),
    '3',
    'Keep the earlier Vault preference on a regular visit',
  );
  await click(a, 'Loadouts');
  const unavailable = a.locator('.buildBand').filter({ hasText: 'Sharpshooter' });
  assert.ok(await button(unavailable, 'Apply').isDisabled());
  await click(a, 'Back');
  await farewell(a);
  await click(a, 'Party');
  await guest(b, 'Grove');
  await unlockCampaign([await profile(b)], [0]);
  await refresh(b);
  await click(b, 'Party & friends');
  const code = await b.getByTitle('Copy friend code').locator('b').innerText();
  await field(a, 'Friend code').fill(code);
  await save(a, () => click(a, 'Add friend'), true);
  await click(b, 'Refresh parties');
  await click(b, /Requests · 1/);
  await save(b, () => click(b.locator('.friendsPanel'), 'Accept'), true);
  await click(b, 'Messages');
  await save(a, () => click(a, 'Invite'), true);
  await click(b, 'Refresh parties');
  await click(b.locator('.directThread'), 'Join party');
  await click(a, 'Return');
  await click(b, 'Residents & rooms');
  await text(b, 'Visiting headquarters');
  assert.equal(await button(b, 'Decorate').count(), 0);
  await click(b, 'Explore fortress');
  step('paying the winning bid once and checking the seller payout and sale history');
  await Promise.all([visit(a, 9), visit(b, 9)]);
  await click(a, 'My shop');
  await click(b, 'Player exchange');
  await field(b, 'Search items, shops or players').fill(bought.code);
  await click(b, 'Place bid');
  const bid = await accept(b, true);
  assert.equal(bid.money.gold, 370);
  await text(b.locator('.costRow'), '400 / 100');
  await click(b, 'Buy now');
  const won = await accept(b, true);
  assert.equal(won.money.gold, 300);
  assert.equal(won.items.filter((g) => g.id === rifle.id).length, 1);
  const payout = bought.money.gold + 95;
  await gold(a, payout);
  await click(a, 'Price history');
  await click(a.locator('.marketStock'), /Sniper rifle/);
  const cleared = await profile(a);
  assert.ok(!cleared.items.some((g) => g.id === rifle.id));
  assert.deepEqual(
    cleared.heroes[0].loadouts.map((l) => l.name),
    ['Vanguard'],
  );
  await Promise.all([farewell(a), farewell(b)]);
  step('confirming a party trade, replacing the offer and requiring fresh consent');
  for (const p of [a, b]) await click(p, 'Party');
  await click(b, /Trades/);
  await save(a, () => click(a, 'Trade'), true);
  await click(a, 'Edit offer');
  await a.getByLabel(/Gold ·/).fill('20');
  await save(a, () => click(a, 'Update offer'), true);
  await click(a, 'Confirm');
  await accept(a, true);
  await text(b.locator('.offerSide').filter({ hasText: 'You receive' }), 'Confirmed');
  const escrow = await offerWonWeapon(b, rifle.id, step);
  assert.equal(escrow.items.find((g) => g.id === rifle.id)?.location, 'escrow');
  for (const p of [a, b]) {
    await p.locator('.offerSide summary').filter({ hasText: 'Sniper rifle' }).waitFor();
    assert.equal(await p.locator('.offerSide').getByText('Confirmed').count(), 0);
  }
  step('accepting the new terms separately on both accounts');
  await click(a, 'Confirm');
  await a.locator('.modal').filter({ hasText: 'Sniper rifle' }).waitFor();
  await accept(a, true);
  await text(b.locator('.offerSide').filter({ hasText: 'You receive' }), 'Confirmed');
  await click(b, 'Confirm');
  const sold = await accept(b, true);
  assert.equal(sold.money.gold, 320);
  assert.ok(!sold.items.some((g) => g.id === rifle.id));
  await gold(a, payout - 20);
  const returned = await profile(a);
  assert.equal(returned.items.filter((g) => g.id === rifle.id && g.location === 'bag').length, 1);
  await leave(b);
  await b.context().close();
  await click(a, 'Return');
}

async function position(p: Page, side: 1 | -1) {
  const card = p.locator('.buildInfo');
  await text(card, 'Weapon stand');
  for (const [x, y] of [
    [112, 30],
    [65, 65],
    [103, -73],
    [78, -32],
    [110, 95],
  ]) {
    const px = 640 + side * x;
    const py = 360 + y;
    await p.mouse.move(px, py, { steps: 4 });
    if (side > 0) await p.mouse.wheel(0, 130);
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    if (!(await card.getByText('Valid placement').isVisible())) continue;
    const placed = await save(p, () => p.mouse.click(px, py));
    await text(p, 'Decoration placed');
    await p.keyboard.press('Tab');
    await button(p, 'Residents & rooms').waitFor();
    assert.equal(placed.home.decor.length, 1);
    const d = placed.home.decor[0];
    assert.equal(d.kind, 9);
    assert.equal(d.variant, 2);
    assert.notEqual(d.yaw, 0);
    return d;
  }
  assert.fail('No valid mouse placement');
}

async function home(p: Page, step: Step) {
  step('restoring the Great Hall and customizing the shared atmosphere');
  await click(p, 'Residents & rooms');
  await p.locator('.roomsList .listrow').first().click();
  const benefits = p.locator('.roomUpgrade b');
  assert.deepEqual(await benefits.allTextContents(), ['24 slots', '36 slots']);
  await click(p, 'Restore room');
  assert.match(
    await p.getByRole('dialog', { name: 'Restore Great Hall?' }).innerText(),
    /24 slots → 36 slots/,
  );
  const restored = await accept(p);
  assert.equal(restored.home.rooms[0], 1);
  await text(p, 'Level 1 / 3');
  assert.deepEqual(await benefits.allTextContents(), ['36 slots', '48 slots']);
  await click(p, 'Atmosphere');
  const fields = [
    ['Architecture', '2'],
    ['Time of day', '3'],
    ['Weather', '3'],
    ['Music', '10'],
  ];
  for (const [key, index] of fields) await save(p, () => p.getByLabel(key).selectOption(index));
  step('placing and rotating the collected weapon on a display stand');
  await click(p, 'Decorate');
  await click(p, 'Weapon stand');
  const weapon = p.getByLabel('Weapon');
  await weapon.selectOption('4');
  assert.ok(await button(p, 'Place Weapon stand').isDisabled());
  await weapon.selectOption('2');
  await click(p, 'Place Weapon stand');
  const d = await position(p, 1);
  await click(p, 'Residents & rooms');
  await click(p, 'Decorate');
  await click(p, 'Move Weapon stand');
  const moved = await position(p, -1);
  assert.equal(moved.id, d.id);
  assert.equal(moved.yaw, d.yaw);
  assert.notEqual(moved.x, d.x);
  step('leaving, reloading and revisiting the customized fortress');
  await returnHome(p);
  await refresh(p);
  const saved = await profile(p);
  assert.deepEqual(saved.home.decor, [moved]);
  await click(p, 'Play');
  await click(p, 'Residents & rooms');
  await text(p, 'Level 1 / 3');
  await click(p, 'Atmosphere');
  for (const [key, index] of fields) assert.equal(await p.getByLabel(key).inputValue(), index);
  await click(p, 'Decorate');
  await text(p, 'Sniper rifle · ' + moved.x.toFixed(1) + ', ' + moved.z.toFixed(1));
  await click(p, 'Remove Weapon stand');
  await click(p.locator('.modal'), 'Cancel');
  await button(p, 'Move Weapon stand').waitFor();
  await click(p, 'Explore fortress');
  await returnHome(p);
  return saved;
}

async function realms(p: Page, before: Profile, step: Step) {
  step('switching realms without carrying over the Eternal market, equipment or fortress');
  await account(p);
  await p.locator('.realmChoice').filter({ hasText: 'Seasonal' }).click();
  await hero(p, 'Dusk');
  await refresh(p);
  const season = await profile(p, 'seasonal');
  assert.equal(season.heroes[0].name, 'Dusk');
  assert.equal(season.money.gold, 400);
  assert.equal(season.items.length, 2);
  assert.equal(season.pets.length, 1);
  assert.equal(season.home.decor.length, 0);
  assert.equal(season.home.rooms[0], 0);
  assert.ok(season.collection?.includes('Weapons-2'));
  assert.ok(!season.discovered.includes('Weapons-2'));
  await click(p, 'Codex');
  await p.getByRole('group', { name: 'Codex category' }).getByRole('button', { name: 'Weapons · ' }).click();
  await field(p, 'Search names, sources or maps').fill('Sniper rifle');
  await text(p.locator('.buildSide'), 'Discovered');
  assert.equal(await button(p, 'View owned gear').count(), 0);
  await click(p, 'Find in Marketplace');
  await service(p, 9);
  await click(p, 'Price history');
  await text(p, 'No sales yet');
  await farewell(p);
  await returnHome(p);
  await account(p);
  await p
    .locator('.realmChoice')
    .filter({ hasText: /^Eternal/ })
    .click();
  await p.locator('.campnav').waitFor();
  await refresh(p);
  const after = await profile(p);
  for (const key of ['heroes', 'home', 'money', 'items', 'runes', 'pets', 'tracked'] as const)
    assert.deepEqual(after[key], before[key]);
  await click(p, 'Codex');
  await click(p, /Tracked 1/);
  await click(p, 'View owned gear');
  await p.locator('.bagSlot[aria-pressed=true][aria-label*="Sniper rifle"]').waitFor();
  assert.equal(await field(p, 'Storage').inputValue(), '0');
}

// A separate synthetic mission settlement makes rare recipes reproducible.
// The starter path above uses no fixture rewards. Route this one through the
// real reward processor, including loot rolls, rune XP and duplicate handling.
async function lateRewards(p: Page) {
  const player = await profile(p);
  assert.equal(player.target, 0);
  const seeds = [
    // Six Stormcall pieces, two rings, belt, cape and four relics.
    376, 568, 108, 229, 364, 334, 10, 61, 68, 13, 16, 133, 399, 428,
    // Two compatible legendary weapons, an infusion sacrifice and the five other tiers.
    107, 4, 17, 7, 0, 67, 1726, 43,
    // Three extra legacy materials cover Mythic ascension and masterwork.
    86, 131, 222,
  ];
  const grant = reward(player, {
    xp: 8000,
    gold: 16000,
    essence: 100,
    crystals: 10,
    config: { ...reward(player).config, runId: randomUUID(), difficulty: 5 },
    loot: seeds.map((seed) => drop(player, { id: randomUUID(), seed, bonus: 100 })),
  });
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/relic_ci_[a-f0-9]{16}_game$/);
  const pool = new Pool({ connectionString: url.href });
  try {
    const store = new GameStore(pool);
    await store.settle(player.id, player.realm, grant);
    const saved = await store.settle(player.id, player.realm, grant);
    assert.equal(saved.items.length, player.items.length + seeds.length);
    const items = grant.loot.map((roll) => saved.items.find((item) => item.sourceDrop === roll.id)!);
    assert.equal(new Set(items.map((item) => item.tier)).size, 8);
    return items;
  } finally {
    await pool.end();
  }
}

async function endgame(p: Page, step: Step) {
  step('settling a deterministic test reward twice and equipping all sixteen slots');
  const items = await lateRewards(p);
  await refresh(p);
  await click(p, 'Inventory');
  // The earlier Vault filter survives both the realm switch and the Codex shortcut.
  assert.equal(await field(p, 'Storage').inputValue(), '3');
  await field(p, 'Storage').selectOption('0');
  for (const [i, item] of items.slice(0, 14).entries()) {
    await click(p, item.name + ' · Lv. ' + item.level);
    const dressed = await save(p, () =>
      p
        .locator('.rackSlot')
        .nth(i + 2)
        .click(),
    );
    assert.equal(dressed.heroes[0].gear[i + 2], item.id);
  }
  assert.equal(await p.locator('.rackSlot .itemart').count(), 16);
  await click(p, 'Advanced stats');
  const set = p.locator('.buildSide details').filter({ hasText: 'Stormcall · 6 pieces' });
  await set.waitFor();
  assert.equal(await set.locator('p.leaf').count(), 3);
  await camp(p);
  step('specializing the fused rune that gained combat XP while socketed');
  await click(p, 'Runes');
  await click(p, /Spark · Lv. 10/);
  const spec = runeTypes[2].specs[1].name;
  const specialized = await save(p, () =>
    p.locator('button.buildItem').filter({ hasText: spec }).first().click(),
  );
  const spark = specialized.runes.find((r) => r.kind === 2 && r.level === 10)!;
  assert.equal(spark.spec, 1);
  assert.ok(specialized.items[0].sockets.includes(spark.id));
  await camp(p);
  step('extracting and imprinting a special effect, ascending and unlocking a socket');
  const [weapon, donor, sacrifice, salvage] = items.slice(14);
  await click(p, 'Inventory');
  await click(p, donor.name + ' · Lv. ' + donor.level);
  await click(p, 'Forge');
  await service(p, 1);
  const choose = (name: string) =>
    p.locator('.buildLibrary button.buildItem').filter({ hasText: name }).click();
  const smith = async (name: string, option?: () => Promise<unknown>) => {
    await click(p.locator('.forgeMenu'), name);
    if (option) await option();
    await click(p.locator('.forgeAction'), name);
    return accept(p);
  };
  const extracted = await smith('Extract');
  assert.ok(!extracted.items.some((i) => i.id === donor.id));
  assert.equal(extracted.effects[donor.effects[0]], 1);
  await choose(weapon.name);
  const current = (v: Profile) => v.items.find((g) => g.id === weapon.id)!;
  const imprinted = await smith('Imprint');
  assert.equal(imprinted.effects[donor.effects[0]], 0);
  assert.deepEqual(current(imprinted).effects, donor.effects);
  const raised = await smith('Ascend');
  assert.equal(current(raised).tier, weapon.tier + 1);
  const unlocked = await smith('Unlock socket');
  assert.equal(current(unlocked).sockets.length, weapon.sockets.length + 1);
  step('infusing a higher level and masterworking an affix before salvaging discarded equipment');
  const infused = await smith('Infuse', () =>
    p.getByLabel('Sacrifice a higher-level item').selectOption(sacrifice.id),
  );
  assert.ok(!infused.items.some((item) => item.id === sacrifice.id));
  assert.equal(current(infused).level, sacrifice.level);
  assert.deepEqual(current(infused).affixes, current(unlocked).affixes);
  const bound = await smith('Masterwork');
  assert.ok(current(bound).bound);
  assert.equal(current(bound).affixes[0].masterwork, 1);
  await choose(salvage.name);
  const complete = await smith('Salvage');
  assert.ok(!complete.items.some((i) => i.id === salvage.id));
  assert.equal(complete.money.gold, bound.money.gold);
  assert.equal(complete.money.essence, bound.money.essence + 1 + salvage.tier);
  assert.equal(complete.discovered.filter((id) => id.startsWith('Recipes-')).length, 11);
  await farewell(p);
  await returnHome(p);
  await refresh(p);
  assert.deepEqual(current(await profile(p)), current(complete));
}

await scenario('Collection', async (create, step) => {
  step('creating a new guest with starter resources');
  const a = await create();
  await guest(a, 'Dawn');
  for (const name of ['Gold', 'Essence', 'Rift Crystals', 'Valor Tokens', 'Crown Shards']) {
    const label = a.locator('header .currencyName').filter({ hasText: name });
    await label.locator('..').hover();
    await label.waitFor({ state: 'visible' });
    await a.mouse.move(0, 0);
    await label.waitFor({ state: 'hidden' });
  }
  await pets(a, step);
  await starterForge(a, step);
  step('seeding one zero-payout Campaign win after verifying the guest trade lock');
  await unlockCampaign([await profile(a)], [0]);
  await refresh(a);
  const bought = await source(a, step);
  await exchange(a, await create(), bought, step);
  const before = await home(a, step);
  await realms(a, before, step);
  await endgame(a, step);
});
