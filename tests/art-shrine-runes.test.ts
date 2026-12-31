import test from 'node:test';
import assert from 'node:assert/strict';
import { build, Mat } from '../apps/client/render/core/sculpt';
import { shrineRune } from '../apps/client/render/world/shrineRunes';
import { runes } from '../packages/content/frontier/tales';

function profile(stone: number, lit: boolean, detail: number) {
  const shape = build((s) => shrineRune(s, stone, lit), detail);
  const v = shape.vertices;
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const outline = Array<number>(9).fill(0);
  const materials = new Set<number>();
  for (let i = 0; i < v.length; i += 8) {
    const y = v[i + 1],
      r = Math.hypot(v[i], v[i + 2]);
    assert.ok(r < 0.536, 'An ornament extends past the base');
    assert.ok(y < 2.04, 'Leave clearance below the guide light');
    materials.add(bits[i + 6] >>> 24);
    if (y >= 1.12) {
      const row = Math.min(outline.length - 1, Math.floor((y - 1.12) * 10));
      outline[row] = Math.max(outline[row], Math.round(r * 100));
    }
  }
  assert.equal(materials.has(Mat.Rune), lit);
  assert.ok(Math.max(...outline) > 30);
  return outline;
}
void test('Sun, Tide and Bloom have distinct stone silhouettes even without their light or color', () => {
  for (const detail of [0, 1]) {
    const shadows = runes.map((_, stone) => {
      const unlit = profile(stone, false, detail);
      assert.deepEqual(profile(stone, true, detail), unlit);
      return unlit.join(' ');
    });
    assert.equal(new Set(shadows).size, 3);
  }
});
