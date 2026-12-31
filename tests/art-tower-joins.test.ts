import assert from 'node:assert/strict';
import test from 'node:test';
import { build, type Geometry } from '../apps/client/render/core/sculpt';
import { masonry } from '../apps/client/render/world/castleWalls';
import { parts } from '../packages/content/frontier/rules';

// Project only triangles on the vertical contact plane. A trim ring or flag
// reaching the right coordinate cannot hide an empty seam halfway up a wall.
function contact({ vertices: v, indices }: Geometry, axis: 0 | 2, plane: number) {
  const across = 2 - axis;
  const triangles: number[][] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8;
    const b = indices[i + 1] * 8;
    const c = indices[i + 2] * 8;
    if ([a, b, c].some((j) => Math.abs(v[j + axis] - plane) > 0.0001)) continue;
    triangles.push([a, b, c]);
  }
  return (x: number, y: number) =>
    triangles.some(([a, b, c]) => {
      const side = (i: number, j: number) =>
        (v[j + across] - v[i + across]) * (y - v[i + 1]) - (v[j + 1] - v[i + 1]) * (x - v[i + across]);
      const edges = [side(a, b), side(b, c), side(c, a)];
      return edges.every((d) => d >= -1e-6) || edges.every((d) => d <= 1e-6);
    });
}

for (const kind of ['watch', 'bastion'] as const) {
  void test(`${kind} masonry meets snapped walls on every face and storey, including previews`, () => {
    const { w, h } = parts[kind];
    for (const detail of [0, 1]) {
      for (const damaged of [false, true]) {
        const tower = build((s) => masonry(s, kind, 0, 3, false, damaged), detail);
        for (const axis of [0, 2] as const) {
          let reach = 0;
          for (let i = 0; i < tower.vertices.length; i += 8)
            reach = Math.max(reach, Math.abs(tower.vertices[i + axis]));
          assert.ok(reach <= w / 2 + 0.0001, `${kind} crosses its footprint`);
          for (const sign of [-1, 1]) {
            const touches = contact(tower, axis, (sign * w) / 2);
            for (let level = 0; level < h - 0.01; level += parts.wall.h) {
              for (const rise of [0.35, 1.57, 2.58]) {
                for (const offset of [-0.48, 0, 0.48])
                  assert.ok(
                    touches(offset, level + rise),
                    `${kind} gap along axis ${axis} at ${level + rise}`,
                  );
              }
            }
          }
        }
      }
    }
  });
}

void test('curtain and reinforced walls span the full distance between snapped towers', () => {
  for (const kind of ['wall', 'reinforced'] as const) {
    for (const detail of [0, 1]) {
      const mesh = build((s) => masonry(s, kind, 0, 1, false), detail);
      for (const sign of [-1, 1]) {
        const touches = contact(mesh, 0, (sign * parts[kind].w) / 2);
        for (const y of [0.31, 0.53, 1.06, 1.56, 1.59, 2.12]) assert.ok(touches(0, y), `${kind} gap at ${y}`);
      }
    }
  }
});
