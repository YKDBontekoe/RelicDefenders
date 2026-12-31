import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, HZ } from '../packages/sim';
import { siteAt, sitesNear, villageTrail, field, biomes } from '../packages/content/frontier/land';
import { rite, trailGoal, wardenAt, nearbyTrail } from '../packages/content/frontier/trails';
import { tales } from '../packages/content/frontier/tales';
import { landProblem } from '../packages/content/frontier/placement';
import { excursions } from '../packages/content/frontier/encounters';
import { bodyAt } from '../packages/sim/move';
import { within } from '../packages/sim/arena';
import { hit, originAttack } from '../packages/sim/damage';
import { homestead, land, fieldConfig, found, piece } from './frontier.fixture';

await initPhysics();
const seed = land.seed;
const village = siteAt(seed, { x: 0, z: -4 })!;
const { shrine, hunt } = villageTrail(seed, village);
const speak = { type: 'warden', site: village.id } as const;

void test('six villages have distinct trails, protected sites and permanently earned castle designs', () => {
  const places = sitesNear(seed, field.spawn, 950).filter((q) => q.kind === 'settlement');
  assert.equal(new Set(places.map((q) => q.name)).size, biomes.length);
  assert.equal(new Set(tales.map((q) => q.relic)).size, biomes.length);
  for (const q of places) {
    const trail = villageTrail(seed, q);
    const nearby = sitesNear(seed, q, 60);
    for (const at of [trail.hunt, trail.shrine]) {
      assert.deepEqual(
        nearby.find((r) => r.id === at.id),
        at,
      );
      assert.equal(q.biome, at.biome);
      assert.match(landProblem(seed, at, []), /Leave space/);
    }
    assert.equal(trail.hunt.kind, tales[q.biome].danger);
    assert.equal(new Set(rite(seed, trail.shrine).map((r) => r.stone)).size, 3);
  }
});

void test('a warden, the three runes, a raider fight and a new castle bell use one private save', (t) => {
  const { world, estate, player, id, p, action, order } = homestead(2);
  t.after(() => world.dispose());
  const a = world.field,
    m = a.members.get(id)!;
  const go = (q: Parameters<typeof bodyAt>[0]) => Object.assign(player, bodyAt(q));
  const step = (n: number) => {
    for (let i = 0; i < n; i++) world.step(world.now + 1000 / HZ);
  };
  action(found);
  assert.throws(() => order(piece('bell', 4, 0)), /Unlock/);
  assert.throws(() => action(speak), /closer/);
  go(village);
  assert.throws(() => action(speak), /closer/);
  go(wardenAt(seed, village));
  assert.match(action(speak), /Last Chime/);
  const task = () => estate().errands![0];
  assert.deepEqual(nearbyTrail(seed, player, estate()), shrine);
  assert.ok(!JSON.stringify(world.frame(id, fieldConfig)).includes('errands'));
  const light = (stone: number) => action({ type: 'attune', site: shrine.id, stone });
  assert.throws(() => light(0), /closer/);
  assert.throws(() => light(3));
  const runes = rite(seed, shrine);
  go(runes[2]);
  assert.throws(() => light(2), /golden/);
  assert.throws(() => action({ type: 'search', site: shrine.id }), /no cache/);
  for (const r of runes) {
    go(r);
    light(r.stone);
  }
  assert.throws(() => light(0), /already/);
  assert.equal(task().shrine, true);
  assert.equal(task().hunt, false);
  assert.deepEqual(trailGoal(seed, task()).at, hunt);
  go(hunt);
  step(12);
  const guards = a.foes.filter((e) => within(e.view, hunt, 8));
  assert.equal(guards.length, 4);
  for (const enemy of guards) hit(a, originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view), enemy, 1e7);
  assert.equal(task().hunt, false);
  step(HZ * excursions.peace);
  go(hunt);
  action({ type: 'plunder', site: hunt.id });
  assert.deepEqual(nearbyTrail(seed, player, estate()), wardenAt(seed, village));
  go(wardenAt(seed, village));
  const before = p.money.gold;
  assert.match(action(speak), /bell unlocked/);
  assert.equal(p.money.gold, before + tales[0].gold);
  assert.deepEqual(estate().rewards, ['bell']);
  assert.equal(estate().errands?.length, 0);
  assert.throws(() => action(speak), /already/);
  go({ ...field.spawn, y: 3 });
  order(piece('bell', 4, 0));
  assert.equal(estate().castle?.parts[0]?.kind, 'bell');
});
