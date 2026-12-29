import assert from 'node:assert/strict';
import test from 'node:test';
import { castSolid } from '../apps/client/render/core/camera';
import { floorAt, groundAt, layout, point } from '../packages/content/layout';
import { terrain } from '../packages/content/terrain';
import { Geometry, initPhysics } from '../packages/sim/physics';
import { bodyAt, move } from '../packages/sim/move';
import { validatePlacement } from '../packages/sim/build';
import { addPlayer } from '../packages/sim/party';
import { Arena } from '../packages/sim/arena';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('The summit, four angled shoulders and gable faces use the same height in aiming and physics', () => {
  let count = 0;
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    for (const q of scene.solids) {
      const c = q.crest;
      if (!c) continue;
      count++;
      const geometry = new Geometry({ ...scene, solids: [q] });
      try {
        const y = q.h + q.y + 3;
        for (let i = 0; i < 9; i++)
          for (let j = 0; j < 9; j++) {
            const x = q.x + (i - 4) * 0.121 * q.w,
              z = q.z + (j - 4) * 0.121 * q.d;
            const floor = floorAt(q, x, z);
            const predicted = castSolid([x, y, z], [0, -1, 0], q);
            const hit = geometry.trace(point(x, z, y), point(0, 0, -1), y + 1);
            assert.equal(predicted?.surface, 'ground');
            assert.ok(Math.abs(y - predicted.time - floor) < 1e-5);
            assert.ok(
              hit && Math.abs(hit.point.y - floor) < 0.003,
              [map, q.x, q.z, x, z, hit?.point.y, floor].join('/'),
            );
            assert.ok(groundAt(scene, x, z) >= floor - 1e-5);
          }
        const x = q.x + (c.west - c.east) / 2,
          z = q.z + (c.south - c.north) / 2;
        const level = y - 3 - c.rise * 0.52;
        for (const [dx, dz] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ]) {
          const u = x - dx * (q.w + 2),
            v = z - dz * (q.d + 2);
          const aim = castSolid([u, level, v], [dx, 0, dz], q);
          const ray = geometry.trace(point(u, v, level), point(dx, dz), q.w + q.d + 3);
          assert.ok(aim && ray && Math.abs(aim.time - ray.t) < 0.003);
        }
      } finally {
        geometry.free();
      }
    }
  }
  assert.ok(count >= 30);
});

void test('A level summit can support a turret, its windward shoulder cannot, and a hero lands on the slope', () => {
  const a = new Arena(config({ map: 4 }));
  try {
    const member = addPlayer(a, 'test', 'Scout', [basicHero()]);
    const scene = {
      ...a.scene,
      switches: [],
      solids: [],
      lanes: [],
      cutouts: [],
      water: [],
      pads: [],
      secrets: [],
    };
    terrain(scene, 714, 4, 0).crag(0, 0, 10, 10, 0, 2, 7, [0.65, 0.42, 0.45, 0.44]);
    const q = scene.solids[0];
    const build = (x: number) =>
      validatePlacement(scene, { ...a.world, phase: 'prep' }, member.view, {
        ...point(x, 0, floorAt(q, x, 0)),
        yaw: 0,
        slot: 0,
      });
    assert.equal(build(1.5), null);
    assert.equal(build(-2.51), 'Choose a level ledge away from the steep face.');
    const body = bodyAt(point(-2.51, 0, 10));
    body.grounded = false;
    for (let i = 0; i < 55; i++) move(body, { seq: i, x: 0, z: 0, pitch: 0, yaw: 0 }, scene);
    assert.ok(body.grounded);
    assert.equal(body.y, floorAt(q, body.x, body.z));
  } finally {
    a.dispose();
  }
});
