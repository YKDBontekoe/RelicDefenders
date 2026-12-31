import type { Cell } from './land';

/** Stable bit order for the marks in a traveler's private estate. Coffers beyond Greenvale can replace a buried starting site. */
export const finds = [
  { name: 'Buried coffer', mark: 'Key', gold: 0, essence: 0, material: 0 },
  { name: 'Broken cart', mark: 'Wheel', gold: 3, essence: 0, material: 0 },
  { name: 'Herbalist’s bag', mark: 'Leaf', gold: 0, essence: 2, material: 0 },
  { name: 'Quarry paybox', mark: 'Pick', gold: 0, essence: 0, material: 1 },
  { name: 'Wayside offering', mark: 'Flame', gold: 0, essence: 2, material: 0 },
  { name: 'Ranger’s pack', mark: 'Arrow', gold: 3, essence: 0, material: 0 },
] as const;

/** Neighboring treasure squares have different keepsakes, independent of discovery order. */
export function findAt(seed: number, cell: Cell) {
  if (cell.x === -1 && cell.z === 0) return 0;
  // The generation tag belongs to terrain alone. Keep existing treasure marks.
  const index = (seed >>> 0) + cell.x * 2 + cell.z;
  if (Math.max(Math.abs(cell.x), Math.abs(cell.z)) > 3)
    return ((index % finds.length) + finds.length) % finds.length;
  const n = finds.length - 1;
  return 1 + (((index % n) + n) % n);
}

/** Count each mark once, regardless of how often the traveler returns. */
export function marks(seals = 0) {
  return finds.filter((_, k) => seals & (1 << k)).length;
}
