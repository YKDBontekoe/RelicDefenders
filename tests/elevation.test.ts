import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footing } from '../apps/client/render/defenses/defense-site';
import { cameraReach, castSolid } from '../apps/client/render/core/camera';
import { type V } from '../apps/client/render/core/sculpt';
import { approachHeight, floorAt, gradient, groundAt, layout, point } from '../packages/content/layout';
import { terrain } from '../packages/content/terrain';
import { runEnemies } from '../packages/sim/ai';
import { Arena } from '../packages/sim/arena';
import { mountPoint } from '../packages/sim/build';
import { bodyAt, move, slideBody } from '../packages/sim/move';
import { Navigation } from '../packages/sim/navigation';
import { Geometry, initPhysics } from '../packages/sim/physics';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function course(axis: 'x' | 'z', sign: number) {
  const scene = layout(0);
  scene.solids.length = scene.cutouts.length = scene.pads.length = scene.water.length = 0;
  const t = terrain(scene, 714, 0, 0);
  const position = (n: number): [number, number] => (axis === 'x' ? [n * sign, 0] : [0, n * sign]);
  t.incline(...position(-2.5), ...position(2.5), 5, 1.2, 4.2);
  t.shelf(...position(-4.5), 4, 4, 1.2);
  t.shelf(...position(4.5), 4, 4, 4.2);
  return { scene, position, ramp: scene.solids[0] };
}
function equal(a: number, b: number, error = 0.00001) {
  assert.ok(Math.abs(a - b) < error, `${a} should be within ${error} of ${b}`);
}

for (const axis of ['x', 'z'] as const)
  for (const sign of [-1, 1]) {
    const description = (sign < 0 ? 'negative ' : 'positive ') + axis;
    void test('walking and sprinting connect two raised shelves without a hop on ' + description, () => {
      const { scene, position, ramp } = course(axis, sign);
      const nav = new Navigation(scene);
      equal(gradient(ramp), sign * 0.6);
      for (const direction of [1, -1])
        for (const sprint of [false, true])
          for (const speed of [0, 140]) {
            const b = bodyAt(point(...position(-direction * 4), direction > 0 ? 1.2 : 4.2));
            const runner = { ...b };
            for (let i = 0; i < 80 && b[axis] * direction * sign < 3.75; i++) {
              const before = b[axis];
              move(b, { seq: i, x: 0, z: 0, pitch: 0, yaw: 0, sprint, [axis]: direction * sign }, scene, {
                move: speed,
              });
              assert.ok(b.grounded && direction * sign * (b[axis] - before) > 0);
              assert.ok(nav.walk(runner, b.x, b.z));
              equal(runner.y, b.y);
              equal(b.y, approachHeight(scene, b.x, b.z));
            }
            assert.ok(b[axis] * direction * sign >= 3.75);
            equal(b.y, direction > 0 ? 4.2 : 1.2);
          }
    });
    void test('long dashes and teleports follow a continuous climb and descent on ' + description, () => {
      const { scene, position } = course(axis, sign);
      for (const direction of [1, -1]) {
        const start = point(...position(-direction * 4.5), direction > 0 ? 1.2 : 4.2);
        const [dx, dz] = position(direction);
        for (const distance of [4, 6, 7, 9]) {
          const b = bodyAt(start);
          slideBody(b, scene, dx * distance, dz * distance);
          equal(b[axis], direction * sign * (distance - 4.5));
          equal(b.y, approachHeight(scene, b.x, b.z));
          assert.ok(b.grounded);
        }
        const b = bodyAt(start);
        move(b, { seq: 1, x: 0, z: 0, pitch: 0, yaw: Math.atan2(dx, dz), moveSkill: 'teleport' }, scene, {}, [
          'teleport',
        ]);
        equal(b[axis], direction * sign * 4.5);
        equal(b.y, direction > 0 ? 4.2 : 1.2);
      }
    });
    void test('camera, shots, snap placement and tower brackets agree on ' + description, () => {
      const { scene, position, ramp } = course(axis, sign);
      const geometry = new Geometry(scene);
      try {
        for (const n of [-2.27, -1.17, 0, 0.26, 1.18, 2.24]) {
          const [x, z] = position(n);
          const y = 2.7 + 0.6 * n;
          equal(floorAt(ramp, x, z), y);
          const hit = castSolid([x, 9, z], [0, -1, 0], ramp);
          const impact = geometry.trace(point(x, z, 9), point(0, 0, -1), 10);
          assert.ok(impact && hit?.surface === 'ground');
          equal(9 - hit.time, y);
          equal(impact.point.y, y, 0.003);
          const snap = mountPoint(scene, { x, y, z, surface: 'ground' }, 1.8, true);
          equal(snap.y, floorAt(ramp, snap.x, snap.z));
          const fit = footing(scene, { ...snap, kind: 0 });
          assert.ok(fit);
          equal(fit.rise, 0.6 * fit.r);
          equal(axis === 'x' ? Math.sin(fit.yaw) : Math.cos(fit.yaw), sign);
        }
        const [x, z] = position(-4);
        const [dx, dz] = position(1);
        const v: V = [dx, 0, dz];
        const hit = castSolid([x, 2.7, z], v, ramp);
        const impact = geometry.trace(point(x, z, 2.7), point(dx, dz), 10);
        assert.ok(impact && hit?.surface === 'ground');
        equal(hit.time, 4);
        equal(impact.t, 4, 0.003);
        assert.equal(geometry.clear(point(...position(-3), 2), point(...position(3), 2)), false);
      } finally {
        geometry.free();
      }
    });
  }

void test('a Reaper can dash diagonally across the joint of the two Keep ramps and run back', () => {
  const scene = layout(0, 256);
  const x = -6.942,
    z = 7.071;
  const b = bodyAt(point(x, z, approachHeight(scene, x, z)));
  const yaw = -0.792;
  slideBody(b, scene, 7 * Math.sin(yaw), 7 * Math.cos(yaw));
  equal(b.x, x + 7 * Math.sin(yaw));
  equal(b.z, z + 7 * Math.cos(yaw));
  equal(b.y, 2.6);
  for (let seq = 1; seq <= 28; seq++) {
    move(b, { seq, x: 0, z: -1, pitch: 0, yaw: 0, sprint: true }, scene);
    equal(b.y, approachHeight(scene, b.x, b.z));
  }
  assert.ok(b.z < 4 && b.grounded);
});
void test('an airborne dash stops at an uphill face even beyond the middle of a ramp', () => {
  const { scene } = course('z', 1);
  const b = { ...bodyAt(point(0, 0.5, 3.2)), grounded: false, vy: 4 };
  slideBody(b, scene, 0, 6);
  assert.ok(b.y >= approachHeight(scene, b.x, b.z) - 0.01 && b.z >= 0.5 && b.z < 1);
  assert.equal(b.y, 3.2);
  assert.equal(b.vy, 4);
  assert.equal(b.grounded, false);
});

void test('the Keep has two usable return climbs regardless of the gate diversion', () => {
  for (const state of [0, 1]) {
    const scene = layout(0, 256, state);
    for (const x of [14.75, 17, 18.86, 19.25]) {
      const underpass = bodyAt(point(x, -15));
      slideBody(underpass, scene, 0, 8);
      equal(underpass.y, 2.4);
      equal(underpass.z, -7);
      slideBody(underpass, scene, 0, -8);
      equal(underpass.y, 0);
      equal(underpass.z, -15);
    }
    for (const z of [12.26, 14, 16.71, 17.51]) {
      const north = bodyAt(point(-20.5, z));
      slideBody(north, scene, 8, 0);
      equal(north.y, 2.6);
      equal(north.x, -12.5);
    }
    for (const z of [14.94, 16, 18.2]) {
      const clock = bodyAt(point(4, z));
      slideBody(clock, scene, -8.5, 0);
      equal(clock.y, 2.6);
      equal(clock.x, -4.5);
      slideBody(clock, scene, 8.5, 0);
      equal(clock.y, 0);
      equal(clock.x, 4);
    }
  }
});

void test('camera boom stops at an inlet even when the far bank is playable', () => {
  const s = course('x', 1).scene;
  s.cutouts.push({ x: 4, z: 0, w: 4, d: 8 });
  equal(cameraReach([0, 5, 0], [1, 0, 0], s, 0.2), 1.8);
  equal(cameraReach([9, 5, 0], [-1, 0, 0], s, 0.4), 2.6);
  equal(cameraReach([0, 5, -4], [0.6, 0, 0.8], s, 0), 2 / 0.6);
  equal(cameraReach([7, 5, -6], [0, 0, 1], s, 0), s.bounds + 6);
  equal(cameraReach([0, 5, 0], [-1, 0, 0], s, 0.8), s.bounds - 0.8);
});

void test('a pursuing grunt rounds the foot of the Observatory return stair to reach an elevated survivor', () => {
  const a = new Arena(config({ map: 7, seed: 42, mode: 1 }));
  try {
    const p = addPlayer(a, 'hero', 'Survivor', [basicHero()]).view;
    const h = p.deck[0];
    a.world.phase = 'combat';
    Object.assign(p, point(16.5, -22.5, groundAt(a.scene, 16.5, -22.5)));
    const e = spawn(a, 0, 0);
    for (let i = 0; i < 1500 && h.hp === h.maxHp; i++) {
      a.world.tick++;
      runEnemies(a);
      a.sweep();
    }
    assert.ok(h.hp < h.maxHp, 'pursuer reached the hero');
    equal(e.view.y, p.y);
  } finally {
    a.dispose();
  }
});
