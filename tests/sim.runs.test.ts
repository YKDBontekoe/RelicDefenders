import test from 'node:test';
import assert from 'node:assert/strict';
import { daily, maps, indoorMaps, indoorSiege } from '../packages/content';
import { applyReward, toLoadout } from '../packages/progression';
import { initPhysics } from '../packages/sim';
import { basicHero, config, driver, play, type Trial } from './sim.fixture';
import { fixture } from './progress.fixture';

await initPhysics();

function verifyRun(run: Trial, result: 'victory' | 'extract' | 'defeat' = 'victory') {
  const { result: s, rewards, pockets, trace } = run;
  assert.equal(s.phase, result === 'defeat' ? 'defeat' : 'victory', trace.join(' / '));
  assert.equal(new Set(rewards.map((r) => r.key)).size, rewards.length);
  const loot = rewards.flatMap((r) => r.loot);
  assert.equal(new Set(loot.map((l) => l.id)).size, loot.length, 'every drop is unique');
  const publicData = JSON.stringify(s);
  for (const item of loot) assert.ok(!publicData.includes(item.id), 'loot stays private');
  for (const [index, p] of s.players.entries()) {
    const inbox = rewards.filter((r) => r.playerId === p.id);
    const final = inbox.at(-1)!;
    assert.equal(final.result, result);
    assert.equal(inbox.filter((r) => r.result === result).length, 1);
    const stats = s.reports[p.id];
    assert.equal(
      stats.damage,
      stats.timeline.reduce((n, [v]) => n + v, 0),
    );
    assert.equal(
      stats.defenseDamage,
      stats.timeline.reduce((n, [, v]) => n + v, 0),
    );
    const secured = pockets[index].secured!;
    for (const field of ['xp', 'gold', 'essence', 'crystals', 'valor'] as const) {
      assert.equal(
        secured[field],
        inbox.reduce((n, r) => n + r[field], 0),
      );
    }
    const personal = inbox.flatMap((r) => r.loot);
    assert.equal(secured.count, personal.length);
    assert.deepEqual(pockets[index].banked, personal.slice(-96));
    if (result === 'victory') {
      assert.ok(secured.xp > 0 && secured.gold > 0 && secured.count > 0);
      assert.equal(s.wave, s.waves);
    }
  }
}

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
    // Nearby loot has its own pickup receipt. Boss credit is banked at the wave boundary.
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
  }
});

for (const mode of [0, 2]) {
  void test(
    (mode === 0 ? 'Campaign' : 'Hunt') +
      ' clears all ten regional bosses with solo input and validated builds',
    () => {
      for (const [map, region] of maps.entries()) {
        // In the Foundry the kiln blocks crossfire. Mix mortars into both
        // batteries and guard the western breach while the east auto-defends.
        // In the short Crown and Rift hunts, cover distant stones with
        // direct fire first. In Campaign we can afford mortars and add
        // close-range coverage before the heavy waves arrive.
        const battery = map === 5 ? [0, 0, 2] : mode === 2 && map >= 8 ? [0, 2, 0] : [2, 0];
        const run = play(config({ map, mode }), [
          {
            ...driver(0, 'hybrid', 1 + 5 * map),
            blueprint: battery,
            guardCore: map === 5,
          },
        ]);
        verifyRun(run);
        assert.ok(
          run.rewards.some((r) => r.bosses.includes(map)),
          region.boss + ' boss credit',
        );
        assert.ok(
          run.rewards.some((r) => r.loot.some((l) => l.boss === map)),
          region.boss + ' loot',
        );
        assert.ok(run.result.objectives.every((o) => o.hp > 0));
        assert.equal(run.waves.length, mode === 2 ? 3 : region.waves);
      }
    },
  );
}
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
  assert.ok(result[0].rewards.at(-1)!.loot.at(-1)!.bonus < result[1].rewards.at(-1)!.loot.at(-1)!.bonus);
});
void test('daily hunt uses the same deterministic modifiers, activity and reward bonus', () => {
  const seed = 20803;
  const dailyRun = daily(seed);
  const run = play(config({ ...dailyRun, mode: 5, seed }), [
    { ...driver(0, 'hybrid', 45), blueprint: [2, 0] },
  ]);
  verifyRun(run);
  assert.equal(run.result.activity, dailyRun.mode);
  assert.equal(run.waves.length, 3);
  assert.ok(run.rewards.at(-1)!.loot.at(-1)!.bonus >= 70);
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
void test('Apocalypse twin bosses and per-wave modifiers are playable', () => {
  const run = play(config({ difficulty: 5 }), [
    { ...driver(0, 'hybrid', 85), blueprint: [2, 0], guardCore: true },
  ]);
  verifyRun(run);
  assert.ok(run.result.modifier! >= 0);
  assert.equal(run.rewards.flatMap((r) => r.bosses).length, 2);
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
