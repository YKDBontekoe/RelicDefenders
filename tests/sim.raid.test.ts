import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { config, driver, play } from './sim.fixture';
import { verifyRun } from './sim.runs';

await initPhysics();

void test('expedition votes redirect the next region and preserve per-map encounter history', () => {
  const result = [false, true].map((risk) => {
    // Each new region starts with a small construction budget. Give both
    // flanks direct fire before spending the rest on siege coverage.
    const run = play(config({ mode: 3 }), [{ ...driver(0, 'hybrid', 45), risk, blueprint: [0, 0, 2] }]);
    verifyRun(run);
    assert.equal(run.result.previousMaps?.length, 2);
    assert.ok(run.result.previousMaps?.every((s) => s.heat.some((v) => v > 0)));
    return run;
  });
  assert.notEqual(result[0].result.previousMaps![1].map, result[1].result.previousMaps![1].map);
  const bonus = result.map((run) => run.rewards.find((r) => r.result === 'victory')!.loot.at(-1)!.bonus);
  assert.ok(bonus[0] < bonus[1]);
});
for (const size of [4, 8]) {
  void test(size + '-player raid clears three strongholds with durable boss checkpoints', () => {
    const pilots = Array.from({ length: size }, (_, i) => ({
      ...driver(i, 'hybrid', 21),
      blueprint: [2, 0],
    }));
    const run = play(config({ mode: 4 }), pilots);
    verifyRun(run);
    assert.equal(run.result.previousMaps?.length, 2);
    for (const p of pilots) {
      const inbox = run.rewards.filter((r) => r.playerId === p.id);
      assert.deepEqual(
        inbox.filter((r) => r.result === 'checkpoint').map((r) => r.wave),
        [5, 10],
      );
      assert.equal(inbox.flatMap((r) => r.bosses).length, 3);
      assert.ok(inbox.at(-1)!.seconds >= 1800);
      assert.ok(inbox.every((r) => r.partySize === size));
    }
  });
}
