import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/camera';
import { canals, causeway, stairway } from '../apps/client/render/crossings';
import { frostRidge, machines } from '../apps/client/render/machinery';
import type { Environment, Stage } from '../apps/client/render/pipeline';
import { regionStyle } from '../apps/client/render/regions';
import { courtyard } from '../apps/client/render/roads';
import { at, build, Mat, type Geometry, type V } from '../apps/client/render/sculpt';
import { floorSections } from '../packages/content/footprint';
import { beneath, innerBounds, innerGate, layout, type Layout } from '../packages/content/layout';
import { mapProps } from '../packages/content/props';

await test('Frostveil peaks and inclined shards stay beyond the portal sockets', () => {
  const { bounds } = layout(4);
  for (const detail of [0, 1]) {
    const { vertices } = build((s) => frostRidge(s, bounds), detail);
    let nearest = Infinity;
    for (let j = 0; j < vertices.length; j += 8)
      nearest = Math.min(nearest, Math.max(Math.abs(vertices[j]), Math.abs(vertices[j + 2])));
    assert.ok(Number.isFinite(nearest) && nearest >= bounds + 2.35);
  }
});

function checkPadClearance(vertices: Float32Array, scene: Layout, map?: number) {
  const bits = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  for (let i = 0; i < vertices.length; i += 8) {
    if (((bits[i + 6] >>> 24) & 127) !== Mat.Grass) continue;
    if (map === 2 && Math.max(Math.abs(vertices[i]), Math.abs(vertices[i + 2])) <= innerBounds(2)) {
      assert.ok(
        Math.abs(Math.abs(vertices[i]) - 7) >= 3 && Math.abs(vertices[i + 2] + 2) >= 2.8,
        'Grass intersects a wet mill channel',
      );
    }
    for (const pad of scene.pads)
      assert.ok(
        Math.hypot(vertices[i] - pad.x, vertices[i + 2] - pad.z) > 1.126,
        'Grass intersects launch plate',
      );
    for (const lever of scene.switches)
      assert.ok(
        Math.hypot(vertices[i] - lever.x, vertices[i + 2] - lever.z) > 0.62,
        'Grass intersects lever base',
      );
  }
}

await test('The final ground scatter leaves both near and far launch plates and lever bases clear', () => {
  // The detailed pass used to put a second tuft on the eastern spring in
  // the third region, even though its initial meadow kept the plate clear.
  for (const map of [0, 1, 2, 4, 6, 10]) {
    for (const detail of [0, 1]) {
      const scene = layout(map, 714);
      const { vertices } = build((s) => courtyard(s, regionStyle(map), scene, map), detail);
      checkPadClearance(vertices, scene, map);
    }
  }
});

await test('Every corner of the walled courtyard and every cut bank of the mill meet the floor', () => {
  for (const map of [2, 10]) {
    const scene = layout(map, 714);
    const { vertices } = build((s) => courtyard(s, regionStyle(map), scene, map), 0);
    checkPadClearance(vertices, scene, map);
    const corners = new Set<string>();
    const key = (x: number, z: number) => Math.round(x * 1000) + ',' + Math.round(z * 1000);
    for (let i = 0; i < vertices.length; i += 8) {
      if (Math.abs(vertices[i + 1]) < 1e-6) corners.add(key(vertices[i], vertices[i + 2]));
    }
    const pad = map === 10 ? 1.476 : 0;
    for (const q of floorSections(scene))
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          const corner = key(q.x + (q.w / 2 + pad) * x, q.z + (q.d / 2 + pad) * z);
          if (map === 10)
            assert.ok(
              [...corners].some((k) => {
                const [u, v] = k.split(',').map(Number);
                return u * x > 1000 * (scene.bounds + 0.91) && v * z > 1000 * (scene.bounds + 0.91);
              }),
            );
          else assert.ok(corners.has(corner), 'Missing bank ' + corner);
        }
  }
});

await test('Wood grain runs across travel and four approach lights stay on the outer corners', () => {
  for (let map = 0; map < 10; map++) {
    const r = regionStyle(map);
    const scene = layout(map, 714);
    const props = mapProps(scene);
    for (const q of scene.solids) {
      if (q.approach !== 'crossing' && q.approach !== 'steps') continue;
      const timber = q.approach === 'crossing' && [1, 2, 3, 6].includes(map);
      for (const detail of [0, 1]) {
        const { vertices } = build(
          (s) => (q.approach === 'steps' ? stairway(s, r, q) : causeway(s, r, q, map)),
          detail,
        );
        const bits = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
        const lights = new Set<string>();
        let boards = 0;
        for (let j = 0; j < vertices.length; j += 8) {
          const mat = (bits[j + 6] >>> 24) & 127;
          if (mat === Mat.DeckX || mat === Mat.DeckZ) {
            assert.equal(mat, q.w > q.d ? Mat.DeckZ : Mat.DeckX);
            assert.ok(Math.abs(vertices[j + 1] - q.h) < 1e-6);
            boards++;
          }
          if (mat !== Mat.Window) continue;
          const x = vertices[j],
            z = vertices[j + 2];
          assert.ok(Math.abs(x) > q.w / 2 - 0.5 && Math.abs(z) > q.d / 2 - 0.5);
          const y = q.y + vertices[j + 1];
          assert.ok(
            props.some((p) => beneath(p, q.x + x, q.z + z) && y >= p.y && y <= p.y + p.h),
            `Approach light outside its collision box on map ${map}`,
          );
          lights.add(Math.sign(x) + ',' + Math.sign(z));
        }
        assert.equal(boards > 0, timber);
        assert.equal(lights.size, 4);
      }
    }
  }
});

await test('Each channel and its bank props share one batch with a continuous water surface', () => {
  const lens = new Director();
  for (let map = 0; map < 10; map++) {
    const scene = layout(map, 714);
    lens.layout = scene;
    for (const low of [false, true]) {
      let batches = 0;
      const stage: Stage = {
        draw(_key, model, _world, _tint, _opacity, _layer, _joints, detail) {
          batches++;
          const { vertices: v, indices } = typeof model === 'function' ? build(model, detail) : model;
          checkPadClearance(v, scene);
          const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
          const areas = scene.water.map(() => 0);
          for (let k = 0; k < indices.length; k += 3) {
            const a = 8 * indices[k],
              b = 8 * indices[k + 1],
              c = 8 * indices[k + 2];
            if (bits[a + 6] >>> 24 !== (Mat.Channel | 128)) continue;
            const x = (v[a] + v[b] + v[c]) / 3,
              z = (v[a + 2] + v[b + 2] + v[c + 2]) / 3;
            const i = scene.water.findIndex(
              (w) => Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2,
            );
            assert.ok(i >= 0);
            assert.ok(Math.abs(v[a + 1] - scene.water[i].y) < 1e-6);
            areas[i] +=
              Math.abs((v[b] - v[a]) * (v[c + 2] - v[a + 2]) - (v[b + 2] - v[a + 2]) * (v[c] - v[a])) / 2;
          }
          for (const [i, w] of scene.water.entries()) assert.ok(Math.abs(areas[i] - w.w * w.d) < 0.0001);
        },
        light() {
          assert.fail('Banks must leave light slots available for gameplay');
        },
      };
      canals(stage, lens, regionStyle(map), { map, enemies: [], players: [] }, { low } as Environment, true);
      assert.equal(batches, 1);
    }
  }
});

await test('Foundry coolant tints the active side without replacing the paving', () => {
  const lens = new Director();
  lens.layout = layout(5);
  for (const state of [0, 1]) {
    const corners: V[] = [];
    const stage: Stage = {
      draw(key, model, world, _tint, opacity, layer) {
        if (key !== 'foundry-coolant') return;
        assert.equal(layer, 'translucent');
        assert.ok(world && opacity && opacity < 0.25);
        const { vertices: v } = typeof model === 'function' ? build(model) : model;
        for (let i = 0; i < v.length; i += 8) corners.push(at(world, [v[i], v[i + 1], v[i + 2]]));
      },
      light() {},
    };
    machines(
      stage,
      lens,
      { low: false, time: 0 } as Environment,
      regionStyle(5),
      { map: 5, state, tick: 0, effects: [] },
      true,
    );
    const side = state ? 1 : -1;
    assert.deepEqual(new Set(corners.map(([x]) => x)), new Set([side * 4, side * innerBounds(5)]));
    assert.deepEqual(new Set(corners.map(([, , z]) => z)), new Set([-10, 10]));
    assert.ok(corners.every(([, y]) => y > 0.012 && y < 0.027));
  }
});

function mechanismGeometry(map: number, state: number, low: boolean) {
  const lens = new Director();
  lens.layout = layout(map, 714, state);
  const meshes: Geometry[] = [];
  const stage: Stage = {
    light() {},
    draw(key, model, _world, _tint, _opacity, _layer, _joints, detail) {
      if (key !== 'mechanic/' + map + '/' + state + (map === 0 ? 'keep' : '')) return;
      assert.equal(detail, Number(!low));
      meshes.push(typeof model === 'function' ? build(model, detail) : model);
    },
  };
  machines(
    stage,
    lens,
    { low, time: 0 } as Environment,
    regionStyle(map),
    { map, state, tick: 0, effects: [] },
    map !== 0,
  );
  assert.equal(meshes.length, 1);
  return meshes[0];
}

await test('The western hoist clears the passage and its turrets stay on the barracks roof', () => {
  const scene = layout(0);
  const gate = { ...innerGate(0, scene.lanes[0]), x: -16.5 };
  const { vertices: v, indices } = mechanismGeometry(0, 0, false);
  let lowest = Infinity;
  // Intersect girder faces with the lane. Do not rely on the two ends of
  // a brace to prove the whole passage is free.
  for (let i = 0; i < v.length; i += 8) {
    if (v[i] > -18 || v[i + 2] > scene.bounds) continue;
    assert.ok(v[i] > -24 && v[i + 1] > 5.56, 'hoist blocks the west road');
    // The turret foot extends 58 cm into its roof socket.
    if (v[i + 2] >= 19.5) assert.ok(v[i + 1] >= 7.11, 'tower hangs below its roof socket');
  }
  for (let k = 0; k < indices.length; k += 3) {
    for (let i = 0; i < 3; i++) {
      const a = indices[k + i] * 8,
        b = indices[k + ((i + 1) % 3)] * 8;
      if (Math.min(v[a], v[b]) >= gate.x || Math.max(v[a], v[b]) < gate.x) continue;
      const t = (gate.x - v[a]) / (v[b] - v[a]);
      const z = v[a + 2] + (v[b + 2] - v[a + 2]) * t;
      if (Math.abs(z - gate.z) > 3.05) continue;
      lowest = Math.min(lowest, v[a + 1] + (v[b + 1] - v[a + 1]) * t);
    }
  }
  assert.ok(Number.isFinite(lowest) && lowest > gate.y + 5.56);
});

await test('Playable mechanism floors accept projected ranges and warnings in both quality modes', () => {
  for (const map of [2, 3, 4, 5, 6, 7, 9])
    for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1])
      for (const low of [false, true]) {
        const { vertices: v } = mechanismGeometry(map, state, low);
        const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
        assert.ok(v.length);
        for (let j = 6; j < v.length; j += 8)
          assert.ok(bits[j] & 0x80000000, `Map ${map} loses terrain coverage`);
      }
});

await test('The mill floor covers exactly the two sluices and cross channel without overlapping water', () => {
  const size = 2 * innerBounds(2);
  const wetArea = size * 5.6 + 12 * (size - 5.6);
  for (const state of [0, 1]) {
    const { vertices: v, indices } = mechanismGeometry(2, state, false);
    const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
    let area = 0;
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k] * 8,
        b = indices[k + 1] * 8,
        c = indices[k + 2] * 8;
      if (((bits[a + 6] >>> 24) & 127) !== Mat.Channel) continue;
      for (const i of [a, b, c]) {
        assert.ok(Math.abs(v[i + 1] - 0.04) < 1e-6);
        assert.ok(v[i + 4] > 0.99);
      }
      const x = (v[a] + v[b] + v[c]) / 3,
        z = (v[a + 2] + v[b + 2] + v[c + 2]) / 3;
      assert.ok(Math.abs(Math.abs(x) - 7) < 3 || Math.abs(z + 2) < 2.8);
      area += Math.abs((v[b] - v[a]) * (v[c + 2] - v[a + 2]) - (v[b + 2] - v[a + 2]) * (v[c] - v[a])) / 2;
    }
    assert.ok(Math.abs(area - wetArea) < 0.0001);
  }
});

await test('Hollow Observatory dials cross on separate planes above curbs and below route arrows', () => {
  const { vertices: v } = mechanismGeometry(7, 0, false);
  const levels = new Set<number>();
  // The main dial and the three objective dials cross each other.
  for (const { x, z } of [{ x: 0, z: 0 }, ...layout(7).objectives]) {
    const radius = z === 0 ? 18.442 : 11.337;
    const heights = new Set<number>();
    for (let i = 0; i < v.length; i += 8) {
      if (Math.abs(Math.hypot(v[i] - x, v[i + 2] - z) - radius) < 0.00001) heights.add(v[i + 1]);
      assert.ok(v[i + 1] > 0.027 && v[i + 1] < 0.055);
    }
    assert.equal(heights.size, 1);
    for (const y of heights) levels.add(y);
  }
  assert.equal(levels.size, 4);
});

await test('Diverting the western lane leaves East Court foliage in place', () => {
  function eastCourt(state: number, detail: number) {
    const scene = layout(0, 714, state);
    const { vertices: v } = build((s) => courtyard(s, regionStyle(0), scene, 0), detail);
    const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
    const blades: number[] = [];
    for (let i = 0; i < v.length; i += 8) {
      if (v[i] < 12 || v[i + 2] > 0 || ((bits[i + 6] >>> 24) & 127) !== Mat.Grass) continue;
      blades.push(v[i], v[i + 1], v[i + 2], bits[i + 6]);
    }
    assert.ok(blades.length);
    return blades;
  }
  for (const detail of [0, 1]) {
    const before = eastCourt(0, detail),
      after = eastCourt(1, detail);
    assert.equal(before.length, after.length);
    assert.deepEqual(before, after);
  }
});
