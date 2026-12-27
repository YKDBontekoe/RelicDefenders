import test from 'node:test';
import assert from 'node:assert/strict';
import { build, Mat, type Geometry } from '../apps/client/render/sculpt';
import { weaponModel } from '../apps/client/render/weapons';

// Orthographic depth at the centre of the blade, viewed from either face.
// Checking the material list alone misses inlays buried inside the steel.
function visibleMaterial({ vertices, indices }: Geometry, y: number, face: number) {
  const packed = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  let nearest = -Infinity;
  let material = -1;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8,
      b = indices[i + 1] * 8,
      c = indices[i + 2] * 8;
    const bx = vertices[b] - vertices[a],
      by = vertices[b + 1] - vertices[a + 1];
    const cx = vertices[c] - vertices[a],
      cy = vertices[c + 1] - vertices[a + 1];
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-10) continue;
    const localX = -vertices[a],
      localY = y - vertices[a + 1];
    const u = (localX * cy - localY * cx) / det;
    const v = (bx * localY - by * localX) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
    const z = face * ((1 - u - v) * vertices[a + 2] + u * vertices[b + 2] + v * vertices[c + 2]);
    if (z > nearest) {
      nearest = z;
      material = packed[a + 6] >>> 24;
    }
  }
  return material;
}

await test('Both faces of each sword expose the elemental inlay along the tapered groove', () => {
  for (const [id, tip] of [
    [9, 1.395],
    [10, 0.63],
    [13, 1.07],
  ]) {
    for (const detail of [0, 1, 2]) {
      const blade = build((s) => weaponModel(s, id), detail);
      const guard = 0.187;
      for (const face of [-1, 1]) {
        for (const fraction of [0.141, 0.32, 0.58, 0.696]) {
          const y = guard + (tip - guard) * fraction;
          const material = visibleMaterial(blade, y, face);
          assert.ok(
            material === Mat.Light || material === Mat.Crystal,
            `Weapon ${id} detail ${detail}, face ${face}, height ${y} shows material ${material}`,
          );
        }
      }
    }
  }
});
