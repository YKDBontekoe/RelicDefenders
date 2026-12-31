import test from 'node:test';
import assert from 'node:assert/strict';
import { homestead, piece, found, fieldConfig } from './frontier.fixture';
import { initPhysics } from '../packages/sim';
import { partSolids } from '../packages/content/frontier/solids';
import { envelope } from '../packages/content/frontier/placement';
import { editLayout, turnedHeading } from '../apps/client/play/fieldPlacement';
import { galleryEstate } from './frontier.gallery';
import { parts } from '../packages/content/frontier/rules';
await initPhysics();

void test('Free mode allows a 15 degree turn for a chair and realigns precisely after changing to Grid', (t) => {
  const { world, p, order, action, seconds, castle, estate, id } = homestead(2);
  t.after(() => world.dispose());
  action(found);
  const step = Math.PI / 12;
  const edit = editLayout('order', p, { kind: 'chair', x: 5, z: -3, y: 0, yaw: 0, tier: 1 });
  edit.aim.align = 'Free';
  edit.aim.yaw = turnedHeading(edit, 1);
  assert.equal(edit.aim.yaw, step);
  const chair = piece('chair', 5, -3, 0, edit.aim.yaw);
  order(chair);
  seconds(5);
  const c = castle(),
    part = c.parts[0];
  const space = envelope(c, part);
  const [view] = world.frame(id, fieldConfig).frontier!.holdings[0].parts;
  assert.deepEqual(partSolids(c, view), [space]);
  assert.ok(space.w > parts.chair.w);
  assert.equal(estate().auto?.pieces[0].yaw, step);
  assert.throws(() => order(piece('wall', -10, -6, 0, step)), /quarter/);
  assert.throws(() => order(piece('chair', 5 + parts.chair.w + 0.03, -3)), /overlap/);
  edit.aim.align = 'Grid';
  assert.equal(turnedHeading(edit, 1), Math.PI / 2);
  assert.equal(turnedHeading(edit, -1), 0);
  const wall = editLayout('order', p, { kind: 'gate', x: -6, z: 0, y: 0, yaw: 0, tier: 1 });
  wall.aim.align = 'Free';
  assert.equal(turnedHeading(wall, -1), -Math.PI / 2);
});

void test('the rotated trophy collection stands on the guest side of the rear gallery', () => {
  const gallery = galleryEstate(47213, 'local', Date.now());
  const c = gallery.castle!;
  const row = c.parts.filter((p) => p.kind === 'trophy' && p.display != null);
  assert.equal(row.length, 4);
  assert.equal(new Set(row.map((q) => q.display)).size, 4);
  for (const p of row) {
    const box = envelope(c, p);
    assert.equal(box.w, parts.trophy.w);
    assert.ok(!p.unfinished);
    assert.equal(gallery.auto?.pieces.find((item) => item.display === p.display)?.yaw, p.yaw);
  }
});
