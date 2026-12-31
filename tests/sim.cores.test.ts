import test from 'node:test';
import assert from 'node:assert/strict';
import {
  byDifficulty,
  coreCharge,
  coreGrade,
  coreRules,
  helperDefenses,
  topGrade,
  TwistId,
  twistScale,
} from '../packages/content';
import { DefenseId, EnemyId, ModeId } from '../packages/content/ids';
import { point } from '../packages/content/layout';
import { initPhysics, Mission } from '../packages/sim';
import { submitAction } from '../packages/sim/actions';
import { runEnemies } from '../packages/sim/ai';
import { Arena, type EnemyState, type Member } from '../packages/sim/arena';
import {
  collectCore,
  feedCores,
  openRifts,
  reclaimCore,
  rollCore,
  rollWaveCore,
  stirHunters,
} from '../packages/sim/cores';
import { hurtTower } from '../packages/sim/damage';
import { build } from '../packages/sim/defenses';
import { interactions } from '../packages/sim/interactions';
import { addPlayer } from '../packages/sim/party';
import { sealCore, settle } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { basicHero, config } from './sim.fixture';

await initPhysics();
let request = 0;
function site(run: (a: Arena, m: Member) => void, setup: Parameters<typeof config>[0] = {}) {
  const a = new Arena(config({ difficulty: 2, ...setup }));
  try {
    const hero = basicHero();
    hero.defenses[0] = { id: DefenseId.Mortar };
    const m = addPlayer(a, 'builder', 'Builder', [hero]);
    m.view.mana = 9000;
    Object.assign(m.view, point(-26, 11));
    const at = point(-26, 14);
    assert.equal(build(a, m, { type: 'place', requestId: 'p', slot: 0, ...at, yaw: 0 }), null);
    a.world.wave = 1;
    a.world.waves = 5;
    a.waveWeight = 40;
    run(a, m);
  } finally {
    a.dispose();
  }
}
const send = (a: Arena, m: Member, command: { type: 'slotCore'; id: number } | { type: 'sealCore' }) =>
  submitAction(a, m.view.id, { ...command, requestId: 'r' + ++request });
function give(a: Arena, m: Member, kind: number = DefenseId.Mortar, twist: number = TwistId.ScorchedEarth) {
  m.core = { kind, twist, grade: 1, charge: 0 };
  return a.structures[0];
}
const slot = (a: Arena, m: Member) => {
  const t = give(a, m);
  assert.equal(send(a, m, { type: 'slotCore', id: t.view.id }), null);
  return t;
};
const foe = (a: Arena, dx: number, elite = false): EnemyState =>
  spawn(a, EnemyId.Grunt, 0, -1, elite, point(-26 + dx, 14));

void test('a sealed core shows its defense but hides its twist until it has worked', () => {
  site((a, m) => {
    a.streams.core = () => 0;
    rollWaveCore(a, m, point(-26, 8));
    assert.ok(m.core && m.data.core?.at);
    assert.equal(m.data.core.twist, undefined);
    assert.match(send(a, m, { type: 'slotCore', id: a.structures[0].view.id })!, /not holding/);
    Object.assign(m.view, point(-26, 1));
    collectCore(m);
    assert.ok(m.core.at, 'too far to pick up');
    Object.assign(m.view, point(-26, 9));
    collectCore(m);
    assert.deepEqual(m.data.core, { kind: m.core.kind, charge: 0 });
  });
});
void test('one core at a time and one drop per wave, with better odds after each dry wave', () => {
  site((a, m) => {
    let roll = 0.99;
    a.streams.core = () => roll * 2 ** 32;
    rollWaveCore(a, m, point(0, 0));
    assert.equal(m.core, undefined);
    a.world.wave = 2;
    rollWaveCore(a, m, point(0, 0));
    assert.ok(m.core, 'certain by the second wave');
    delete m.core;
    roll = 0;
    const e = foe(a, 3, true);
    rollCore(a, m, e, () => point(0, 0));
    assert.equal(m.core, undefined, 'already dropped this wave');
    a.world.wave = 3;
    rollCore(a, m, foe(a, 3), () => point(0, 0));
    assert.equal(m.core, undefined, 'ordinary foes carry none');
    rollCore(a, m, e, () => point(0, 0));
    assert.ok(m.core);
  });
  const survival = new Arena(config({ mode: ModeId.Survival }));
  const gunner = addPlayer(survival, 'gunner', 'Gunner', [basicHero()]);
  survival.streams.core = () => 0;
  rollWaveCore(survival, gunner, point(0, 0));
  assert.equal(gunner.core, undefined, 'Survival has no defenses to charge');
  survival.dispose();
});
void test('a core only fits its own kind of defense built by its finder', () => {
  site((a, m) => {
    const t = give(a, m, DefenseId.Decoy);
    assert.match(send(a, m, { type: 'slotCore', id: t.view.id })!, /only fits a Decoy/);
    m.core!.kind = DefenseId.Mortar;
    const ally = addPlayer(a, 'ally', 'Ally', [basicHero()]);
    ally.core = { ...m.core! };
    assert.match(send(a, ally, { type: 'slotCore', id: t.view.id })!, /you built/);
    assert.equal(send(a, m, { type: 'slotCore', id: t.view.id }), null);
    assert.deepEqual([t.view.twist, t.view.core], [TwistId.ScorchedEarth, 0]);
    assert.match(send(a, m, { type: 'slotCore', id: t.view.id })!, /not holding/);
  });
});
void test('kills in reach feed it, grades strengthen the tower and the difficulty sets the ceiling', () => {
  site(
    (a, m) => {
      const t = slot(a, m);
      const spark = t.view.range / twistScale(t.twist, 'reach');
      const near = foe(a, 6);
      feedCores(a, near, t);
      const own = m.core!.charge;
      feedCores(a, near, undefined);
      assert.ok(Math.abs(m.core!.charge - own * (1 + coreRules.nearby)) < 1e-9);
      const before = m.core!.charge;
      feedCores(a, foe(a, 60), undefined);
      assert.equal(m.core!.charge, before, 'out of reach');
      for (let i = 0; i < 400; i++) feedCores(a, near, t);
      assert.equal(topGrade(0), 3);
      assert.deepEqual([m.core!.charge, m.core!.grade, t.twist!.grade], [coreCharge[2], 3, 3]);
      assert.ok(Math.abs(t.view.range / twistScale(t.twist, 'reach') - spark) < 1e-9);
    },
    { difficulty: 0 },
  );
  assert.equal(coreGrade(100), 5);
  assert.ok(helperDefenses.has(DefenseId.IronWall));
});
void test('sealing works between waves, banks at once and gives the tower back its old twist', () => {
  site((a, m) => {
    const t = a.structures[0];
    const range = t.view.range;
    slot(a, m);
    m.core!.charge = 60;
    m.core!.grade = 4;
    a.world.phase = 'combat';
    assert.match(send(a, m, { type: 'sealCore' })!, /between waves/);
    a.world.phase = 'prep';
    assert.equal(send(a, m, { type: 'sealCore' }), null);
    assert.deepEqual(a.rewards.at(-1)!.cores, [{ twist: TwistId.ScorchedEarth, grade: 4 }]);
    assert.equal(a.rewards.at(-1)!.gold, 0);
    assert.deepEqual(
      [m.core, t.view.core, t.view.twist, t.twist],
      [undefined, undefined, undefined, undefined],
    );
    assert.ok(Math.abs(t.view.range - range) < 1e-9);
    assert.match(sealCore(a, m)!, /no core/);
  });
});
void test('a held button seals at the tower and a single press never does', () => {
  site((a, m) => {
    slot(a, m);
    Object.assign(m.view, point(-26, 12));
    interactions(a, m, true);
    assert.equal(m.data.promptKind, 'core');
    for (let i = 0; i < 20; i++) interactions(a, m, false);
    assert.ok(m.core);
    m.frame.interact = true;
    for (let i = 0; i < 30; i++) interactions(a, m, false);
    assert.equal(m.core, undefined);
  });
});
void test('a destroyed tower shatters the core into shards, even from a lost risky run', () => {
  site((a, m) => {
    const t = slot(a, m);
    a.world.phase = 'combat';
    m.core!.grade = 3;
    hurtTower(a, t, 1e6);
    assert.deepEqual([m.core, m.earn.shattered], [undefined, [3]]);
    settle(a, m, 'defeat');
    assert.deepEqual(a.rewards.at(-1)!.shattered, [3]);
  });
});
void test('victory and extraction bring a working core home, defeat and desertion break it', () => {
  for (const [result, kept] of [
    ['victory', true],
    ['extract', true],
    ['defeat', false],
    ['leave', false],
  ] as const)
    site((a, m) => {
      slot(a, m);
      a.world.phase = 'combat';
      settle(a, m, result);
      const grant = a.rewards.at(-1)!;
      assert.equal(grant.cores?.length ?? 0, kept ? 1 : 0, result);
      assert.equal(grant.shattered?.length ?? 0, kept ? 0 : 1, result);
    });
});
void test('selling its tower or leaving the region returns the core with its charge', () => {
  site((a, m) => {
    const t = slot(a, m);
    m.core!.charge = 30.5;
    m.core!.grade = 3;
    assert.equal(build(a, m, { type: 'sell', requestId: 's', id: t.view.id }), null);
    assert.deepEqual(m.data.core, { kind: 10, charge: 30, twist: TwistId.ScorchedEarth });
    reclaimCore(m);
    assert.equal(m.core!.charge, 30.5);
  });
});
void test('elites leave the lane for a working core, a decoy outranks it and unreachable cores are dropped', () => {
  site((a, m) => {
    const t = slot(a, m);
    a.world.phase = 'combat';
    t.view.hp = t.view.maxHp = 1e6;
    const elite = foe(a, 9, true);
    const troop = foe(a, 9);

    const start = Math.abs(elite.view.x - t.view.x) + Math.abs(elite.view.z - t.view.z);
    const hp = t.view.hp;
    for (let i = 0; i < 400; i++) {
      a.world.tick++;
      runEnemies(a);
    }
    assert.ok(t.view.hp < hp, 'the elite reached the tower');
    assert.ok(Math.hypot(elite.view.x - t.view.x, elite.view.z - t.view.z) < start);
    assert.ok(!troop.chase, 'ordinary troops keep marching');
    elite.chase = 10_000;
    const kept = t.view.hp;
    elite.view.tell = 0;
    elite.view.x += 40;
    runEnemies(a);
    assert.equal(t.view.hp, kept);
  });
});
void test('a working core turns troops into elites and opens rifts whose hunters feed it but carry no loot', () => {
  site((a, m) => {
    slot(a, m);
    a.queue = Array.from({ length: 30 }, (_, i) => ({
      kind: 0,
      boss: -1,
      lane: 0,
      due: i * 30,
      elite: false,
    }));
    stirHunters(a);
    assert.equal(a.waveWeight, 30);
    assert.equal(a.queue.filter((e) => e.elite).length, coreRules.hunters);
    assert.equal(a.rifts.length, coreRules.rifts.length);
    m.core!.grade = 3;
    stirHunters(a);
    assert.equal(a.rifts.length, coreRules.rifts.length);
    a.waveTime = a.rifts[0].at;
    openRifts(a);
    const pack = 3 + coreRules.riftExtra;
    assert.equal(a.foes.length, pack);
    assert.ok(a.foes.every((e) => e.view.elite && e.bonusSpawn && e.hunter));
    openRifts(a);
    assert.equal(a.foes.length, pack);
    const [t] = a.structures;
    const { charge } = m.core!;
    feedCores(a, a.foes[0], t);
    assert.ok(Math.abs(m.core!.charge - charge - byDifficulty(coreRules.hunterCharge, 2)) < 1e-9);
    a.foes[0].view.x += 60;
    const fed = m.core!.charge;
    feedCores(a, a.foes[0], undefined);
    assert.equal(m.core!.charge, fed, 'a hunter that falls far away feeds nothing');
  });
});
void test('a run without a core adds no field to either view', () => {
  const mission = new Mission(config());
  mission.join('p', 'P', [basicHero()]);
  assert.equal(mission.privateState('p').core, undefined);
  assert.equal(JSON.stringify(mission.snapshot()).includes('"core"'), false);
  mission.dispose();
});
