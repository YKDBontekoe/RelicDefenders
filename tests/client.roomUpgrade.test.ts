import test from 'node:test';
import assert from 'node:assert/strict';
import { roomUpgrade } from '../apps/client/ui/roomUpgrade';
import { RoomId, economy, rooms } from '../packages/progression';
import { fixture } from './progress.fixture';

void test('every restoration preview agrees with the resulting level and actual cost', () => {
  const { p, act } = fixture();
  p.money.gold = 20000;
  p.money.essence = 20000;
  for (const [room, name] of rooms.entries()) {
    for (let level = 0; level < economy.forge.roomCap; level++) {
      const original = structuredClone(p);
      const preview = roomUpgrade(p, room);
      assert.deepEqual(p, original);
      assert.equal(preview.level, level);
      assert.ok(preview.before && preview.after && preview.cost, name);
      assert.notEqual(preview.before, preview.after, name);
      act({ type: 'room', room });
      assert.equal(roomUpgrade(p, room).before, preview.after, name);
      assert.equal(original.money.gold - p.money.gold, preview.cost.gold);
      assert.equal(original.money.essence - p.money.essence, preview.cost.essence);
    }
    const full = roomUpgrade(p, room);
    assert.equal(full.after, undefined);
    assert.equal(full.cost, undefined);
  }
});

void test('room benefits include other halls and reflect the displayed fortress', () => {
  const { p } = fixture();
  const host = p.home.rooms.slice();
  host[RoomId.TrophyHall] = 2;
  host[RoomId.Vault] = 1;
  assert.equal(roomUpgrade(p, RoomId.GreatHall, host).before, '32 slots');
  assert.equal(roomUpgrade(p, RoomId.GreatHall, host).after, '44 slots');
  assert.equal(roomUpgrade(p, RoomId.TrophyHall, host).after, '36 slots');
  assert.equal(roomUpgrade(p, RoomId.Vault, host).after, '160 slots');
  assert.equal(roomUpgrade(p, RoomId.Vault).before, '120 slots');
  assert.equal(roomUpgrade(p, RoomId.Marketplace).after, '4% fee');
  assert.equal(roomUpgrade(p, RoomId.PortalChamber).after, '+3% gold');
  assert.equal(roomUpgrade(p, RoomId.RuneLaboratory).after, '17 Essence');
  assert.equal(roomUpgrade(p, RoomId.DefenseWorkshop).after, '4% off');
});
