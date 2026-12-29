import { packPrivate, unpackPrivate, type PrivateFrame } from '../packages/contracts/private';
import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode } from '@msgpack/msgpack';
import { applyPrivateDelta, privateDelta } from '../packages/contracts/patch';
import { privateView } from '../packages/sim/private';
import { visibleGear, mapItems } from '../apps/client/play/lootMap';
import { fullFloor } from './hud/floor';

for (const count of [300, 420]) {
  void test(
    'a full floor stays private with shared baselines, one-drop deltas and stable grouped labels · ' + count,
    () => {
      const { info, state, owner } = fullFloor(count);
      const d = state.config.difficulty;
      const first = privateView(info);
      const raw = encode(first).byteLength;
      const packed = encode(packPrivate(first));
      const bytes = packed.byteLength;
      const copy = unpackPrivate(decode(packed) as PrivateFrame);
      assert.deepEqual(copy, decode(encode(first)));
      assert.ok(bytes < raw / 2);
      assert.ok(!JSON.stringify(state).includes(first.drops[0].loot.id));
      const same = privateView(info, first);
      assert.equal(privateDelta(first, same), null);
      assert.equal(first.drops, same.drops);
      const start = performance.now();
      const grouped = visibleGear(owner, first.drops, d);
      const initial = performance.now() - start;
      assert.ok(grouped.length <= 100);
      assert.equal(
        grouped.reduce((n, g) => n + g.count, 0),
        count,
      );
      const all = mapItems(owner, first.drops, d);
      assert.equal(all.length, count);
      assert.equal(grouped[0].rarity, all[0].gear.tier);
      const repeat = performance.now();
      for (let i = 0; i < 1000; i++) assert.equal(visibleGear(owner, first.drops, d), grouped);
      const cached = performance.now() - repeat;
      const selected = first.drops.at(-1)!.loot.id;
      assert.equal(visibleGear(owner, first.drops, d, selected).find((g) => g.targeted)?.loot.id, selected);
      const last = info.drops.pop()!;
      const shorter = privateView(info, first);
      info.drops.push(last);
      const next = privateView(info, shorter);
      const message = encode(privateDelta(shorter, next));
      assert.ok(message.byteLength < raw / 100);
      const merged = applyPrivateDelta(
        shorter,
        decode(message) as NonNullable<ReturnType<typeof privateDelta>>,
      );
      assert.deepEqual(merged, first);
      assert.equal(merged.drops[0], shorter.drops[0]);
      console.log('Private equipment load', {
        count,
        groups: grouped.length,
        raw,
        bytes,
        append: message.byteLength,
        initial,
        cached,
      });
    },
  );
}

void test('keyframes keep membership and Sense changes distinct across floor, risk and recent banks', () => {
  const { info } = fullFloor(12);
  const a = info.drops.pop()!.loot;
  const b = info.drops.pop()!.loot;
  a.party = a.party.slice(0, 3);
  b.roll = { ...b.roll!, sense: 'seeker', strength: 50 };
  info.banked.push(a);
  info.risk.push(b);
  const c = info.drops.at(-1)!.loot;
  delete c.roll;
  const frame = packPrivate(info);
  assert.ok('contexts' in frame);
  assert.equal(frame.contexts.length, 4);
  const copy = unpackPrivate(decode(encode(frame)) as PrivateFrame);
  assert.deepEqual(copy, decode(encode(info)));
  const after = privateView(info, info);
  after.drops = after.drops.slice(1);
  after.risk = [...after.risk, info.drops[0].loot];
  const edit = privateDelta(info, after)!;
  assert.deepEqual(applyPrivateDelta(copy, edit), decode(encode(after)));
  assert.equal(copy.drops.length, 10);
  frame.contexts.length = 1;
  assert.throws(() => unpackPrivate(frame), /Missing private/);
});
