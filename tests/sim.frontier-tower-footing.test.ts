import assert from 'node:assert/strict';
import test from 'node:test';
import { HZ, initPhysics } from '../packages/sim';
import { bodyAt, move } from '../packages/sim/move';
import { emptyEstate } from '../packages/content/frontier/estate';
import { elevation } from '../packages/content/frontier/land';
import { parts, towerCap } from '../packages/content/frontier/rules';
import { groundAt } from '../packages/content/layout';
import { found, homestead, land, piece } from './frontier.fixture';
import { basicHero } from './sim.fixture';

await initPhysics();

function buildTower(kind: 'watch' | 'bastion') {
  const home = homestead();
  home.action(found);
  home.p.money.gold = 10000;
  home.castle().level = home.estate().knowledge = 4;
  const x = 8,
    z = 8;
  Object.assign(home.player, { x, y: 3, z: z - 6 });
  home.order(piece(kind, x, z));
  home.seconds(120);
  const c = home.castle();
  const top = { x: x + c.x, y: c.y + parts[kind].h, z: z + c.z };
  const scene = home.world.field.scene;
  assert.equal(groundAt(scene, top.x, top.z), top.y);
  return { ...home, top, scene };
}

for (const kind of ['watch', 'bastion'] as const) {
  const { w, h, name } = parts[kind];
  void test(name + ' lets the owner and a visitor walk off all four open corners', (t) => {
    const { world, id, player, top, scene } = buildTower(kind);
    t.after(() => world.dispose());
    world.load({ owner: 'visitor', name: 'Visitor', estate: emptyEstate() });
    world.join('other', 'visitor', 'Visitor', [basicHero()], []);
    const guest = world.field.members.get('visitor')!.view;
    let seq = 0;
    for (const sign of [-1, 1]) {
      Object.assign(player, bodyAt(top));
      Object.assign(guest, bodyAt(top));
      const predicted = bodyAt(top);
      const walking = kind === 'watch' ? 14 : 20;
      for (let i = 0; i < walking + HZ * 3; i++) {
        const x = i < walking ? 0.66 : 0;
        const frame = { seq: ++seq, x, z: x * sign, yaw: 0, pitch: 0 };
        assert.ok(world.input(id, frame));
        assert.ok(world.input('visitor', { ...frame, x: -x, z: -x * sign }));
        move(predicted, frame, scene);
        world.step(world.now + 1000 / HZ);
        assert.equal(player.grounded, predicted.grounded);
        assert.ok(Math.abs(player.y - predicted.y) < 0.001);
      }
      for (const hero of [player, guest]) {
        assert.ok(Math.abs(hero.x - top.x) > w / 2 && Math.abs(hero.z - top.z) > w / 2);
        assert.ok(hero.grounded);
        assert.equal(hero.y, elevation(land.seed, hero.x, hero.z));
      }
    }
  });

  void test(name + ' permits landing and moving in the empty corner but blocks the stone base', (t) => {
    const { world, top, scene } = buildTower(kind);
    t.after(() => world.dispose());
    const corner = { x: top.x + w * 0.46, z: top.z + w * 0.46, y: top.y + 1 };
    const ground = elevation(land.seed, corner.x, corner.z);
    const b = bodyAt(corner);
    b.grounded = false;
    for (let seq = 1; seq <= 60; seq++) move(b, { seq, x: 0, z: 0, yaw: 0, pitch: 0 }, scene);
    assert.ok(b.grounded);
    assert.equal(b.y, ground);
    assert.equal(groundAt(scene, corner.x, corner.z), ground);
    for (let seq = 61; seq <= 80; seq++) move(b, { seq, x: -1, z: -1, yaw: 0, pitch: 0 }, scene);
    const base = w * towerCap.radiusRatio * Math.cos(Math.PI / towerCap.sides);
    assert.ok(Math.hypot(b.x - top.x, b.z - top.z) >= base + 0.41);
    assert.ok(b.x < corner.x - 0.1 && b.z < corner.z - 0.1);
    for (let seq = 81; seq <= 100; seq++) move(b, { seq, x: 1, z: 1, yaw: 0, pitch: 0 }, scene);
    assert.ok(b.x > corner.x + 1 && b.z > corner.z + 1);
  });

  void test(
    name + ' lets a grappling hook reach the pier beyond an open corner and only runs on stone',
    (t) => {
      const { world, scene, top } = buildTower(kind);
      t.after(() => world.dispose());
      const frame = { seq: 1, x: 0, z: 1, yaw: 0, pitch: 0 };
      const x = top.x + w / 2;
      const hero = bodyAt({ x, y: top.y - h, z: top.z - w / 2 - 2 });
      const hooked = move(hero, { ...frame, moveSkill: 'grapple' }, scene, {}, ['grapple']);
      assert.ok(typeof hooked === 'object');
      assert.ok(Math.abs(hooked.anchor.z - top.z) <= towerCap.pierWidth / 2 + 0.12);
      function run(z: number) {
        const falling = bodyAt({ x: x + 0.5, y: top.y - 2, z });
        falling.grounded = false;
        return move(falling, { ...frame, moveSkill: 'wallRun' }, scene, {}, ['wallRun']);
      }
      assert.equal(run(top.z - w / 2), undefined);
      assert.equal(run(top.z), 'wallRun');
    },
  );

  void test(
    name + ' supports the last centimetre of each pier and both directions across a wall joint',
    (t) => {
      const { world, order, seconds, top, scene } = buildTower(kind);
      t.after(() => world.dispose());
      for (const axis of ['x', 'z'] as const)
        for (const sign of [-1, 1]) {
          const b = bodyAt(top);
          b[axis] += (sign * w) / 2;
          assert.equal(groundAt(scene, b.x, b.z), top.y);
          b[axis] += sign * 0.4;
          move(b, { seq: 1, x: 0, z: 0, yaw: 0, pitch: 0 }, scene);
          assert.ok(b.grounded && b.y === top.y);
          b[axis] += sign * 0.02;
          move(b, { seq: 2, x: 0, z: 0, yaw: 0, pitch: 0 }, scene);
          assert.ok(!b.grounded);
        }

      const joint = top.x + w / 2;
      const wall = joint + parts.wall.w / 2;
      order(
        ...Array.from({ length: Math.round(h / parts.wall.h) }, (_, i) =>
          piece('wall', wall, top.z, i * parts.wall.h),
        ),
      );
      seconds(180);
      for (const sign of [-1, 1]) {
        const b = bodyAt({ ...top, x: joint - sign * 1.6 });
        for (let seq = 1; seq <= 15; seq++) {
          move(b, { seq, x: sign, z: 0, yaw: 0, pitch: 0 }, scene);
          assert.ok(b.grounded && Math.abs(b.y - top.y) < 0.001);
        }
        assert.ok((b.x - joint) * sign > 1);
      }
    },
  );
}
