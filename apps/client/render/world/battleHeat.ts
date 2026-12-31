import type { Snapshot } from '../../../../packages/sim/types';

/** How hard the fight is, from 0 for a skirmish to 3 for a crowd at a core that is falling. The music
 * and the sky read the same scale. */
export function battleHeat(s: Pick<Snapshot, 'enemies' | 'objectives'>) {
  const crowd = s.enemies.length > 35 ? 2 : s.enemies.length > 13 ? 1 : 0;
  const danger = s.objectives.some((o) => o.hit > 0 || o.hp < o.maxHp * 0.35);
  return crowd + (danger ? 1 : 0);
}
