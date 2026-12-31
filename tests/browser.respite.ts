import assert from 'node:assert/strict';
import { buildPair, estateOrder, leaveThroughRowan } from './frontier.ally';
import { waitFor } from './network';
import { base, out, browser, faults, createPage, button, shot, start } from './browser.driver';
import { trailhead } from './browser.trailhead';

const visitor = await createPage('helper');
visitor.setDefaultTimeout(process.env.DEBUG_WEBGPU === 'swiftshader' ? 180000 : 30000);
const owner = await leaveThroughRowan(2);
const assault = () => owner.s?.frontier?.assaults[0];
const info = () => owner.own?.frontier;

async function reinforce() {
  await waitFor(
    () => info()?.estate.castle?.parts.filter((q) => !q.unfinished).length === 2,
    'builders',
    60000,
  );
  await estateOrder(owner, { type: 'siege', difficulty: 0, risks: [], confirm: true });
  await button(visitor, /Defend castle/).waitFor();
  await waitFor(() => info()?.spoils?.waves === 1, 'first clear', 120000);
  assert.equal(assault()?.participants.length, 1);
  assert.equal(info()?.spoils?.gold, 27);
  await visitor.keyboard.press('f');
  const review = visitor.locator('.orderReview');
  await review.filter({ hasText: '50% share' }).waitFor();
  await visitor.keyboard.press('Enter');
  await visitor.locator('.siegeInterval').getByText('Only the owner can cash out').waitFor();
  await waitFor(() => assault()?.participants.length === 2, 'helper admission');
  assert.equal(assault()?.combat, false);
  assert.equal(await button(visitor, /Cash out ·/).count(), 0);
}

async function reconnect() {
  const room = owner.room!.roomId;
  await owner.room!.leave(false);
  const interval = visitor.locator('.siegeInterval small');
  await interval.filter({ hasText: /Owner away · [0-2]:\d\d to rejoin · [01]:\d\d prep left/ }).waitFor();
  const before = (await interval.innerText()).match(/(\d+:\d\d) prep left/);
  assert.ok(before);
  await shot(visitor, 'respite-owner-away', 1200);
  assert.ok((await interval.innerText()).includes(before[1] + ' prep left'));
  await owner.join({ room });
  await interval.filter({ hasText: 'Wave 2 starts in' }).waitFor();
  await waitFor(() => assault()?.participants.every((d) => d.online), 'online owner and helper');
  assert.equal(assault()?.wave, 1);
  assert.equal(assault()?.combat, false);
  assert.equal(info()?.spoils?.gold, 27);
  await shot(visitor, 'respite-resumed');
  await estateOrder(owner, { type: 'secure', wave: 1, confirm: true });
  await waitFor(() => owner.profile.money.gold === 277 && !info()?.active, 'first wave cash-out');
  await visitor
    .locator('.siegeResult')
    .filter({ hasText: 'Siege ended' })
    .filter({ hasText: '+0 gold' })
    .waitFor();
  assert.deepEqual(owner.errors, []);
}
try {
  await buildPair(owner);
  await start(visitor, base, 'Warden');
  await trailhead(visitor);
  await reinforce();
  await reconnect();
  assert.deepEqual(faults, []);
  console.log(
    'Late helper saw a paused clock, a resumed break and zero retroactive gold. The owner rejoined and secured 27 gold.',
  );
} catch (error) {
  await visitor.screenshot({ path: out + '/respite-error.png' }).catch(() => {});
  throw error;
} finally {
  await owner.room?.leave().catch(() => {});
  await browser.close();
}
