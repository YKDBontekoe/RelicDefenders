import { weapons } from '../../../packages/content/weapons';
import { canonical, canonicalSlots } from '../../../packages/progression/catalog';
import type { GearFinish } from '../../../packages/progression/types';

export const equipmentGrid = 5;

/** One cell per weapon, then the non-weapon families in canonical slot order. */
export function equipmentIcon(slot: number, weapon = -1) {
  if (weapon >= 0) return weapons[weapon].icon;
  const family = canonicalSlots.indexOf(canonical(slot));
  return family > 0 ? weapons.length - 1 + family : 0;
}

export function equipmentSheet(finish: GearFinish = 0) {
  return 'equipment' + (finish ? '-' + finish : '') + '.webp';
}
