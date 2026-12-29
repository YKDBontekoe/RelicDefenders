import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import type {} from './preview';
import { victoryFixture } from './resultFixture';

type Report = Parameters<Window['hudChecks']['showResults']>;

/** Exercise the real footer and vote at phone, landscape, tablet and desktop sizes. */
export async function checkResults(p: Page, data: Report[0], out: string, gpu = false) {
  const show = (variant: Report[1]) =>
    p.evaluate(([state, type]) => window.hudChecks.showResults(state, type), [data, variant] as const);
  const action = (name: string) => p.getByRole('button', { name, exact: true });
  const home = action('Return to Headquarters');
  await show('solo');
  assert.equal(await home.count(), 0);
  assert.ok(await action('Play again').isEnabled());
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [1024, 768],
    [1280, 720],
    [2560, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await show(width === 844 ? 'leader' : 'member');
    assert.ok(await home.isEnabled());
    assert.ok(await action('Return to camp').isEnabled());
    assert.ok(await action('World map').isEnabled());
    assert.ok(await action('Vote to replay').isEnabled());
    const visible = await home.evaluate((el) => {
      const { x, y, right, bottom } = el.getBoundingClientRect();
      return (
        x >= 0 &&
        y >= 0 &&
        right <= innerWidth + 1 &&
        bottom <= innerHeight + 1 &&
        el.scrollWidth <= el.clientWidth + 1
      );
    });
    assert.ok(visible, 'Party return button fits at ' + width + '×' + height);
    if (width === 320 || width === 1280)
      await p.screenshot({ path: out + '/report-' + width + '.png', animations: 'disabled' });
    await show('vote');
    assert.ok(await home.isDisabled());
    assert.ok(await action('Accept').isEnabled());
    assert.ok(await action('Decline').isEnabled());
    assert.match(await p.locator('.vote').innerText(), /Return to Headquarters together\?/);
  }
  console.log('Verified solo and party report actions, including the return vote, at six viewport sizes');
  await checkDetails(p, out, gpu);
  await checkReveal(p);
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate((fixture) => window.hudChecks.showBrowser(fixture), data);
  const rows = p.locator('.partyBrowser .playerCard');
  assert.equal(await rows.count(), 4);
  assert.ok(await action('Full').isDisabled());
  assert.ok(await action('Closed').isDisabled());
  await p
    .locator('.partyMain')
    .screenshot({ path: out + '/party-browser-fixture.png', animations: 'disabled' });
  const search = p.getByLabel('Find a party');
  await search.fill('cedar');
  await action('Join').waitFor();
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /First Light/);
  await search.fill('');
  await p.getByLabel('Available slots').selectOption('3');
  assert.equal(await rows.count(), 1);
  assert.match(await rows.innerText(), /Lantern Court/);
}

async function inspectMap(p: Page, gpu: boolean) {
  const layer = (name: string) => p.locator('.rdMapLegend').getByRole('button', { name, exact: true });
  assert.equal(await p.locator('.rdTowerPin[aria-pressed="true"]').count(), 2);
  if (gpu) {
    // The projected pins receive hit regions on the first rendered frame.
    await layer('Routes').click();
    assert.equal(await layer('Routes').getAttribute('aria-pressed'), 'false');
    const gate = p.getByRole('button', { name: 'Gate 1', exact: true });
    await gate.click();
    assert.equal(await gate.getAttribute('aria-pressed'), 'true');
    assert.equal(await layer('Routes').getAttribute('aria-pressed'), 'true');
    await layer('Gate').click();
    assert.equal(await gate.count(), 0);
    await layer('Gate').click();
    assert.equal(await gate.getAttribute('aria-pressed'), 'false');
    await p.getByRole('button', { name: /^Mortar · Tier/ }).click();
    assert.equal(await p.locator('.rdTowerPin[aria-pressed="true"]').count(), 1);
    assert.match(await p.locator('.rdMapCaption').innerText(), /Mortar.*38 kills/);
  }
  await layer('Defense').click();
  assert.equal(await p.locator('.rdTowerPin, .rdMapCaption').count(), 0);
  await layer('Defense').click();
  assert.equal(await p.locator('.rdTowerPin').count(), 7);
  await layer('Heartstone').click();
  assert.equal(await p.locator('.rdHeartPin').count(), 0);
  await layer('Heartstone').click();
  assert.equal(await p.locator('.rdHeartPin').count(), 1);
  await layer('Kill density').click();
  assert.equal(await layer('Kill density').getAttribute('aria-pressed'), 'false');
  await layer('Kill density').click();
}

async function inspectParty(p: Page) {
  const roster = p.locator('.rdRoster');
  const selected = roster.locator('[aria-pressed="true"]');
  assert.match(await selected.innerText(), /Isen/);
  assert.ok(await selected.getByText('You', { exact: true }).isVisible());
  assert.equal(await roster.locator('tbody tr').count(), 4);
  assert.match(await p.locator('.rdHealth').innerText(), /177,730 damage/);
  const kills = roster.getByRole('button', { name: 'Kills' });
  const first = roster.locator('tbody tr').first();
  await kills.click();
  assert.match(await first.innerText(), /Lyra/);
  await kills.click();
  assert.match(await first.innerText(), /Bram/);
  assert.match(await selected.innerText(), /Isen/);
  const bolt = p.locator('.rdTowers').getByRole('button', { name: 'Bolt turret' });
  assert.equal(await bolt.getAttribute('aria-pressed'), 'true');
  await bolt.click();
  assert.equal(await p.locator('.rdTowerPin[aria-pressed="true"]').count(), 0);
  await bolt.click();
  assert.equal(await p.locator('.rdTowerPin[aria-pressed="true"]').count(), 2);
  await first.getByRole('button').click();
  assert.match(await selected.innerText(), /Bram/);
  assert.equal(await p.locator('.rdTowerPin[aria-pressed="true"][aria-label^="Bolt turret"]').count(), 0);
  assert.match(await p.locator('.rdTowers').innerText(), /Spike trench/);
  const details = p.getByRole('button', { name: 'Detailed statistics' });
  await details.click();
  assert.match(await p.locator('.rdDetailStats').innerText(), /37,740 damage/);
  await p.getByLabel('Comparison metric').selectOption({ label: 'Revives' });
  assert.match(await p.locator('.rdDetailStats').innerText(), /Party total · 6/);
  await details.click();
  const timeline = p.getByLabel('Inspect damage timeline');
  await timeline.press('End');
  assert.equal(await timeline.inputValue(), '64');
  assert.match((await timeline.getAttribute('aria-valuetext'))!, /10:40 – 10:45/);
  assert.ok(await p.locator('.rdChart i').evaluateAll((bars) => bars.some((el) => el.clientHeight > 0)));
  await roster.getByRole('button', { name: /Isen/ }).click();
  if ((await bolt.getAttribute('aria-pressed')) !== 'true') await bolt.click();
}

async function inspectLoot(p: Page) {
  const items = p.locator('.rdGallery button');
  assert.equal(await items.count(), 7);
  assert.match(await p.locator('.rdFind').innerText(), /Sunstrider Boots/);
  await items.nth(1).click();
  assert.equal(await items.nth(1).getAttribute('aria-pressed'), 'true');
  assert.match(await p.locator('.rdFind').innerText(), /Starweave Gauntlets/);
  await p.getByRole('button', { name: 'Salvaged (2)' }).click();
  assert.equal(await p.locator('.rdLoot .recycled').count(), 2);
  await p.getByRole('button', { name: 'Materials', exact: true }).click();
  assert.ok(await p.locator('.rdMaterials > div').count());
  await p.getByRole('button', { name: 'Kept (7)' }).click();
  assert.equal(await items.nth(1).getAttribute('aria-pressed'), 'true');
}

async function checkDetails(p: Page, out: string, gpu: boolean) {
  const data = victoryFixture();
  const action = (name: string) => p.getByRole('button', { name, exact: true });
  for (const [width, height] of [
    [1440, 900],
    [2560, 1080],
    [1280, 720],
    [844, 390],
    [390, 844],
  ]) {
    const mobile = width < 900;
    const capture = async (label: string) => {
      await p.mouse.move(0, 0);
      await p.screenshot({ path: out + '/victory-' + label + '-' + width + '.png', animations: 'disabled' });
    };
    await p.setViewportSize({ width, height });
    await p.evaluate((fixture) => window.hudChecks.showResults(fixture, 'member'), data);
    await action('Overview').click();
    if (mobile) await action('Map').click();
    await p.locator('.rdMapViewport').waitFor();
    if (gpu) await p.evaluate(() => window.hudChecks.paint(1, true));
    await capture('overview');
    if (mobile) {
      await action('Party').click();
      await p.locator('.rdStats').waitFor();
      await capture('party');
    }
    if (width === 1440) {
      await inspectMap(p, gpu);
      await inspectParty(p);
    }
    await action('XP & Loot').click();
    if (mobile) await action('Experience').click();
    assert.match(await p.locator('.rdXpHero').innerText(), /\+625 XP/);
    const progress = await p.locator('.rdXp').innerText();
    for (const text of ['Bolt turret', 'Mechanical Owl', 'Cinder', '+710 XP', '+459 XP', '+157 XP'])
      assert.ok(progress.includes(text), text + ' should appear in XP earned');
    await capture('rewards');
    if (mobile) {
      await action('Loot').click();
      await p.locator('.rdGallery').waitFor();
      await capture('loot');
    }
    if (width === 390) await inspectLoot(p);
  }
  console.log('Verified victory scoreboard, defense selection, timeline, progression and retained loot');
}

async function checkReveal(p: Page) {
  const data = victoryFixture();
  const id = 'animation';
  data.state.config.runId = id;
  data.owner.records[0].runId = id;
  // The regional boss still counts if the designated drop is absent from the private window.
  data.state.bossCount = 1;
  data.info.banked = data.info.banked.filter((l) => l.boss < 0);
  const action = (name: string) => p.getByRole('button', { name, exact: true });
  await p.setViewportSize({ width: 1280, height: 720 });
  const pending = structuredClone(data);
  pending.owner = pending.prior;
  pending.info.banked = [];
  delete pending.info.secured;
  const show = (state: typeof data) =>
    p.evaluate((f) => window.hudChecks.showResults(f, 'member', false), state);
  await show(pending);
  await action('View report').waitFor();
  await p.keyboard.press('Enter');
  await p.locator('.rdMapViewport').waitFor();
  await action('XP & Loot').click();
  assert.equal(await action('Skip XP animation').count(), 0);
  assert.match(await p.locator('.rdBanked').innerText(), /Saving/);
  // Hold the 1.8 s reveal open while slower software adapters paint the new gear.
  const now = Date.now();
  await p.clock.install({ time: now });
  await p.clock.pauseAt(now + 10000);
  const settled = show(data);
  const skip = action('Skip XP animation');
  await skip.waitFor({ timeout: 10000 });
  await p.clock.runFor(250);
  await skip.click({ timeout: 10000 });
  await p.clock.resume();
  await settled;
  assert.match(await p.locator('.rdXpHero').innerText(), /105 \/ 180 XP/);
  await action('Overview').click();
  assert.match(await p.locator('.rdMilestones').innerText(), /Cinder Marshal defeated/);
  await action('XP & Loot').click();
  assert.equal(await action('Skip XP animation').count(), 0);
  assert.match(await p.locator('.rdXpHero').innerText(), /105 \/ 180 XP/);
  await action('Run history').click();
  await p.locator('.rdRecordDetails').waitFor();
  await action('Back').click();
  await action('XP & Loot').click();
  assert.equal(await action('Skip XP animation').count(), 0);
  await action('View inventory').click();
  await p.locator('.inventoryTabs').waitFor();
  console.log('Verified delayed rewards, XP animation skip, run history and inventory navigation');
}
