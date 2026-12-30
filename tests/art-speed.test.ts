import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../apps/client/render/core/api';
import { Director } from '../apps/client/render/core/camera';
import { dot, sub, type V } from '../apps/client/render/core/sculpt';
import { combatState } from './client.fixture';
import { recorder } from './art/spell-recorder';

type Mission = Extract<View, { mode: 'mission' }>;
const dt = 1 / 60;

function fixture(options: Partial<Mission> = {}) {
  const snapshot = combatState();
  snapshot.players.length = 1;
  const player = snapshot.players[0];
  const camera = new Director();
  const view: Mission = {
    ...{ mode: 'mission', snapshot, me: player.id, distance: 4.7, fov: 66, pitch: -0.06, yaw: 0 },
    ...options,
  };
  const frames = (count: number, each: () => void = () => {}) => {
    for (let i = 0; i < count; i++) {
      each();
      camera.update(view, 1280, 720, dt);
    }
    return camera;
  };
  frames(30);
  return { player, view, camera, frames };
}
const level = (camera: Director) => camera.right[1];

await test('A dodge widens the lens and a strafe leans it without turning the aim', () => {
  const { player, camera, frames } = fixture();
  player.vz = 9.8;
  frames(60);
  const sprint = camera.fov,
    aim: V = [...camera.forward];
  assert.equal(level(camera), 0);
  player.vz = 18.5;
  player.dodgeTicks = 8;
  frames(16);
  assert.ok(camera.fov > sprint * 1.05 && camera.fov < sprint * 1.08);
  player.vz = 9.8;
  player.dodgeTicks = 0;
  frames(4);
  assert.ok(camera.fov > sprint * 1.03, 'the lens settles slowly');
  frames(240);
  assert.ok(Math.abs(camera.fov - sprint) < 0.0002);

  Object.assign(player, { vx: 9.8, vz: 0 });
  frames(60);
  const strafe = level(camera);
  assert.ok(strafe < -0.004, 'the right side drops into a move to the right');
  player.slideTicks = 10;
  player.vx = 14;
  frames(60);
  assert.ok(level(camera) < strafe * 1.5, 'a slide carves harder');
  assert.ok(Math.asin(-level(camera)) < 0.022);
  assert.deepEqual(camera.forward, aim);
  assert.ok(Math.abs(dot(camera.right, camera.up)) < 1e-9);
  Object.assign(player, { vx: 0, slideTicks: 0 });
  frames(240);
  assert.equal(level(camera), 0);
});

await test('The view sinks on a landing and returns, more after a longer fall', () => {
  const drop = (speed: number, options: Partial<Mission> = {}) => {
    const { player, camera, frames } = fixture(options);
    const rest = camera.eye[1];
    Object.assign(player, { grounded: false, vy: -speed });
    frames(3);
    Object.assign(player, { grounded: true, vy: 0 });
    let low = 0;
    frames(40, () => (low = Math.min(low, camera.eye[1] - rest)));
    assert.ok(Math.abs(camera.eye[1] - rest) < 1e-6);
    return -low;
  };
  assert.ok(drop(12) > 0.05 && drop(12) < 0.13);
  assert.ok(drop(5) < drop(12));
  assert.ok(drop(12, { cameraShake: 0.5 }) < drop(12) * 0.6);
});

await test('Steady, fixed, reduced motion and zero shake keep the camera level and still', () => {
  for (const options of [
    { steady: true },
    { fixed: true },
    { reducedMotion: true },
    { cameraShake: 0 },
  ] as Partial<Mission>[]) {
    const { player, camera, frames } = fixture(options);
    player.vz = 9.8;
    frames(60);
    const fov = camera.fov,
      eye: V = [...camera.eye];
    Object.assign(player, { vx: 13, vz: 13, dodgeTicks: 8 });
    frames(20);
    assert.ok(Math.abs(camera.fov - fov) < 1e-3, JSON.stringify(options));
    assert.equal(level(camera), 0);
    assert.ok(Math.hypot(...sub(camera.eye, eye)) < 0.01);
  }
  const { player, camera, frames } = fixture({ aiming: true });
  Object.assign(player, { vx: 9 });
  frames(60);
  assert.equal(level(camera), 0, 'aiming keeps a level view');
});

await test('A slide leaves dust along its path that fades, and reduced motion draws none', () => {
  const travel = (still: boolean) => {
    const { player, view } = fixture();
    const { render } = recorder();
    const s = view.snapshot;
    s.effects = [];
    const counts: number[] = [];
    for (let i = 0; i < 50; i++) {
      const sliding = i >= 5 && i < 22;
      s.tick++;
      player.z += sliding ? 14 / 30 : 0;
      Object.assign(player, { vz: sliding ? 14 : 0, slideTicks: sliding ? 22 - i : 0 });
      counts.push(render({ ...view, snapshot: structuredClone(s), reducedMotion: still }).rows.length);
    }
    return counts;
  };
  const drawn = travel(false);
  assert.equal(Math.max(...drawn.slice(0, 5)), 0);
  assert.ok(drawn[8] > 0 && drawn[20] > 0);
  assert.ok(drawn[24] > 0, 'the dust outlives the slide');
  assert.equal(Math.max(...drawn.slice(36)), 0);
  assert.equal(Math.max(...travel(true)), 0);
});
