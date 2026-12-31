import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawEnemy } from '../apps/client/render/bestiary/bestiary';
import { Joint } from '../apps/client/render/bestiary/bestiary-sculpt';
import { Director } from '../apps/client/render/core/camera';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { gatherCrowd, loadSimplifier } from '../apps/client/render/core/crowd';
import { build, type Geometry, type M } from '../apps/client/render/core/sculpt';
import { exhibitEnemy } from '../apps/client/render/world/exhibits';
import { regionStyle } from '../apps/client/render/world/regions';
import { target } from './client.fixture';

const dt = 1 / 30;

void test('every enemy keeps walking when more than 520 are on the field', () => {
  const camera = new Director();
  const env: Environment = {
    ...{ camera, time: 0, dt, low: false, resolution: 1 },
    mood: regionStyle(0).mood,
  };
  let knees: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _body, _root, _color, _alpha, _layer, joints = []) {
      if (key.startsWith('foe/')) knees.push(joints[Joint.knee]);
    },
  };
  const crowd = Array.from({ length: 700 }, (_, i) => ({
    ...target(),
    ...{ id: 1000 + i, kind: 0, x: (i % 30) * 2 - 30, z: Math.floor(i / 30) * 2, yaw: 0 },
  }));
  const heights: number[][] = [];
  for (let frame = 0; frame < 30; frame++) {
    env.time += dt;
    knees = [];
    for (const mob of crowd) {
      mob.z += 2 * dt;
      drawEnemy(stage, mob, env, camera);
    }
    heights.push(knees.map((knee) => knee![9]));
  }
  const settled = heights.slice(10);
  for (let i = 0; i < crowd.length; i++) {
    const bend = settled.map((frame) => frame[i]);
    assert.ok(Math.max(...bend) - Math.min(...bend) > 0.2, 'enemy ' + i + ' glides without walking');
  }
});

/** March a crowd in front of the lens and count what it costs to draw. */
function parade(count: number, place = (i: number) => ({ x: (i % 25) - 12, z: 6 + Math.floor(i / 25) * 2 })) {
  const camera = new Director();
  camera.eye = [0, 2, 0];
  camera.fov = 1.05;
  camera.shadowOrigin = [0, 0, 10];
  camera.shadowExtent = 23;
  const env: Environment = {
    ...{ camera, time: 1, dt, low: false, resolution: 1 },
    mood: regionStyle(0).mood,
  };
  const mobs = Array.from({ length: count }, (_, i) => ({
    ...exhibitEnemy(i % 20, false),
    id: i,
    ...place(i),
  }));
  const crowd = gatherCrowd(mobs, camera, env);
  const drawn: { key: string; mesh: Geometry; layer?: string; joints: number }[] = [];
  const meshes = new Map<string, Geometry>();
  const stage: Stage = {
    light() {},
    draw(key, model, _root, _color, _alpha, layer, joints = [], detail = 1) {
      if (!key.startsWith('foe/')) return;
      const id = detail + key;
      const mesh = meshes.get(id) ?? (typeof model === 'function' ? build(model, detail) : model);
      meshes.set(id, mesh);
      drawn.push({ key, mesh, layer, joints: joints.length });
    },
  };
  for (const mob of mobs) drawEnemy(stage, mob, env, camera, { crowd });
  return drawn;
}
const triangles = (mesh: Geometry) => mesh.indices.length / 3;

void test('a crowd shares a fixed number of detailed models, however large it grows', async () => {
  await loadSimplifier();
  const cost = (n: number) => parade(n).reduce((sum, { mesh }) => sum + triangles(mesh), 0);
  const [few, many] = [cost(300), cost(700)];
  assert.ok((many - few) / 400 <= 405, `each further enemy costs ${(many - few) / 400} triangles`);
  const full = parade(700).filter(({ mesh }) => triangles(mesh) > 2500);
  assert.ok(full.length > 0 && full.length <= 36, full.length + ' full models');
});

void test('a rough figure keeps its size, joints and glow', async () => {
  await loadSimplifier();
  const usual = new Map(parade(20, (i) => ({ x: (i - 10) * 0.2, z: 15.5 })).map((d) => [d.key, d]));
  for (const { key, mesh } of parade(20, (i) => ({ x: i - 10, z: 70 }))) {
    assert.ok(key.endsWith('/rough'), key);
    assert.ok(triangles(mesh) <= 405, key + ' ' + triangles(mesh));
    const original = usual.get(key.replace('/rough', ''))!.mesh;
    assert.equal(mesh.joints, original.joints);
    const span = ({ vertices: v }: Geometry) => {
      const heights = Array.from({ length: v.length / 8 }, (_, i) => v[i * 8 + 1]);
      return Math.max(...heights) - Math.min(...heights);
    };
    assert.ok(Math.abs(span(mesh) / span(original) - 1) < 0.12, key + ' keeps its height');
    for (const index of mesh.indices) assert.ok(index < mesh.vertices.length / 8);
    for (let i = 7; i < mesh.vertices.length; i += 8)
      assert.ok(Number.isInteger(mesh.vertices[i]) && mesh.vertices[i] < mesh.joints);
  }
});

void test('only enemies that can darken the shadow map are drawn into it', () => {
  const layers = (z: number) => new Set(parade(6, (i) => ({ x: i, z })).map((d) => d.layer));
  assert.deepEqual(layers(10), new Set(['opaque']));
  assert.deepEqual(layers(34), new Set(['opaque']), 'near the edge');
  assert.deepEqual(layers(80), new Set(['backdrop']));
});
