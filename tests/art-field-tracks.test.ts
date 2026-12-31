import assert from 'node:assert/strict';
import test from 'node:test';
import { build, FIELD_LEVELS, Mat } from '../apps/client/render/core/sculpt';
import { cartRuts } from '../apps/client/render/world/fieldTracks';
import { elevation, field } from '../packages/content/frontier/land';

const seed = 47213;

function road(x: number, z: number) {
  const { vertices: v } = build((s) => cartRuts(s, seed, { x, z }));
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const points = [];
  for (let i = 0; i < v.length; i += 8) {
    const u = x * field.chunk + v[i],
      w = z * field.chunk + v[i + 2];
    points.push({
      x: u,
      z: w,
      h: v[i + 1] - elevation(seed, u, w),
      mat: bits[i + 6] >>> 24,
      dye: bits[i + 6] & 0xffffff,
    });
  }
  return points;
}

void test('both wheel grooves and their irregular lips cross the signed Greenvale seam at matching heights', () => {
  for (const direction of [-1, 1]) {
    const cross = (z: number) =>
      [...road(-1, z), ...road(0, z)]
        .filter(
          (p) => Math.abs(p.z + p.x * 0.312) < 0.00001 && direction * p.x > 0.42 && direction * p.x < 1.38,
        )
        .sort((a, b) => a.x - b.x);
    const lower = cross(-1);
    const upper = cross(0);
    assert.ok(lower.length >= 5, 'each groove has a centre, lips and tapered edges');
    assert.equal(lower.length, upper.length);
    for (const [i, p] of lower.entries()) {
      assert.ok(Math.hypot(p.x - upper[i].x, p.z - upper[i].z, p.h - upper[i].h) < 0.00001);
      assert.equal(p.dye, upper[i].dye);
    }
    const mid = Math.floor(lower.length / 2);
    assert.ok(lower[mid].h < lower[mid - 1].h && lower[mid].h < lower[mid + 1].h);
    assert.ok(lower[0].h < 0 && lower.at(-1)!.h < 0, 'bank edges intersect the soil');
  }
});

void test('wheel marks carry the road grit through patches of loose and compacted earth', () => {
  const tracks = road(0, 0).filter((p) => p.mat === 128 + Mat.Field + FIELD_LEVELS);
  assert.ok(tracks.length > 0, 'grooves share the packed earth material and terrain flag');
  assert.equal(tracks.length % 5, 0);
  const widths = [];
  const contrast = [];
  for (let i = 0; i < tracks.length; i += 5) {
    const [edge, left, centre, right] = tracks.slice(i, i + 5);
    widths.push(Math.hypot(left.x - right.x, left.z - right.z));
    contrast.push((centre.dye & 255) / (edge.dye & 255));
    assert.ok(left.h > centre.h && right.h > centre.h);
  }
  assert.ok(Math.max(...widths) > Math.min(...widths) * 1.65);
  assert.ok(Math.min(...contrast) < 0.75 && Math.max(...contrast) > 0.93);
});

void test('loose gravel is embedded in the path with low relief across hills, crossroads and the village', () => {
  for (const [x, z] of [
    [0, 0],
    [0, -4],
    [-1, 3],
    [0, -3],
  ]) {
    const points = road(x, z);
    assert.ok(points.length);
    assert.ok(points.every((p) => p.h < 0.079 && p.h > -0.052));
    const stone = points.filter((p) => p.mat === Mat.Stone);
    assert.ok(stone.some((p) => p.h < -0.008));
    assert.ok(stone.some((p) => p.h > 0.027));
    assert.deepEqual(road(x, z), points);
  }
});

void test('the market square has bevelled stones with buried edges at the end of each arrival lane', () => {
  for (const [x, z] of [
    [0, 0],
    [-10, -10],
    [-10, 0],
    [10, -10],
    [10, 0],
    [0, 10],
  ]) {
    const stones = road(x, z - 4).filter(
      (p) =>
        p.x > x * field.chunk + 17 &&
        p.x < x * field.chunk + 29 &&
        Math.abs(p.z - z * field.chunk + 168) < 1.9,
    );
    assert.ok(stones.some((p) => p.h < 0));
    assert.ok(stones.some((p) => p.h > 0.036));
    assert.ok(stones.every((p) => p.h < 0.064));
  }
});
