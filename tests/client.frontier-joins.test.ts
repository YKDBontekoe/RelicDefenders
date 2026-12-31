import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { parts, type Design } from '../packages/content/frontier/rules';
import { editLayout, projection, type LayoutEdit } from '../apps/client/play/fieldPlacement';
import { fieldConfig, found, homestead, piece } from './frontier.fixture';

await initPhysics();

function design(kind: Design['kind'], x = 0, z = 0, yaw = 0, y = 0): Design {
  return { kind, x, y, z, yaw, tier: 1 };
}
function yard() {
  const guest = homestead();
  const { world, player, action, id, estate, p } = guest;
  action(found);
  const field = world.frame(id, fieldConfig).frontier!;
  function aim(edit: LayoutEdit, x: number, z: number) {
    const hero = { ...player, x, z: z - 11 };
    return projection(field, estate(), hero, edit, { yaw: 0, pitch: -0.12 }, p.money.gold);
  }
  return { ...guest, aim };
}

void test('a wall near a built Watchtower meets its centre and the server builds that exact joint', (t) => {
  const { world, aim, p, order, seconds, castle } = yard();
  t.after(() => world.dispose());
  order(piece('watch', 6, 0));
  seconds(65);
  const edit = editLayout('order', p, design('wall'));
  const preview = aim(edit, 10.5, 0.5);
  assert.ok(preview.valid && preview.item, preview.issue);
  const { x, y, z, yaw } = preview.item;
  assert.deepEqual([x, y, z, yaw], [10, 0, 0, 0]);
  order(piece('wall', x, z, y, yaw));
  seconds(6);
  const [tower, wall] = castle().parts;
  assert.ok(!wall.unfinished);
  assert.equal(wall.z, tower.z);
  assert.equal(wall.x - parts.wall.w / 2, tower.x + parts.watch.w / 2);
});

void test('all four faces join staged masonry in either order without rotating the chosen wall', (t) => {
  const { world, p, castle, aim } = yard();
  t.after(() => world.dispose());
  castle().level = 3;
  p.money.gold = 500;
  for (const tower of ['watch', 'bastion'] as const) {
    for (const wall of ['wall', 'reinforced'] as const) {
      for (const [dx, dz] of [
        [1, 0],
        [0, -1],
        [-1, 0],
        [0, 1],
      ]) {
        const yaw = dz ? Math.PI / 2 : 0;
        const distance = (parts[tower].w + parts[wall].w) / 2;
        for (const reverse of [false, true]) {
          const edit = editLayout('order', p, reverse ? design(tower) : design(wall, 0, 0, yaw));
          edit.staged = [reverse ? design(wall, 12, 0, yaw) : design(tower, 12, 0)];
          const x = 12 + dx * distance;
          const z = dz * distance;
          const preview = aim(edit, x + 0.5, z - 0.5);
          assert.ok(preview.valid && preview.item, preview.issue);
          const item = preview.item;
          assert.deepEqual([item.x, item.z, item.yaw], [x, z, reverse ? 0 : yaw]);
        }
      }
    }
  }
});

void test('Grid respects blocked ends, other storeys, intentional gaps and Free placement', (t) => {
  const { world, p, aim } = yard();
  t.after(() => world.dispose());
  const edit = editLayout('order', p, design('wall'));
  const tower = design('watch', 6, 0);
  edit.staged = [tower];
  assert.equal(aim(edit, 11.5, 0).item?.x, 11.5);
  edit.aim.align = 'Free';
  assert.equal(aim(edit, 10.5, 0.5).item?.x, 10.5);
  edit.aim.align = 'Grid';
  edit.staged = [design('watch', 6, 0, 0, parts.wall.h)];
  assert.equal(aim(edit, 10.5, 0.5).item?.x, 10.5);
  edit.staged = [tower, design('pillar', 10, 0)];
  const beside = aim(edit, 10.5, 1);
  assert.ok(beside.valid, beside.issue);
  assert.equal(beside.item?.z, 1);
  edit.aim.surface = false;
  assert.match(aim(edit, 10, 0).issue, /overlap/);
});

void test('continuous walls keep the centreline of a tower which was placed in Free', (t) => {
  const { world, p, aim } = yard();
  t.after(() => world.dispose());
  const edit = editLayout('order', p, design('wall'));
  edit.line = true;
  const tower = design('watch', 6.22, 0.36);
  edit.staged = [tower];
  const first = aim(edit, 10.5, 0.5);
  assert.ok(first.valid && first.item, first.issue);
  assert.equal(first.item.z, tower.z);
  edit.staged = [tower, first.item];
  edit.chain = { x: first.item.x + 4, y: 3, z: first.item.z };
  const next = aim(edit, 14.5, 0.5);
  assert.ok(next.valid && next.item, next.issue);
  assert.ok(Math.abs(next.item.x - first.item.x - 4) < 1e-8);
  assert.equal(next.item.z, tower.z);
});
