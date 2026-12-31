import assert from 'node:assert/strict';
import test from 'node:test';
import { weaponModel } from '../apps/client/render/actors/weapons';
import { type Geometry, ID, T, O, at, build } from '../apps/client/render/core/sculpt';
import { rackPose } from '../apps/client/render/world/castleRack';
import { furnishings } from '../apps/client/render/world/castleRooms';
import { weapons } from '../packages/content/weapons';
import { parts } from '../packages/content/frontier/rules';

// Intersect the actual triangles along the mounting pin. Bounding boxes alone
// cannot tell whether the pin passes beside the grip or supports it.
function depth({ vertices: v, indices }: Geometry, x: number, y: number) {
  const hits: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = 8 * indices[i],
      b = 8 * indices[i + 1],
      c = 8 * indices[i + 2];
    const dx = x - v[a],
      dy = y - v[a + 1];
    const bx = v[b] - v[a],
      by = v[b + 1] - v[a + 1];
    const cx = v[c] - v[a],
      cy = v[c + 1] - v[a + 1];
    const det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-10) continue;
    const u = (dx * cy - dy * cx) / det,
      w = (bx * dy - by * dx) / det;
    if (u >= -1e-6 && w >= -1e-6 && u + w <= 1.000001)
      hits.push((1 - u - w) * v[a + 2] + u * v[b + 2] + w * v[c + 2]);
  }
  return { front: Math.max(...hits), back: Math.min(...hits) };
}

void test('the mounted weapons rest on the pin and clear the stand, including stocks, blades and bow limbs', () => {
  for (const detail of [0, 1]) {
    const rack = build((s) => furnishings(s, 'rack', 0x1a2475, false), detail);
    for (const [id, weapon] of weapons.entries()) {
      const pose = rackPose(ID, id);
      const [x, y, z] = at(pose, O);
      const pin = depth(rack, x, y).front;
      assert.ok(Math.abs(pin - z) < 1e-5, weapon.name + ' needs a pin at the grip');
      for (const finish of [0, 1, 2, 3, 4] as const) {
        const mesh = build((s) => s.group(pose, () => weaponModel(s, id, 0, 0, finish)), detail);
        const hand = depth(mesh, x, y);
        assert.ok(hand.back < pin && hand.front > pin, weapon.name + ' misses its pin');
        const v = mesh.vertices;
        for (let i = 0; i < v.length; i += 8) {
          if (
            Math.abs(v[i]) >= 0.605 ||
            v[i + 1] <= 0.262 ||
            v[i + 1] >= parts.rack.h ||
            v[i + 2] <= -0.105 ||
            v[i + 2] >= parts.rack.d / 2
          )
            assert.fail(weapon.name + ' leaves the space between the posts and in front of the supports');
        }
      }
      for (const yaw of [Math.PI / 12, -Math.PI / 2, Math.PI]) {
        const root = T(-4, 3.2, 12, yaw);
        assert.deepEqual(at(rackPose(root, id), O), at(root, [x, y, z]));
      }
    }
  }
});
