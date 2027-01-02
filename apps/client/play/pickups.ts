import { mappedItem } from './lootMap';
import { SlotId } from '../../../packages/progression/catalog';
import type { Point } from '../../../packages/content/layout';
import type { Drop, Hero, PromptKind, Stat } from '../../../packages/sim/types';
import { dist2 } from '../../../packages/sim/move';
import { fits, itemStats, buildHero, type Profile, type Gear } from '../../../packages/progression';

/** Match the authoritative interaction order. At a distance, preview the drop in the reticle. */
export function focusDrop(
  player: Point & { yaw: number },
  drops: Drop[],
  kind: PromptKind | undefined,
  selected?: string,
  visible?: (from: Point, to: Point) => boolean,
) {
  if (kind)
    return kind === 'loot'
      ? drops.find((d) => (selected ? d.loot.id === selected : dist2(player, d) <= 3.5 ** 2))
      : undefined;
  let best: Drop | undefined;
  let score = Infinity;
  for (const drop of drops) {
    const d = dist2(drop, player);
    if (d > 7.5 ** 2 || Math.abs(drop.y - player.y) > 2.5) continue;
    const dx = drop.x - player.x,
      dz = drop.z - player.z;
    const projection = Math.sin(player.yaw) * dx + Math.cos(player.yaw) * dz;
    if (projection < Math.sqrt(d) * 0.82) continue;
    const cost = d + 6 * (d - projection ** 2);
    if (
      cost < score &&
      (!visible ||
        visible({ x: player.x, y: player.y + 1.3, z: player.z }, { x: drop.x, y: drop.y + 0.53, z: drop.z }))
    ) {
      best = drop;
      score = cost;
    }
  }
  return best;
}

export function gearChanges(profile: Profile, gear: Gear, worn?: Gear) {
  const next = itemStats(profile, gear),
    prior = worn ? itemStats(profile, worn) : {};
  return differences(next, prior);
}
function differences(next: Partial<Record<Stat, number>>, prior: Partial<Record<Stat, number>>) {
  const stats = new Set([...Object.keys(next), ...Object.keys(prior)] as Stat[]);
  return [...stats]
    .map((stat) => ({
      stat,
      value: Math.round(((next[stat] ?? 0) - (prior[stat] ?? 0)) * 100) / 100,
      before: prior[stat] ?? 0,
      after: next[stat] ?? 0,
      defense: stat.startsWith('tower') || stat === 'repair' || stat === 'mana',
    }))
    .filter((d) => d.value !== 0)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

/** Compare with the active weapon, or an empty compatible slot before the lowest-level item. */
export function pickupPreview(
  profile: Profile,
  hero: Pick<Hero, 'id' | 'weapon'>,
  drop: Drop,
  difficulty: number,
) {
  return compareGear(profile, hero, mappedItem(profile, drop, difficulty));
}
/** The position an item would take: an empty one first, then the one with the lowest-level item. */
export function compareTarget(profile: Profile, owned: Profile['heroes'][number], gear: Gear) {
  return wornAt(profile, owned, gear).sort((a, b) => (a.worn?.level ?? 0) - (b.worn?.level ?? 0))[0];
}
function wornAt(profile: Profile, owned: Profile['heroes'][number], gear: Gear) {
  return owned.gear.flatMap((id, slot) =>
    fits(gear, slot) ? [{ slot, worn: id ? profile.items.find((it) => it.id === id) : undefined }] : [],
  );
}
export function compareGear(
  profile: Profile,
  hero: Pick<Hero, 'id' | 'weapon'>,
  gear: Gear,
  compareSlot = gear.slot === SlotId.MainHand ? hero.weapon : -1,
) {
  const owned = profile.heroes.find((h) => h.id === hero.id);
  if (!owned) return;
  const target =
    compareSlot >= 0
      ? wornAt(profile, owned, gear).find((s) => s.slot === compareSlot)
      : compareTarget(profile, owned, gear);
  if (!target) return;
  // Project the whole build so a replaced set piece, proficiency or socket
  // is reflected without copying unrelated account history or changing gear.
  const projected = { ...owned, gear: owned.gear.map((id) => (id === gear.id ? null : id)) };
  projected.gear[target.slot] = gear.id;
  // A build only reads what the hero wears. Leaving out the rest keeps a full bag quick to compare.
  const items = profile.items.filter((it) => it !== gear && owned.gear.includes(it.id));
  const before = buildHero(
    { ...profile, items: owned.gear.includes(gear.id) ? [...items, gear] : items },
    owned,
  );
  const after = buildHero({ ...profile, items: [...items, gear] }, projected);
  const bonuses = (build: typeof before) => {
    const stats = { ...build.stats };
    const tool =
      target.slot <= SlotId.OffHand
        ? build.weapons[target.slot]
        : build.defenses[target.slot - SlotId.RelicI];
    if (tool?.stats)
      for (const key of Object.keys(tool.stats) as Stat[])
        stats[key] = (stats[key] ?? 0) + (tool.stats[key] ?? 0);
    return stats;
  };
  return { gear, ...target, changes: differences(bonuses(after), bonuses(before)) };
}
