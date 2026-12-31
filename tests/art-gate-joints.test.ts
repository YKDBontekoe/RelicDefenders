import assert from 'node:assert/strict';
import test from 'node:test';
import { at, build, T, type V } from '../apps/client/render/core/sculpt';
import { gatePose } from '../apps/client/render/world/castleHinges';
import { masonry, type Module } from '../apps/client/render/world/castleWalls';
import { opening } from '../packages/content/frontier/passages';
import { parts } from '../packages/content/frontier/rules';

// Project the actual posed triangles onto the plane facing the visitor. A trim
// strip reaching the correct extent alone cannot seal a hole in a door.
function profile(kind: Module, detail: number, yaw: number, open = false) {
  const { vertices: v, indices } = build((s) => masonry(s, kind, 0, 3, open), detail);
  const pose = gatePose(T(0, 0, 0, yaw), Number(open));
  const axis = Math.abs(Math.sin(yaw)) > 0.5 ? 2 : 0;
  const points: V[] = [];
  for (let i = 0; i < v.length; i += 8) points.push(at(pose[v[i + 7]], [v[i], v[i + 1], v[i + 2]]));
  function side(a: V, b: V, x: number, y: number) {
    return (b[axis] - a[axis]) * (y - a[1]) - (b[1] - a[1]) * (x - a[axis]);
  }
  return (x: number, y: number) => {
    for (let i = 0; i < indices.length; i += 3) {
      const a = points[indices[i]],
        b = points[indices[i + 1]],
        c = points[indices[i + 2]];
      const area = side(a, b, c[axis], c[1]);
      if (Math.abs(area) < 1e-8) continue;
      const sign = Math.sign(area);
      if (
        sign * side(a, b, x, y) >= -1e-7 &&
        sign * side(b, c, x, y) >= -1e-7 &&
        sign * side(c, a, x, y) >= -1e-7
      )
        return true;
    }
    return false;
  };
}

void test('closed gates block daylight at the board seams, threshold and lintel while open gates clear the passage', () => {
  for (const kind of ['gatehouse', 'gate'] as const) {
    const { w, h } = parts[kind];
    const { span, lintel, depth } = opening(w, h);
    for (const detail of [0, 1]) {
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const closed = profile(kind, detail, yaw);
        const open = profile(kind, detail, yaw, true);
        for (let seam = -5; seam <= 5; seam++) {
          const x = (seam * (span + depth)) / 12;
          for (const y of [0.006, 1.14, lintel - 0.006])
            assert.ok(closed(x, y), `${kind} leaks at ${x},${y} in detail ${detail}`);
          assert.ok(!open(x, 1.14), `${kind} blocks the open path at ${x}`);
        }
      }
    }
  }
});

void test('the Gatehouse battlements sit directly on the roof above each pier', () => {
  const { w, h } = parts.gatehouse;
  const { pillar } = opening(w, h);
  for (const detail of [0, 1]) {
    const solid = profile('gatehouse', detail, 0);
    for (const dir of [-1, 1]) {
      for (const inset of [0.25, 0.75]) {
        const x = dir * (w / 2 - pillar * inset);
        for (const y of [h - 0.01, h + 0.01, h + 0.1])
          assert.ok(solid(x, y), `gap under battlement at ${x},${y}`);
      }
    }
  }
});

void test('snapped wall ends and the sides of each passage reach their joint at both detail levels', () => {
  for (const kind of [
    'gatehouse',
    'gate',
    'arch',
    'moon',
    'corridor',
    'corner',
    'wall',
    'reinforced',
    'half',
    'battlement',
    'parapet',
  ] as const) {
    const { w, h } = parts[kind];
    for (const detail of [0, 1]) {
      for (const yaw of [0, Math.PI / 2]) {
        const solid = profile(kind, detail, yaw);
        for (const side of [-1, 1]) {
          for (const rise of [0.1, 0.39, 0.75]) {
            const y = rise * (kind === 'battlement' ? h - 0.5 : h);
            assert.ok(solid((side * w) / 2, y), `short ${kind} at ${y}`);
          }
        }
        if (kind === 'gatehouse') assert.ok(solid(w / 2, parts.wall.h + 1.5));
      }
    }
  }
});
