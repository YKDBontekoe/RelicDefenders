import test from 'node:test';
import assert from 'node:assert/strict';
import { DefenseId } from '../packages/content';
import { BuildingSite } from '../packages/content/frontier/placement';
import { parts } from '../packages/content/frontier/rules';
import { initPhysics } from '../packages/sim';
import { freshLink } from '../packages/sim/frontier/armory';
import { editLayout, projection } from '../apps/client/play/fieldPlacement';
import { garrison } from './frontier.fort';
import { fieldConfig, found, homestead, land, piece } from './frontier.fixture';

await initPhysics();

function yard() {
  const guest = homestead(2);
  const { p, castle, estate, action, world, player, id } = guest;
  action(found);
  p.money.gold = 10000;
  castle().level = estate().knowledge = 4;
  const defense = { hero: p.heroes[0].id, kind: DefenseId.BoltTurret, surface: 'ground' as const };
  const turret = (x: number, z: number, y: number) => ({ ...piece('defense', x, z, y), defense });
  function aim(x: number, z: number) {
    const field = world.frame(id, fieldConfig).frontier!;
    const edit = editLayout('order', p, { ...piece('defense', 0, 0), tier: 1, defense: freshLink(defense) });
    return projection(
      field,
      estate(),
      { ...player, x, z: z - 6 },
      edit,
      { yaw: 0, pitch: -0.12 },
      p.money.gold,
    );
  }
  return { ...guest, turret, aim };
}

for (const kind of ['ramp', 'stairs', 'roof'] as const) {
  void test(kind + ' placement requires turret contact at the actual top of the slope', (t) => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const { world, order, p, castle, seconds, turret, aim } = yard();
      t.after(() => world.dispose());
      const x = 8,
        z = 1;
      const { h, d } = parts[kind];
      const site = (run: number) => ({
        x: x + run * Math.round(Math.sin(yaw)),
        z: z + run * Math.round(Math.cos(yaw)),
      });
      const low = site(kind === 'roof' ? 1.5 : 0),
        high = site(kind === 'roof' ? 0 : d / 2);
      order(piece(kind, x, z, 0, yaw));
      seconds(60);
      const gold = p.money.gold;
      const preview = aim(low.x, low.z);
      assert.ok(!preview.valid && preview.item);
      assert.match(preview.issue, /top of the slope/);
      const index = new BuildingSite(land.seed, castle(), castle().parts);
      assert.equal(
        index.problem(preview.item, undefined, true),
        '',
        'retain the original layout during a move',
      );
      assert.throws(() => order(turret(low.x, low.z, h)), /top of the slope/);
      assert.equal(p.money.gold, gold);
      assert.equal(castle().parts.length, 1);
      const landing = aim(high.x, high.z);
      assert.ok(landing.valid && landing.item, landing.issue);
      assert.ok(Math.abs(landing.item.y - h) < 0.001);
      order(turret(high.x, high.z, h));
      seconds(60);
      assert.equal(gold - p.money.gold, landing.cost);
      assert.equal(castle().parts[1].y, h);
      assert.equal(castle().jobs.length, 0);
    }
  });
}
void test('flat firing decks and production roofs support weapons away from their centre', (t) => {
  for (const kind of ['lumber', 'mine', 'store', 'workshop', 'deck', 'platform', 'wall'] as const) {
    const { world, order, seconds, castle, turret, aim } = yard();
    t.after(() => world.dispose());
    const x = 8,
      z = 3;
    order(piece(kind, x, z));
    seconds(240);
    const preview = aim(x + 1, z);
    assert.ok(preview.valid && preview.item, kind + ' ' + preview.issue);
    order(turret(x + 1, z, parts[kind].h));
    seconds(60);
    assert.equal(castle().jobs.length, 0);
    assert.equal(castle().parts[1].y, parts[kind].h);
  }
});

void test('round tower corners cannot carry a floating weapon but a partial base on a pier can', (t) => {
  for (const kind of ['watch', 'bastion'] as const) {
    const { world, order, seconds, p, castle, aim, turret, player } = yard();
    t.after(() => world.dispose());
    const x = 7,
      z = -5;
    Object.assign(player, { x: 2, z });
    order(piece(kind, x, z));
    seconds(120);
    const { w, h } = parts[kind],
      gold = p.money.gold;
    const limit = w / 2;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const low = aim(x + a * limit, z + b * limit);
        assert.ok(!low.valid && low.item);
        assert.match(low.issue, /supporting edge/);
        const original = new BuildingSite(land.seed, castle(), castle().parts);
        assert.equal(original.problem(low.item, undefined, true), '');
      }
    assert.throws(() => order(turret(x + limit + 0.25, z + limit + 0.25, h)), /supporting edge/);
    assert.equal(p.money.gold, gold);
    order(turret(x + limit + 0.5, z, h));
    seconds(60);
    assert.equal(castle().parts[1].y, h);
    assert.equal(castle().jobs.length, 0);
  }
});

void test('the complete garrison retains both pairs of tower Ballistas', () => {
  const { estate } = garrison(47213, 'keeper', 200000000);
  const arms = estate.castle!.parts.filter((p) => p.defense?.kind === DefenseId.Ballista);
  assert.equal(arms.length, 4);
  for (const sign of [-1, 1]) {
    assert.ok(arms.some((p) => p.x === sign * 16.95 && p.z === -16.95 && p.y === parts.bastion.h));
    assert.ok(arms.some((p) => p.x === sign * 15 && p.z === 15.25 && p.y === parts.watch.h));
  }
});
