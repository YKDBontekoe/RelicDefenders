import type { Stat, Stats } from '../sim/types';
import { addStats } from './catalog';
import type { Gear } from './types';

interface Curse {
  name: string;
  stats: Stats;
}

/** Stable modifier IDs. Use the same signed percentages as combat. Recovery
 * affects the rate of cooldowns, while extra shots are whole projectiles. */
export const curses: readonly Curse[] = [
  { name: 'Blood Pact', stats: { damage: 60, health: -30 } },
  { name: 'Glass Cannon', stats: { critDamage: 100, armor: -40 } },
  { name: 'Overcharged', stats: { speed: 50, cooldown: -30 } },
  { name: 'Dark Architect', stats: { towerDamage: 50, damage: -35 } },
  { name: 'Forbidden Knowledge', stats: { abilityDamage: 50, resource: -25 } },
  { name: 'Unstable Core', stats: { towerSpeed: 80, towerHealth: -40 } },
  { name: 'Soul Hunger', stats: { lifesteal: 10, healing: -50 } },
  { name: 'Heavy Burden', stats: { armor: 60, move: -25 } },
  { name: 'Reckless Power', stats: { damage: 40, armor: -20 } },
  { name: 'Lone Wolf', stats: { damage: 75, towerDamage: -50 } },
  { name: 'Fragile Empire', stats: { towerRange: 100, towerHealth: -50 } },
  { name: 'Arcane Addiction', stats: { cooldown: 40, resource: -40 } },
  { name: 'Berserker’s Curse', stats: { damage: 65, range: -40 } },
  { name: 'Endless Barrage', stats: { multishot: 2, damage: -35 } },
  { name: 'Architect’s Sacrifice', stats: { towerCost: 32, health: -30 } },
];

/** No duplicate or opposing stats within a seal. Different gear can still
 * be deliberately combined to offset a penalty. */
export function compatibleCurse(selected: readonly number[], candidate: number) {
  const modifier = curses[candidate];
  return (
    !!modifier &&
    !selected.includes(candidate) &&
    selected.every((id) => Object.keys(curses[id].stats).every((key) => !(key in modifier.stats)))
  );
}

const limits: Partial<Record<Stat, [number, number]>> = {
  health: [-60, 100],
  armor: [-60, 60],
  move: [-40, 60],
  lifesteal: [0, 15],
  towerCost: [0, 40],
  multishot: [0, 3],
  range: [-50, 100],
};

/** Bound a hero's total cursed contribution before ordinary bonuses or
 * mission scaling. A second copy of the same curse does not stack. */
export function curseStats(gear: readonly Gear[]) {
  const seen = new Set<number>();
  const total: Stats = {};
  for (const item of gear) {
    for (const id of item.merchant?.curses ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      addStats(total, curses[id].stats);
    }
  }
  for (const key of Object.keys(total) as Stat[]) {
    const [min, max] = limits[key] ?? [-65, 100];
    total[key] = Math.max(min, Math.min(max, total[key]!));
  }
  return total;
}
