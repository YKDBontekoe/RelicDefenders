import assert from 'node:assert/strict';
import test from 'node:test';
import { maps } from '../packages/content';
import { inField } from '../packages/content/footprint';
import {
  approachHeight,
  innerBounds,
  innerGate,
  layout,
  openingState,
  point,
  type Point,
} from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { runEnemies } from '../packages/sim/ai';
import { validatePlacement } from '../packages/sim/build';
import { distance2 } from '../packages/sim/move';
import { Navigation } from '../packages/sim/navigation';
import { addPlayer } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('all 55 roads extend playable ground beyond the inner gatehouses', () => {
  // Reference survey of the ten districts before the outer passes were built.
  const baseline = [1517, 1318, 2405, 2016, 1983, 2691, 2330, 3626, 3928, 5054];
  let routes = 0;
  for (const [map, region] of maps.entries()) {
    const s = layout(map, 714, openingState(map));
    const nav = new Navigation(s);
    let count = 0;
    for (let x = -s.bounds + 0.5; x < s.bounds; x++)
      for (let z = -s.bounds + 0.5; z < s.bounds; z++) if (!nav.blocked(x, z)) count++;
    assert.ok(count >= baseline[map] * 2, region.name + ' walkable area ' + count);
    for (const lane of s.lanes) {
      const gate = innerGate(map, lane);
      const approach = lane.slice(1, lane.indexOf(gate) + 1);
      const length = approach.reduce(
        (m, p, i) => m + Math.hypot(p.x - lane[i].x, p.z - lane[i].z, p.y - lane[i].y),
        0,
      );
      assert.ok(length >= 30, region.name + ' gained ' + length + ' metres');
      assert.ok(Math.max(Math.abs(lane[0].x), Math.abs(lane[0].z)) >= innerBounds(map) + 24);
      routes++;
    }
  }
  assert.equal(routes, 55);
});

void test('shared cutout seams belong to the gap, while a shoreline belongs to the field', () => {
  const s = layout(0);
  s.cutouts = [
    { x: 2, z: 0, w: 4, d: 8 },
    { x: -2, z: 0, w: 4, d: 8 },
  ];
  assert.equal(inField(s, 0, 0), false);
  assert.equal(inField(s, 0, -4), true);
  assert.equal(inField(s, 4, 0), true);
  assert.equal(inField(s, 0, -4, 0.4), false);
  assert.equal(inField(s, 0, 0, -0.8), true);
});

void test('every new approach has room for a legal defense within sight of its road', () => {
  for (const [map, region] of maps.entries()) {
    const a = new Arena(config({ map }));
    try {
      const hero = addPlayer(a, 'm', 'Builder', [basicHero()]).view;
      a.world.phase = 'prep';
      const s = a.scene;
      for (const [i, lane] of s.lanes.entries()) {
        const allowed = (p: Point) =>
          Math.max(Math.abs(p.x), Math.abs(p.z)) >= innerBounds(map) + 4 &&
          !validatePlacement(s, a.world, hero, { ...p, slot: 0, yaw: 0 });
        const approach = lane.slice(1, lane.indexOf(innerGate(map, lane)));
        let valid = false;
        for (const q of approach) {
          for (let dx = -3; dx <= 3 && !valid; dx++)
            for (let dz = -3; dz <= 3 && !valid; dz++) {
              const x = Math.round(q.x) + dx,
                z = Math.round(q.z) + dz;
              valid = allowed(point(x, z, approachHeight(s, x, z)));
            }
          if (valid) break;
        }
        assert.ok(valid, region.name + ' road ' + (i + 1));
      }
    } finally {
      a.dispose();
    }
  }
});

void test('outer patrols slow down before combat and stay at combat speed after taking a hit', () => {
  const a = new Arena(config());
  try {
    a.world.phase = 'combat';
    const unit = spawn(a, 0, 0),
      v = unit.view;
    const pace = () => {
      const p = { ...v };
      a.world.tick++;
      runEnemies(a);
      return Math.sqrt(distance2(v, p)) * 30;
    };
    assert.ok(pace() > unit.speed);
    const player = addPlayer(a, 'defender', 'Defender', [basicHero()]);
    Object.assign(player.view, point(v.x + 18, v.z, v.y));
    assert.ok(Math.abs(pace() - unit.speed) < 0.001);
    player.view.x = 0;
    v.hp--;
    assert.ok(Math.abs(pace() - unit.speed) < 0.001);
  } finally {
    a.dispose();
  }
});
