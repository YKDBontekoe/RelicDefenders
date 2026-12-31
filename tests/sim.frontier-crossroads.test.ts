import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field } from '../packages/content/frontier/land';
import { roadRules } from '../packages/content/frontier/roads';
import { marketLane } from '../packages/content/frontier/geography';
import { signpost } from '../packages/content/frontier/trails';
import { initPhysics } from '../packages/sim';
import { found, homestead, piece } from './frontier.fixture';
import { basicHero } from './sim.fixture';

await initPhysics();

void test('a newcomer can leave a closed two-storey ring at Greenvale and returns normally when the gate opens', (t) => {
  const { world, player, action, p, order, seconds, castle } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 1000;
  action({ type: 'claim', x: 0, z: 3 });
  const z = field.spawn.z - castle().z;
  const walls = [];
  for (const y of [0, 3.2])
    for (const sign of [-1, 1])
      for (const side of [-2, 2]) {
        const gate = y === 0 && sign === -1 && side === 2;
        walls.push(piece(gate ? 'gate' : 'wall', side, z + sign * 4.5, y));
        walls.push(piece('wall', sign * 4.3, z + side, y, Math.PI / 2));
      }
  order(...walls);
  seconds(180);
  assert.equal(castle().jobs.length, 0);
  const id = 'traveler';
  const estate = emptyEstate();
  world.load({ owner: id, name: id, estate });
  Object.assign(player, { x: 10, z: 0 });
  world.join('visitors', id, id, [basicHero()], []);
  const guest = world.explorers.get(id)!.member.view;
  const go = () =>
    world.travel('visitors', id, {
      action: { type: 'travel', to: 'outskirts' },
      request: randomUUID(),
      revision: estate.revision,
    });
  assert.equal(estate.waypoints.length, 0);
  assert.ok(guest.z < field.spawn.z - 5.5, 'the first arrival stays outside the sealed ring');
  const { village } = signpost(world.terrain, field.spawn);
  assert.equal(guest.x, village.x + marketLane(village.biome, guest.z - village.z));
  // Someone already at the sign when construction finishes must also have an exit.
  Object.assign(guest, field.spawn);
  go();
  assert.ok(guest.z < field.spawn.z - 5.5, 'Greenvale must offer an exit past the closed ring');
  assert.equal(world.field.nav.blocked(guest.x, guest.z), false);
  assert.equal(guest.y, world.field.nav.height(guest.x, guest.z));
  for (let z = guest.z; z > village.z + roadRules.plaza; z -= 0.5) {
    const x = village.x + marketLane(village.biome, z - village.z);
    assert.ok(!world.field.nav.blocked(x, z), 'a clear public road leads to the market');
  }
  assert.equal(estate.waypoints.length, 0);
  assert.throws(go, /Wait/);
  Object.assign(player, { x: 2, z: -8 });
  action({ type: 'gate', id: castle().parts.find((q) => q.kind === 'gate')!.id });
  Object.assign(player, { x: 10, z: 0 });
  for (let i = 0; i < roadRules.travelDelay; i++) world.step(world.now + 1000 / 30);
  go();
  assert.deepEqual({ x: guest.x, z: guest.z }, field.spawn);
});

void test('a bridge and a wall with a walkable detour leave arrivals at the sign', (t) => {
  const { world, player, action, order, seconds, castle, estate } = homestead();
  t.after(() => world.dispose());
  action(found);
  castle().level = estate().knowledge = 2;
  order(piece('bridge', 0, -13), piece('wall', 0, -8.5));
  seconds(120);
  assert.equal(castle().jobs.length, 0);
  Object.assign(player, { x: 10, z: 0 });
  world.load({ owner: 'guest', name: 'Guest', estate: emptyEstate() });
  world.join('visitors', 'guest', 'Guest', [basicHero()], []);
  const { x, z } = world.explorers.get('guest')!.member.view;
  assert.deepEqual({ x, z }, field.spawn);
});
