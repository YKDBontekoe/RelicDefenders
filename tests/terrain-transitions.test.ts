import assert from 'node:assert/strict';
import test from 'node:test';
import { approachHeight, layout, point } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { runEnemies } from '../packages/sim/ai';
import { Arena, within } from '../packages/sim/arena';
import { validatePlacement } from '../packages/sim/build';
import { setState } from '../packages/sim/encounters';
import { addPlayer } from '../packages/sim/party';
import { rollLoot } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('occupied shortcuts, ore beds and snowfields carry their riders and private drops in either direction', () => {
  for (const [map, x, z] of [
    [0, -8.5, 8.35],
    [3, -17, 6.45],
    [4, -10, 21],
    [6, -6, 12],
  ]) {
    const a = new Arena(config({ map }));
    try {
      const m = addPlayer(a, 'rider', 'Rider', [basicHero()]);
      const high = addPlayer(a, 'jumper', 'Jumper', [basicHero()]);
      const p = point(x, z, a.nav.height(x, z));
      Object.assign(m.view, p);
      Object.assign(high.view, p, { y: 8, vy: 1.55, grounded: false });
      const loot = rollLoot(a, m);
      m.data.drops.push({ ...p, loot });
      const addresses = [p.y, approachHeight(layout(map, 256, 1), x, z)];
      assert.ok(Math.abs(addresses[0] - addresses[1]) > 1);
      const runner = spawn(a, 0, 0, -1, false, p);
      for (const state of [0, 1, 0]) {
        setState(a, state);
        const here = point(x, z, addresses[state]);
        const msg = 'region ' + map + ' state ' + state;
        for (const actor of [m.view, runner.view, m.data.drops[0]]) {
          assert.deepEqual(point(actor.x, actor.z, actor.y), here, msg);
        }
        assert.equal(high.view.y, 8);
        assert.equal(high.view.vy, 1.55);
        assert.equal(m.data.drops[0].loot.id, loot.id);
        assert.equal(high.data.drops.length, 0);
        const placement = validatePlacement(a.scene, a.world, m.view, { ...here, slot: 0, yaw: 0 });
        assert.equal(placement, 'Choose a permanent surface.', msg);
      }
    } finally {
      a.dispose();
    }
  }
});

// Spawn at interior points of the *old* route. Simply exercising both
// finished layouts misses attackers diverted while rounding a corner.
void test('both consoles and every route-changing switch recover attack columns already in transit', () => {
  let count = 0;
  for (const map of [0, 1, 3, 4, 6, 9]) {
    const bits = layout(map).switches.length;
    for (let i = 0; i < bits; i++)
      for (let state = 0; state < 2 ** bits; state++) {
        const a = new Arena(config({ map, seed: 714 }));
        try {
          setState(a, state);
          a.world.phase = 'combat';
          const pending = new Set<ReturnType<typeof spawn>>();
          for (const [lane, path] of a.scene.lanes.entries()) {
            for (let index = 0; index + 1 < path.length; index++) {
              const start = path[index],
                end = path[index + 1];
              for (const fraction of [0, 1 / 3, 2 / 3]) {
                const x = start.x + (end.x - start.x) * fraction,
                  z = start.z + (end.z - start.z) * fraction;
                pending.add(spawn(a, 0, lane, -1, false, point(x, z, a.nav.height(x, z))));
              }
            }
          }
          count += pending.size;
          setState(a, state ^ (1 << i));
          for (let tick = 0; tick < 1900 && pending.size; tick++) {
            a.world.tick++;
            runEnemies(a);
            for (const e of pending) {
              const v = e.view;
              const target = a.scene.objectives[a.scene.routes[v.lane]];
              if (within(v, target, e.reach + 1)) {
                pending.delete(e);
                v.hp = 0;
              }
            }
            a.sweep();
          }
          assert.equal(pending.size, 0, 'map ' + map + ' from ' + state + ' via console ' + i);
        } finally {
          a.dispose();
        }
      }
  }
  assert.ok(count > 2000);
});
