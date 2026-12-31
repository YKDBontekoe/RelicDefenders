import assert from 'node:assert/strict';
import test from 'node:test';
import { at, build, T, Mat, type Geometry } from '../apps/client/render/core/sculpt';
import { masonry } from '../apps/client/render/world/castleWalls';
import { parts } from '../packages/content/frontier/rules';
import { partSolids } from '../packages/content/frontier/solids';
import { floorAt } from '../packages/content/layout';

// Sample the actual deck or tile triangles. The edge rails and the decorative
// ridge cap can reach a landing while the principal surface falls short.
function top({ vertices: v, indices }: Geometry, x: number, z: number, material?: number) {
  const packed = new Uint32Array(v.buffer, v.byteOffset, v.length);
  let y = -Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8,
      b = indices[i + 1] * 8,
      c = indices[i + 2] * 8;
    if (material != null && packed[a + 6] >>> 24 !== material) continue;
    const dx = v[b] - v[a],
      dz = v[b + 2] - v[a + 2],
      ex = v[c] - v[a],
      ez = v[c + 2] - v[a + 2];
    const det = dx * ez - ex * dz;
    if (Math.abs(det) < 1e-8) continue;
    const u = ((x - v[a]) * ez - (z - v[a + 2]) * ex) / det;
    const w = (dx * (z - v[a + 2]) - dz * (x - v[a])) / det;
    if (u >= -1e-5 && w >= -1e-5 && u + w <= 1.00001)
      y = Math.max(y, v[a + 1] + u * (v[b + 1] - v[a + 1]) + w * (v[c + 1] - v[a + 1]));
  }
  return y;
}

for (const kind of [
  'ramp',
  'roof',
  'stairs',
  'floor',
  'platform',
  'bridge',
  'walk',
  'deck',
  'balcony',
  'foundation',
] as const) {
  void test(kind + ' mesh reaches the physical landing in every direction', () => {
    const base = { x: 7, y: 3, z: -2 };
    const { w, d } = parts[kind];
    for (const detail of [0, 1])
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const rigid = T(base.x, base.y, base.z, yaw);
        const mesh = build((s) => s.group(rigid, () => masonry(s, kind, 0, 3, false)), detail);
        const [floor] = partSolids(base, { x: 0, y: 0, z: 0, yaw, kind, hp: 1 });
        const mat = kind === 'ramp' ? Mat.DeckX : kind === 'roof' ? Mat.Tile : undefined;
        const runs = kind === 'stairs' ? [0.495] : [-0.5, -0.37, 0, 0.37, 0.5];
        for (const run of runs)
          for (const side of [-0.31, 0, 0.31]) {
            const [x, , z] = at(rigid, [side * w, 0, run * d]);
            const surface = top(mesh, x, z, mat);
            const floorY = floorAt(floor, x, z);
            assert.ok(
              Math.abs(surface - floorY) < 0.045,
              kind + ' at ' + run + ' facing ' + yaw + ' has surface ' + surface + ' and floor ' + floorY,
            );
          }
      }
  });
}
