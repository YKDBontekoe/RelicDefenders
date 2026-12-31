import assert from 'node:assert/strict';
import test from 'node:test';
import { build, Mat } from '../apps/client/render/core/sculpt';
import { floor, trail, undergrowth } from '../apps/client/render/world/fieldSurface';
import { biomeAt, elevation, field, type Cell } from '../packages/content/frontier/land';

const seed = 47213;
const size = field.chunk;

void test('a metre of ground at a time, following the original collision planes across all six districts', () => {
  const regions = new Set<number>();
  for (const [x, z] of [
    [0, 0],
    [-10, -10],
    [-12, 1],
    [10, -10],
    [11, 0],
    [0, 10],
  ]) {
    const { vertices: v } = build((s) => floor(s, seed, { x, z }));
    const packed = new Uint32Array(v.buffer, v.byteOffset, v.length);
    let count = 0;
    for (let i = 0; i < v.length; i += 8) {
      if (!(packed[i + 6] >>> 31)) continue;
      const a = x * size + v[i],
        b = z * size + v[i + 2];
      assert.ok(Math.abs(v[i + 1] - elevation(seed, a, b)) < 0.00001);
      assert.ok(Number.isInteger(a) && Number.isInteger(b));
      const surface = (packed[i + 6] >>> 24) & 127;
      assert.ok(surface >= Mat.Field && surface < 127);
      count++;
    }
    regions.add(biomeAt(seed, (x + 0.5) * size, (z + 0.5) * size));
    assert.equal(count, (size + 1) ** 2);
  }
  assert.equal(regions.size, 6);
});

void test('a continuous road bed has broken shoulders at both wheel tracks and a clear frozen lake', () => {
  const at = (cell: Cell) => {
    const { vertices: v } = build((s) => floor(s, seed, cell));
    const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
    const coverage = new Map<string, number>();
    for (let i = 0; i < v.length; i += 8) {
      if (!(bits[i + 6] >>> 31)) continue;
      const x = cell.x * size + v[i],
        z = cell.z * size + v[i + 2];
      coverage.set([x, z].join(','), ((bits[i + 6] >>> 24) & 127) - Mat.Field);
    }
    return coverage;
  };
  const mask = at({ x: 0, z: 0 });
  const shoulder = new Set<number>();
  for (let z = 8; z <= 40; z++) {
    const x = Math.round(12 * Math.sin(z * 0.026));
    assert.ok(mask.get(x + ',' + z)! > 48);
    assert.equal(mask.get(x + 7 + ',' + z), 0);
    shoulder.add(mask.get(x + 3 + ',' + z)!);
  }
  assert.ok(shoulder.size > 9);
  assert.equal(at({ x: -13, z: 1 }).get('-578,88'), 0);
});

void test('low grass fills the meadow in groups and stays clear of the cart tracks', () => {
  const { vertices: v } = build((s) => undergrowth(s, seed, { x: 0, z: 0 }, ''));
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const patches = new Set<number>();
  let leaves = 0;
  for (let i = 0; i < v.length; i += 8) {
    if (bits[i + 6] >>> 24 !== Mat.Grass) continue;
    const x = v[i],
      z = v[i + 2];
    if (v[i + 1] <= elevation(seed, x, z) + 0.04) continue;
    assert.ok(trail(x, z, 0) > 2.1);
    leaves++;
    patches.add(Math.floor(x) + Math.floor(z) * 64);
  }
  assert.ok(leaves > 11000, 'expected low blades between the taller flowers, found ' + leaves);
  assert.ok(patches.size > 1000, 'low cover is too sparse, occupied metres ' + patches.size);
});
