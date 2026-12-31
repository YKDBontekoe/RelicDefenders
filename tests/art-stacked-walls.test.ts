import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../apps/client/render/core/sculpt';
import { CastleSections } from '../apps/client/render/world/castleSections';
import { masonry } from '../apps/client/render/world/castleWalls';
import type { Holding, VisiblePart } from '../packages/content/frontier/estate';
import { parts } from '../packages/content/frontier/rules';

const lower: VisiblePart = {
  kind: 'reinforced',
  x: -1,
  y: 12.8,
  z: 2,
  yaw: Math.PI,
  id: 1,
  tier: 1,
  hp: 100,
  maxHp: 100,
};
const upper: VisiblePart = { ...lower, kind: 'wall', y: 16, id: 2, yaw: 0 };

void test('only finished parallel masonry closes the lower course across section boundaries', () => {
  const batches = new CastleSections();
  const c: Holding = {
    x: 25,
    y: 3,
    z: 118,
    owner: 'keeper',
    id: 'court',
    name: 'Court',
    level: 3,
    hp: 4000,
    maxHp: 4000,
    geometry: 1,
    parts: [],
  };
  function course(...pieces: VisiblePart[]) {
    const sections = [...batches.sections({ ...c, parts: pieces })];
    return sections.find((q) => q.items.has(lower.id))!.items.get(lower.id)!;
  }
  const base = course(lower);
  assert.equal(!!base.covered, false);
  for (const other of [
    { ...upper, unfinished: true as const },
    { ...upper, x: -1.02 },
    { ...upper, yaw: Math.PI / 2 },
    { ...upper, y: 16.4 },
  ])
    assert.equal(!!course(lower, other).covered, false);
  assert.equal(course(upper, lower).covered, true);
  assert.equal(course(lower, { ...upper, hp: 12 }).covered, true);
  assert.equal(course(lower).root, base.root);
  assert.equal(!!base.covered, false);
  assert.equal(course(upper, { ...lower, hp: 78 }).covered, true);
  assert.equal(!!course(lower, { ...upper, hp: 0 }).covered, false);
});

void test('stacked walls have continuous stone where an exposed parapet has an opening', () => {
  for (const kind of ['wall', 'reinforced'] as const) {
    for (const detail of [0, 1]) {
      for (const covered of [false, true]) {
        const { vertices: v, indices } = build((s) => masonry(s, kind, 0, 1, false, false, covered), detail);
        let joined = false;
        for (let i = 0; i < indices.length; i += 3) {
          const points = [indices[i] * 8, indices[i + 1] * 8, indices[i + 2] * 8];
          if (!points.every((j) => Math.abs(v[j + 1] - parts[kind].h) < 0.0001)) continue;
          if (points.some((j) => v[j] < -0.1) && points.some((j) => v[j] > 0.1)) joined = true;
        }
        assert.equal(joined, covered, kind + ' detail ' + detail);
      }
    }
  }
});
