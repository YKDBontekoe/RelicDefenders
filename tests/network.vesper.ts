import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { classes, FacilityId } from '../packages/content';
import { buildHero, sealQuote, SlotId, type Profile } from '../packages/progression';
import { bonus } from '../packages/sim/arena';
import { type Bot, waitFor } from './network';

/** Buy as a guest at a teammate's castle. Ignore the first HTTP result until
 * after a disconnect, then prove a retry cannot give a second roll or bill. */
export async function verifyVesper(buyer: Bot, host: Bot) {
  const facility = FacilityId.CursedMerchant;
  const room = buyer.room!.roomId;
  const session = async () => (await buyer.api('session', {})).profile as Profile;
  const before = await session();
  const buy = { request: randomUUID(), action: sealQuote(before, 2, 1).request };
  assert.match((await buyer.api('act', buy, true)).message, /Cursed Merchant/);
  const approach = async () => {
    buyer.action({ type: 'visit', facility });
    await waitFor(() => buyer.own?.promptResident === facility, 'the Veiled Alcove');
    assert.match((await buyer.api('act', buy, true)).message, /Cursed Merchant/);
    buyer.input({ interact: true });
    await waitFor(() => buyer.own?.talkingTo === facility, 'Vesper conversation');
    buyer.input({ interact: false });
    assert.equal(host.own?.talkingTo, undefined);
  };
  await approach();
  assert.match((await host.api('act', buy, true)).message, /Cursed Merchant/);
  const first: Profile = await buyer.api('act', buy);
  await buyer.room!.leave(false);
  await waitFor(
    () => host.s?.players.some((p) => p.id === buyer.profile.id && !p.connected),
    'buyer disconnected',
  );
  await buyer.join({ room });
  assert.equal(buyer.own?.talkingTo, undefined);
  const restored = await session();
  const item = restored.items.find((i) => i.id === restored.lastUnseal);
  assert.ok(item?.merchant && item.bound);
  assert.equal(item.slot, SlotId.Helm);
  assert.deepEqual(
    item,
    first.items.find((i) => i.id === first.lastUnseal),
  );
  assert.equal(restored.money.gold, before.money.gold - buy.action.price);
  assert.equal(restored.items.length, before.items.length + 1);
  await approach();
  const replay: Profile = await buyer.api('act', buy);
  assert.equal(replay.lastUnseal, item.id);
  assert.equal(replay.money.gold, restored.money.gold);
  assert.match((await buyer.api('act', { ...buy, request: randomUUID() }, true)).message, /Offer changed/);
  const hero = buyer.me!.deck[buyer.me!.active].id;
  const equipped: Profile = await buyer.api('act', {
    request: randomUUID(),
    action: { type: 'equip', hero, slot: SlotId.Helm, item: item.id },
  });
  const character = equipped.heroes.find((h) => h.id === hero)!;
  const build = buildHero(equipped, character);
  // These rooms use open scaling. Apply the level growth earned in the
  // completed mission as well as equipment, set and curse contributions.
  const health = (build.stats?.health ?? 0) + (character.level - 1) * 0.7;
  const hp = Math.round(classes[character.classId].hp * bonus({ health }, 'health'));
  await waitFor(
    () =>
      host.s?.players.find((p) => p.id === buyer.profile.id)?.deck.find((h) => h.id === hero)?.maxHp === hp,
    'helmet stats replicated',
  );
  const persisted = await session();
  assert.equal(persisted.heroes.find((h) => h.id === hero)?.gear[SlotId.Helm], item.id);
  assert.equal(persisted.items.filter((i) => i.id === item.id).length, 1);
  assert.equal(persisted.money.gold, restored.money.gold);
  assert.ok(!JSON.stringify([host.s, host.own, host.party, host.profile]).includes(item.id));
  console.log(
    'Verified a private Vesper purchase, reconnect, single charge, equip and replicated max health.',
  );
}
