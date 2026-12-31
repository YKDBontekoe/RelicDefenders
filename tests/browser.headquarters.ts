import assert from 'node:assert/strict';
import { FacilityId, npcs } from '../packages/content';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
const p = await createPage('headquarters');
const click = (name: string | RegExp) => button(p, name).click();
const talk = async (i: number) => {
  await button(p, 'Talk to ' + npcs[i].name).waitFor();
  await p.keyboard.press('f');
  await p.getByRole('dialog', { name: npcs[i].name }).waitFor();
  const { greetings, greeting } = npcs[i];
  if (greetings) assert.ok(greetings.includes(await p.locator('.conversation blockquote').innerText()));
  else await p.getByText(greeting, { exact: true }).waitFor();
};
try {
  await start(p, base, 'Vale');
  assert.equal(await button(p, 'Blacksmith').count(), 0);
  assert.equal(await button(p, 'Marketplace').count(), 0);
  await click('Inventory');
  // Delay before admitting the guest, so no live seat or service request is held.
  // Time spent opening Headquarters must not consume the resident's reply window.
  let delayed = false,
    visits = 0;
  await p.route(
    '**/api/admit',
    async (route) => {
      delayed = true;
      await p.waitForTimeout(9200);
      await route.continue();
    },
    { times: 1 },
  );
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (Buffer.isBuffer(payload) && payload.includes('requestId') && payload.includes('visit')) visits++;
    }),
  );
  await click('Forge');
  await p.locator('.hud').waitFor();
  assert.ok(delayed);
  await talk(1);
  assert.equal(visits, 1);
  console.log('The Forge shortcut survived delayed admission and requested the smith once.');
  await shot(p, 'brann', 800);
  await click(npcs[1].topics[0].question);
  await p.getByText(npcs[1].topics[0].reply, { exact: true }).waitFor();
  await click(npcs[1].action);
  await p.locator('.forgeAction').waitFor();
  await shot(p, 'smith');
  await click('Back');
  await click(/Farewell/);
  await button(p, 'Residents & rooms').waitFor();
  for (const i of [9, 0, 2, 3, 4, 5, 6, 7, 8, 10, 11, FacilityId.CursedMerchant, FacilityId.Outskirts]) {
    await click('Residents & rooms');
    await p.locator('.roomsList .listrow').filter({ hasText: npcs[i].name }).click();
    if (i === 9) await shot(p, 'directory');
    await click('Visit ' + npcs[i].name);
    await talk(i);
    if (i === 9 || process.env.SHOW_ALL) await shot(p, 'resident-' + i, 750);
    await click(npcs[i].topics[1].question);
    await p.getByText(npcs[i].topics[1].reply, { exact: true }).waitFor();
    if (i === FacilityId.CursedMerchant) {
      await click(npcs[i].action);
      await p.locator('.sealOdds').waitFor();
      await click('Helm');
      await shot(p, 'vesper-seal');
      await click(/Buy seal/);
      await p.locator('.sealResult h3').waitFor();
      await shot(p, 'vesper-purchase');
      await click('Equip');
      await p.locator('.sealOdds').waitFor();
      await click('Back');
    }
    if (i === 9) {
      await click(npcs[i].action);
      await p.locator('.marketLayout').waitFor();
      await shot(p, 'merchant');
      await click('Back');
    }
    await p.keyboard.press('Escape');
    await p.locator('.conversation').waitFor({ state: 'hidden' });
    if (i === 2) await shot(p, 'at-desk', 900);
  }
  await click('Menu');
  await click('Return to camp');
  await p.locator('.campnav').waitFor();
  await click('Headquarters');
  await p.locator('.hud').waitFor();
  await shot(p, 'courtyard', 900);
  assert.equal(await p.locator('.hud .tray').count(), 0);
  // Walk from the canal to the eastern half of the square and talk to a
  // passerby with the same button used for the resident services.
  await p.keyboard.down('w');
  await p.keyboard.down('d');
  try {
    await p.locator('.streetPrompt').waitFor({ timeout: 3800 });
  } finally {
    await p.keyboard.up('w');
    await p.keyboard.up('d');
  }
  await p.keyboard.press('f');
  await p.locator('.streetReply').waitFor();
  await shot(p, 'greeting', 550);
  assert.equal(await p.locator('.conversation').count(), 0);
  await p.locator('.streetReply').waitFor({ state: 'hidden', timeout: 6500 });
  await p.keyboard.press('Tab');
  await p.locator('.residentPin').first().waitFor();
  await shot(p, 'headquarters-map', 500);
  assert.equal(await p.locator('.residentPin').count(), npcs.length);
  await click('Visit ' + npcs[9].name);
  await talk(9);
  await click(/Farewell/);
  await button(p, 'Residents & rooms').waitFor();
  await p.waitForTimeout(300);
  await click('Menu');
  await click('Return to camp');
  await p.locator('.campnav').waitFor();
  assert.deepEqual(faults, []);
  console.log('All named residents verified, with smith, market and Vesper services.');
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(0, 480));
  await p.screenshot({ path: out + '/error.png' });
  throw e;
} finally {
  await browser.close();
}
