import assert from 'node:assert/strict';
import test from 'node:test';
import { layout, beneath } from '../packages/content/layout';
import { visitors, nearestVisitor, traffic, CrowdMotion } from '../apps/client/render/world/square';
import { visitorPose, cascade } from '../apps/client/render/world/errands';
import { T } from '../apps/client/render/core/sculpt';
import { J } from '../apps/client/render/actors/costumes';

void test('the square stays active, crosses water on the four little bridges and avoids walls and dummies', () => {
  const scene = layout(10);
  const players = [scene.spawn];
  const crowd = new CrowdMotion();
  const first = traffic(0, [], players);
  const routes = new Set<number>();
  const crossings = new Set<number>();
  let previous = first;
  const walls = scene.solids.filter((s) => s.kind === 'wall');
  assert.equal(new Set(visitors.map((v) => v.name)).size, visitors.length);
  assert.ok(visitors.length >= 20);
  assert.ok(first.filter((p) => Math.hypot(p.x, p.z) < 7).length >= 6);
  for (let tick = 0; tick < 30 * 120; tick++) {
    const time = tick / 30;
    const now = crowd.update(time, traffic(time, [], players));
    for (const a of now) {
      const { x, z, id } = a;
      const r = Math.hypot(x, z);
      if (Math.hypot(x - first[id].x, z - first[id].z) > 4) routes.add(id);
      if (r >= 8.056 && r < 9.281) {
        assert.ok(Math.min(Math.abs(x), Math.abs(z)) < 1.53, 'missed the footbridge at ' + tick);
        crossings.add(Math.abs(x) > Math.abs(z) ? Math.sign(x) : Math.sign(z) * 2);
      }
      assert.ok(!walls.some((q) => beneath(q, x, z, 0.26)));
      assert.ok(!scene.targets.some((q) => Math.hypot(q.x - x, q.z - z) < 0.87));
      assert.ok(Math.hypot(x - previous[id].x, z - previous[id].z) <= 0.15);
      for (let j = 0; j < id; j++) assert.ok(Math.hypot(x - now[j].x, z - now[j].z) > 0.51);
    }
    previous = now;
  }
  assert.equal(crossings.size, 4);
  assert.equal(routes.size, visitors.filter((v) => v.speed > 0).length);
});
void test('a greeting stops one walker, preserves everyone else’s schedule, and continues from the same footfall', () => {
  const at = 2.15,
    time = 3.6;
  const before = traffic(at);
  const id = visitors.findIndex((v) => v.trade === 'runner');
  const target = before[id];
  assert.equal(nearestVisitor(before, target)?.id, id);
  const encounter = {
    run: 'test',
    id,
    start: at,
    until: at + time,
    delays: visitors.map((_, i) => (i === id ? time : 0)),
  };
  const during = traffic(at + 0.9, [], [], encounter);
  const after = traffic(at + time + 0.5, [], [], encounter);
  assert.equal(during[id].speed, 0);
  assert.ok(Math.abs(during[id].distance - target.distance) < 1e-5);
  assert.ok(Math.abs(after[id].distance - traffic(at + 0.5)[id].distance) < 1e-5);
  assert.equal(after[id + 1].distance, traffic(at + time + 0.5)[id + 1].distance);
  assert.equal(nearestVisitor(before, { x: 29, z: 29 }), undefined);
});
void test('visitors have animated hands, grounded shoes and continuous juggling arcs', () => {
  const marks = new Set<number>();
  for (let frame = 0; frame < 60; frame++) {
    const t = frame / 30;
    for (const p of traffic(t)) {
      const pose = visitorPose(p, T(), t, { x: 0, z: -5 });
      for (const bone of pose) if (bone) assert.ok(bone.every(Number.isFinite));
      const height = Math.min(pose[J.footL][7], pose[J.footR][7]);
      assert.ok(height >= 0.089 && height < 0.204);
      marks.add(pose[J.handR][7]);
    }
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = cascade(t, i);
      assert.ok(Math.abs(x) <= 0.251 && y > 1 && y < 2.2 && z > 0.3);
      const prev = cascade(t + 1 / 1000, i);
      assert.ok(Math.hypot(x - prev[0], y - prev[1], z - prev[2]) < 0.006);
    }
  }
  assert.ok(marks.size > 120);
});
