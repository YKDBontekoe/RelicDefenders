import test from 'node:test';
import assert from 'node:assert/strict';
import { EnemyId, indoorMaps, maps, ModeId } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { Arena, at, type Member } from '../packages/sim/arena';
import { addPlayer, hurt } from '../packages/sim/party';
import { runEnemies } from '../packages/sim/ai';
import { hostileArea, originAttack } from '../packages/sim/damage';
import { claim, closeWave, creditKill, markCarrier, rollLoot, settle } from '../packages/sim/rewards';
import { checkReady, prepare, resolveWave, spawnWave } from '../packages/sim/waves';
import { spawn } from '../packages/sim/spawn';
import { missionLoot, previewLoot } from '../packages/progression';
import { economy } from '../packages/progression/economy';
import { fixture } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function battle(mode: number = ModeId.Campaign, difficulty = 0) {
  const a = new Arena(config({ mode, difficulty }));
  for (const id of ['one', 'two']) addPlayer(a, id, id, [basicHero()]);
  a.world.phase = 'combat';
  const [m, other] = a.members.values();
  return { a, m, other };
}

function checkGrade(a: Arena, m: Member, grade: number) {
  closeWave(a, m);
  const items = a.risk ? m.data.risk : a.rewards.at(-1)!.loot;
  assert.ok(items.every((l) => l.source === 'wave' && l.grade === grade));
  assert.deepEqual(
    items.map((l) => l.minimum),
    [0, 0, 1, 2].slice(0, grade + 2),
  );
}
for (const damage of [false, true]) {
  void test('wave grades record individual downs and any Heartstone damage · breach ' + damage, () => {
    const { a, m, other } = battle();
    try {
      hurt(a, m, 99999, m.view);
      assert.equal(m.view.state, 'down');
      if (damage) hostileArea(a, a.world.objectives[0], 0.1, 4);
      assert.equal(a.coreDamaged, damage);
      checkGrade(a, m, damage ? 0 : 1);
      checkGrade(a, other, damage ? 1 : 2);
    } finally {
      a.dispose();
    }
  });
}

void test('Survival grades lost health, down and untouched players, clearing conditions for the next wave', () => {
  const { a, m, other } = battle(ModeId.Survival);
  try {
    hurt(a, m, 5, m.view);
    hurt(a, other, 99999, other.view);
    assert.ok(m.waveHurt);
    resolveWave(a);
    assert.equal(a.world.wave, 2);
    assert.ok(!m.waveHurt);
    assert.equal(m.data.risk[0].grade, 1);
    assert.equal(other.data.risk[0].grade, 0);
    m.view.ready = other.view.ready = true;
    checkReady(a);
    closeWave(a, m);
    assert.equal(m.data.risk.at(-1)?.grade, 2);
    settle(a, m, 'defeat');
    assert.equal(a.rewards[0].loot.length, 0);
    assert.equal(m.data.secured!.lost, 7);
  } finally {
    a.dispose();
  }
});

void test('every authored formation has exactly one marked, already scheduled troop from wave two', () => {
  for (const [mode, count] of [
    [ModeId.Campaign, maps.length],
    [ModeId.IndoorSiege, indoorMaps.length],
    [ModeId.Survival, 1],
    [ModeId.BossHunt, 1],
  ]) {
    for (let map = 0; map < count; map++) {
      const a = new Arena(config({ mode, map }));
      try {
        let total = 0;
        for (let wave = 1; wave <= (a.world.waves || economy.carrier.endlessWindow + 2); wave++) {
          a.world.wave = wave;
          prepare(a);
          const initial = a.queue.map((e) => ({ ...e }));
          markCarrier(a);
          for (const [i, event] of a.queue.entries()) {
            if (event.carrier) {
              assert.ok(wave >= economy.carrier.firstWave && event.boss < 0);
              total++;
              delete event.carrier;
            }
            assert.deepEqual(initial[i], event);
          }
        }
        assert.equal(total, 1, mode + '/' + map);
      } finally {
        a.dispose();
      }
    }
  }
});

for (const lost of [false, true]) {
  void test(
    'one scheduled carrier either pays each recipient or loses the haul on reaching the Heartstone · lost ' +
      lost,
    () => {
      const { a, m, other } = battle();
      try {
        a.world.phase = 'prep';
        for (let wave = 2; wave <= a.world.waves; wave++) {
          a.world.wave = wave;
          prepare(a);
          markCarrier(a);
          if (a.queue.some((e) => e.carrier)) break;
        }
        const event = a.queue.find((e) => e.carrier)!;
        assert.ok(event);
        a.queue = [event];
        a.waveTime = event.due - 1;
        a.world.phase = 'combat';
        spawnWave(a);
        const foe = a.foes[0];
        assert.equal(a.world.carrier, foe.view.id);
        if (lost) {
          const core = a.world.objectives[a.scene.routes[foe.view.lane]];
          Object.assign(foe.view, at(core));
          foe.stunned = 20;
          runEnemies(a);
          assert.equal(a.world.carrier, undefined);
        }
        creditKill(a, foe, originAttack(m, 'weapon', { id: 0 }, 0, m.view));
        assert.equal(a.world.carrier, undefined);
        for (const player of [m, other]) {
          const items = player.data.drops.filter((d) => d.loot.source === 'carrier');
          assert.equal(items.length, lost ? 0 : 4);
          assert.ok(items.every((d) => d.loot.minimum === 1));
        }
      } finally {
        a.dispose();
      }
    },
  );
}

for (const [difficulty, shards] of [
  [0, 0],
  [4, 1],
  [5, 2],
  [6, 2],
  [80, 2],
]) {
  void test(
    'the fight pays shards once for Twins, excludes echoes and replaces the final wave chest · rank ' +
      difficulty,
    () => {
      const { a, m } = battle(ModeId.Campaign, difficulty);
      try {
        const { p } = fixture();
        p.pity[0] = 14;
        m.lootContext = missionLoot(() => p);
        a.world.wave = a.world.waves;
        const kill = (boss: number, secret = false) => {
          const foe = spawn(a, EnemyId.Grunt, 0, boss, false, at(m.view), false, secret);
          creditKill(a, foe, originAttack(m, 'weapon', { id: 0 }, 0, m.view));
        };
        kill(1, true);
        assert.ok(!m.foughtBoss);
        kill(0);
        kill(0);
        const items = m.data.drops.map((d) => d.loot);
        assert.equal(items.filter((l) => !l.roll?.signature).length, 9);
        assert.ok(items.some((l) => l.boss === 0 && l.roll?.signature));
        assert.ok(items.every((l) => previewLoot(p, l, difficulty).tier >= 2));
        closeWave(a, m);
        assert.equal(a.rewards.length, 0);
        settle(a, m, 'victory');
        const [grant] = a.rewards;
        assert.equal(grant.shards ?? 0, shards);
        assert.equal(grant.loot.length, 3);
        assert.ok(grant.loot.every((l) => l.source === 'victory' && l.minimum === 1));
        assert.equal(m.data.drops.length, items.length);
      } finally {
        a.dispose();
      }
    },
  );
}

void test('nearby pickup is private, bounded by the previous prompt, rechecks reach and banks only once', () => {
  const { a, m, other } = battle();
  try {
    const pile = Array.from({ length: 34 }, () => ({ ...at(m.view), loot: rollLoot(a, m) }));
    m.data.drops.push(...pile);
    const ids = pile.map((d) => d.loot.id);
    assert.ok(claim(a, other, ids[0], true));
    m.data.pickupIds = ids.slice(0, 32);
    pile[3].x += 6;
    assert.equal(claim(a, m, ids[0], true), null);
    assert.equal(a.rewards[0].loot.length, 24);
    assert.ok(claim(a, m, ids[0], true));
    assert.ok(claim(a, m, ids[3], true));
    assert.equal(claim(a, m, ids[31], true), null);
    assert.equal(a.rewards.length, 2);
    assert.equal(a.rewards[1].loot.length, 7);
    assert.deepEqual(
      m.data.drops.map((d) => d.loot.id),
      [ids[3], ids[32], ids[33]],
    );
  } finally {
    a.dispose();
  }
});
