import assert from 'node:assert/strict';
import test from 'node:test';
import {
  daily,
  EnemyId,
  ModeId,
  RegionId,
  modes,
  reloadTicks,
  shotInterval,
  weaponDelay,
  WeaponId,
} from '../packages/content';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { ageEnemy, originAttack } from '../packages/sim/damage';
import { addPlayer, clockMember } from '../packages/sim/party';
import { spawn, training } from '../packages/sim/spawn';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('Daily keeps the chosen reward while resolving Expedition combat and risk', () => {
  const seed = Array.from({ length: 100 }, (_, i) => i).find((i) => daily(i).mode === ModeId.Expedition);
  assert.ok(seed !== undefined);
  const a = new Arena(config({ seed, mode: ModeId.DailyChallenge }), 0);
  try {
    assert.equal(a.world.config.mode, ModeId.DailyChallenge);
    assert.equal(a.world.activity, ModeId.Expedition);
    assert.equal(a.world.waves, 9);
    assert.equal(a.risk, true);
    assert.equal(a.rewardBonus, 20 + (a.featured ? 15 : 0));
    assert.equal(a.activity, modes[ModeId.Expedition]);
  } finally {
    a.dispose();
  }
});

void test('sweep compacts views and states together and keeps survivor identity and order', () => {
  const a = new Arena(config({ mode: ModeId.Headquarters, map: RegionId.Headquarters }));
  try {
    const pack = Array.from({ length: 5 }, () => spawn(a, EnemyId.Grunt, 0, -1, false, a.scene.targets[0]));
    pack[0].view.hp = pack[2].view.hp = pack[3].view.hp = 0;
    a.sweep();
    assert.equal(a.foes.length, 2);
    assert.equal(a.world.enemies.length, 2);
    for (const [index, enemy] of [pack[1], pack[4]].entries()) {
      assert.equal(a.foes[index], enemy);
      assert.equal(a.world.enemies[index], enemy.view);
    }
    training(a, EnemyId.TrainingDummy);
    assert.equal(a.foes.length, a.scene.targets.length);
    assert.equal(a.world.enemies.length, a.foes.length);
    for (const [index, enemy] of a.foes.entries()) {
      assert.equal(enemy.view.kind, EnemyId.TrainingDummy);
      assert.equal(a.world.enemies[index], enemy.view);
    }
  } finally {
    a.dispose();
  }
});

void test('timers clear support and damage ownership before a coincident pulse', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'member', 'Member', [basicHero()]);
    const ally = addPlayer(a, 'ally', 'Ally', [basicHero()]);
    m.boost = m.guard = m.power = 1;
    m.boostFrom = m.guardFrom = m.powerFrom = ally;
    a.world.tick = 20;
    clockMember(a, m);
    assert.equal(m.boostFrom, undefined);
    assert.equal(m.guardFrom, undefined);
    assert.equal(m.powerFrom, undefined);
    const e = spawn(a, EnemyId.Grunt);
    e.burn = e.poison = e.stunned = 1;
    e.view.frozen = true;
    e.burning = e.poisoned = originAttack(m, 'weapon', { id: WeaponId.AssaultRifle }, 0, m.view);
    ageEnemy(a, e);
    assert.equal(e.burning, undefined);
    assert.equal(e.poisoned, undefined);
    assert.equal(e.view.frozen, false);
    assert.equal(e.view.hp, e.view.maxHp);
    ageEnemy(a, e);
    assert.equal(e.stunned, 0);
  } finally {
    a.dispose();
  }
});

void test('weapon timing applies haste to the unrounded interval and rounds reload upward', () => {
  const delay = weaponDelay(WeaponId.AssaultRifle, true, 25);
  assert.equal(delay, 7 / 1.25);
  assert.equal(shotInterval(delay, true), Math.round(7 / 1.25 / 1.45));
  assert.equal(shotInterval(weaponDelay(WeaponId.Minigun, true, 900), true), 1);
  assert.equal(
    reloadTicks(WeaponId.AssaultRifle, 25),
    Math.ceil(reloadTicks(WeaponId.AssaultRifle, 0) / 1.25),
  );
});
