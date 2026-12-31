import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldSource } from '../apps/client/render/core/field-shader';
import { build, Mat, FIELD_LEVELS, fieldTint, type Material } from '../apps/client/render/core/sculpt';
import { floor } from '../apps/client/render/world/fieldSurface';
import { field } from '../packages/content/frontier/land';

void test('road coverage preserves RGB8, the terrain flag and finite words at every blend level', () => {
  for (const mat of [Mat.Field, Mat.Stone, Mat.Snow, Mat.Ground] satisfies Material[]) {
    const { vertices } = build((s) =>
      s.terrain(() =>
        s.patch(
          FIELD_LEVELS + 2,
          1,
          (_u, _v, i, j) => [i, 0, j],
          (_u, _v, [x, , z]) => fieldTint(z ? 0x395bff : 0xffffff, (x - 1) / FIELD_LEVELS),
          mat,
        ),
      ),
    );
    const words = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
    for (let i = 0; i < vertices.length; i += 8) {
      const shade = words[i + 6];
      const level = Math.min(FIELD_LEVELS, Math.max(0, vertices[i] - 1));
      assert.equal(shade & 0xffffff, vertices[i + 2] ? 0xff5b39 : 0xffffff);
      assert.equal(shade >>> 24, 128 + mat + (mat === Mat.Field ? level : 0));
      assert.ok(Number.isFinite(vertices[i + 6]));
    }
  }
});

void test('the Greenvale road, crumbling shoulder and turf carry one continuous pigment at chunk edges', () => {
  const { chunk } = field;
  for (const x of [-1, 0]) {
    const edge = (z: number) => {
      const { vertices } = build((s) => floor(s, 47213, { x, z }));
      const words = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
      const samples = new Map<number, number>();
      for (let i = 0; i < vertices.length; i += 8) {
        if (vertices[i + 2] !== -z * chunk) continue;
        samples.set(vertices[i], words[i + 6]);
      }
      return samples;
    };
    const south = edge(-1);
    assert.deepEqual(south, edge(0));
    const levels = Array.from(south.values(), (v) => (v >>> 24) - 128 - Mat.Field);
    assert.equal(Math.min(...levels), 0);
    assert.equal(Math.max(...levels), FIELD_LEVELS);
    assert.ok(levels.some((v) => v > 0 && v < FIELD_LEVELS));
  }
});

void test('field brush phases and angular chip keys wrap at the same kilometre on either axis', () => {
  const matrices = Array.from(fieldSource.matchAll(/mat2x2f\(([^)]+)\)/g), (m) =>
    m[1].split(',').map(Number),
  );
  assert.equal(matrices.length, 4);
  for (const [i, matrix] of matrices.entries()) {
    // Both texture maps wrap once per UV unit. Both scatter grids wrap at
    // 1,000 whole cells, so an arbitrary shift must also preserve the key.
    const period = i < 2 ? 1 : 1000;
    for (const rate of matrix) assert.ok(Number.isInteger((rate * 1000) / period));
  }
});
