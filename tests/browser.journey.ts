/** Run a real four-player Campaign from fresh heroes, or exercise Boss
 * Hunt after settling its prerequisite clear in the disposable database. */
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { Bot, origin, waitFor } from './network';
import { browserProfile, unlockCampaign } from './campaign.fixture';
import { campaignAccess } from '../packages/progression';
import { collectBoss, defend, engage, equipAfterVictory } from './party.driver';
import { LootRoute } from './loot.driver';
import { dist2 } from '../packages/sim/move';
import { base, browser, button, createPage, faults, height, shot, start, width } from './browser.driver';

assert.equal(base, origin, 'Use the same local game for GAME_URL and TEST_ORIGIN');
const campaign = process.argv.includes('--campaign');
const page = await createPage(campaign ? 'campaign' : 'hunt');
let telemetryReports = 0;
page.on('response', (res) => {
  if (res.status() === 204 && res.request().method() === 'POST' && res.url() === origin + '/api/telemetry')
    telemetryReports++;
});
const allies: Bot[] = [];
const leader = () => allies[0];
let marked = false;
let confirmed = false;
declare global {
  interface Window {
    observedStrikes?: number;
  }
}
// Inspect the actual personal numbers drawn on the HUD without adding a test API to the client.
await page.addInitScript(() => {
  const draw = CanvasRenderingContext2D.prototype.strokeText;
  CanvasRenderingContext2D.prototype.strokeText = function (word, x, y, max) {
    if (
      this.canvas.id === 'floating' &&
      x === 0 &&
      y === 0 &&
      /Barlow Condensed/.test(this.font) &&
      /^([✦] )?\d+$/.test(word)
    )
      window.observedStrikes = (window.observedStrikes ?? 0) + 1;
    if (max === undefined) draw.call(this, word, x, y);
    else draw.call(this, word, x, y, max);
  };
});
async function markLoot() {
  if (marked) return;
  await page.keyboard.press('Tab');
  await page.locator('.tactical').waitFor();
  const first = page.locator('.lootTrack').first();
  if (await first.count()) {
    await first.click();
    await page.locator('.lootTrack[aria-pressed="true"]').waitFor();
    await shot(page, 'loot-map');
    marked = true;
  }
  await page.keyboard.press('Tab');
  await page.locator('.tactical').waitFor({ state: 'hidden' });
}
async function prepare(wave: number) {
  const game = leader().s!;
  console.log(
    'Preparing',
    wave,
    'Heartstone',
    game.objectives.map((o) => o.hp),
  );
  if (wave === 1) {
    await page.keyboard.press('Tab');
    await button(page, /Remote build/).click();
    await page.mouse.move(width * 0.58, height * 0.55, { steps: 10 });
    await page.locator('.buildInfo').getByText('Valid placement').waitFor();
    await page.mouse.click(width * 0.58, height * 0.55);
    await page.locator('.buildInfo h3').filter({ hasText: '1/5' }).waitFor();
    await page.keyboard.press('u');
    await page.locator('.buildInfo h3').filter({ hasText: '2/5' }).waitFor();
    await page.keyboard.press('b');
    await page.keyboard.press('Tab');
  }
  await defend(allies);
  for (const a of allies) a.action({ type: 'ready', wave, choice: true });
  await page.keyboard.press('Enter');
  await waitFor(() => leader().s!.phase === 'combat', 'wave start', 12000);
  if (wave === 1) {
    await page.mouse.click(width / 2, height / 2);
    // Take the front of the lane to exercise melee range, drops and revives
    // without covering the hero with the three defenders at the spawn.
    await page.keyboard.down('w');
    await delay(595);
    await page.keyboard.up('w');
  }
  await page.mouse.down();
}

async function collectInBrowser(player: string) {
  const host = leader();
  await waitFor(() => host.own?.drops.some((d) => d.loot.boss >= 0), 'boss drop');
  // The boss falls at the same spot for each player. Use only its location.
  // The browser's private items and IDs stay inside the browser.
  const boss = host.own!.drops.find((d) => d.loot.boss >= 0)!;
  const route = new LootRoute(host.s!);
  const keys = new Set<string>();
  const release = async () => {
    for (const key of keys) await page.keyboard.up(key);
    keys.clear();
  };
  const prompt = button(page, /Collect loot/);
  try {
    for (let i = 0; i < 165; i++) {
      const p = host.s!.players.find((m) => m.id === player)!;
      if (dist2(p, boss) < 2.8 ** 2 && (await prompt.isVisible())) break;
      const angle = route.approach(p, boss, host.s!.tick).yaw - p.yaw;
      const direction = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      const next = new Set<string>();
      if (Math.abs(Math.sin(direction)) > 0.4) next.add(Math.sin(direction) > 0 ? 'd' : 'a');
      if (Math.abs(Math.cos(direction)) > 0.4) next.add(Math.cos(direction) > 0 ? 'w' : 's');
      for (const k of keys)
        if (!next.has(k)) {
          await page.keyboard.up(k);
          keys.delete(k);
        }
      for (const k of next)
        if (!keys.has(k)) {
          await page.keyboard.down(k);
          keys.add(k);
        }
      if (i % 10 === 8) await page.keyboard.press('Space');
      await delay(125);
    }
  } finally {
    await release();
  }
  await prompt.waitFor();
  assert.doesNotMatch(await page.locator('.notices').innerText(), /Combat has ended\.|Recharging\./);
  await shot(page, 'postmatch-loot', 0);
  const before = Number(await page.locator('.lootCount').textContent());
  for (let i = 0; i < before && (await prompt.isVisible()); i++) {
    await page.keyboard.down('f');
    await delay(160);
    await page.keyboard.up('f');
    await page.waitForFunction(
      (count) => Number(document.querySelector('.lootCount')?.textContent ?? 0) < count,
      before - i,
    );
    // Two presses need a released input in between. The next display frame
    // can take longer than a fixed pause on a software adapter.
    const collected = host.s!.tick;
    await waitFor(
      () => host.s!.tick > collected && host.s!.players.some((m) => m.id === player && m.held === 0),
      'loot key release',
    );
  }
  await page.keyboard.press('i');
  await button(page, 'Loot rules').waitFor();
  await shot(page, 'postmatch-inventory');
  await page.keyboard.press('i');
  await page.locator('.ready').waitFor();
}

async function finish(player: string) {
  await page.mouse.up();
  const host = leader();
  await page.locator('.ready').filter({ hasText: 'Ready to Finish' }).waitFor();
  await markLoot();
  await collectInBrowser(player);
  await collectBoss(allies);
  await equipAfterVictory(host);
  await page.keyboard.press('Enter');
  await waitFor(
    () => host.s!.remaining > 0 && host.s!.players.some((m) => m.id === player && m.ready),
    'finish countdown',
  );
  await page.locator('.ready').filter({ hasText: 'Cancel Ready' }).waitFor();
  await shot(page, 'postmatch-ready');
  await page.keyboard.press('Enter');
  await waitFor(() => host.s!.remaining === -1, 'cancelled countdown');
  for (const p of allies) p.action({ type: 'ready', phase: 'postmatch', wave: host.s!.wave, choice: true });
  await waitFor(() => host.s!.players.filter((p) => p.ready).length === allies.length, 'other players ready');
  await page.keyboard.press('Enter');
  await waitFor(() => host.s!.phase === 'victory', 'return to results');
  assert.ok(allies.every((p) => p.receipts.filter((r) => r.result === 'victory').length === 1));
}
async function returnTogether(player: string) {
  const host = leader();
  const room = host.room!.roomId;
  const travel = button(page, 'Return to Headquarters');
  await button(page, 'Return to camp').waitFor();
  await travel.click();
  const vote = page.locator('.vote');
  await vote.filter({ hasText: 'Return to Headquarters together?' }).waitFor();
  await waitFor(() => allies.every((p) => p.party?.proposal?.by === player), 'return vote from non-leader');
  assert.deepEqual(host.party!.proposal!.yes, [player]);
  assert.ok(await travel.isDisabled());
  await shot(page, 'return-vote');
  for (const p of allies) p.room!.send('vote', true);
  await waitFor(
    () => allies.every((p) => p.s?.phase === 'fortress' && p.party?.home?.id === host.profile.id),
    'party returned to headquarters',
  );
  assert.ok(allies.every((p) => p.room!.roomId === room && p.party?.size === 4));
  await button(page, 'Residents & rooms').waitFor();
  await shot(page, 'return-together');
  await button(page, 'Menu').click();
}
try {
  await start(page, base, 'Isen');
  await page.locator('.campnav').waitFor();
  for (const [i, cls] of [2, 3, 1].entries()) allies.push(await new Bot().create(i, cls));
  const lead = leader();
  const players = [await browserProfile(page, origin), ...allies.map((p) => p.profile)];
  assert.deepEqual(campaignAccess(...players).cleared, []);
  if (!campaign) await unlockCampaign(players, [0]);
  await lead.join({ choice: { mode: campaign ? 0 : 2, map: 0, difficulty: 0, modifiers: [] } });
  const room = lead.room!.roomId,
    invite = lead.party!.invite;
  await Promise.all(allies.slice(1).map((a) => a.join({ room, invite })));
  const link = new URL(base);
  link.search = new URLSearchParams({ party: room, invite, realm: 'eternal' }).toString();
  await page.goto(link.href);
  await button(page, 'Accept party invitation').click();
  await page.locator('.weaponHud').waitFor();
  await waitFor(() => lead.s!.players.length === 4, 'four active seats');
  const ours = lead.s!.players.find((p) => !allies.some((a) => a.profile.id === p.id))!;
  const run = lead.s!.config.runId;
  let wave = 0,
    steps = 0,
    seenBoss = false,
    lateReveal = false,
    resumed = false,
    seenDrop = false,
    seenCombat = false;
  const startTime = Date.now();
  while (Date.now() - startTime < (campaign ? 25 : 10) * 60 * 1000) {
    const s = lead.s!;
    if (s.phase === 'victory' || s.phase === 'defeat') break;
    if (s.phase === 'prep' && s.wave !== wave) {
      await page.mouse.up();
      await prepare((wave = s.wave));
    } else if (s.phase === 'postmatch') {
      await finish(ours.id);
    } else if (s.phase === 'combat') {
      engage(allies);
      if (steps % 30 === 0) {
        await page.keyboard.press('l');
        await page.keyboard.press(['q', 'e', 'c', 'v', 'x', 'z'][(steps / 30) % 6]);
      }
      if (!confirmed && (await page.evaluate(() => window.observedStrikes ?? 0)) > 0) {
        await shot(page, 'personal-hit', 0);
        confirmed = true;
      }
      if (!seenBoss && s.enemies.some((e) => e.boss >= 0)) {
        await shot(page, 'hunt-boss', 650);
        seenBoss = true;
      }
      // Keep late cinematic frames separate from actual shoulder combat.
      // Capture the final camera position even when no crowd has spawned.
      if (seenBoss && !lateReveal && s.bossIntro > 0 && s.bossIntro <= 10) {
        await shot(page, 'hunt-last-reveal', 0);
        lateReveal = true;
      }
      if (seenBoss && !resumed && s.bossIntro === 0) {
        await page.locator('.entrance').waitFor({ state: 'hidden' });
        await page.locator('.weaponHud').waitFor();
        await shot(page, 'hunt-return', 60);
        resumed = true;
      }
      if (!seenCombat && s.bossIntro === 0 && s.enemies.length >= 6) {
        await shot(page, 'hunt-combat', 100);
        seenCombat = true;
      }
      if (
        !marked &&
        steps % 8 === 0 &&
        s.bossIntro <= 0 &&
        s.toSpawn > 3 &&
        (await page.locator('.lootCount').isVisible())
      ) {
        await page.mouse.up();
        await markLoot();
        await page.mouse.click(width / 2, height / 2);
        await delay(100);
        await page.mouse.down();
      }
      if (!seenDrop && steps % 5 === 0 && (await page.locator('.pickup').isVisible())) {
        await shot(page, 'comparison', 0);
        seenDrop = true;
      }
    }
    if (++steps % 400 === 0)
      console.log('Tick', s.tick, 'left', s.toSpawn + s.enemies.length, 'damage', s.reports[ours.id]?.damage);
    assert.deepEqual(faults, []);
    await delay(66);
  }
  await page.mouse.up();
  console.log(
    campaign ? 'End of Campaign' : 'End of hunt',
    lead.s!.phase,
    'seconds',
    (Date.now() - startTime) / 1000,
  );
  assert.equal(lead.s!.phase, 'victory');
  await page.locator('.rdOutcome').waitFor({ timeout: 15000 });
  if (await button(page, 'View report').isVisible()) {
    await shot(page, 'celebration', 400);
    if (await button(page, 'View report').isVisible()) await button(page, 'View report').click();
  }
  await page.locator('.rdReport').waitFor();
  if (campaign) {
    await page.locator('.chapterReward').getByText('Emberfall Keep cleared').waitFor();
    await waitFor(() => allies.every((p) => p.party?.campaign?.cleared.includes(0)), 'party clear');
    await button(page, 'Next chapter').waitFor();
  }
  await page.locator('.rdFieldHolder').waitFor();
  await page.locator('[aria-label="Inspect damage timeline"]').waitFor();
  await shot(page, 'overview', 650);
  await button(page, 'Detailed statistics').click();
  await page.locator('.rdDetailStats').waitFor();
  await shot(page, 'statistics');
  await button(page, 'XP & Loot').click();
  await page.locator('.rdXpHero').first().waitFor();
  await shot(page, 'xp-and-loot', 2000);
  if (campaign) {
    await button(page, 'Next chapter').click();
    await page.getByRole('heading', { name: 'Verdant Ruins' }).waitFor();
    await button(page, 'Propose mission').waitFor();
    await shot(page, 'next-chapter');
    await button(page, 'Boss hunt').click();
    await button(page, 'Go to Campaign').waitFor();
    await button(page, 'Previous map').click();
    await button(page, 'Propose mission').waitFor();
    await shot(page, 'unlocked-hunt');
    await button(page, 'Back').click();
    await page.locator('.rdReport').waitFor();
  }
  await returnTogether(ours.id);
  await button(page, 'Return to camp').click();
  await page.locator('.campnav').waitFor();
  await page.reload();
  await page.locator('.campnav').waitFor();
  await button(page, 'Run history').click();
  await page.locator('.rdRecord').first().waitFor();
  assert.equal(await page.locator('.rdRecord').count(), campaign ? 1 : 2);
  await shot(page, 'history');
  const profile = await browserProfile(page, origin);
  assert.deepEqual(campaignAccess(profile), { cleared: [0], available: [0, 1] });
  assert.equal(profile.id, ours.id);
  assert.equal(profile.records.length, campaign ? 1 : 2);
  assert.equal(profile.records[0].mode, campaign ? 0 : 2);
  assert.equal(profile.records[0].runId, run);
  assert.equal(profile.records[0].result, 'victory');
  assert.ok(profile.records[0].stats.defenseDamage > 0);
  assert.ok(profile.records[0].stats.damage > 0);
  assert.ok(profile.items.length >= 4);
  assert.ok(
    profile.items.filter((item) => item.sourceDrop).length >= 2,
    'post-match pickup and chest persisted',
  );
  if (campaign) {
    await button(page, 'Back').click();
    await button(page, 'Play').click();
    await button(page, 'World map').click();
    await page.getByRole('heading', { name: 'Verdant Ruins' }).waitFor();
    await button(page, 'Previous map').click();
    await button(page, 'Boss hunt').click();
    await button(page, 'Start mission').click();
    await page.locator('.weaponHud').waitFor();
    await shot(page, 'persisted-hunt');
    await page.keyboard.press('Escape');
    await button(page, 'Return to camp').click();
    await button(page, 'Leave party').click();
    await page.locator('.campnav').waitFor();
  }
  assert.ok(seenBoss);
  assert.ok(resumed, 'The live combat camera returned after the reveal');
  assert.ok(confirmed, 'A server-confirmed strike should be drawn over the battlefield');
  assert.deepEqual(faults, []);
  console.log('Chrome verified combat, boss, reports, persisted loot and history after reloading.', {
    seenDrop,
    marked,
  });
} catch (error) {
  if (!page.isClosed()) {
    await shot(page, 'hunt-error', 0).catch(() => undefined);
    console.error((await page.locator('body').innerText()).slice(0, 840));
  }
  throw error;
} finally {
  console.log('Telemetry batches accepted with HTTP 204', telemetryReports);
  await Promise.all(allies.flatMap((a) => (a.room ? [a.room.leave()] : [])));
  await browser.close();
}
