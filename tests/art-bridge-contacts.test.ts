import assert from 'node:assert/strict';
import test from 'node:test';
import { build, type Geometry } from '../apps/client/render/core/sculpt';
import { masonry } from '../apps/client/render/world/castleWalls';
import { parts } from '../packages/content/frontier/rules';

// Small rivets and the axle can touch a landing even when the middle of
// the timber stops short. Measure the broad end face through its centre.
function contactWidth({ vertices, indices }: Geometry, z: number, y: number) {
  let width = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const offsets = [indices[i] * 8, indices[i + 1] * 8, indices[i + 2] * 8];
    if (offsets.some((j) => Math.abs(vertices[j + 2] - z) > 0.0001)) continue;
    const heights = offsets.map((j) => vertices[j + 1]);
    if (Math.min(...heights) >= y || Math.max(...heights) <= y) continue;
    const across = offsets.map((j) => vertices[j]);
    width = Math.max(width, Math.max(...across) - Math.min(...across));
  }
  return width;
}

for (const kind of ['drawbridge', 'bridge'] as const) {
  void test(`${kind} spans both landing planes across its full traffic lane`, () => {
    const { d, h, w } = parts[kind];
    for (const detail of [0, 1]) {
      const mesh = build((s) => masonry(s, kind, 0, 1, false), detail);
      for (const edge of [-d / 2, d / 2]) {
        const width = contactWidth(mesh, edge, h / 2);
        assert.ok(width >= w - 0.3, `${kind} width ${width} at ${edge} with detail ${detail}`);
      }
    }
  });
}
