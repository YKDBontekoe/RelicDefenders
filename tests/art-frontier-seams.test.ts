import assert from 'node:assert/strict';
import test from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { at, build, ID, type V } from '../apps/client/render/core/sculpt';
import { drawFrontier } from '../apps/client/render/world/frontier';
import { elevation, field } from '../packages/content/frontier/land';
import { ModeId } from '../packages/content/ids';
import { layout } from '../packages/content/layout';
import type { FrontierView } from '../packages/sim/types';

const seed = 47213;
const size = field.chunk;
type Sample = { uv: number; n: V };

// A cell centre one chunk away is inside the regular meadow radius and
// just outside the low-detail one. Exercise both model transforms.
function across(x: number, z: number, axis: 0 | 2, low = true) {
  const camera = new Director();
  camera.eye = [(x + 0.5) * size, 12, (z + 0.5) * size];
  camera.forward = axis === 0 ? [1, 0, 0] : [0, 0, 1];
  camera.layout = layout(0, seed, 0, ModeId.Frontier);
  const world: FrontierView = {
    land: { seed, version: field.version },
    holdings: [],
    group: [],
    now: 1,
    sites: [],
    assaults: [],
    geometry: 0,
  };
  const line = ((axis === 0 ? x : z) + 1) * size;
  const edges = new Map([
    ['meadow/' + seed + '/' + x + ',' + z, new Map<number, Sample>()],
    [
      (low ? 'land/' : 'meadow/') + seed + '/' + (axis === 0 ? x + 1 : x) + ',' + (axis === 0 ? z : z + 1),
      new Map<number, Sample>(),
    ],
  ]);
  let nearestTree = Infinity;
  const stage: Stage = {
    light() {},
    draw(key, recipe, root = ID) {
      if (key.startsWith('wildtree/')) {
        const [u, , v] = at(root, [0, 0, 0]);
        const distance = Math.hypot(u - camera.eye[0], v - camera.eye[2]);
        nearestTree = Math.min(nearestTree, distance);
      }
      const edge = edges.get(key.split('/').slice(0, 3).join('/'));
      if (!edge) return;
      const { vertices: v } = typeof recipe === 'function' ? build(recipe) : recipe;
      const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
      for (let i = 0; i < v.length; i += 8) {
        if (!(bits[i + 6] >>> 31)) continue;
        const p = at(root, [v[i], v[i + 1], v[i + 2]]);
        if (p[axis] !== line) continue;
        assert.ok(Math.abs(p[1] - elevation(seed, p[0], p[2])) < 0.00001);
        edge.set(p[2 - axis], { uv: v[i + axis], n: [v[i + 3], v[i + 4], v[i + 5]] });
      }
    },
  };
  drawFrontier(stage, camera, world, { camera, time: 0, dt: 1 / 60, resolution: 1, mood: DAY, low });
  assert.ok(nearestTree < size * 2, 'nearby trees stay in world space');
  const [a, b] = edges.values();
  let count = 0;
  for (const [k, left] of a) {
    const right = b.get(k);
    if (!right) continue;
    count++;
    // Both layers of the terrain brush sample the original vertex, before root.
    for (const rate of [0.079, 0.25]) {
      const gap: number =
        Math.fround(left.uv * Math.fround(rate)) - Math.fround(right.uv * Math.fround(rate));
      assert.ok(Math.abs(gap - Math.round(gap)) < 0.00002, 'brush phase at ' + line + ', ' + k + ': ' + gap);
    }
    assert.deepEqual(left.n, right.n);
    assert.ok(Math.abs(left.uv) < 1050 && Math.abs(right.uv) < 1050);
  }
  assert.ok(count >= size / field.step + 1);
}

void test('the Frostpass shore and lake share the grain, strokes and slope at x = −576', () => {
  across(-13, 0, 0);
  across(-13, 1, 0, false);
});

void test('both terrain brush layers wrap without a line at kilometre changes and near the world limits', () => {
  across(20, 0, 0);
  across(0, -21, 2);
  across(20, 0, 0, false);
  across(0, -21, 2, false);
  const edge = Math.floor(field.bounds / size);
  across(edge - 2, -edge, 0);
  across(-edge, edge - 2, 2);
});
