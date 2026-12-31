import test from 'node:test';
import assert from 'node:assert/strict';
import { build, T } from '../apps/client/render/core/sculpt';
import { furnishings } from '../apps/client/render/world/castleRooms';
import { liveries } from '../apps/client/render/world/castleWalls';
import { trailside, findColour } from '../apps/client/render/world/trailside';
import { chest } from '../apps/client/render/world/shrines';
import { parts } from '../packages/content/frontier/rules';
import { finds } from '../packages/content/frontier/finds';

void test('the cartographer’s table fits its placement preview in every livery', () => {
  const { w, h, d } = parts.cartography;
  for (const detail of [0, 1]) {
    const designs = liveries.map(
      (dye) => build((s) => furnishings(s, 'cartography', dye, false), detail).vertices,
    );
    const a = designs[0];
    assert.ok(a.length && a.every(Number.isFinite));
    for (const q of designs.slice(1)) assert.ok(q.some((v, i) => v !== a[i]));
    for (let i = 0; i < a.length; i += 8) {
      assert.ok(Math.abs(a[i]) <= w * 0.5 + 0.001, 'width ' + a[i]);
      assert.ok(Math.abs(a[i + 2]) <= d * 0.5 + 0.001, 'depth ' + a[i + 2]);
      assert.ok(a[i + 1] >= -0.001 && a[i + 1] <= h + 0.001, 'height ' + a[i + 1]);
    }
  }
});

void test('every mark has its own roadside silhouette and glint, both before and after the lid opens', () => {
  assert.equal(new Set(finds.map((_, k) => findColour(k))).size, finds.length);
  for (const detail of [0, 1]) {
    for (const angle of [0, -1.789]) {
      const geometry = finds.map((_, k) => {
        const a = build((s) => {
          trailside(s, k);
          s.group(T(0, 0, 0, Math.PI), () => chest(s, undefined, 0xe6b55e, findColour(k), angle));
        }, detail).vertices;
        assert.ok(a.every(Number.isFinite));
        for (let i = 0; i < a.length; i += 8) assert.ok(Math.hypot(a[i], a[i + 2]) < 2.31);
        return a.length;
      });
      assert.equal(new Set(geometry).size, finds.length);
    }
  }
});
