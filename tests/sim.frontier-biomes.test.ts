import assert from 'node:assert/strict';
import test from 'node:test';
import { climateAt, climateWeights, districtSpan, perlin } from '../packages/content/frontier/biomeField';
import { bank } from '../packages/content/frontier/geography';

const seeds = [0, 1, 47213, 21502, 123923, 0x7fffffff, 0xffffffff];
const side = districtSpan;

void test('Perlin gradients meet at signed lattice points without repeating every 256 samples', () => {
  for (const seed of seeds) {
    for (const n of [-302, -1, 0, 1, 469]) {
      assert.equal(Math.abs(perlin(seed, n, -n)), 0);
      const step = 0.0001;
      const at = (u: number) => perlin(seed, n + u, -n + 0.471);
      const left = (at(0) - at(-step)) / step;
      const right = (at(step) - at(0)) / step;
      assert.ok(Math.abs(left - right) < 0.00001);
      // One lattice cell can legitimately pick the same four gradients.
      // Compare a whole run using exactly representable fractional offsets.
      const strip = (start: number) => Array.from({ length: 16 }, (_, k) => at(start + k + 0.375));
      assert.notDeepEqual(strip(0), strip(256));
    }
  }
});

void test('starting routes protect the orchard, secret glade, signed shores and six named markets', () => {
  const first = [1, 2, 3, 4, 0, 5, 3, 4, 1];
  for (const seed of seeds) {
    for (const [x, z] of [
      [0, -6],
      [-166, 31],
      [-77, -96],
      [-26, -55],
      [42, 42],
    ])
      assert.equal(climateAt(seed, x, z), 0);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const x = i * side,
          z = j * side;
        const expected = first[3 * (i + 1) + j + 1];
        assert.equal(climateAt(seed, x, z), expected);
        assert.equal(climateAt(seed, x + 14, z - 166), expected);
        if (expected !== 2 && expected !== 5) continue;
        for (let u = -190; u <= 190; u += 10)
          for (let v = -190; v <= 190; v += 10) {
            if (bank(expected, u, v) > 18) continue;
            assert.equal(climateWeights(seed, x + u, z + v)[expected], 1);
          }
      }
  }
});

void test('distant markets choose their own climate and share it with both ends of a warden trail', () => {
  const x = 2 * side + 14,
    z = -166;
  assert.equal(climateAt(47213, x, z), 0);
  assert.equal(climateAt(21502, x, z), 2);
  for (const seed of seeds) {
    const homes = new Set<number>();
    for (let i = -19; i <= 19; i += 2)
      for (let j = -11; j <= 11; j += 3) {
        const east = i * side + 14,
          north = j * side - 166;
        const id = climateAt(seed, east, north);
        homes.add(id);
        for (const [u, v] of [
          [-46, 0],
          [49, 0],
          [-22, 22],
          [22, -22],
          [7, 65],
        ])
          assert.equal(climateWeights(seed, east + u, north + v)[id], 1);
      }
    assert.equal(homes.size, 6);
  }
});

function boundaryCount(seed: number, x: number, z: number) {
  let crossings = 0,
    interior = 0;
  for (let row = -42; row < 42; row++) {
    let prior = climateAt(seed, x - 672, z + row * 16);
    for (let col = -41; col < 42; col++) {
      const next = climateAt(seed, x + col * 16, z + row * 16);
      if (next === prior) continue;
      crossings++;
      const mid = x + col * 16 - 8;
      if (Math.abs(mid - Math.round(mid / side) * side) < side / 2 - 56) interior++;
      prior = next;
    }
  }
  return { crossings, interior };
}

void test('climate boundaries cross the interior of trade districts at home and far afield', () => {
  for (const seed of seeds) {
    const home = boundaryCount(seed, 0, 0);
    const far = boundaryCount(seed, 12 * side, -18 * side);
    // The old sine displaced a boundary by at most 22 m. These crossings
    // must frequently be at least 56 m inside the district in either world.
    assert.ok(home.crossings > 100 && home.interior > home.crossings * 0.25);
    assert.ok(far.crossings > 100 && far.interior > far.crossings * 0.55);
  }
});

void test('landform weights stay continuous on both axes at road seams and the edge of the world', () => {
  for (const seed of seeds)
    for (const i of [-546, -13, -2, -1, 0, 1, 28, 545]) {
      const edge = (i + 0.5) * side;
      for (let t = -749; t < 769; t += 11)
        for (const [x, z, dx, dz] of [
          [edge, t, 0.001, 0],
          [t, edge, 0, 0.001],
        ]) {
          const a = climateWeights(seed, x - dx, z - dz);
          const b = climateWeights(seed, x + dx, z + dz);
          assert.ok(Math.abs(a.reduce((sum, w) => sum + w, 0) - 1) < 1e-12);
          assert.ok(a.every((w, index) => w >= 0 && Math.abs(w - b[index]) < 0.001));
          assert.equal(climateAt(seed, x - dx, z - dz), a.indexOf(Math.max(...a)));
        }
    }
});
