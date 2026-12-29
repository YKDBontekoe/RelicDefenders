import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { Arena, within } from '../packages/sim/arena';
import { runEnemies } from '../packages/sim/ai';
import { spawn } from '../packages/sim/spawn';
import { setState } from '../packages/sim/encounters';
import { config } from './sim.fixture';
import { maps, enemies, enemyById } from '../packages/content';
import { innerGate, waterAt } from '../packages/content/layout';

await initPhysics();
// The second raid stronghold used to stall at ten enemies. At the west gate,
// an underground foe would skip the crossing, emerge behind the quarry and
// spend the rest of the wave trying to walk back through a support column.
void test('Burrowers surface beyond the quarry crossing and reach the core', () => {
  const a = new Arena(config({ map: 3, seed: 42, mode: 4 }));
  try {
    a.world.phase = 'combat';
    a.world.wave = 6;
    // Start at the mine mouth so the bridge falls inside the 5.5 second
    // burrow. The full route from the outer portal is exercised below.
    const mine = innerGate(a.world.map, a.scene.lanes[0]);
    const party = Array.from({ length: 10 }, () => spawn(a, 6, 0, -1, false, mine));
    let buriedOnBridge = false;
    for (let i = 0; i < 850; i++) {
      a.world.tick++;
      runEnemies(a);
      for (const { view: v } of party) {
        const pool = waterAt(a.scene, v.x, v.z);
        if (pool) {
          assert.ok(v.y > pool.y);
          if (v.hidden) buriedOnBridge = true;
        }
      }
    }
    assert.ok(buriedOnBridge);
    assert.ok(party.every((e) => !e.view.hidden && within(e.view, a.scene.objectives[0], e.reach + 1)));
  } finally {
    a.dispose();
  }
});
void test('Every ground role can attack its assigned objective across the gate and switch combinations', () => {
  const failures: string[] = [];
  let trials = 0;
  for (const [map, zone] of maps.entries()) {
    for (const state of map === 9 ? [0, 1, 2, 3] : [0, 1]) {
      const a = new Arena(config({ map, seed: 42 + state * 131 }));
      try {
        setState(a, state);
        a.world.phase = 'combat';
        const visitors = a.scene.lanes.flatMap((_, lane) =>
          enemies.map(({ kind }) => spawn(a, kind, lane)).filter((e) => !e.view.flying),
        );
        const pending = new Set(visitors);
        trials += visitors.length;
        for (let i = 0; i < 2100 && pending.size; i++) {
          a.world.tick++;
          runEnemies(a);
          for (const e of pending) {
            const v = e.view;
            const target = a.scene.objectives[a.scene.routes[v.lane]];
            if (within(v, target, e.reach + 1)) pending.delete(e);
          }
          a.world.effects.length = 0;
        }
        for (const { view: v, waypoint } of pending)
          failures.push(
            `${zone.name} state ${state}, lane ${v.lane}, ${enemyById[v.kind].name} at ${v.x.toFixed(2)}, ${v.z.toFixed(2)} aiming for ${waypoint}`,
          );
      } finally {
        a.dispose();
      }
    }
  }
  assert.ok(trials > 2000);
  assert.deepEqual(failures, []);
});
void test('Summoning ground units on water, structures and walkable spans projects to legal terrain', () => {
  for (const [map] of maps.entries()) {
    const a = new Arena(config({ map }));
    try {
      for (const p of [...a.scene.water, ...a.scene.solids, ...a.scene.objectives]) {
        const landing = a.nav.nearest(p);
        assert.equal(a.nav.blocked(landing.x, landing.z), false);
        assert.equal(landing.y, a.nav.height(landing.x, landing.z));
        if (!a.nav.blocked(p.x, p.z)) assert.deepEqual([landing.x, landing.z], [p.x, p.z]);
      }
    } finally {
      a.dispose();
    }
  }
});
void test('Pursuit routes around the Emberfall ramp when a hero stands at the water edge', () => {
  const a = new Arena(config({ map: 0, seed: 256, mode: 1 }));
  try {
    const goal = { x: 13.09, y: 0, z: 2 };
    assert.ok(a.nav.blocked(goal.x, goal.z));
    for (const [x, z] of [
      [18.91, 2],
      [19.1, -1.29],
      [18.91, 3],
    ]) {
      const e = spawn(a, 0, 2, -1, false, { x, y: 0, z });
      for (let i = 0; i < 500 && !within(e.view, goal, 1.9); i++) {
        const v = e.view;
        const next = a.nav.steer(e, goal);
        const scale = Math.min(1, 0.08 / (Math.hypot(next.x - v.x, next.z - v.z) || 1));
        if (!a.nav.walk(v, v.x + (next.x - v.x) * scale, v.z + (next.z - v.z) * scale)) e.disengage = 36;
      }
      assert.ok(within(e.view, goal, 1.9), 'Pursuer stopped at ' + e.view.x + ',' + e.view.z);
    }
  } finally {
    a.dispose();
  }
});
