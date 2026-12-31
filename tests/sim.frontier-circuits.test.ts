import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { initPhysics, HZ } from '../packages/sim';
import { bodyAt } from '../packages/sim/move';
import type { FrontierIntent } from '../packages/sim/types';
import { frontierSchema } from '../packages/sim/frontier/schema';
import { biomes, field, sitesNear, siteAt, type Site } from '../packages/content/frontier/land';
import {
  circuitGates,
  circuitPost,
  circuitRules as r,
  circuitWins,
  mountAvailable,
} from '../packages/content/frontier/circuits';
import { mounts, roadRules } from '../packages/content/frontier/roads';
import { castleRules } from '../packages/content/frontier/rules';
import { emptyEstate } from '../packages/content/frontier/estate';
import { homestead, land, fieldConfig } from './frontier.fixture';
import { basicHero } from './sim.fixture';

await initPhysics();
const seed = land.seed;
const first = siteAt(seed, { x: 0, z: -4 })!;
const places = sitesNear(seed, field.spawn, 950).filter((q) => q.kind === 'settlement');
const courses = biomes.map((_, i) => places.find((q) => q.biome === i)!);

function rider(t: { after: (fn: () => void) => unknown }) {
  const h = homestead(2);
  const { world, id, player, estate, action } = h;
  t.after(() => world.dispose());
  let seq = 0;
  function step(n = 1) {
    for (let i = 0; i < n; i++) world.step(world.now + 1000 / HZ);
  }
  function travel(action: FrontierIntent) {
    return world.travel(
      fieldConfig.runId,
      id,
      frontierSchema.parse({ action, request: randomUUID(), revision: estate().revision }),
    );
  }
  function arrive(q: Site) {
    Object.assign(player, bodyAt(circuitPost(seed, q)));
    delete player.riding;
    step(roadRules.rideDelay + 12);
  }
  const view = () => world.privateState(id).frontier!.circuit;
  const start = (q = first, mount = 0) => travel({ type: 'circuit', site: q.id, mount });
  const record = (q = first) => action({ type: 'finishCircuit', site: q.id });
  const follow = (village: Site, slow = 0) => {
    for (const [index, goal] of circuitGates(seed, village).entries()) {
      if (slow && index === 2) step(slow);
      let attempts = 0;
      const distance = () => Math.hypot(goal.x - player.x, goal.z - player.z);
      while (distance() > 0.68 && attempts++ < 4 * HZ) {
        const d = Math.max(2.2, distance());
        const yaw = Math.atan2(goal.x - player.x, goal.z - player.z);
        assert.ok(
          world.input(id, { seq: ++seq, x: 0, z: Math.min(1, distance() / d), yaw, pitch: 0, sprint: d > 4 }),
        );
        step();
      }
      assert.ok(
        distance() <= 0.68,
        village.name +
          ' · stuck before gate ' +
          (index + 1) +
          ' at ' +
          (player.x - village.x).toFixed(1) +
          ',' +
          (player.z - village.z).toFixed(1),
      );
      assert.ok(world.input(id, { seq: ++seq, x: 0, z: 0, pitch: 0, yaw: player.yaw }));
      step(3);
      assert.equal(view()?.gate, index + 1, village.name + ' · gate ' + (index + 1));
    }
    const finish = view()!;
    assert.ok(finish.finish! > finish.start!);
    return finish.finish! - finish.start!;
  };
  return { ...h, step, arrive, view, travel, start, record, follow };
}

void test('all six riding trials follow the real streets and unlock a cosmetic mount once', (t) => {
  const { player, p, world, id, arrive, travel, start, record, follow, view, estate } = rider(t);
  const before = p.money.gold;
  const unicorn = { type: 'ride', mount: r.mount } as const;
  assert.throws(() => travel(unicorn), /six/);
  assert.equal(new Set(courses.map((q) => circuitPost(seed, q).name)).size, biomes.length);
  for (const [i, town] of courses.entries()) {
    for (const pos of circuitGates(seed, town))
      assert.ok(Math.hypot(pos.x - town.x, pos.z - town.z) + 0.6 < castleRules.settlementMargin);
    arrive(town);
    start(town, i % 3);
    assert.equal(player.riding, i % 3);
    assert.ok(!JSON.stringify(world.frame(id, fieldConfig)).includes('circuit'));
    assert.throws(() => record(town), /Finish/);
    const elapsed = follow(town);
    assert.ok(elapsed <= r.seconds * HZ);
    assert.match(record(town), /gold/);
    assert.equal(view(), undefined);
    assert.throws(() => record(town), /Finish/);
    assert.equal(circuitWins(estate()), i + 1);
    assert.equal(estate().rides![i]!.ticks, elapsed);
    assert.equal(p.money.gold, before + (i + 1) * r.gold);
    assert.equal(mountAvailable(estate(), r.mount), i + 1 === biomes.length);
    travel({ type: 'ride', mount: null });
  }
  arrive(first);
  assert.equal(travel(unicorn), mounts[r.mount].name);
  assert.equal(player.riding, r.mount);
});

void test('only a new best at the flag is saved and guests cannot claim each other’s times', (t) => {
  const { player, p, world, id, arrive, start, record, follow, view, estate } = rider(t);
  const before = p.money.gold;
  arrive(first);
  world.load({ owner: 'peer', name: 'Rider', estate: emptyEstate() });
  world.join('second', 'peer', 'Rider', [basicHero()], []);
  start();
  const initial = view()!;
  const slow = follow(first, 60);
  assert.equal(initial.gate, 0);
  assert.equal(world.privateState('peer').frontier?.circuit, undefined);
  assert.ok(world.frame(id, fieldConfig).players.some((p) => p.id === id && p.riding === 0));
  const end = player.x;
  player.x += 9;
  assert.throws(() => record(), /flag/);
  player.x = end;
  assert.throws(() => record(courses[1]), /Finish/);
  record();
  assert.equal(estate().rides![0]?.ticks, slow);
  arrive(first);
  start();
  const fast = follow(first);
  assert.ok(fast < slow);
  assert.match(record(), /New best/);
  assert.equal(estate().rides![0]?.ticks, fast);
  assert.equal(p.money.gold, before + r.gold);
  arrive(first);
  start();
  follow(first, 120);
  assert.throws(() => record(), /best/);
  assert.equal(estate().rides![0]?.ticks, fast);
  assert.equal(p.money.gold, before + r.gold);
});

void test('trials reject remote or invented finishes and stop on dismount, disconnect, fast travel and timeout', (t) => {
  const { player, world, id, arrive, travel, start, record, view, step } = rider(t);
  assert.throws(() => start(), /flag/);
  assert.throws(() => travel({ type: 'circuit', site: first.id, mount: 0, ticks: 1 } as FrontierIntent));
  arrive(first);
  assert.throws(() => start(first, r.mount), /six/);
  start();
  assert.throws(() => start(), /Dismount/);
  const gates = circuitGates(seed, first);
  Object.assign(player, gates[2]);
  step();
  assert.equal(view()!.gate, 0);
  assert.throws(() => record(), /Finish/);
  travel({ type: 'ride', mount: null });
  assert.equal(view(), undefined);
  arrive(first);
  start();
  world.connect(id, false);
  assert.equal(view(), undefined);
  world.connect(id, true);
  arrive(first);
  start();
  travel({ type: 'travel', to: 'outskirts' });
  assert.equal(view(), undefined);
  arrive(first);
  start();
  step(r.startWindow * HZ);
  assert.ok(view());
  step();
  assert.equal(view(), undefined);
  arrive(first);
  start();
  Object.assign(player, gates[0]);
  step();
  assert.equal(view()!.gate, 1);
  step(r.seconds * HZ);
  assert.ok(view());
  step();
  assert.equal(view(), undefined);
  assert.throws(() => record(), /Finish/);
});
