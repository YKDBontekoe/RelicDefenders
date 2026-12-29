import { unlockCampaign } from './campaign.fixture';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Action, Profile, SocialAction, Social } from '../packages/progression';
import { marketFee } from '../packages/progression';
import { verifyVesper } from './network.vesper';
import { Bot, waitFor } from './network';

// Verify that a real multiplayer conversation gates progression requests.
// This exercises both the room's private stream and the matching HTTP session.
const captain = await new Bot().create();
const act = (action: Action) => captain.api('act', { action, request: randomUUID() }) as Promise<Profile>;
const social = (action: SocialAction) =>
  captain.api('social', { action, request: randomUUID() }) as Promise<{ profile: Profile; social: Social }>;
const denied = async (action: Action | SocialAction, reason: RegExp, route = 'act') => {
  const failure = await captain.api(route, { action, request: randomUUID() }, true);
  assert.match(failure.message, reason);
};
const purchase: Action = { type: 'buy', kind: 'weapon', id: 1 };
const original = captain.profile.items[0];
const upgrade: Action = { type: 'craft', item: original.id, op: 'upgrade' };
const talk = async (facility: number) => {
  captain.action({ type: 'visit', facility });
  await waitFor(() => captain.own?.prompt.startsWith('Talk to '), 'arrival at resident');
  if (facility === 9) await denied(purchase, /merchant/);
  else await denied(upgrade, /blacksmith/);
  captain.input({ interact: true });
  await waitFor(() => captain.own?.talkingTo === facility, 'private conversation');
  captain.input({ interact: false });
};
try {
  await denied(purchase, /merchant/);
  await denied(upgrade, /blacksmith/);
  await captain.join({ choice: { map: 10, mode: 7, difficulty: 0, modifiers: [] } });
  await talk(9);
  await denied(upgrade, /blacksmith/);
  const shopping = await act(purchase);
  const item = shopping.items.at(-1)!;
  assert.equal(shopping.items.length, captain.profile.items.length + 1);
  await denied({ type: 'list', offer: { item: item.id }, price: 75 }, /Campaign/, 'social');
  await unlockCampaign([shopping], [0]);
  const listing = await social({ type: 'list', offer: { item: item.id }, price: 75 });
  const posted = listing.social.listings.find((l) => l.owner.id === captain.profile.id);
  assert.ok(posted);
  captain.action({ type: 'dismiss' });
  await waitFor(() => captain.own?.talkingTo == null, 'closed market');
  await denied({ type: 'withdraw', listing: posted.id }, /merchant/, 'social');
  await talk(1);
  await denied(purchase, /merchant/);
  const forged = await act(upgrade);
  assert.equal(forged.items.find((i) => i.id === original.id)?.level, original.level + 1);
  const room = captain.room!.roomId;
  await captain.room!.leave(false);
  await captain.join({ room });
  assert.equal(captain.own?.talkingTo, undefined);
  await denied(upgrade, /blacksmith/);
  await talk(9);
  const result = await social({ type: 'withdraw', listing: posted.id });
  assert.ok(result.profile.items.some((i) => i.id === item.id && i.location === 'bag'));
  console.log('Verified merchant, smith, escrow, dismissal and reconnect service gates.');
} finally {
  await captain.room?.leave();
}

// Three independent sessions in one private party. Every Bot checks that its
// private profile messages belong to the authenticated player.
const [seller, bidder, rival] = await Promise.all([1, 2, 3].map((i) => new Bot().create(i)));
const exchange = async (bot: Bot, action: SocialAction) =>
  bot.api('social', { request: randomUUID(), action }) as Promise<{ social: Social; profile: Profile }>;
const status = async (bot: Bot, revision: number) =>
  bot.api('status', { revision }) as Promise<{ profile?: Profile }>;
try {
  await unlockCampaign([seller.profile, bidder.profile, rival.profile], [0]);
  await seller.join({ choice: { map: 10, mode: 7, difficulty: 0, modifiers: [] } });
  const invitation = { room: seller.room!.roomId, invite: seller.party!.invite };
  await Promise.all([bidder.join(invitation), rival.join(invitation)]);
  await verifyVesper(bidder, seller);
  bidder.profile = (await bidder.api('session', {})).profile;
  bidder.action({ type: 'dismiss' });
  await waitFor(() => bidder.own?.talkingTo == null, 'closed Vesper conversation');
  await Promise.all(
    [seller, bidder, rival].map(async (bot) => {
      bot.action({ type: 'visit', facility: 9 });
      await waitFor(() => bot.own?.prompt.startsWith('Talk to '), 'arrival at market');
      bot.input({ interact: true });
      await waitFor(() => bot.own?.talkingTo === 9, 'market authorization');
      bot.input({ interact: false });
    }),
  );
  const bought = (await seller.api('act', { action: purchase, request: randomUUID() })) as Profile;
  const item = bought.items.at(-1)!;
  const listed = await exchange(seller, { type: 'list', offer: { item: item.id }, reserve: 10, price: 90 });
  const listing = listed.social.listings.find((l) => l.owner.id === seller.profile.id)!.id;
  const bidderGold = bidder.profile.money.gold,
    rivalGold = rival.profile.money.gold;
  const first = await exchange(bidder, { type: 'bid', listing, amount: 20 });
  assert.equal(first.profile.money.gold, bidderGold - 20);
  const second = await exchange(rival, { type: 'bid', listing, amount: 25 });
  assert.equal(second.profile.money.gold, rivalGold - 25);
  await waitFor(() => bidder.profile.revision > first.profile.revision, 'live outbid refund');
  assert.equal(bidder.profile.money.gold, bidderGold);
  const poll = await status(bidder, first.profile.revision);
  assert.equal(poll.profile?.id, bidder.profile.id);
  assert.equal(poll.profile?.money.gold, bidderGold);
  assert.equal((await status(bidder, bidder.profile.revision)).profile, undefined);
  const sold = await exchange(bidder, { type: 'purchase', listing });
  assert.equal(sold.profile.money.gold, bidderGold - 90);
  assert.equal(sold.profile.items.find((i) => i.id === item.id)?.location, 'bag');
  await waitFor(
    () =>
      seller.profile.revision > listed.profile.revision && rival.profile.revision > second.profile.revision,
    'private seller payout and buyout refund',
  );
  assert.equal(seller.profile.money.gold, listed.profile.money.gold + 90 - marketFee(listed.profile, 90));
  assert.equal(rival.profile.money.gold, rivalGold);
  assert.ok(!seller.profile.items.some((i) => i.id === item.id));
  for (const viewer of [seller, bidder, rival]) {
    assert.ok(!JSON.stringify(viewer.party).includes(item.id));
    assert.ok(!JSON.stringify(viewer.s).includes(item.id));
    assert.equal(viewer.receipts.length, 0);
  }
  console.log('Verified private seller payout, outbid and buyout refunds, and revision-based HTTP refresh.');
} finally {
  await Promise.all([seller, bidder, rival].flatMap((bot) => (bot.room ? [bot.room.leave()] : [])));
}
