import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import { keepGate, gateYaw } from '../apps/client/render/world/architecture';
import { gateMount } from '../apps/client/render/world/portals';
import { devices } from '../apps/client/render/world/devices';
import { interactables } from '../apps/client/render/world/shrines';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { regionStyle } from '../apps/client/render/world/regions';
import {
  at,
  build,
  dot,
  Mat,
  point,
  position,
  sub,
  vector,
  type Geometry,
  type M,
  type V,
} from '../apps/client/render/core/sculpt';
import { groundAt, layout } from '../packages/content/layout';
import type { Snapshot } from '../packages/sim/types';

const snapshot = (map: number, state = 0, runId = 'landmarks') =>
  ({ map, state, config: { runId } }) as Snapshot;
function frame(camera: Director, low = false, still = false): Environment {
  return { camera, low, still, dt: 1 / 60, time: 1, mood: regionStyle(0).mood, resolution: 1 };
}

await test('Every high or ground gate keeps its fire inside the arch, facing the correct lane', () => {
  const lens = new Director();
  const gateCounts = new Set<number>();
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    lens.layout = scene;
    for (const low of [false, true]) {
      let n = 0;
      const stage: Stage = {
        light() {
          assert.fail('Portals must leave dynamic lights available for gameplay');
        },
        draw(key, model, world, _tint, _opacity, _layer, _joints, detail) {
          if (key !== 'spawn vortex') return;
          assert.ok(world);
          const [gate, next] = scene.lanes[n++];
          const yaw = gateYaw(point(gate)),
            mount = gateMount(point(gate), yaw);
          const normal = vector(mount, [0, 0, 1]);
          assert.ok(dot(sub(point(next), point(gate)), normal) > 0);
          const offset = sub(position(world), position(mount));
          assert.ok(Math.hypot(offset[0], offset[2]) < 0.0001);
          assert.ok(Math.abs(offset[1] - 2.06) < 0.0001);
          assert.ok(dot(vector(world, [0, 0, 1]), normal) > 0.999);
          assert.equal(detail, Number(!low));
          const mesh = typeof model === 'function' ? build(model, detail) : model;
          assert.ok(mesh.indices.length / 3 <= (low ? 350 : 650));
          for (let j = 0; j < mesh.vertices.length; j += 8) {
            const v: V = [mesh.vertices[j], mesh.vertices[j + 1], mesh.vertices[j + 2]];
            assert.ok(Math.hypot(v[0], v[1]) <= 1.48);
            const delta = sub(at(world, v), point(gate));
            assert.ok(dot(delta, normal) < -0.25, 'A streamer crosses the spawn plane');
            assert.ok(delta[1] > 0.2 && delta[1] < 3.62);
          }
          gateCounts.add(Math.sign(gate.y));
        },
      };
      interactables(stage, lens, snapshot(map), frame(lens, low));
      assert.equal(n, scene.lanes.length);
    }
  }
  assert.equal(gateCounts.size, 2);
});

await test('Gateposts and lanterns stay beyond the camera even on the angled shoulder view', () => {
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    for (const detail of [0, 1]) {
      const { vertices } = build((s) => keepGate(s, regionStyle(map)), detail);
      for (const [gate] of scene.lanes) {
        const origin = point(gate);
        const frame = gateMount(origin, gateYaw(origin));
        const forward = vector(frame, [0, 0, 1]);
        let front = -Infinity;
        for (let i = 0; i < vertices.length; i += 8) {
          const v = at(frame, [vertices[i], vertices[i + 1], vertices[i + 2]]);
          front = Math.max(front, dot(sub(v, origin), forward));
        }
        // The shoulder boom can extend 15 cm outside the play area.
        // Leave another 25 cm for the near plane at a wide field of view.
        assert.ok(front <= -0.4, 'Region ' + map + ' has a gate vertex at ' + front + ' m');
      }
    }
  }
});

await test('The portal back closes the complete opening with one continuous plane', () => {
  for (const detail of [0, 1]) {
    const { vertices: v, indices } = build((s) => keepGate(s, regionStyle(0)), detail);
    assert.ok(indices.length / 3 <= (detail ? 4100 : 1800));
    const bits = new Uint32Array(v.buffer);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 8,
        b = indices[i + 1] * 8,
        c = indices[i + 2] * 8;
      if (bits[a + 6] >>> 24 !== Mat.Flat || v[a + 2] >= 0) continue;
      assert.equal(v[a + 2], v[b + 2]);
      assert.equal(v[b + 2], v[c + 2]);
      area += Math.abs((v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a])) / 2;
    }
    const opening = 2 * 2.035 * 2.4 + (Math.PI * 2.035 ** 2) / 2;
    assert.ok(area >= opening && area < opening * 1.05);
  }
});

await test('A switch moves around its own axle on state change. New rooms and reduced motion settle immediately', () => {
  const lens = new Director();
  lens.layout = layout(9, 714);
  function pose(state: number, still = false, run = 'a') {
    const arms: M[] = [];
    const grips: M[] = [];
    const stage: Stage = {
      light() {},
      draw(key, _model, _world, _tint, _opacity, _layer, joints) {
        if (key !== 'lever' && key !== 'handle') return;
        assert.ok(joints?.[1]);
        (key === 'lever' ? arms : grips).push(joints[1]);
      },
    };
    devices(stage, lens, snapshot(9, state, run), frame(lens, false, still));
    assert.deepEqual(arms, grips);
    assert.equal(arms.length, 2);
    return arms.map((m, i) => {
      const p = lens.layout.switches[i];
      const axle = position(m);
      assert.equal(axle[0], p.x);
      assert.equal(axle[2], p.z);
      assert.ok(Math.abs(axle[1] - p.y - 0.734) < 0.0001);
      const grip = at(m, [0, 0.51, 0]);
      assert.ok(Math.abs(Math.hypot(...sub(grip, axle)) - 0.51) < 0.0001);
      return grip[2] - p.z;
    });
  }
  const home = pose(0);
  const mid = pose(1);
  assert.ok(home[0] < mid[0] && mid[0] < 0);
  assert.equal(mid[1], home[1]);
  const on = pose(1, true);
  assert.equal(on[0], -home[0]);
  assert.equal(on[1], home[1]);
  assert.deepEqual(pose(2, false, 'b'), [home[0], on[0]]);
});

await test('The pads match the launch trigger, all cache feet sit on solid ground and low detail stays bounded', () => {
  const lens = new Director();
  for (const low of [true, false]) {
    const meshes = new Map<string, Geometry>();
    const budgets: Record<string, number> = low
      ? { 'jump pad': 550, 'pad updraft': 60, lever: 475, handle: 200, 'sealed cache': 350 }
      : { 'jump pad': 1500, 'pad updraft': 200, lever: 1620, handle: 250, 'sealed cache': 1700 };
    for (let map = 0; map <= 10; map++) {
      const scene = layout(map, 714);
      lens.layout = scene;
      let pads = 0,
        boxes = 0;
      const stage: Stage = {
        light() {},
        draw(key, model, world, _tint, _opacity, _layer, _joints, detail) {
          if (!budgets[key]) return;
          assert.ok(world);
          assert.equal(detail, Number(!low));
          if (!meshes.has(key)) meshes.set(key, typeof model === 'function' ? build(model, detail) : model);
          const mesh = meshes.get(key)!;
          assert.ok(mesh.indices.length / 3 <= budgets[key]);
          if (key !== 'jump pad' && key !== 'sealed cache') return;
          const pad = key === 'jump pad';
          const p = pad ? scene.pads[pads++] : scene.secrets[boxes++];
          assert.deepEqual(position(world), point(p));
          let extent = 0,
            feet = 0;
          for (let i = 0; i < mesh.vertices.length; i += 8) {
            const v = mesh.vertices;
            const local: V = [v[i], v[i + 1], v[i + 2]];
            extent = Math.max(extent, Math.hypot(local[0], local[2]));
            if (local[1] > 0.001) continue;
            feet++;
            const [x, , z] = at(world, local);
            assert.ok(Math.abs(groundAt(scene, x, z, p.y + 0.2) - p.y) < 0.001);
          }
          assert.ok(feet >= 4);
          if (pad) assert.ok(Math.abs(extent - 1.12) < 0.0001);
          else assert.ok(extent < 0.8);
        },
      };
      interactables(stage, lens, snapshot(map), frame(lens, low));
      assert.equal(pads, scene.pads.length);
      assert.equal(boxes, scene.secrets.length);
    }
  }
});

await test('Reduced motion holds the portal, pad and lever marker in place', () => {
  const lens = new Director();
  lens.eye = [0, 0, -13];
  function sample(time: number, still: boolean) {
    const transforms: M[] = [];
    const stage: Stage = {
      light() {},
      draw(key, _model, world) {
        if (key !== 'spawn vortex' && key !== 'pad updraft' && key !== 'handle diamond') return;
        assert.ok(world);
        transforms.push(world);
      },
    };
    interactables(stage, lens, snapshot(0), { ...frame(lens, false, still), time });
    assert.equal(transforms.length, lens.layout.pads.length + lens.layout.lanes.length + 1);
    return transforms;
  }
  assert.deepEqual(sample(1, true), sample(5, true));
  assert.notDeepEqual(sample(1, false), sample(5, false));
});
