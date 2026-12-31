import assert from 'node:assert/strict';
import test from 'node:test';
import { build, type Geometry } from '../apps/client/render/core/sculpt';
import { masonry } from '../apps/client/render/world/castleWalls';
import { parts } from '../packages/content/frontier/rules';
import { partSolids } from '../packages/content/frontier/solids';

// Cast down onto the actual triangles. A tooth to either side of the player's
// foot, or a beam suspended above the correct floor, must not count as contact.
function top({ vertices: v, indices }: Geometry, x: number, z: number) {
  const edge = (i: number, j: number) => (v[i] - x) * (v[j + 2] - z) - (v[j] - x) * (v[i + 2] - z);
  let height = -Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8;
    const b = indices[i + 1] * 8;
    const c = indices[i + 2] * 8;
    const u = edge(b, c);
    const w = edge(c, a);
    const t = edge(a, b);
    const area = u + w + t;
    if (Math.abs(area) < 1e-8 || Math.min(u / area, w / area, t / area) < -1e-6) continue;
    height = Math.max(height, (u * v[a + 1] + w * v[b + 1] + t * v[c + 1]) / area);
  }
  return height;
}

const origin = { x: 0, y: 0, z: 0 };
const toothed = ['wall', 'reinforced', 'battlement', 'crown'] as const;
for (const kind of [...toothed, 'half', 'corner', 'walk'] as const) {
  void test(`${kind} supports feet and mounts along the entire crest until destroyed`, () => {
    const { w } = parts[kind];
    const piece = { ...origin, kind, yaw: 0 };
    for (const detail of [0, 1]) {
      for (const broken of [false, true]) {
        const [solid] = partSolids(origin, { ...piece, hp: broken ? 1 : 100 });
        const mesh = build((s) => masonry(s, kind, 0, 1, false, broken), detail);
        for (let column = -w * 8 + 1; column < w * 8; column++) {
          for (const z of [-0.16, 0, 0.16]) {
            const x = column / 16;
            const y = top(mesh, x, z);
            assert.ok(
              Math.abs(y - solid.h) < 0.0001,
              `${kind} at ${x},${z} in detail ${detail} (damaged ${broken}) has ${y}, expected ${solid.h}`,
            );
          }
        }
      }
    }
    assert.deepEqual(partSolids(origin, { ...piece, hp: 0 }), []);
  });
}

void test('both outer edges retain the notches and battered walls show a deep break below the walk', () => {
  for (const kind of toothed) {
    const { d, h } = parts[kind];
    for (const detail of [0, 1]) {
      const intact = build((s) => masonry(s, kind, 0, 1, false), detail);
      const battered = build((s) => masonry(s, kind, 0, 1, false, true), detail);
      for (const sign of [-1, 1]) {
        const z = sign * (d / 2 - 0.05);
        assert.ok(Math.abs(top(intact, 0, z) - (h - 0.5)) < 0.0001);
        assert.ok(top(intact, 0.5, z) >= h - 0.025);
        if (kind === 'wall' || kind === 'reinforced') {
          const middle = top(battered, 0.04, z);
          assert.ok(middle > h / 2 && middle < 0.75 * h);
        }
      }
    }
  }
});
