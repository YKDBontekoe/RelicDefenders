import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paving } from '../apps/client/render/world/paving';
import { regionStyle } from '../apps/client/render/world/regions';
import { courtyard } from '../apps/client/render/world/roads';
import { at, build, Mat, T } from '../apps/client/render/core/sculpt';
import {
  clipRoad,
  gradeMarker,
  terraceAt,
  terraceEdges,
  terraceNormal,
} from '../apps/client/render/world/terraces';
import { floorAt, layout, point, type Layout } from '../packages/content/layout';
import { terrain } from '../packages/content/terrain';

function emptyCourt() {
  const scene: Layout = {
    ...layout(0, 714),
    bounds: 14,
    lanes: [],
    cutouts: [],
    water: [],
    objectives: [],
    pads: [],
    switches: [],
    solids: [],
    facilities: [],
  };
  return { scene, ...terrain(scene, 714, 0, 0) };
}

await test('Adjoining terraces leave no wall or cap across a landing or a narrower approach', () => {
  const { scene, shelf, incline } = emptyCourt();
  shelf(0, 0, 8, 8, 3);
  shelf(8, 0, 8, 8, 3);
  incline(0, -10, 0, -4, 4, 0, 3);
  const edges = terraceEdges(scene);
  assert.ok(!edges.some((q) => q.x === 4 && Math.abs(q.yaw) === Math.PI / 2));
  const shoulders = edges.filter((q) => q.z === -4 && q.yaw === Math.PI && q.x < 4);
  assert.deepEqual(
    shoulders.map((q) => [q.x, q.length]),
    [
      [-3, 2],
      [3, 2],
    ],
  );
});

await test('Opposite grades share only their exposed half of a dividing cliff', () => {
  const { scene, incline } = emptyCourt();
  incline(-4, -5, -4, 5, 8, 0, 4);
  incline(4, -5, 4, 5, 8, 4, 0);
  const edges = terraceEdges(scene).filter((q) => q.x === 0);
  assert.equal(edges.length, 2);
  for (const edge of edges) {
    assert.equal(edge.length, 5);
    assert.equal(Math.abs(edge.z), 2.5);
    assert.equal(edge.yaw, (Math.sign(edge.z) * Math.PI) / 2);
    assert.deepEqual(edge.top, [4, 2]);
    assert.deepEqual(edge.foot, [0, 2]);
  }
});

await test('Road cells stop at shorelines and split across grade changes without losing area', () => {
  const { scene, incline, shelf } = emptyCourt();
  incline(-7, 1, 1, 1, 4, 0, 3);
  shelf(4, 1, 6, 6, 3);
  scene.cutouts.push({ x: -9, z: 0, w: 2, d: 6 });
  const areas = [0, 0, 0];
  clipRoad(scene, (x0, z0, x1, z1, full, surface) => {
    assert.equal(full, true);
    assert.ok(x1 > x0 && z1 > z0);
    assert.ok(x0 >= -8 || z1 <= -3 || z0 >= 3);
    assert.equal(surface?.solid, terraceAt(scene, (x0 + x1) / 2, (z0 + z1) / 2));
    areas[surface?.solid.grade ? 2 : surface ? 1 : 0] += (x1 - x0) * (z1 - z0);
  })(-10, -10, 10, 10, true);
  assert.deepEqual(areas, [320, 36, 32]);
});

await test('Road mesh, curb and angled chevrons follow a signed switchback in both quality modes', () => {
  const { scene, incline, shelf } = emptyCourt();
  shelf(0, 0, 6, 6, 3);
  incline(0, -11, 0, -3, 6, 0, 3);
  incline(3, 0, 11, 0, 6, 3, 0);
  scene.lanes.push([point(0, -12), point(0, 0, 3), point(12, 0)]);
  for (const q of scene.solids) {
    const frame = T(q.x, floorAt(q, q.x, q.z) + 0.055, q.z, 0.719, 0, 0, 1.856);
    gradeMarker(frame, q);
    for (const tip of [-0.31, 0.31]) {
      const [x, y, z] = at(frame, [tip, 0, 0.29]);
      assert.ok(Math.abs(y - floorAt(q, x, z) - 0.055) < 1e-6);
    }
  }
  for (const detail of [0, 1]) {
    const { indices, vertices: v } = build((s) => paving(s, scene, regionStyle(0), 0), detail);
    const covered = new Set();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 8,
        b = indices[i + 1] * 8,
        c = indices[i + 2] * 8;
      const q = terraceAt(scene, (v[a] + v[b] + v[c]) / 3, (v[a + 2] + v[b + 2] + v[c + 2]) / 3);
      const [nx, ny, nz] = q ? terraceNormal(q) : [0, 1, 0];
      covered.add(q);
      for (const j of [a, b, c]) {
        const h = q ? floorAt(q, v[j], v[j + 2]) : 0;
        assert.ok(v[j + 1] - h >= 0.01199 && v[j + 1] - h <= 0.02701);
        assert.ok(v[j + 3] * nx + v[j + 4] * ny + v[j + 5] * nz > 0.99999);
      }
    }
    assert.equal(covered.size, 4);
  }
});

await test('Meadow blades and flower stems have both roots on the terrace', () => {
  const { scene, shelf } = emptyCourt();
  shelf(0, 0, 24, 24, 3);
  const { vertices: v } = build((s) => courtyard(s, regionStyle(1), scene, 1));
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  let count = 0;
  for (let i = 0; i < v.length; i += 8) {
    if (((bits[i + 6] >>> 24) & 127) !== Mat.Grass || Math.max(Math.abs(v[i]), Math.abs(v[i + 2])) > 10)
      continue;
    assert.ok(v[i + 1] > 2.95 && v[i + 1] < 3.65);
    count++;
  }
  assert.ok(count > 100);
});
