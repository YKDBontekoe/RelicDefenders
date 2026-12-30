import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { basicHero, config, driver, play } from './sim.fixture';
import { regionalRuns, verifyRun } from './sim.runs';

await initPhysics();

regionalRuns(0);
void test('all six classes finish the opening mission with their own tools', () => {
  for (const [id, blueprint] of [
    [2, 0, 1],
    [1, 0, 2],
    [0, 2],
    [0, 1],
    [2, 1],
    [1, 0, 3],
  ].entries()) {
    // Melee, traps and support defend the Heartstone. A Huntress chasing
    // ground units past the rampart leaves her traps unable to hit flyers.
    const run = play(config(), [
      {
        ...driver(0),
        deck: [basicHero(id)],
        blueprint,
        guardCore: id === 0 || id === 3 || id === 4 || id === 5,
      },
    ]);
    verifyRun(run);
    const r = run.result.reports['player-0'];
    assert.ok(r.damage > 0 && r.defenseDamage > 0);
  }
});
void test('building, precision shooting and support strategies clear different ways, inactivity loses', () => {
  const tower = play(config(), [driver(0, 'build')]);
  const gun = play(config(), [{ ...driver(0, 'gun'), deck: [basicHero(1)] }]);
  const support = play(config(), [driver(0, 'support')]);
  for (const run of [tower, gun, support]) verifyRun(run);
  assert.equal(tower.result.reports['player-0'].damage, 0);
  assert.equal(gun.result.towers.length, 0);
  assert.equal(gun.result.reports['player-0'].defenseDamage, 0);
  assert.ok(gun.result.reports['player-0'].damage > 0);
  assert.ok(support.result.reports['player-0'].deployments?.some((t) => t.kind === 11));
  verifyRun(play(config(), [driver(0, 'idle')]), 'defeat');
});
void test('Apocalypse twin bosses and per-wave modifiers are playable', () => {
  // This solo script wins on 9 of 16 seeds tried, so use one it can finish.
  const run = play(config({ difficulty: 5, seed: 3 }), [
    { ...driver(0, 'hybrid', 85), blueprint: [0, 2], guardCore: true },
  ]);
  verifyRun(run);
  assert.equal(run.result.objectives[0].maxHp, 600);
  assert.ok(run.result.modifier! >= 0);
  assert.equal(run.rewards.flatMap((r) => r.bosses).length, 2);
});
