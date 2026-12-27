import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/camera';
import { canals, causeway, stairway } from '../apps/client/render/crossings';
import { frostRidge, machines } from '../apps/client/render/machinery';
import type { Environment, Stage } from '../apps/client/render/pipeline';
import { regionStyle } from '../apps/client/render/regions';
import { courtyard } from '../apps/client/render/roads';
import { at, build, Mat, type V } from '../apps/client/render/sculpt';
import { layout, type Layout } from '../packages/content/layout';
import type { Snapshot } from '../packages/sim/types';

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

function checkPadClearance(vertices: Float32Array, scene: Layout) {
  const bits = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  for (let i = 0; i < vertices.length; i += 8) {
    if (((bits[i + 6] >>> 24) & 127) !== Mat.Grass) continue;
    for (const pad of scene.pads)
      assert.ok(
        Math.hypot(vertices[i] - pad.x, vertices[i + 2] - pad.z) > 1.126,
        'Grass intersects launch plate',
      );
  }
}

await test('The courtyard reaches under all four parapets at ground level', () => {
  const scene = layout(2, 714);
  const { vertices } = build((s) => courtyard(s, regionStyle(2), scene, 2), 0);
  checkPadClearance(vertices, scene);
  const corners = new Set<string>();
  for (let j = 0; j < vertices.length; j += 8) {
    const x = vertices[j],
      y = vertices[j + 1],
      z = vertices[j + 2];
    if (Math.abs(y) < 1e-6 && Math.min(Math.abs(x), Math.abs(z)) > scene.bounds + 0.91)
      corners.add(Math.sign(x) + ',' + Math.sign(z));
  }
  assert.equal(corners.size, 4);
});

await test('Wood grain runs across travel and four approach lights stay on the outer corners', () => {
  for (let map = 0; map < 10; map++) {
    const r = regionStyle(map);
    for (const q of layout(map, 714).solids) {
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
      canals(stage, lens, regionStyle(map), { map } as Snapshot, { low } as Environment, true);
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
      { map: 5, state } as Snapshot,
      true,
    );
    const side = state ? 1 : -1;
    assert.deepEqual(new Set(corners.map(([x]) => x)), new Set([side * 4, side * lens.layout.bounds]));
    assert.deepEqual(new Set(corners.map(([, , z]) => z)), new Set([-10, 10]));
    assert.ok(corners.every(([, y]) => y > 0.012 && y < 0.027));
  }
});
