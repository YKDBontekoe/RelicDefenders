import assert from 'node:assert/strict';
import { Protocol } from '@colyseus/sdk';
import type { Page, WebSocketRoute } from 'playwright-core';
import { FacilityId, maps, npcs } from '../packages/content';
import {
  account,
  button,
  camp,
  click,
  field,
  guest,
  origin,
  rename,
  scenario,
  text,
} from './browser.session';

async function contacts(p: Page, name: string, player: string) {
  await guest(p, name);
  await account(p);
  await rename(p, player);
  await camp(p);
  await click(p, 'Party & friends');
  await field(p, 'Friend code').waitFor();
  return p.getByTitle('Copy friend code').locator('b').innerText();
}

async function meet(p: Page, index: number, host: boolean) {
  const npc = npcs[index];
  await click(p, 'Residents & rooms');
  await text(p, host ? 'Your headquarters' : 'Visiting headquarters');
  await text(p.locator('.directory'), 'Sunwarden');
  await p.locator('.roomsList .listrow').filter({ hasText: npc.name }).click();
  await click(p, 'Visit ' + npc.name);
  await button(p, 'Talk to ' + npc.name).waitFor();
  await p.keyboard.press('f');
  const dialog = p.getByRole('dialog', { name: npc.name });
  await text(dialog, npc.greeting);
  await click(dialog, npc.topics[0].question);
  await text(dialog, npc.topics[0].reply);
  return dialog;
}

async function propose(p: Page, leader: boolean) {
  if (leader) {
    await click(p, 'Party');
    await click(p, 'Choose mission');
  } else await click(p, 'World map');
  await click(p, 'Campaign');
  await click(p.locator('.worldPage .tabs'), 'Party');
  const scaling = p.getByRole('combobox', { name: /Hero scaling/ });
  assert.equal(await scaling.isEnabled(), leader);
  if (leader) await scaling.selectOption('mentor');
  await click(p, 'Propose mission');
  await p.locator('.vote').filter({ hasText: '1/2' }).waitFor();
  assert.ok(await button(p.locator('.vote'), 'Accept').isDisabled());
}

async function answer(p: Page, choice: 'Decline' | 'Accept') {
  const panel = p.locator('.vote');
  const response = button(panel, choice);
  await response.waitFor();
  assert.ok(await response.isEnabled());
  assert.equal(
    await p.evaluate(() => !!document.pointerLockElement),
    false,
    'Release pointer lock for the vote',
  );
  if (choice === 'Accept' && process.env.DEBUG_WEBGPU !== 'swiftshader') return response.click();
  // Keyboard activation needs no two-frame pointer stability wait in a software-rendered castle.
  await p.keyboard.press(choice === 'Decline' ? 'Tab' : 'Shift+Tab');
  assert.ok(await response.evaluate((el) => document.activeElement === el), 'Focus the chosen response');
  await p.keyboard.press('Enter');
}

async function leave(p: Page) {
  await click(p, 'Party');
  await click(p, 'Leave party');
  await click(p.locator('.modal'), 'Leave');
  await p.locator('.campnav').waitFor();
}

async function activateDuringReload(p: Page, name: string | RegExp) {
  const action = button(p, name);
  if (process.env.DEBUG_WEBGPU !== 'swiftshader') return action.click();
  // Two software-rendered games can spend much of the seat's lifetime waiting
  // for mouse stability. Use the actual keyboard path once the button is ready.
  await action.and(p.locator('button:enabled')).waitFor();
  await action.focus();
  assert.ok(await action.evaluate((el) => document.activeElement === el), 'Focus the reload action');
  await p.keyboard.press('Enter');
}

async function switchCastles(host: Page, guest: Page) {
  for (const p of [host, guest]) {
    await click(p, 'Party & friends');
    await field(p, 'Party visibility').selectOption(p === host ? 'friends' : 'private');
    await field(p, 'Party name').fill(p === host ? 'Sun Watch' : 'Moon Watch');
    await click(p, 'Headquarters');
    await p.locator('.hud').waitFor();
    await click(p, 'Party');
  }
  await click(guest, 'Browse');
  const listing = guest.locator('.partyBrowser');
  await click(listing, 'Refresh parties');
  await text(listing, 'Sun Watch');
  await field(guest, 'Find a party').fill('Missing party');
  await text(listing, 'No matching parties');
  await field(guest, 'Find a party').fill('sunwarden');
  await field(guest, 'Map').selectOption('Headquarters');
  await field(guest, 'Available slots').selectOption('1');
  await text(listing, 'Sun Watch');
  await field(host, 'Party visibility').selectOption('private');
  await text(host, 'Party privacy · Private');
  await click(listing, 'Refresh parties');
  await text(listing, 'No matching parties');
  await field(host, 'Party visibility').selectOption('public');
  await text(host, 'Party privacy · Public');
  await click(listing, 'Refresh parties');
  await text(listing, 'Sun Watch');
  await click(listing, 'Switch');
  await text(guest.locator('.residence'), 'Sunwarden');
  await text(host.locator('.partyMain'), 'Meadow');
  await click(guest, 'Party');
  assert.equal(await field(guest, 'Party visibility').count(), 0);
  await field(host, 'Party visibility').selectOption('friends');
  await guest.locator('.partyMain .kicker').filter({ hasText: 'Friends only' }).first().waitFor();
  await click(host, 'Leave party');
  await click(host.locator('.modal'), 'Leave');
  await host.locator('.campnav').waitFor();
  await field(guest, 'Party visibility').waitFor();
  assert.equal(await field(guest, 'Party visibility').inputValue(), 'friends');
  await click(guest, 'Return');
  await leave(guest);
}

async function exerciseResidents(p: Page, step: (label: string) => void) {
  const screens = [
    'Party & friends',
    'Blacksmith',
    'Skills',
    'Rune Laboratory',
    null,
    'Pet Sanctuary',
    'Challenges',
    'Inventory',
    'World map',
    'Marketplace',
    'Inventory',
    null,
    'Cursed Merchant',
    'Open World',
  ];
  assert.equal(screens.length, npcs.length);
  await click(p, 'Play');
  for (const [index, npc] of npcs.entries()) {
    step('checking the tactical shortcut and service for ' + npc.name);
    await button(p, 'Residents & rooms').waitFor();
    await p.keyboard.press('Tab');
    await p.locator('.residentPin').first().waitFor();
    assert.equal(await p.locator('.residentPin').count(), npcs.length);
    await click(p, 'Visit ' + npc.name);
    await click(p, 'Talk to ' + npc.name);
    const dialog = p.getByRole('dialog', { name: npc.name });
    if (npc.greetings) assert.ok(npc.greetings.includes(await dialog.locator('blockquote').innerText()));
    else await text(dialog, npc.greeting);
    for (const topic of npc.topics) {
      await click(dialog, topic.question);
      await text(dialog, topic.reply);
    }
    if (index === FacilityId.Outskirts) {
      // Travel itself, including leaving Headquarters, runs in the Open World scenario.
      await button(p, npc.action).waitFor();
      await click(dialog, 'Farewell');
      await dialog.waitFor({ state: 'hidden' });
      continue;
    }
    await click(dialog, npc.action);
    const title = screens[index];
    if (title) {
      await text(p.locator('header'), title);
      if (index === 7 || index === 10)
        assert.equal(await field(p, 'Storage').inputValue(), index === 7 ? '2' : '3');
      await click(p, 'Back');
      await click(dialog, 'Farewell');
    } else {
      await text(p.locator('.training'), 'Training grounds');
      await p.locator('.training select').selectOption('0');
      await click(p, 'Reset targets');
      await click(p, 'Close panel');
      if (index === 11) {
        await p.locator('.buildInfo').waitFor();
        await p.keyboard.press('b');
      }
    }
    await p.locator('.conversation').waitFor({ state: 'hidden' });
  }
  await button(p, 'Residents & rooms').waitFor();
  await click(p, 'Menu');
  await click(p, 'Return to camp');
  await p.locator('.campnav').waitFor();
}

await scenario('Headquarters recovery', async (create, step) => {
  const page = await create();
  await guest(page, 'Hazel');
  await click(page, 'Play');
  await button(page, 'Residents & rooms').waitFor();
  step('opening a reserved headquarters from camp after a reload');
  await page.reload();
  await button(page, 'Play')
    .getByText(/^Rejoin /)
    .waitFor();
  assert.equal(await button(page, 'Headquarters').count(), 0);
  assert.equal(await button(page, /^Rejoin /).count(), 0, 'Play is the only way back to this seat in camp');
  const admission = page.waitForRequest((req) => req.url() === origin + '/api/admit');
  await click(page, 'Play');
  assert.ok((await admission).postDataJSON().room, 'Headquarters must reclaim the reserved seat');
  await button(page, 'Residents & rooms').waitFor();
  await leave(page);
});

await scenario('Party departure', async (create, step) => {
  const page = await create();
  let release: (() => void) | undefined;
  let early = false;
  await page.routeWebSocket(
    (url) => url.host === new URL(origin).host,
    (local) => {
      const server = local.connectToServer();
      local.onMessage((data) => {
        if (typeof data !== 'string' && data[0] === Protocol.LEAVE_ROOM && !release) {
          release = () => server.send(data);
        } else server.send(data);
      });
    },
  );
  page.on('request', (req) => {
    if (release && req.url() === origin + '/api/admit') early = true;
  });
  await guest(page, 'Fern');
  await click(page, 'Play');
  await page.locator('.hud').waitFor();
  step('opening a new headquarters from camp before a delayed departure arrives');
  await leave(page);
  assert.ok(release);
  await click(page, 'Play');
  await page.waitForTimeout(200);
  release();
  release = undefined;
  assert.equal(early, false, 'admission raced the old seat');
  await page.locator('.hud').waitFor();
  assert.doesNotMatch(await page.locator('.notices').innerText(), /already have an active connection/);
});

await scenario('Party', async (create, step) => {
  const a = await create(),
    b = await create();
  const pair = [a, b];
  let connection: { local: WebSocketRoute; server: WebSocketRoute } | undefined;
  let connections = 0;
  // Forward traffic untouched to the real room. Closing this one connection
  // simulates a dropped browser socket without disrupting the other player.
  await b.routeWebSocket(
    (url) => url.host === new URL(origin).host,
    (local) => {
      connections++;
      connection = { local, server: local.connectToServer() };
    },
  );
  step('creating two independent guest saves');
  const [first, second] = await Promise.all([contacts(a, 'Flint', 'Vesper'), contacts(b, 'Brook', 'Meadow')]);
  assert.ok(first && second && first !== second);

  step('requesting and accepting friendship');
  await field(a, 'Friend code').fill(second);
  await click(a, 'Add friend');
  await text(a, 'Friend request sent');
  await click(b, 'Refresh parties');
  await click(b, /Requests · 1/);
  await click(b.locator('.friendsPanel'), 'Accept');
  await click(b, /Friends · 1/);
  await click(a, 'Refresh parties');
  await button(a, /Friends · 1/).waitFor();
  await text(a.locator('.friendsPanel'), 'Meadow');
  await text(b.locator('.friendsPanel'), 'Vesper');
  assert.equal(await button(a, 'Invite').count(), 0);

  step('inspecting the other hero and reading their build');
  await click(a.locator('.friendsPanel'), 'Inspect Meadow');
  await text(a, 'Inspect player');
  await text(a.locator('.wide'), 'Brook');
  await a
    .locator('.wide')
    .getByText(/Lv\. 1/)
    .first()
    .waitFor();
  await click(a, 'Build');
  await text(a, 'Abilities');
  await text(a, 'Defenses');
  await click(a, 'Back');

  step('sending a direct message');
  await click(a, 'Message');
  await field(a, 'Message').fill('Meet in the courtyard');
  await click(a.locator('.friendsPanel'), 'Send');
  await text(a.locator('.directThread'), 'Meet in the courtyard');
  await click(b, 'Messages');
  await click(b, 'Refresh parties');
  await text(b.locator('.directThread'), 'Meet in the courtyard');
  step('sending a private headquarters invitation');
  await field(a, 'Party visibility').selectOption('private');
  await click(a, 'Headquarters');
  await a.locator('.hud').waitFor();
  await click(a, 'Party');
  await click(a, 'Invite');
  await text(a, 'Invitation sent');
  step('joining the private headquarters');
  await click(b, 'Refresh parties');
  await click(b.locator('.directThread'), 'Join party');
  await b.locator('.hud').waitFor();
  await text(b.locator('.residence'), 'Vesper');
  await text(a.locator('.partyMain'), 'Meadow');
  step('changing the headquarters owner display name during the visit');
  await click(a, 'Edit display name');
  await rename(a, 'Sunwarden');
  await text(a.locator('.partyMain'), 'Sunwarden · You');
  await text(b.locator('.residence'), 'Sunwarden');
  await click(b, 'Party');
  await text(b.locator('.partyMain'), 'Sunwarden');
  await click(b, 'Voice');
  await click(b, 'Audio settings');
  await field(b, 'Party voice').waitFor();
  await click(b, 'Back');
  await click(b, 'Return');
  await click(a, 'Return');

  step('visiting distinct residents simultaneously');
  const [smith, merchant] = await Promise.all([meet(a, 1, true), meet(b, 9, false)]);
  assert.equal(await a.getByRole('dialog', { name: npcs[9].name }).count(), 0);
  assert.equal(await b.getByRole('dialog', { name: npcs[1].name }).count(), 0);
  await click(smith, npcs[1].action);
  await a.locator('.forgeAction').waitFor();
  await click(merchant, npcs[9].action);
  await b.locator('.marketLayout').waitFor();
  for (const p of pair) {
    await click(p, 'Back');
    await click(p, 'Farewell');
    await click(p, 'Party');
    await p.locator('.partyMain .playerCard').nth(1).waitFor();
    await click(p, 'Party chat');
  }
  step('exchanging party chat independently of direct messages');
  await field(a, 'Message party').fill('Defend the north gate');
  await click(a.locator('.partyMain'), 'Send');
  await b
    .locator('.partyLog')
    .getByText(/Defend the north gate/)
    .waitFor();
  await field(b, 'Message party').fill('On my way');
  await click(b.locator('.partyMain'), 'Send');
  await a
    .locator('.partyLog')
    .getByText(/On my way/)
    .waitFor();
  assert.ok(!(await a.locator('.partyLog').innerText()).includes('Meet in the courtyard'));
  for (const p of pair) await click(p, 'Return');

  step('declining a trip and requiring a unanimous second vote');
  await propose(b, false);
  await answer(a, 'Decline');
  await b.locator('.vote').waitFor({ state: 'hidden' });
  await button(b, 'Residents & rooms').waitFor();
  await propose(a, true);
  await answer(b, 'Accept');
  for (const p of pair) {
    await text(p.locator('.waveTitle'), maps[0].name);
    await text(p.locator('.waveTitle'), 'Preparation');
    const ally = p.locator('.ally');
    await text(ally, p === a ? 'Meadow' : 'Sunwarden');
    await text(ally, 'Lv. 1');
    assert.match(await ally.locator('.allyHealth').innerText(), /[\d,]+ \/ [\d,]+/);
  }

  step('restoring the reserved seat after a browser transport drop');
  assert.ok(connection);
  const initial = connections;
  await Promise.all([connection.server.close({ code: 3998 }), connection.local.close({ code: 3998 })]);
  await text(b, 'Party connection restored');
  assert.ok(connections > initial);
  await click(a, 'Party');
  await text(a.locator('.partyMain'), 'Meadow');
  await a
    .locator('.partyMain')
    .getByText(/Brook ·/)
    .waitFor();
  await click(a, 'Return');
  await text(b.locator('.waveTitle'), maps[0].name);

  step('rejoining through camp after a complete page reload');
  const reload = Date.now();
  const [session] = await Promise.all([
    b.waitForResponse((response) => response.url() === origin + '/api/session'),
    b.reload(),
  ]);
  step('checking that the server kept the visiting player’s seat');
  assert.equal(session.status(), 200);
  const saved = (await session.json()) as { active?: { host: string; id: string } };
  assert.ok(saved.active?.id, 'The returning guest must have a reserved seat.');
  assert.ok(saved.active.host === 'Sunwarden', 'The reserved seat must show the renamed host.');
  step(`opening camp with a reserved seat ${Date.now() - reload} ms after reload`);
  await b.locator('.campnav').waitFor();
  await button(b, /Rejoin Sunwarden/).waitFor();
  step('returning to the same party from camp');
  const [admission] = await Promise.all([
    b.waitForRequest((req) => req.url() === origin + '/api/admit'),
    activateDuringReload(b, /Rejoin Sunwarden/),
  ]);
  assert.ok(admission.postDataJSON().room === saved.active.id, 'Rejoin must use the reserved room.');
  await text(b.locator('.waveTitle'), maps[0].name);
  await click(b, 'Party');
  await text(b.locator('.partyMain'), 'Sunwarden');
  await b.locator('.partyMain .playerCard').nth(1).waitFor();
  await click(b, 'Return');
  await leave(b);
  await leave(a);
  step('browsing another castle, switching directly and inheriting leadership');
  await switchCastles(a, b);
  await exerciseResidents(a, step);
});
