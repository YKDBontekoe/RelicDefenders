import { SlotId } from '../../../packages/progression/catalog';
import type { Point } from '../../../packages/content/layout';
import type { Drop, Hero, PromptKind, Stat } from '../../../packages/sim/types';
import { dist2 } from '../../../packages/sim/move';
import { fits, itemStats, previewLoot, type Profile, type Gear } from '../../../packages/progression';

/** Match the authoritative interaction order. At a distance, preview the drop in the reticle. */
export function focusDrop(player: Point & { yaw: number }, drops: Drop[], kind: PromptKind | undefined) {
  if (kind) return kind === 'loot' ? drops.find((d) => dist2(player, d) <= 3.5 ** 2) : undefined;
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
    if (cost < score) {
      best = drop;
      score = cost;
    }
  }
  return best;
}

export function gearChanges(profile: Profile, gear: Gear, worn?: Gear) {
  const next = itemStats(profile, gear),
    prior = worn ? itemStats(profile, worn) : {};
  const stats = new Set([...Object.keys(next), ...Object.keys(prior)] as Stat[]);
  return [...stats]
    .map((stat) => ({
      stat,
      value: Math.round(((next[stat] ?? 0) - (prior[stat] ?? 0)) * 100) / 100,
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
  const gear = previewLoot(profile, drop.loot, difficulty);
  const owned = profile.heroes.find((h) => h.id === hero.id);
  if (!owned) return;
  const slots = owned.gear.flatMap((id, slot) =>
    fits(gear, slot) ? [{ slot, worn: id ? profile.items.find((it) => it.id === id) : undefined }] : [],
  );
  const target =
    gear.slot === SlotId.MainHand
      ? slots.find((s) => s.slot === hero.weapon)
      : slots.sort((a, b) => (a.worn?.level ?? 0) - (b.worn?.level ?? 0))[0];
  if (!target) return;
  return { gear, ...target, changes: gearChanges(profile, gear, target.worn) };
}
