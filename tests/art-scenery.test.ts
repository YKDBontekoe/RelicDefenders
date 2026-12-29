import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundary } from '../apps/client/render/world/architecture';
import { Director } from '../apps/client/render/core/camera';
import { castleHall } from '../apps/client/render/world/castle-hall';
import { clearOfDevices } from '../apps/client/render/world/landscape';
import { steps, walkSurface } from '../apps/client/render/actors/locomotion';
import { gearFrame } from '../apps/client/render/world/machinery';
import { inMillChannel } from '../apps/client/render/world/mill';
import { roadDistance } from '../apps/client/render/world/paving';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { indoorStyles, regionStyle } from '../apps/client/render/world/regions';
import {
  at,
  build,
  ID,
  Mat,
  O,
  T,
  UP,
  vector,
  type Geometry,
  type V,
} from '../apps/client/render/core/sculpt';
import { skyline } from '../apps/client/render/world/skyline';
import { flywheels } from '../apps/client/render/world/underground';
import { vergePatch, vergeSites } from '../apps/client/render/world/verges';
import { indoorSiege } from '../packages/content';
import { castle } from '../packages/content/castle';
import { inField } from '../packages/content/footprint';
import { layout, waterAt } from '../packages/content/layout';

function frame(map: number, low: boolean): Environment & { camera: Director } {
  const camera = new Director();
  camera.layout = layout(map, 714);
  camera.eye = [0, 1.42, 38];
  return { camera, low, time: 2, dt: 0, mood: regionStyle(map).mood, resolution: 1 };
}

await test('Foundry and cistern gears rotate in the wheel plane for a full turn', () => {
  for (const yaw of [-Math.PI / 2, 0, Math.PI / 2])
    for (let i = 0; i <= 32; i++) {
      const turn = (Math.PI * i) / 16;
      const root = gearFrame([5, 6, 8], yaw, turn);
      const [x, y, z] = vector(root, UP);
      assert.ok(Math.hypot(x - Math.sin(yaw), y, z - Math.cos(yaw)) < 0.00001);
      const tooth = at(root, [1, 0, 0]);
      assert.ok(Math.abs(tooth[1] - 6 - Math.sin(turn)) < 0.00001);
    }
});

await test('Water pours into both catch basins within the solid wheel footprints at either detail', () => {
  const scene = layout(2, 714, 0, indoorSiege);
  for (const low of [false, true]) {
    let falls = 0;
    flywheels(
      {
        light() {},
        draw(key, model, root = ID, _color, _opacity, layer, _bones, detail) {
          if (key !== 'indoor/cascade') return;
          const q = scene.solids.find(
            (q) => q.indoor === 'wheel' && Math.sign(q.x) === Math.sign(at(root, O)[0]),
          );
          assert.ok(q);
          const mesh = typeof model === 'function' ? build(model, detail) : model;
          assert.equal(layer, 'backdrop');
          const v = mesh.vertices;
          let min = Infinity,
            max = -Infinity;
          for (let i = 0; i < v.length; i += 8) {
            const [x, y, z] = at(root, [v[i], v[i + 1], v[i + 2]]);
            assert.ok(Math.abs(x - q.x) <= q.w / 2 && Math.abs(z - q.z) <= q.d / 2 + 0.04);
            min = Math.min(min, y);
            max = Math.max(max, y);
          }
          assert.ok(min > 0.95 && min < 1.18 && max > 6.95 && max < q.h);
          falls++;
        },
      },
      scene,
      indoorStyles[2],
      frame(2, low),
      1,
    );
    assert.equal(falls, 2);
  }
});

await test('Skyline instances stay outside the field, including moving parts at both detail levels', () => {
  for (const map of [0, 1, 2, 3, 4, 6, 7, 8, 9]) {
    for (const low of [false, true]) {
      const e = frame(map, low);
      const { bounds } = e.camera.layout;
      const cached = new Map<string, Geometry>();
      let triangles = 0;
      const stage: Stage = {
        light() {
          assert.fail('Skyline used a gameplay light');
        },
        draw(key, model, root = ID, _color, _opacity, layer, _bones, detail) {
          assert.equal(layer, 'backdrop');
          const mesh = cached.get(key) ?? (typeof model === 'function' ? build(model, detail) : model);
          cached.set(key, mesh);
          triangles += mesh.indices.length / 3;
          const v = mesh.vertices;
          let nearest = Infinity;
          for (let j = 0; j < v.length; j += 8) {
            const [x, , z] = at(root, [v[j], v[j + 1], v[j + 2]]);
            nearest = Math.min(nearest, Math.max(Math.abs(x), Math.abs(z)));
          }
          assert.ok(nearest > bounds, key + ' crossed the map edge');
        },
      };
      for (const time of [0, 8.35, 25.9]) {
        triangles = 0;
        skyline(stage, regionStyle(map), map, bounds, { ...e, time });
        assert.ok(triangles > 0 && triangles < 100_000);
      }
      assert.ok(cached.size <= 6);
    }
  }
});

await test('Verge meshes fit their reserved space along both versions of every road', () => {
  for (const map of [0, 1, 2, 4, 6]) {
    const r = regionStyle(map);
    for (const detail of [0, 1])
      for (let kind = 0; kind < 6; kind++) {
        const mesh = build((s) => vergePatch(s, r, map, kind), detail);
        assert.ok(mesh.indices.length / 3 <= 200);
        const v = mesh.vertices;
        for (let j = 0; j < v.length; j += 8) assert.ok(Math.hypot(v[j], v[j + 2]) <= 0.62);
      }
    for (const state of [0, 1]) {
      const scene = layout(map, 714, state);
      const distance = roadDistance(scene, map);
      const patches = vergeSites(scene, map);
      assert.ok(patches.length > 0);
      for (const { root } of patches) {
        const [x, , z] = at(root, O);
        assert.ok(inField(scene, x, z, 0.62) && distance(x, z) > 0.9);
        assert.ok(!waterAt(scene, x, z, 0.62) && clearOfDevices(scene, x, z, 0.62));
        if (map === 2) assert.ok(!inMillChannel(x, z, 0.62));
      }
    }
  }
});

await test('The courtyard treeline, gate and both castle passageways stay clear of a standing hero', () => {
  for (const low of [false, true]) {
    const e = frame(10, low);
    const scene = e.camera.layout,
      r = regionStyle(10);
    let lights = 0,
      hall = false,
      trees = false;
    const stage: Stage = {
      light() {
        lights++;
      },
      draw(key, model, root = ID, _color, _opacity, _layer, _bones, detail) {
        if (!key.startsWith('castle/hall/') && !key.startsWith('border/')) return;
        const mesh = typeof model === 'function' ? build(model, detail) : model;
        if (key.startsWith('castle/hall/')) {
          hall = true;
          assert.ok(mesh.indices.length / 3 < (low ? 30_000 : 60_000));
        }
        const outer = key.endsWith('/outer');
        trees ||= outer;
        const v = mesh.vertices;
        for (let i = 0; i < v.length; i += 8) {
          const [x, y, z] = at(root, [v[i], v[i + 1], v[i + 2]]);
          if (outer)
            assert.ok(
              z < castle.court || Math.abs(x) > castle.halfWidth || z > castle.north,
              'Tree inside the hall',
            );
          if (z < castle.entry || z > castle.balcony) continue;
          if (Math.abs(x) < 2.18) assert.ok(y < 0.12 || y > 2.3, key + ' blocks the lower gate');
          if (Math.abs(x) < 3.05)
            assert.ok(y < castle.gallery + 0.14 || y > castle.gallery + 2, key + ' blocks the gallery');
        }
      },
    };
    boundary(stage, r, scene, 10, low);
    castleHall(stage, e.camera, e, r, false, r.roof);
    assert.ok(hall && trees && lights <= 6);
    for (const q of scene.solids.filter((s) => s.castle === 'stair')) {
      const n = steps(q.h);
      for (let i = 0; i < n; i++) {
        const z = castle.foot - ((i + 0.5) * q.d) / n;
        const y = ((i + 0.5) * q.h) / n;
        const step = walkSurface(scene, 10, q.x, z, y);
        assert.ok(Math.abs(step - (i === n - 1 ? q.h : y)) < 1e-5);
      }
    }
  }
});

await test('Indexed paving shares exact corners and keeps unlike normals, tones, heights and joints separate', () => {
  const mesh = build((s) => {
    const add = s.indexedTriangles();
    const a: V = [0, 0, 1],
      b: V = [1, 0, 1],
      c: V = [1, 0, 0];
    add(O, a, b, 0x446688, Mat.Ground, UP);
    add(O, b, c, 0x446688, Mat.Ground, UP);
    add(O, a, b, 0x446689, Mat.Ground, UP);
    add(O, a, b, 0x446688, Mat.Curb, UP);
    add(O, a, b, 0x446688, Mat.Ground, [0, -1, 0]);
    s.group(T(0, 0.01, 0), () => add(O, a, b, 0x446688, Mat.Ground, UP));
    s.bind(1, () => add(O, a, b, 0x446688, Mat.Ground, UP));
  });
  assert.deepEqual([...mesh.indices.slice(0, 6)], [0, 1, 2, 0, 2, 3]);
  assert.equal(new Set(mesh.indices).size, 19);
  assert.equal(mesh.vertices.length, 19 * 8);
});
