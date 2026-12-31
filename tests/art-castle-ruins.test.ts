import assert from 'node:assert/strict';
import test from 'node:test';
import { castleRuins } from '../apps/client/render/world/castleRuins';
import { build, Mat } from '../apps/client/render/core/sculpt';
import { castleRules } from '../packages/content/frontier/rules';
import { estates } from '../apps/client/render/world/estates';
import { CastleSections } from '../apps/client/render/world/castleSections';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Environment, type Stage } from '../apps/client/render/core/pipeline';
import type { FrontierView } from '../packages/sim/types';
import type { Holding } from '../packages/content/frontier/estate';

void test('the wrecked plinth fits the core clearing and gives way to the reclaim preview', () => {
  const { vertices: v } = build(castleRuins);
  const bits = new Uint32Array(v.buffer, v.byteOffset, v.length);
  const materials = new Set<number>();
  let high = 0;
  for (let i = 0; i < v.length; i += 8) {
    materials.add(bits[i + 6] >>> 24);
    assert.ok(Math.hypot(v[i], v[i + 2]) <= castleRules.coreClearance);
    high = Math.max(high, v[i + 1]);
  }
  assert.ok(high > 2.2 && high < 2.8);
  assert.ok(materials.has(Mat.Banner) && materials.has(Mat.Crystal) && materials.has(Mat.Brass));
  const q: Holding = {
    x: 0,
    y: 3,
    z: 0,
    owner: 'guide',
    name: 'Guide',
    id: 'fallen',
    hp: 0,
    maxHp: 2200,
    geometry: 1,
    parts: [],
    level: 1,
    ruinsUntil: 5000,
  };
  const frame: FrontierView = {
    land: { seed: 11, version: 1 },
    now: 2,
    geometry: 0,
    group: [],
    sites: [],
    assaults: [],
    holdings: [q],
  };
  const draws: string[] = [];
  const stage: Stage = {
    draw(key) {
      draws.push(key);
    },
    light() {},
  };
  const camera = new Director();
  const e: Environment = { camera, mood: DAY, time: 0, still: true, dt: 1 / 60, resolution: 1, low: false };
  const batches = new CastleSections();
  estates(stage, camera, e, frame, batches);
  assert.deepEqual(draws, ['castle/ruin']);
  draws.length = 0;
  estates(stage, camera, e, frame, batches, { core: q, level: 1, valid: true, staged: [] });
  assert.ok(!draws.includes('castle/ruin') && draws.includes('site/relic'));

  // After paying for the core, the layout preview must never draw a second core.
  delete q.ruinsUntil;
  q.hp = q.maxHp;
  q.geometry++;
  draws.length = 0;
  estates(stage, camera, e, frame, batches, {
    core: q,
    level: 1,
    valid: true,
    rebuilding: true,
    staged: [-3, 3].map((x) => ({ kind: 'wall', x, y: 0, z: 5, yaw: 0, tier: 1 })),
  });
  assert.equal(draws.filter((k) => k.startsWith('castle/wall/')).length, 2);
  assert.ok(!draws.includes('site/relic') && !draws.includes('castle/ruin'));
  draws.length = 0;
  estates(stage, camera, e, frame, batches);
  assert.ok(!draws.some((k) => k.startsWith('castle/wall/')));
});
