import { BossId, EnemyId } from '../../../../packages/content/ids';
import type { Enemy, Tower } from '../../../../packages/sim/types';
import { defenses } from '../../../../packages/content';
import { PI } from '../core/sculpt';
/** The gallery drives the same pose controllers as the arena. */
export function exhibitEnemy(id: number, boss: boolean, yaw = PI): Enemy {
  return {
    id: 0,
    x: 0,
    y: 0,
    z: 0,
    lane: 0,
    boss: boss ? id : -1,
    kind: boss ? -1 : id,
    hp: 100,
    maxHp: 100,
    elite: false,
    part: 100,
    maxPart: 100,
    yaw,
    shield: boss ? id === BossId.CinderMarshal : id === EnemyId.Shieldbearer,
    hidden: false,
    frozen: false,
    flying: boss ? id === BossId.TempestRoc : id === EnemyId.Wyvern || id === EnemyId.MirrorWisp,
    phase: 0,
    element: 0,
    tell: 0,
    hit: 0,
  };
}
export function exhibitTower(
  id: number,
  yaw = PI,
  tier = 1,
  variant = 0,
  element: number = defenses[id]?.element ?? 0,
): Tower {
  return {
    id: 0,
    x: 0,
    y: 0,
    z: 0,
    kind: id,
    owner: '',
    hero: '',
    aim: yaw,
    yaw,
    surface: 'ground',
    hp: 100,
    maxHp: 100,
    tier,
    branch: tier >= 3 ? variant % 2 : -1,
    evolution: tier >= 5 ? Math.floor(variant / 2) % 4 : -1,
    priority: 0,
    range: defenses[id]?.range ?? 1,
    damage: 0,
    kills: 0,
    element,
    spent: 0,
    temporary: false,
    disabled: 0,
  };
}
