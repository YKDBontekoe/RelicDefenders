import test, { after, before, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { Pool } from 'pg';
import { chromium, type Page } from 'playwright-core';
import { WeaponId } from '../packages/content/ids';
import { GameStore } from '../packages/db';
import { validateStation } from '../apps/server/rooms';
import { initPhysics, Mission } from '../packages/sim';
import { resale, tiers, toLoadout } from '../packages/progression';
import { checkEconomyPanels } from './economy/browser';
import { chromeOptions } from './browser.chrome';
import { campaignWin } from './campaign.fixture';
import { reward } from './progress.fixture';
import { serveCommunity } from './community.fixture';

const options = { skip: !process.env.TEST_DATABASE_URL || !process.env.COMMUNITY_BROWSER, timeout: 120_000 };
const fixture = new AsyncDisposableStack();
let home: string;
before(async () => {
  if (!options.skip) home = await serveCommunity(fixture);
});
after(() => fixture.disposeAsync());

async function community(t: TestContext) {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(url.pathname.endsWith('_test'));
  const pool = new Pool({ connectionString: url.href });
  const store = new GameStore(pool);
  // Stop browser polling before closing the database, including on partial setup.
  const resources = new AsyncDisposableStack();
  t.after(() => resources.disposeAsync());
  resources.defer(() => pool.end());
  await Promise.all([store.migrate(), initPhysics()]);
  const browser = await chromium.launch(chromeOptions());
  resources.defer(() => browser.close());
  const logs: string[] = [];
  const create = async (name: string) => {
    const id = await store.identify(randomUUID(), name);
    const p = await store.act(id, 'eternal', randomUUID(), { type: 'create', classId: 2, name });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const fortress = new Mission({
      runId: randomUUID(),
      seed: 7,
      map: 10,
      mode: 7,
      difficulty: 0,
      modifiers: [],
    });
    t.after(() => fortress.dispose());
    fortress.join(id, name, toLoadout(p));
    let seq = 0;
    await page.exposeFunction('talk', (facility: number) => {
      assert.equal(fortress.action(id, { type: 'visit', facility, requestId: randomUUID() }), null);
      assert.ok(fortress.input(id, { seq: ++seq, x: 0, z: 0, pitch: 0, yaw: 0, interact: true }));
      fortress.step();
      assert.equal(fortress.talkingTo(id), facility);
      return fortress.privateState(id);
    });
    page.setDefaultTimeout(7500);
    page.on('pageerror', (err) => {
      console.error(err.message);
      logs.push(err.message);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text().slice(0, 200));
    });
    await page.route('**/api/*', async (route) => {
      const { action, request, revision } = route.request().postDataJSON();
      const op = route.request().url().split('/').at(-1);
      try {
        const profile = () => store.profile(id, 'eternal');
        if (op === 'act' || op === 'social') validateStation(fortress.talkingTo(id), op, action);
        let json;
        if (op === 'act') json = await store.act(id, 'eternal', request, action);
        else if (op === 'social')
          json = { social: await store.interact(id, 'eternal', request, action), profile: await profile() };
        else if (op === 'session') json = { profile: await profile() };
        else json = { ...(await store.status(id, 'eternal', revision)), online: [], rooms: [] };
        await route.fulfill({ json });
      } catch (e) {
        console.error('Request rejected', String(e).slice(0, 180));
        await route.fulfill({ status: 400, json: { message: String(e).slice(0, 180) } }).catch(() => {});
      }
    });
    return { page, id, code: p.code };
  };
  const a = await create('Nara'),
    b = await create('Ash');
  const base = '.artifacts/community';
  await mkdir(base, { recursive: true });
  const screenshot = async (p: Page, name: string) => {
    await p.evaluate(() => document.fonts.ready);
    // These are inspection views. Layout bounds are read directly from the DOM.
    // Avoid lossless compression of up to 7.4 million pixels on each resize.
    await p.screenshot({ path: base + '/' + name + '.jpg', type: 'jpeg', quality: 95 });
    const over = await p
      .locator(
        '.marketLayout,.marketSide,.marketStock,.community,.skillInspector,.buildColumns,.buildColumns>.panel,.buildRail,.buildSide',
      )
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.scrollWidth > n.clientWidth + 5 || n.scrollHeight > n.clientHeight + 5)
          .map(
            (n) =>
              n.className + ' ' + [n.clientWidth, n.scrollWidth, n.clientHeight, n.scrollHeight].join('/'),
          ),
      );
    assert.deepEqual(over, []);
  };
  const press = (p: Page, name: string | RegExp) =>
    p
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click();
  const settle = async (p: Page) => p.locator('.saving').waitFor({ state: 'hidden' });
  return { store, a, b, home, settle, press, screenshot, logs, base };
}

void test(
  'Vesper checks the conversation, reveals server gear, and restores a purchase on reconnect',
  options,
  async (t) => {
    const { a, store, home, press, screenshot, logs, settle, base } = await community(t);
    const p = a.page;
    const profile = () => store.profile(a.id, 'eternal');
    const result = p.locator('.sealResult h3');
    const buy = async () => {
      await press(p, /Buy seal · 113 gold/);
      await settle(p);
    };
    try {
      await p.goto(home + '#cursed');
      await press(p, 'Helm');
      const odds = p.locator('.sealOdds > b:nth-child(3n)');
      await odds.first().waitFor();
      assert.deepEqual(await odds.allTextContents(), ['15%', '25%', '30%', '18%', '9%', '2.5%', '0.5%']);
      assert.equal(await result.count(), 0);
      await screenshot(p, 'seals');
      const before = await profile();
      await buy();
      await press(p, 'Skip reveal');
      await result.waitFor();
      const first = await profile();
      const item = first.items.find((i) => i.id === first.lastUnseal)!;
      assert.equal(item.merchant?.category, 2);
      assert.equal(await result.innerText(), item.name);
      assert.equal(
        await p.locator('.sealResult .rarityMark').getAttribute('aria-label'),
        tiers[item.tier].name,
      );
      assert.equal(first.money.gold, before.money.gold - 113);
      await screenshot(p, 'reveal');
      await press(p, /Purchase again · 113 gold/);
      await p.getByRole('button', { name: 'Skip reveal' }).waitFor();
      await p.reload();
      await result.waitFor();
      const second = await profile();
      assert.notEqual(second.lastUnseal, item.id);
      assert.equal(await result.innerText(), second.items.find((i) => i.id === second.lastUnseal)?.name);
      assert.equal(second.money.gold, first.money.gold - 113);
      await press(p, 'Equip');
      await settle(p);
      const equipped = await profile();
      assert.ok(equipped.heroes[0].gear.includes(second.lastUnseal!));
      await p.locator('.merchant .listrow').filter({ hasText: item.name }).click();
      await press(p, /Sell · /);
      await p.getByRole('dialog', { name: 'Sell equipment?' }).locator('.btn.gold').click();
      await settle(p);
      const sold = await profile();
      assert.equal(sold.money.gold, equipped.money.gold + resale(item));
      assert.equal(
        sold.items.some((i) => i.id === item.id),
        false,
      );
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.evaluate(() => localStorage.removeItem('rd.settings.2'));
      await p.setViewportSize({ width: 390, height: 844 });
      await p.reload();
      await press(p, 'Gloves');
      await p.locator('.sealOdds').waitFor();
      assert.equal(await p.locator('.merchant .rail').isVisible(), false);
      await screenshot(p, 'seal-portrait');
      await buy();
      await result.waitFor();
      assert.equal(await p.getByRole('button', { name: 'Skip reveal' }).count(), 0);
      await screenshot(p, 'reveal-portrait');
      assert.ok(
        await p
          .locator('.sealPanel')
          .evaluate(
            (n) => n.getBoundingClientRect().right <= innerWidth && n.scrollWidth <= n.clientWidth + 1,
          ),
      );
      await press(p, 'Keep');
      // Forbidden and Exalted buybacks can fund a fourth Wax seal. In that
      // case check the enabled offer too, then select the pricier Silver seal.
      const gold = (await profile()).money.gold;
      if (gold >= 113) {
        assert.ok(await p.getByRole('button', { name: /Buy seal · 113 gold/ }).isEnabled());
        await press(p, /Silver .*180 gold/);
      }
      const price = gold >= 113 ? 180 : 113;
      await p.getByText('You need ' + (price - gold) + ' more gold.').waitFor();
      assert.ok(await p.getByRole('button', { name: /Buy seal/ }).isDisabled());
      assert.deepEqual(logs, []);
    } catch (e) {
      await p.screenshot({ path: base + '/failure-merchant.png' }).catch(() => {});
      throw e;
    }
  },
);

void test('community panels in two browsers against PostgreSQL', options, async (t) => {
  const { store, a, b, home, settle, press, screenshot, logs, base } = await community(t);
  try {
    for (const user of [a, b]) {
      const current = await store.profile(user.id, 'eternal');
      await store.settle(user.id, 'eternal', campaignWin(current));
    }
    await a.page.goto(home);
    await press(a.page, 'Quartermaster');
    await a.page.getByText('Assault rifle').first().waitFor();
    await screenshot(a.page, 'stock');
    for (const [width, height] of [
      [1920, 1080],
      [2560, 1080],
      [5120, 1440],
    ]) {
      await a.page.setViewportSize({ width, height });
      await screenshot(a.page, 'stock-' + width);
    }
    await a.page.setViewportSize({ width: 1280, height: 720 });
    await press(a.page, /Shotgun/);
    await press(a.page, 'Purchase');
    await a.page.locator('.modal .btn.gold').click();
    await settle(a.page);
    await press(a.page, 'New listing');
    await press(a.page, 'Timed auction');
    await press(a.page, /Shotgun/);
    await screenshot(a.page, 'auction');
    await press(a.page, 'Publish listing');
    await a.page.locator('.modal .btn.gold').click();
    await a.page.getByLabel('Personal shop name').waitFor();
    await screenshot(a.page, 'shop');
    await b.page.goto(home);
    await press(b.page, 'Player exchange');
    await b.page.getByLabel('Search items, shops or players').fill(a.code);
    await b.page.getByText('Opening bid', { exact: true }).first().waitFor();
    await screenshot(b.page, 'exchange');
    await press(b.page, 'Place bid');
    await b.page.locator('.modal .btn.gold').click();
    await b.page.getByText(/You hold the highest/).waitFor();
    await press(b.page, 'Buy now');
    await b.page.locator('.modal .btn.gold').click();
    await settle(b.page);
    const won = await store.profile(b.id, 'eternal');
    assert.equal(won.items.length, 3);
    const shotgun = won.items.find((item) => item.weapon === WeaponId.Shotgun && item.location === 'bag');
    assert.ok(shotgun);
    await Promise.all(
      [a, b].map(async (q) => {
        await q.page.goto(home + '#party');
        await q.page.reload();
      }),
    );
    await a.page.getByLabel('Friend code', { exact: true }).fill(b.code);
    await press(a.page, 'Add friend');
    await press(b.page, /Requests/);
    await press(b.page, 'Accept');
    await press(b.page, /Friends/);
    await press(a.page, 'Message');
    await a.page.getByLabel('Message', { exact: true }).fill('Hello from the fortress');
    await press(a.page, 'Send');
    await press(b.page, 'Messages');
    await b.page.getByText('Hello from the fortress').waitFor();
    await screenshot(b.page, 'messages');
    await press(a.page, /Friends/);
    await press(a.page, 'Trade');
    await press(b.page, /Trades/);
    await press(a.page, 'Edit offer');
    await a.page.getByLabel(/Gold ·/).fill('35');
    await screenshot(a.page, 'offer');
    await press(a.page, 'Update offer');
    await press(a.page, 'Confirm');
    await a.page.locator('.modal .btn.gold').click();
    await b.page.getByText('Confirmed', { exact: true }).waitFor();
    await screenshot(b.page, 'trade');
    await press(b.page, 'Edit offer');
    const equipment = b.page.locator('.tradeEdit').getByRole('combobox', { name: 'Equipment', exact: true });
    await equipment.selectOption(shotgun.id);
    assert.ok((await equipment.inputValue()) === shotgun.id);
    await press(b.page, 'Update offer');
    for (const { page } of [a, b]) {
      await page.locator('.offerSide summary').filter({ hasText: 'Shotgun' }).waitFor();
      assert.equal(await page.locator('.offerSide').getByText('Confirmed').count(), 0);
    }
    await press(a.page, 'Confirm');
    await a.page.locator('.modal').filter({ hasText: 'Shotgun' }).locator('.btn.gold').click();
    await b.page.getByText('Confirmed', { exact: true }).waitFor();
    await press(b.page, 'Confirm');
    await b.page.locator('.modal .btn.gold').click();
    await b.page.getByText('Trade complete').waitFor();
    assert.equal((await store.profile(b.id, 'eternal')).money.gold, 335);
    assert.ok((await store.profile(a.id, 'eternal')).items.some((item) => item.id === shotgun.id));
    // Both sides have confirmed the transfer. Stop the buyer's background requests
    // while the seller checks the returned weapon and the rest of the solo panels.
    await b.page.close();
    const p = a.page;
    const check = () => store.profile(a.id, 'eternal');
    const open = async (screen: string, heading: string) => {
      await p.goto(home + '#' + screen);
      await p.reload();
      await p.getByRole('heading', { name: heading, exact: true }).first().waitFor();
    };
    const accept = async () => {
      await p.locator('.modal .btn.gold').click();
      await settle(p);
    };
    await open('inventory', 'Inventory');
    assert.equal(await p.locator('.rackSlot').count(), 16);
    assert.ok(
      await p
        .locator('.bagSlot .itemart')
        .first()
        .evaluate((n) => n.clientHeight > 32),
    );
    await screenshot(p, 'inventory');
    await press(p, 'Lock item');
    await press(p, 'Unlock item');
    await press(p, 'Loadouts');
    await p.getByLabel('Loadout name').fill('First watch');
    await press(p, 'Save current build');
    await press(p, 'Apply');
    await accept();
    assert.equal((await check()).heroes[0].loadouts[0].name, 'First watch');
    await press(p, 'Loot rules');
    await press(p, 'Advanced stats');
    await screenshot(p, 'stats');
    await press(p, 'Item');
    await press(p, 'Equipment');
    const mainHand = p.locator('.rackSlot').first();
    const bag = p.locator('.bagGrid');
    await mainHand.dragTo(bag);
    await settle(p);
    await mainHand.locator('.itemart').waitFor({ state: 'detached' });
    await bag.locator('.bagSlot[aria-pressed=true]').dragTo(mainHand);
    await settle(p);
    await p.evaluate('globalThis.meetResident(1)');
    await press(p, 'Forge');
    await p.locator('.forgeAction').waitFor();
    await screenshot(p, 'forge');
    await p.locator('.forgeAction .btn').click();
    await accept();
    assert.equal((await check()).items[0].level, 2);
    await press(p, 'Reforge');
    await p.locator('.buildColumns>.panel:nth-child(2) .buildItem').first().click();
    await settle(p);
    assert.ok((await check()).items[0].affixes[0].locked);
    await press(p, 'Rune Lab');
    await screenshot(p, 'runes');
    await press(p, 'Socket');
    await press(p, 'Remove rune 1');
    await press(p, 'Craft a rune');
    await press(p, 'Craft Spark');
    await accept();
    await press(p, 'Fuse');
    await accept();
    assert.ok((await check()).runes.some((r) => r.level > 1));
    await open('skills', 'Skills');
    await screenshot(p, 'skills');
    assert.equal(await p.locator('.skillTree').count(), 1);
    assert.equal(await p.locator('.skillNode').count(), 1008);
    const tooltip = p.getByRole('tooltip');
    const skill = (id: number) => p.locator('.skillNode[data-skill="' + id + '"]');
    assert.match(await skill(0).innerText(), /Survival/i);
    await skill(5).hover();
    await tooltip.getByText('+5% Healing').waitFor();
    assert.equal(await p.locator('.hoverRoute circle.planned').count(), 4);
    assert.equal(await tooltip.locator('.skillTotal b').innerText(), '4 points');
    assert.equal(await tooltip.locator('.skillPrice b').first().innerText(), '1 point');
    assert.equal(await skill(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('.skillNode.active').count(), 0);
    await skill(8).hover();
    await tooltip.getByText('-5% Weapon damage').waitFor();
    await tooltip.getByText('3 more points needed').waitFor();
    await skill(60).click();
    await tooltip.waitFor({ state: 'hidden' });
    await p.locator('.skillDetail').getByText('+4% Defense power').waitFor();
    await p.locator('.skillNode').nth(5).click();
    await p.getByText('Includes 3 earlier skills').click();
    await press(p, 'Learn · 4 points');
    await skill(5).hover();
    await tooltip.getByText('In your plan').waitFor();
    assert.equal(await tooltip.locator('.skillTotal b').innerText(), '0 points');
    await skill(8).hover();
    assert.equal(await tooltip.locator('.skillTotal b').innerText(), '5 points');
    await p.getByText('My build · 4 skills').click();
    assert.match(await p.locator('.skillInspector .buildItem').innerText(), /\+5% Regeneration/);
    assert.deepEqual((await check()).heroes[0].skills, []);
    await press(p, 'Learn path · 2 points');
    await p.getByText('My build · 6 skills').waitFor();
    await p.getByText('Tree 0.4% complete · 6 / 1,248 points').waitFor();
    await p.getByText('How to earn points').click();
    await p.getByText('2 more at level 10').waitFor();
    await screenshot(p, 'skills-points');
    await p.setViewportSize({ width: 390, height: 844 });
    await screenshot(p, 'skills-points-phone');
    await press(p, 'Toggle skill details');
    await screenshot(p, 'skills-points-phone-open');
    await press(p, 'Toggle skill details');
    await p.setViewportSize({ width: 1280, height: 720 });
    await press(p, 'Discard pending changes');
    await press(p, 'Show whole tree');
    await p.locator('.skillWorld[data-detail="far"]').waitFor({ state: 'attached' });
    await screenshot(p, 'skills-overview');
    await press(p, 'Center on hero');
    const search = p.getByLabel('Search all skills and stats');
    await search.fill('Gravity well');
    assert.ok(await p.getByRole('button', { name: 'Learn · 8 points' }).isDisabled());
    await p.getByText('You need 2 more points.').waitFor();
    await store.settle(
      a.id,
      'eternal',
      reward(await check(), { result: 'checkpoint', key: 'study', xp: 2000, loot: [], bosses: [] }),
    );
    await open('skills', 'Skills');
    await press(p, 'Learn · 1 point');
    await search.fill('Gravity well');
    await press(p, 'Learn · 8 points');
    await screenshot(p, 'skills-cross');
    await press(p, 'Apply skills');
    await accept();
    await press(p, 'Equip');
    await settle(p);
    assert.equal((await check()).heroes[0].defenses[0], 7);
    await open('skills', 'Skills');
    assert.equal(await p.locator('.skillNode.active').count(), 8);
    await p.getByText('My build · 8 skills').click();
    assert.equal(await p.locator('.skillInspector .buildItem').count(), 5);
    await open('pets', 'Pet Sanctuary');
    await screenshot(p, 'pets');
    await press(p, /Bond/);
    await settle(p);
    assert.deepEqual((await check()).pets[0].skills, [0]);
    await press(p, 'Eggs');
    await press(p, /Spirit Fox/);
    await screenshot(p, 'eggs');
    await press(p, 'Hatch egg');
    await press(p, 'Assign to Nara');
    await settle(p);
    const adopted = await check();
    assert.equal(adopted.heroes[0].pet, adopted.pets[1].id);
    await open('codex', 'Codex');
    await screenshot(p, 'codex');
    await press(p, 'Track entry');
    await settle(p);
    await press(p, /Target Weapon drops/);
    await settle(p);
    assert.equal((await check()).target, 0);
    await p
      .getByRole('group', { name: 'Codex category' })
      .getByRole('button', { name: 'Uniques · ' })
      .click();
    await p.getByLabel('Search names, sources or maps').fill('Shardspitter');
    await press(p, 'Preview model');
    await screenshot(p, 'unique');
    await press(p, 'Lantern Quarry');
    await p.getByRole('heading', { name: 'World map' }).waitFor();
    await p.getByRole('heading', { name: 'Lantern Quarry' }).waitFor();
    await open('codex', 'Codex');
    await p
      .getByRole('group', { name: 'Codex category' })
      .getByRole('button', { name: 'Recipes · ' })
      .click();
    await press(p, /Masterwork/);
    await p.evaluate('globalThis.meetResident(1)');
    await press(p, 'Open Blacksmith');
    await p.getByLabel('Affix', { exact: true }).waitFor();
    await open('challenges', 'Challenges');
    await screenshot(p, 'challenges');
    await press(p, /A spark at dusk/);
    await press(p, 'Claim reward');
    await settle(p);
    assert.ok((await check()).challenges.find((c) => c.id === 'career-heroes')?.claimed);
    await press(p, /Daily.*\//);
    await press(p, 'Pin challenge');
    await settle(p);
    const pinned = (await check()).pinned;
    assert.equal(pinned.length, 1);
    await press(p, /Reroll ·/);
    await accept();
    assert.notEqual((await check()).pinned[0], pinned[0]);
    assert.equal((await check()).rerolls, 0);
    await screenshot(p, 'daily');
    assert.deepEqual(logs, []);
  } catch (e) {
    for (const { page, id } of [a, b])
      await page.screenshot({ path: base + '/failure-' + id + '.png' }).catch(() => {});
    throw e;
  }
});

void test(
  'appearance reset requires confirmation and only saving changes the persisted hero',
  options,
  async (t) => {
    const { a, store, home, press, screenshot, logs, settle, base } = await community(t);
    const p = a.page;
    const check = () => store.profile(a.id, 'eternal');
    try {
      await p.goto(home + '#roster');
      await p.getByRole('heading', { name: 'Hero roster' }).waitFor();
      await press(p, 'Customize');
      await press(p, 'Style');
      const aura = p.getByRole('combobox', { name: 'Aura' });
      const trail = p.getByRole('combobox', { name: 'Trail' });
      for (const select of [aura, trail]) {
        assert.deepEqual(await select.locator('option:enabled').allTextContents(), ['Off']);
        assert.equal(await select.locator('option:disabled').count(), 5);
      }
      await screenshot(p, 'style-locked');
      await store.settle(a.id, 'eternal', reward(await check(), { bosses: [0, 1], loot: [] }));
      // The unlock arrives with the game's ordinary refresh, up to 12 seconds apart on this screen.
      await aura
        .locator('option:enabled', { hasText: 'Ember' })
        .waitFor({ state: 'attached', timeout: 15_000 });
      await aura.selectOption({ label: 'Ember' });
      await trail.selectOption({ label: 'Grove' });
      await screenshot(p, 'style-unlocked');
      const reset = p.getByRole('dialog', { name: 'Reset appearance?' });
      const nameField = p.locator('.heroform input[maxlength]');
      const heroName = await nameField.inputValue();
      await press(p, 'Reset look');
      await reset.waitFor();
      await screenshot(p, 'reset-appearance');
      assert.deepEqual([await aura.inputValue(), await trail.inputValue()], ['1', '4']);
      await reset.locator('button[data-pad-dismiss]').click();
      await reset.waitFor({ state: 'hidden' });
      assert.deepEqual([await aura.inputValue(), await trail.inputValue()], ['1', '4']);
      await press(p, 'Reset look');
      await reset.getByRole('button', { name: 'Reset appearance', exact: true }).click();
      await reset.waitFor({ state: 'hidden' });
      assert.deepEqual([await aura.inputValue(), await trail.inputValue()], ['0', '0']);
      assert.equal(await nameField.inputValue(), heroName);
      await aura.selectOption({ label: 'Ember' });
      await trail.selectOption({ label: 'Grove' });
      await press(p, 'Save appearance');
      await p.getByRole('heading', { name: 'Hero roster' }).waitFor();
      const { appearance } = (await check()).heroes[0];
      assert.deepEqual([appearance.aura, appearance.trail], [1, 4]);
      await press(p, 'Customize');
      await press(p, 'Style');
      assert.deepEqual([await aura.inputValue(), await trail.inputValue()], ['1', '4']);
      await press(p, 'Reset look');
      await reset.getByRole('button', { name: 'Reset appearance', exact: true }).click();
      assert.deepEqual([await aura.inputValue(), await trail.inputValue()], ['0', '0']);
      const saved = (await check()).heroes[0];
      assert.deepEqual(saved.appearance, appearance);
      await press(p, 'Save appearance');
      await settle(p);
      await p.getByRole('heading', { name: 'Hero roster' }).waitFor();
      const restored = (await check()).heroes[0];
      assert.deepEqual([restored.appearance.aura, restored.appearance.trail], [0, 0]);
      assert.equal(restored.name, saved.name);
      assert.deepEqual(restored.gear, saved.gear);
      assert.deepEqual(logs, []);
    } catch (e) {
      await p.screenshot({ path: base + '/failure-appearance.png' }).catch(() => {});
      throw e;
    }
  },
);

void test('economy panels and a timed hundred-item inventory against PostgreSQL', options, async (t) => {
  await checkEconomyPanels(await community(t));
});

void test(
  'Quartermaster purchases open the new item without replacing the saved Vault view',
  options,
  async (t) => {
    const { a, store, home, press, settle, logs } = await community(t);
    const p = a.page;
    const storage = p.getByLabel('Storage', { exact: true });
    const search = p.getByLabel('Search gear or stat');
    await p.goto(home + '#inventory');
    await storage.selectOption('3');
    await search.fill('old filter');
    await p.goto(home + '#market');
    await p.reload();
    await press(p, 'Quartermaster');
    await press(p, /Shotgun/);
    await press(p, 'Purchase');
    await p.locator('.modal .btn.gold').click();
    await settle(p);
    const bought = await store.profile(a.id, 'eternal');
    const weapon = bought.items.at(-1)!;
    assert.equal(weapon.location, 'bag');
    await press(p, 'Open inventory');
    await storage.waitFor();
    assert.equal(await storage.inputValue(), '0', 'a direct purchase should open all storage');
    assert.equal(await search.inputValue(), '');
    const selected = p.locator('.bagSlot[aria-pressed=true]');
    await selected.waitFor();
    assert.ok((await selected.getAttribute('data-gear')) === weapon.id);
    await p.goto(home + '#inventory');
    await p.reload();
    assert.equal(await storage.inputValue(), '3');
    assert.equal(await search.inputValue(), 'old filter');
    assert.deepEqual(logs, []);
  },
);
