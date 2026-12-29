import { EnemyId, BossId, RegionId, ModeId, ModifierId } from '../content/ids';
import { enemies, maps } from '../content';
import type { Point } from '../content/layout';
import { type Arena, type EnemyState, at, toward } from './arena';
import { recoverLane } from './navigation';
import { HZ } from './move';
import type { Enemy } from './types';

function pressure(a: Arena) {
  const d = a.config.difficulty;
  const endless = a.mode === ModeId.Survival || a.mode === ModeId.EndlessRift;
  const map = a.world.map;
  const level = [1, 1.36, 1.89, 2.52, 3.38, 4.35][d] ?? 5 + Math.pow(Math.max(0, d - 5), 0.82) * 0.45;
  return (
    level *
    (1 + map * 0.043) *
    (1 + Math.min(a.world.wave - 1, 15) * 0.042) *
    (1 + 0.18 * a.danger) *
    (endless ? 1 + Math.max(0, a.world.wave - 5) * 0.11 : 1)
  );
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
) {
  const isBoss = boss >= 0,
    dummy = kind === EnemyId.TrainingDummy;
  const base = enemies[kind] ?? enemies[0];
  const party = a.playersAtStart;
  const hpMultiplier = pressure(a) * (1 + (party - 1) * (isBoss ? 0.72 : 0.22));
  const bossHp = a.mode === ModeId.Raid ? 11500 : a.mode === ModeId.BossHunt ? 9300 : secret ? 2350 : 4050;
  const hp = dummy ? 999999 : Math.round((isBoss ? bossHp : base.hp * (elite ? 1.85 : 1)) * hpMultiplier);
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
    element: elite && a.config.difficulty >= 2 ? 1 + Math.floor(a.roll() * 4) : 0,
    tell: 0,
    hit: 0,
  };
  const foe: EnemyState = {
    view,
    speed: (isBoss ? 1.37 : base.speed) * (elite ? 1.15 : 1) * (a.has(ModifierId.Haste) ? 1.25 : 1),
    reach: isBoss ? 3.8 : base.reach,
    attack: Math.round((isBoss ? 53 : base.damage) * (elite ? 1.4 : 1) * Math.pow(pressure(a), 0.52)),
    cd: 0,
    waypoint: 1,
    target: at(start),
    aimId: '',
    purpose: '',
    started: a.tick,
    air: y,
    stunned: 0,
    rooted: 0,
    slow: 0,
    chill: 0,
    wet: 0,
    burn: 0,
    poison: 0,
    marked: 0,
    corrosion: 0,
    viral: 0,
    exposed: 0,
    reveal: 0,
    magnetic: 0,
    pulls: 0,
    taunt: 0,
    element: 0,
    until: 0,
    ability: a.tick + (isBoss ? 144 : 65 + Math.floor(a.roll() * 65)),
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
    a.announce(maps[boss].boss + ' · ' + maps[boss].counter, 210);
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
  a.foes.length = 0;
  a.world.enemies = [];
  a.shells.length = 0;
  a.world.projectiles = [];
  a.delayed = [];
  for (const p of a.scene.targets) spawn(a, kind, 0, -1, false, p, true);
  a.announce('Training · ' + (enemies[kind]?.name ?? 'Target dummy'));
  return null;
}
