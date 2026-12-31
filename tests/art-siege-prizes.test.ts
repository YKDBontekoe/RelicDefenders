import test from 'node:test';
import assert from 'node:assert/strict';
import { at, build, T } from '../apps/client/render/core/sculpt';
import { furnishings } from '../apps/client/render/world/castleRooms';
import { victoryCourt } from './frontier.gallery';
import { liveries, masonry } from '../apps/client/render/world/castleWalls';
import { keepsakePose } from '../apps/client/render/world/keepsakeMotion';
import { parts } from '../packages/content/frontier/rules';

for (const k of ['royal', 'lion', 'victory', 'spire'] as const) {
  void test(k + ' keeps its livery and fits even when its moving parts are outstretched', () => {
    const { w, d, h } = parts[k];
    const root = T();
    for (const detail of [0, 1]) {
      const designs = liveries.map((color) => build((s) => furnishings(s, k, color, false), detail));
      const { vertices: v, joints } = designs[0];
      assert.ok(v.length > 0 && v.every(Number.isFinite));
      for (const q of designs.slice(1))
        assert.ok(
          q.vertices.some((a, i) => a !== v[i]),
          'Livery must change',
        );
      for (let j = -1; j <= (k === 'spire' ? 31 : 0); j++) {
        const m = j >= 0 ? keepsakePose(k, root, j * 0.387) : undefined;
        if (j >= 0 && k === 'spire') assert.ok(m && joints === m.length && joints > 1);
        for (let i = 0; i < v.length; i += 8) {
          const [x, y, z] = at(m?.[v[i + 7]] ?? root, [v[i], v[i + 1], v[i + 2]]);
          assert.ok(Math.abs(x) <= w * 0.5 + 0.001, 'width ' + x);
          assert.ok(Math.abs(z) <= d * 0.5 + 0.001, 'depth ' + z);
          assert.ok(y >= -0.001 && y <= h + 0.001, 'height ' + y);
        }
      }
    }
  });
}

void test('the crescent and Crown parapet carry their colours on both sides at both detail levels', () => {
  for (const kind of ['moon', 'crown'] as const)
    for (const detail of [0, 1]) {
      const meshes = liveries.map((hue) => build((s) => masonry(s, kind, hue, 1, false), detail).vertices);
      assert.ok(meshes.every((v) => v.length && v.every(Number.isFinite)));
      for (const other of meshes.slice(1)) {
        for (const dir of [-1, 1]) {
          let colored = 0;
          for (let i = 0; i < other.length; i += 8) {
            if (dir * other[i + 2] > 0 && other[i + 6] !== meshes[0][i + 6]) colored++;
          }
          assert.ok(colored > 10);
        }
      }
    }
});
void test('all six earned designs can be built together beside a working gatehouse', () => {
  const estate = victoryCourt(47213, 'keeper', 500000000);
  assert.equal(estate.rewards.length, 6);
  assert.equal(estate.castle?.jobs.length, 0);
  for (const k of estate.rewards) assert.ok(estate.castle.parts.some((p) => p.kind === k && !p.unfinished));
});
