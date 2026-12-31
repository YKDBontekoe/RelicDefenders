import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { bodyAt } from '../packages/sim/move';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field, sitesNear, siteAt, biomes, landSeed } from '../packages/content/frontier/land';
import { finds, marks } from '../packages/content/frontier/finds';
import { roadRules } from '../packages/content/frontier/roads';
import { basicHero } from './sim.fixture';
import { land, homestead, piece, found, fieldConfig } from './frontier.fixture';

await initPhysics();

void test('the original coffer keeps its location and distant finds can replace every mark under a claim', () => {
  for (const seed of [0, 1, 123923, 47213, 0xffffffff]) {
    const starter = siteAt(seed, { x: -1, z: 0 })!;
    assert.deepEqual([starter.x, starter.z, starter.seal, starter.name], [-28, 16, 0, 'Buried coffer']);
    const sites = sitesNear(seed, { x: -5313, z: 2389 }, 1100).filter((q) => q.kind === 'treasure');
    assert.equal(new Set(sites.map((q) => q.seal)).size, finds.length);
    for (const q of sites) assert.equal(q.name, finds[q.seal!].name);
  }
});

void test('six distinct seals pay their own bonus once, persist privately and unlock a real castle work order', (t) => {
  const { world, estate, p, player, action, order, seconds } = homestead(2);
  t.after(() => world.dispose());
  assert.equal(marks(estate().seals), 0);
  action(found);
  const desk = piece('cartography', 6, 0);
  assert.throws(() => order(desk), /Unlock/);
  world.load({ owner: 'peer', name: 'Guest', estate: emptyEstate() });
  world.join('second', 'peer', 'Guest', [basicHero()], []);
  const list = sitesNear(land.seed, field.spawn, 900).filter(
    (q) => q.kind === 'treasure' && Math.hypot(q.x, q.z) > 90,
  );
  for (const [index, f] of finds.entries()) {
    const q = list.find((q) => q.seal === index)!;
    const search = { type: 'search', site: q.id } as const;
    assert.throws(() => action(search), /closer/);
    Object.assign(player, bodyAt(q));
    const gold = p.money.gold,
      essence = p.money.essence,
      region = biomes[q.biome].region,
      mats = p.materials[region];
    const receipt = action(search);
    assert.ok(receipt.includes(f.mark + ' seal ' + (index + 1) + '/6'), receipt);
    assert.equal(receipt.includes('Cartographer'), index === finds.length - 1);
    const reward = 10 + (landSeed(land.seed, Math.floor(q.x), Math.floor(q.z)) % 6);
    assert.equal(p.money.gold - gold, reward + f.gold);
    assert.equal(p.materials[region] - mats, 1 + f.material);
    assert.equal(p.money.essence - essence, f.essence);
    assert.equal(marks(estate().seals), index + 1);
    assert.throws(() => action(search), /already/);
    const budget = p.money.gold;
    seconds(roadRules.searchDelay / 1000);
    assert.doesNotMatch(action(search), /seal|Cartographer/);
    assert.equal(p.money.gold - budget, reward);
    assert.equal(p.money.essence - essence, f.essence);
    assert.equal(p.materials[region] - mats, 2 + f.material);
    const saved = JSON.parse(JSON.stringify(estate())) as ReturnType<typeof estate>;
    world.load({ owner: p.id, name: p.name, estate: saved });
    assert.equal(marks(estate().seals), index + 1);
    assert.equal(world.privateState('peer').frontier!.estate.seals, undefined);
    assert.ok(!JSON.stringify(world.frame('peer', fieldConfig)).includes('"seals"'));
  }
  assert.deepEqual(estate().rewards, ['cartography']);
  Object.assign(player, bodyAt({ x: 0, y: 3, z: -5 }));
  order(desk);
  seconds(5);
  const built = estate().castle!.parts.at(-1)!;
  assert.equal(built.kind, 'cartography');
  assert.ok(!built.unfinished);
});
