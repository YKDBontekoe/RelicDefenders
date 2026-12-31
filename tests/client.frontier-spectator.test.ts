import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { DefenseId } from '../packages/content';
import { emptyEstate } from '../packages/content/frontier/estate';
import { buildHero } from '../packages/progression/build';
import { estateAccount } from '../packages/progression/estate';
import { initPhysics } from '../packages/sim';
import { hurt } from '../packages/sim/party';
import { Director } from '../apps/client/render/core/camera';
import { viewpoints, observing, cycleView } from '../apps/client/play/fieldSpectator';
import { homestead, found, piece, fieldConfig } from './frontier.fixture';

await initPhysics();

void test('fallen defenders can follow a living ally, the core and surviving batteries without changing the simulation', (t) => {
  const { world, p, id, order, seconds, action, estate } = homestead(2);
  t.after(() => world.dispose());
  action(found);
  const defense = { hero: p.heroes[0].id, kind: DefenseId.BoltTurret, surface: 'ground' as const };
  order(
    ...[
      [-4, 0],
      [4, 0],
      [5, 3],
    ].map(([x, z]) => ({ ...piece('defense', x, z), defense })),
  );
  seconds(120);
  const ally = randomUUID(),
    party = randomUUID(),
    visitor = randomUUID();
  for (const actor of [ally, visitor]) {
    world.load({ owner: actor, name: 'Guest', estate: emptyEstate() });
    world.join(party, actor, 'Guest', [buildHero(p, p.heroes[0])], []);
  }
  action({ type: 'siege', confirm: true, difficulty: 0, risks: ['lastStand'] });
  const siege = world.sieges.owners.get(id)!;
  const run = siege.b.id;
  const { save } = world.change(
    party,
    ally,
    { request: randomUUID(), revision: estate().revision, action: { type: 'reinforce', siege: run } },
    estateAccount(p),
    world.now,
  );
  save.estate.revision++;
  world.load(save);
  seconds(0.04);
  const member = siege.a.members.get(id)!;
  assert.equal(viewpoints(world.frame(id, fieldConfig), member.view, run).length, 0);
  member.invuln = 0;
  hurt(siege.a, member, 100000, siege.c);
  seconds(0.04);
  const snapshot = world.frame(id, fieldConfig);
  const local = snapshot.players.find((q) => q.id === id)!;
  assert.equal(local.state, 'dead');
  assert.equal(viewpoints(snapshot, local, undefined).length, 0);
  assert.equal(viewpoints(snapshot, { ...local, id: visitor }, run).length, 0);
  const points = viewpoints(snapshot, local, run);
  assert.equal(points.length, 4);
  assert.equal(observing(points).key, run + '/player/' + ally);
  const original = structuredClone(snapshot);
  const director = new Director();
  const follow = (yaw: number) =>
    director.update(
      { mode: 'mission', snapshot, me: id, watching: observing(points), yaw, pitch: -0.12 },
      1160,
      700,
      0.033,
    );
  follow(0);
  const teammate = [...director.eye];
  assert.ok(cycleView(points, 1));
  assert.equal(observing(points).key, run + '/core');
  follow(0);
  assert.notDeepEqual(director.eye, teammate);
  const core = [...director.eye];
  follow(Math.PI / 2);
  assert.notDeepEqual(director.eye, core);
  assert.ok(director.eye.every(Number.isFinite));
  assert.ok(cycleView(points, 1));
  assert.match(observing(points).key, /\/wall\//);
  follow(0);
  assert.deepEqual(snapshot, original);
  const cut = structuredClone(snapshot);
  for (const q of cut.towers) q.hp = 0;
  for (const q of cut.players) q.connected = false;
  const last = viewpoints(cut, local, run);
  assert.equal(last.length, 1);
  assert.equal(observing(last).key, run + '/core');
  assert.equal(cycleView([], 1), false);
  assert.equal(viewpoints(snapshot, { ...local, state: 'alive' }, run).length, 0);
});
