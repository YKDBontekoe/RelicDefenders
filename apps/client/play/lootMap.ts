import { signal } from '@preact/signals';
import type { Drop, PrivateState } from '../../../packages/sim/types';
import type { Point } from '../../../packages/content/layout';
import { previewLoot, type Profile, type Gear } from '../../../packages/progression';
import { dist2 } from '../../../packages/sim/move';

// A marker only has meaning when its owner can still see this exact drop.
// Tracking is local. Only a deliberate interaction sends the selected ID.
export const trackedLoot = signal<string | undefined>();
export function toggleTrack(id: string) {
  chosenLoot.value = undefined;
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
// The selected roll is private. Server prompts provide the reachable subset
// and order it by facing. A manual selection persists as long as it is in range.
export const chosenLoot = signal<string | undefined>();
export function selectedLoot(
  info: Pick<PrivateState, 'pickupIds'> | undefined,
  choice = chosenLoot.peek(),
  tracked = trackedLoot.peek(),
) {
  const ids = info?.pickupIds;
  if (!ids?.length) return;
  if (choice && ids.includes(choice)) return choice;
  return tracked && ids.includes(tracked) ? tracked : ids[0];
}
export function cycleLoot(info: Pick<PrivateState, 'pickupIds'> | undefined, direction = 1) {
  const ids = info?.pickupIds;
  if (!ids || ids.length < 2) return;
  const index = ids.indexOf(selectedLoot(info)!);
  chosenLoot.value = ids[(index + Math.sign(direction) + ids.length) % ids.length];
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

// Region changes move every unclaimed piece to the same arrival point.
// Keep the full list for cycling and the tactical map, but render just one
// silhouette per two-metre area. Half-metre height bands keep bridges
// and the roads beneath them separate. The highest rarity leads each group.
function piles(p: Profile, drops: Drop[], difficulty: number) {
  type Pile = ReturnType<typeof mapItems>;
  const cells = new Map<string, Pile>();
  for (const entry of mapItems(p, drops, difficulty)) {
    const { x, y, z } = entry.drop;
    const key = [Math.round(x / 2), Math.round(y * 2), Math.round(z / 2)].join('/');
    const pile = cells.get(key);
    if (pile) pile.push(entry);
    else cells.set(key, [entry]);
  }
  return [...cells.values()];
}

type Piles = ReturnType<typeof piles>;
function rateItems(groups: Piles, selected?: string, tracked?: string) {
  return groups.map((group) => {
    const { drop, gear } =
      (selected && group.find((d) => d.drop.loot.id === selected)) ||
      (tracked && group.find((d) => d.drop.loot.id === tracked)) ||
      group[0];
    return {
      ...drop,
      count: group.length,
      rarity: gear.tier,
      weapon: gear.weapon,
      slot: gear.slot,
      skin: gear.skin,
      element: gear.element,
      targeted: drop.loot.id === selected,
    };
  });
}
type Rated = ReturnType<typeof rateItems>;
interface DisplayCache {
  owner: Profile;
  difficulty: number;
  groups: Piles;
  selected?: string;
  tracked?: string;
  items: Rated;
}
const rated = new WeakMap<Drop[], DisplayCache>();

/** Decoded private snapshots share immutable arrays until the player collects
 * a drop, equipment lands, or the ground moves. Cycling changes only the visible
 * representative of a pile, without decoding gear rolls again. */
export function visibleGear(owner: Profile, drops: Drop[], difficulty: number, selected?: string) {
  const prior = rated.get(drops);
  const tracked = trackedLoot.peek();
  const same = prior?.owner === owner && prior.difficulty === difficulty;
  if (same && prior.selected === selected && prior.tracked === tracked) return prior.items;
  const groups = same ? prior.groups : piles(owner, drops, difficulty);
  const items = rateItems(groups, selected, tracked);
  rated.set(drops, { owner, difficulty, groups, selected, tracked, items });
  return items;
}
