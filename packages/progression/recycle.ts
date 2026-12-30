import { ModeId } from '../content';
import { canonical, fits, slotNames, tiers } from './catalog';
import { economy, improves, salvageAmounts } from './economy';
import { discard, findById, gainSalvage, requireRule, rollQuality } from './loot';
import type { Action, Gear, LootRules, Profile } from './types';

/** Expand an older threshold without changing a save during a read or a replay. */
export function lootRules(p: Profile): LootRules {
  return (
    p.lootRules ?? {
      tiers: tiers.flatMap((_, i) => (i <= p.salvage && i < economy.storage.protectFrom ? [i] : [])),
    }
  );
}

/** Confirm one newly enabled high rarity per successful change. Never apply rules to existing gear. */
export function saveLootRules(p: Profile, action: Extract<Action, { type: 'lootRules' }>) {
  const next = action.rules;
  const before = lootRules(p).tiers;
  requireRule(
    (next.minLevel ?? 1) <= (next.maxLevel ?? Infinity) && (next.minQuality ?? 0) <= (next.maxQuality ?? 100),
    'Choose a valid range.',
  );
  requireRule(
    new Set(next.tiers).size === next.tiers.length && next.tiers.every((i) => tiers[i]),
    'Choose different rarities.',
  );
  requireRule(
    !next.slots ||
      (new Set(next.slots).size === next.slots.length &&
        next.slots.every((i) => slotNames[i] && i === canonical(i))),
    'Choose different equipment categories.',
  );
  const added = next.tiers.filter((i) => i >= economy.storage.protectFrom && !before.includes(i));
  requireRule(
    added.length === 0 || (added.length === 1 && added[0] === action.confirmTier),
    'Confirm each high rarity separately.',
  );
  p.lootRules = { ...next, tiers: [...next.tiers], ...(next.slots ? { slots: [...next.slots] } : {}) };
  p.salvage = -1;
}

/** Check all matching positions across the active deck, including duplicates like rings and relics. */
export function possibleUpgrade(p: Profile, item: Gear) {
  return p.heroes.some(
    (h) =>
      p.deck.includes(h.id) &&
      h.gear.some((id, slot) => {
        if (!fits(item, slot)) return false;
        const worn = id && p.items.find((i) => i.id === id);
        return !worn || improves(item.tier, item.level, worn.tier, worn.level);
      }),
  );
}

function saved(p: Profile, i: Gear) {
  return p.heroes.some((h) => h.loadouts.some((l) => l.gear.includes(i.id)));
}

/** Shared keep checks. A lock, saved build or signature always takes priority. */
export function protectedGear(p: Profile, i: Gear) {
  if (i.location === 'equipped') return 'Equipped';
  if (i.location === 'escrow') return 'Listed or offered in trade';
  if (i.favorite) return 'Locked';
  if (i.starter) return 'Starter gear';
  if (i.unique >= 0) return 'Signature equipment';
  if (i.sockets.some(Boolean)) return 'Remove socketed runes first';
  if (saved(p, i)) return 'Saved in a loadout';
  return '';
}

function matches(rule: LootRules, i: Gear) {
  if (!rule.tiers.includes(i.tier) || (rule.slots && !rule.slots.includes(i.slot))) return false;
  if (i.level < (rule.minLevel ?? 1) || i.level > (rule.maxLevel ?? Infinity)) return false;
  const score = rollQuality(i);
  return score >= (rule.minQuality ?? 0) && score <= (rule.maxQuality ?? 100);
}

/** Preview the current rule. Settlement rechecks the locked profile and protected ID. */
export function wouldSalvage(p: Profile, i: Gear, protectedId?: string) {
  return (
    (i.sourceDrop ?? i.id) !== protectedId &&
    matches(lootRules(p), i) &&
    !protectedGear(p, i) &&
    !possibleUpgrade(p, i)
  );
}

/** Settle one incoming item using the rules on the locked profile. The outer
 * transaction owns deduplication and persists this receipt with its balances. */
export function autoSalvage(p: Profile, i: Gear, run: string, protectedId?: string) {
  const rule = lootRules(p);
  if (!i.sourceDrop || !wouldSalvage(p, i, protectedId)) return false;
  const reason = [tiers[i.tier].name];
  if (rule.slots) reason.push(slotNames[i.slot]);
  if (rule.minLevel !== undefined || rule.maxLevel !== undefined) reason.push('level ' + i.level);
  if (rule.minQuality !== undefined || rule.maxQuality !== undefined) reason.push(rollQuality(i) + '% roll');
  gainSalvage(p, i);
  if (p.recycled?.run !== run) p.recycled = { run, items: [] };
  const items = p.recycled.items;
  // Bound very long endless sessions by grouping further returns by region and tier.
  const compact = items.length >= economy.storage.history;
  const row = {
    name: compact ? 'Additional gear' : i.name,
    tier: i.tier,
    level: compact ? 0 : i.level,
    region: i.region,
    reason: compact ? reason[0] : reason.join(' · '),
    count: 1,
  };
  const other = items.find(
    (r) =>
      r.name === row.name &&
      r.level === row.level &&
      r.tier === row.tier &&
      r.region === row.region &&
      r.reason === row.reason,
  );
  if (other) other.count++;
  else items.push(row);
  return true;
}

/** Limit the next start, without interrupting an active mission, reconnect or reward delivery. */
export function overflowLock(p: Profile, mode: number = ModeId.Campaign) {
  if (mode === ModeId.Headquarters) return '';
  const count = p.items.filter((i) => i.location === 'overflow').length;
  return count >= economy.storage.overflow
    ? 'Clear ' +
        (count - economy.storage.overflow + 1) +
        ' items from overflow before starting another mission.'
    : '';
}

/** Sum the exact returns of the selection for review. */
export function salvageTotal(items: Pick<Gear, 'tier' | 'region' | 'starter'>[]) {
  let crystals = 0,
    essence = 0;
  const materials: Record<number, number> = {};
  for (const item of items) {
    if (item.starter) continue;
    const amount = salvageAmounts(item.tier);
    crystals += amount.crystals;
    essence += amount.essence;
    if (amount.quantity) materials[item.region] = (materials[item.region] ?? 0) + amount.quantity;
  }
  return { crystals, essence, materials };
}

/** Verify an entire batch before charging, removing or crediting any item. */
export function selection(p: Profile, action: Extract<Action, { type: 'sell' | 'salvage' }>) {
  requireRule(action.revision === p.revision, 'Inventory changed. Review the selection again.');
  const ids = action.items;
  requireRule(
    ids.length && ids.length <= economy.storage.batch && new Set(ids).size === ids.length,
    'Choose up to ' + economy.storage.batch + ' different items.',
  );
  const items = ids.map((id) => findById(p.items, id, 'equipment'));
  for (const i of items) {
    const reason = protectedGear(p, i);
    requireRule(!reason, reason);
    if (i.tier >= economy.storage.protectFrom)
      requireRule(
        action.type === 'sell' && ids.length === 1 && action.confirmTier === i.tier,
        'Confirm this high rarity item separately.',
      );
  }
  return items;
}

/** Portable batch recycling, using the same returns as a single forge salvage. */
export function salvageBatch(p: Profile, a: Extract<Action, { type: 'salvage' }>) {
  for (const item of selection(p, a)) {
    gainSalvage(p, item);
    discard(p, item);
  }
}
