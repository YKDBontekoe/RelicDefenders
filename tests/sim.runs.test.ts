import test from 'node:test';
import assert from 'node:assert/strict';
import { indoorMaps, indoorSiege } from '../packages/content';
import { applyReward, toLoadout } from '../packages/progression';
import { fixture } from './progress.fixture';
import { initPhysics } from '../packages/sim';
import { basicHero, config, driver, play } from './sim.fixture';
import { verifyRun } from './sim.runs';

await initPhysics();

void test('Indoor siege clears four waves on each map with a fresh Engineer and awards the regional boss drop', () => {
  for (const [map, room] of indoorMaps.entries()) {
    const run = play(
      config({ map, mode: indoorSiege }),
      [{ ...driver(0, 'hybrid'), blueprint: [2, 0] }],
      30 * 640,
    );
    verifyRun(run);
    assert.equal(run.waves.length, room.waves);
    assert.equal(run.result.objectives.length, room.objectives);
    assert.ok(run.result.objectives.every((o) => o.hp > 0));
    // The boss kill is secured at the boundary, before walking over to collect its item.
    assert.deepEqual(
      run.rewards.flatMap((r) => r.bosses),
      [map],
      room.name,
    );
    assert.deepEqual(
      run.rewards.flatMap((r) => r.loot.filter((drop) => drop.boss >= 0).map((drop) => drop.boss)),
      [map],
      room.name,
    );
    const boss = run.rewards.findIndex((r) => r.result === 'pickup' && r.loot.some((d) => d.boss === map));
    assert.ok(boss > run.rewards.findIndex((r) => r.result === 'victory'), room.name);
  }
});

void test('risk checkpoints and extraction work after multiple bosses, including weapons-only survival', () => {
  const group = Array.from({ length: 4 }, (_, i) => ({
    ...driver(i, 'hybrid', 75),
    extractAt: 7,
    blueprint: [2, 0],
  }));
  const solo = play(config({ mode: 1 }), [{ ...driver(0, 'gun'), deck: [basicHero(1)], extractAt: 7 }]);
  verifyRun(solo, 'extract');
  assert.equal(solo.result.players[0].mana, 0);
  assert.equal(solo.result.reports['player-0'].defenseDamage, 0);
  const survival = play(config({ mode: 1 }), group);
  verifyRun(survival, 'extract');
  assert.ok(!survival.result.objectives.length && !survival.result.towers.length);
  assert.equal(survival.rewards.filter((r) => r.result === 'checkpoint' && r.wave === 5).length, 4);
  const endless = play(config({ mode: 6 }), [{ ...group[0], extractAt: 12 }]);
  verifyRun(endless, 'extract');
  assert.deepEqual(
    endless.rewards.filter((r) => r.result === 'checkpoint').map((r) => r.wave),
    [5, 10],
  );
});
void test('both melee starters can circle and sweep through a solo Survival checkpoint', () => {
  for (const id of [0, 4]) {
    const { p, h, ctx } = fixture(id);
    const run = play(config({ seed: 42, mode: 1 }), [
      {
        ...driver(0, 'gun'),
        id: p.id,
        deck: toLoadout(p),
        kite: true,
        alternate: true,
        extractAt: 7,
      },
    ]);
    verifyRun(run, 'extract');
    const { result, rewards, pockets } = run;
    assert.equal(result.towers.length, 0);
    assert.equal(result.reports[p.id].defenseDamage, 0);
    assert.ok(rewards.some((r) => r.wave === 5 && r.result === 'checkpoint' && r.bosses.includes(0)));
    assert.ok(rewards.some((r) => r.result === 'extract' && r.xp > 0));
    for (const reward of rewards) applyReward(p, reward, ctx);
    assert.ok(h.level > 1 && pockets[0].secured!.count > 0);
    assert.equal(pockets[0].secured!.lost, 0);
  }
});
