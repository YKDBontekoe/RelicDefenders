import { signal } from '@preact/signals';
import type { Drop } from '../../../packages/sim/types';
import type { Point } from '../../../packages/content/layout';
import { previewLoot, type Profile, type Gear } from '../../../packages/progression';
import { dist2 } from '../../../packages/sim/move';

// A marker only has meaning when its owner can still see this exact drop.
// Nothing from this local selection is sent to the party or the server.
export const trackedLoot = signal<string | undefined>();
export function toggleTrack(id: string) {
  trackedLoot.value = trackedLoot.peek() === id ? undefined : id;
}
export function markerFor(drops: readonly Drop[], id = trackedLoot.peek()) {
  return id ? drops.find((d) => d.loot.id === id) : undefined;
}
export function dropDistance(p: Point, item: Point) {
  const d = Math.ceil(Math.sqrt(dist2(p, item)));
  const h = item.y - p.y;
  return d + ' m' + (h > 1.5 ? ' · Above' : h < -1.5 ? ' · Below' : '');
}
const previews = new WeakMap<Profile, Map<string, Gear>>();
export function mappedItem(p: Profile, drop: Drop, difficulty: number) {
  const key = drop.loot.id + '/' + difficulty;
  let entries = previews.get(p);
  if (!entries) {
    entries = new Map();
    previews.set(p, entries);
  }
  let gear = entries.get(key);
  if (!gear) {
    if (entries.size >= 512) entries.clear();
    gear = previewLoot(p, drop.loot, difficulty);
    entries.set(key, gear);
  }
  return gear;
}
export function mapItems(p: Profile, drops: readonly Drop[], difficulty: number) {
  // Keep the focus order stable while the player moves, including on gamepad.
  return drops
    .map((drop) => ({ drop, gear: mappedItem(p, drop, difficulty) }))
    .sort((a, b) => b.gear.tier - a.gear.tier);
}
