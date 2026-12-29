import { enemyTimers } from './timers';
import { EnemyId, BossId, RegionId, ModifierId } from '../content/ids';
import { enemyById, maps } from '../content';
import type { Point } from '../content/layout';
import { type Arena, type EnemyState, at, toward } from './arena';
import { recoverLane } from './navigation';
import { HZ } from './move';
import type { Enemy } from './types';

import { assault, type rank } from '../content/assault';
import { pressure } from './density';

function durability(
  a: Arena,
  base: { hp: number; damage: number },
  isBoss: boolean,
  dummy: boolean,
  secret: boolean,
  elite: boolean,
  troop?: ReturnType<typeof rank>,
) {
  const party = a.playersAtStart;
  const strength = pressure(a, !!troop);
  const hpMultiplier =
    strength * (1 + (party - 1) * (isBoss ? assault.extraBossHealth : assault.extraHealth));
  const bossHp = secret ? a.activity.rules.secretHp : a.activity.rules.bossHp;
  const hp = dummy
    ? 999999
    : Math.round(
        (isBoss ? bossHp : base.hp * (elite ? assault.eliteHealth : 1) * (troop?.health ?? 1)) * hpMultiplier,
      );
  return {
    hp,
    attack: Math.round(
      (isBoss ? 53 : base.damage) *
        (elite ? assault.eliteDamage : 1) *
        Math.pow(strength, 0.52) *
        (troop?.damage ?? 1),
    ),
    credit: troop ? assault.reward / troop.count : 1,
  };
}

/**
 * Register a foe and its public view, scaling health from the party size at wave start. Supply a
 * valid lane, explicit spawn point or training target. Boss IDs select the introduction.
 */
export function spawn(
  a: Arena,
  kind: number,
  lane = 0,
  boss = -1,
  elite = false,
  where?: Point,
  bonusSpawn = false,
  secret = false,
  troop?: ReturnType<typeof rank>,
) {
  const isBoss = boss >= 0,
    dummy = kind === EnemyId.TrainingDummy;
  const base = enemyById[kind] ?? enemyById[EnemyId.Grunt];
  const { hp, attack, credit } = durability(a, base, isBoss, dummy, secret, elite, troop);
  const path = a.scene.lanes[lane];
  const start = where ?? path?.[0] ?? a.scene.targets[0];
  const flying = kind === EnemyId.Wyvern || kind === EnemyId.MirrorWisp || boss === BossId.TempestRoc;
  const y = kind === EnemyId.MirrorWisp ? 1.2 : flying ? 3.2 : 0;
  const hidden =
    kind === EnemyId.Burrower ||
    kind === EnemyId.Mimic ||
    (a.world.map === RegionId.HollowObservatory && kind === EnemyId.Assassin);
  const part = isBoss
    ? Math.ceil(hp * 0.145)
    : kind === EnemyId.Shieldbearer || kind === EnemyId.Golem
      ? Math.round(hp * 0.3)
      : 0;
  const view: Enemy = {
    id: a.uid(),
    kind: isBoss ? -1 : kind,
    boss,
    lane,
    elite,
    ...at(start, y),
    yaw: path ? toward(start, path[1]) : Math.PI,
    hp,
    maxHp: hp,
    phase: 0,
    part,
    maxPart: part,
    shield: kind === EnemyId.Shieldbearer || boss === BossId.CinderMarshal || boss === BossId.MoltenColossus,
    flying,
    hidden,
    frozen: false,
    element: elite && a.config.difficulty >= 2 ? 1 + Math.floor(a.streams.spawning() * 4) : 0,
    tell: 0,
    hit: 0,
  };
  const foe: EnemyState = {
    serial: a.enemySerial(),
    ...enemyTimers(),
    view,
    speed: (isBoss ? 1.37 : base.speed) * (elite ? 1.15 : 1) * (a.has(ModifierId.Haste) ? 1.25 : 1),
    reach: isBoss ? 3.8 : base.reach,
    attack,
    credit,
    waypoint: 1,
    target: at(start),
    aimId: '',
    purpose: '',
    started: a.tick,
    air: y,
    chill: 0,
    element: 0,
    until: 0,
    ability: a.tick + (isBoss ? 144 : 65 + Math.floor(a.streams.spawning() * 65)),
    casts: 0,
    phaseStart: a.tick,
    aid: 0,
    secret,
    bonusSpawn,
    disengage: 0,
  };
  // Summons and revived units appear part-way along a route. Rejoin it
  // downstream instead of turning back towards the distant outer portal.
  if (where && path && !flying) recoverLane(a.scene, foe);
  a.addFoe(foe);
  if (isBoss) {
    a.world.bossIntro = 3 * HZ;
    a.announce(maps[boss].boss + ' · ' + maps[boss].counter, 210, boss);
    a.fx('portal', start, 3.2, 90, { hostile: true });
  } else if (!dummy) a.fx('portal', start, 1, 14, { hostile: true });
  return foe;
}
/**
 * Replace practice targets and clear flying projectiles and delayed actions. Return null on success
 * or a rejection outside Headquarters. Kind 20 selects the target dummy.
 */
export function training(a: Arena, kind: number) {
  if (!a.training) return 'Practice targets only exist in the fortress.';
  a.clearTrainingTargets();
  for (const p of a.scene.targets) spawn(a, kind, 0, -1, false, p, true);
  a.announce('Training · ' + (enemyById[kind]?.name ?? 'Target dummy'));
  return null;
}
