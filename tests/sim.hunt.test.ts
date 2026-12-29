import test from 'node:test';
import assert from 'node:assert/strict';
import { daily } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { config, driver, play } from './sim.fixture';
import { regionalRuns, verifyRun } from './sim.runs';

await initPhysics();

regionalRuns(2);
void test('daily hunt uses the same deterministic modifiers, activity and reward bonus', () => {
  const seed = 20803;
  const dailyRun = daily(seed);
  const run = play(config({ ...dailyRun, mode: 5, seed }), [
    { ...driver(0, 'hybrid', 45), blueprint: [2, 0] },
  ]);
  verifyRun(run);
  assert.equal(run.result.activity, dailyRun.mode);
  assert.equal(run.waves.length, 3);
  assert.ok(run.rewards.find((r) => r.result === 'victory')!.loot.at(-1)!.bonus >= 70);
});
