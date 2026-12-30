import {
  type Profile,
  type Gear,
  fits,
  economy,
  capacity,
  bagSpace,
  overflowLock,
  canonicalSlots,
  dropFromRun,
  slotNames,
  tiers,
  statNames,
  effects,
  rollQuality,
} from '../../../../packages/progression';
import { weapons, elements } from '../../../../packages/content';
export function gearHero(p: Profile, g: Gear) {
  return p.heroes.find((hero) => hero.gear.includes(g.id));
}

export type RecentScope = 'latest' | 'mission';

// Each delivery appends to the inventory. Moving or equipping gear leaves its order intact.
export function recentGear(p: Profile, scope: RecentScope) {
  if (scope === 'mission') return p.items.filter((item) => dropFromRun(p.records[0]?.runId, item.sourceDrop));
  return p.items.filter((item) => !item.starter).slice(-20);
}

type GearFilters = {
  query: string;
  type: number;
  tier: number;
  sort: number;
  location: number;
  forge: boolean;
  recent?: RecentScope;
};
export function visibleGear(p: Profile, { query, type, tier, sort, location, forge, recent }: GearFilters) {
  const term = query.trim().toLowerCase();
  const values = (recent ? recentGear(p, recent) : p.items)
    .filter((i) => {
      if (forge && i.location === 'escrow') return false;
      if (
        (location === 1 && i.location !== 'bag') ||
        (location === 2 && i.location !== 'equipped') ||
        (location === 3 && i.location !== 'vault') ||
        (location === 4 && !['season', 'overflow'].includes(i.location)) ||
        (location === 5 && !i.favorite)
      )
        return false;
      if ((type !== -1 && !fits(i, type)) || (tier !== -1 && tier !== i.tier)) return false;
      if (!term) return true;
      return [
        i.name,
        i.weapon >= 0 ? weapons[i.weapon].name : '',
        slotNames[i.slot],
        elements[i.element].name,
        tiers[i.tier].name,
        i.location,
        gearHero(p, i)?.name ?? '',
        ...i.affixes.map((a) => statNames[a.stat]),
        ...i.effects.map((e) => effects[e].name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(term);
    })
    .reverse();
  if (sort)
    values.sort((a, b) =>
      sort === 1
        ? b.tier - a.tier
        : sort === 2
          ? b.level - a.level
          : sort === 3
            ? rollQuality(b) - rollQuality(a)
            : a.name.localeCompare(b.name),
    );
  return values;
}

export function inventoryKey(p: Profile, scope?: RecentScope | 'source') {
  return 'rd.inventory.1.' + p.id + '.' + p.realm + (scope ? '.' + scope : '');
}

export function inventoryFilters(saved: unknown) {
  const data = (saved && typeof saved === 'object' ? saved : {}) as Partial<GearFilters>;
  const index = (n: unknown, length: number, fallback: number) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < length ? n : fallback;
  return {
    query: typeof data.query === 'string' ? data.query.slice(0, 128) : '',
    type: data.type !== undefined && canonicalSlots.includes(data.type) ? data.type : -1,
    tier: index(data.tier, tiers.length, -1),
    location: index(data.location, 6, 0),
    sort: index(data.sort, 5, 0),
  };
}

/** The season inbox shares a filter with overflow, but never blocks admission. */
export function storageWarning(p: Profile) {
  const lock = overflowLock(p);
  if (lock) return lock;
  const count = p.items.filter((i) => i.location === 'overflow').length;
  const limit = economy.storage.overflow;
  if (count >= limit * 0.9)
    return (
      'Overflow ' + count + '/' + limit + ' · ' + (limit - count) + ' more will block your next mission.'
    );
  const free = bagSpace(p);
  if (free <= 0) return 'Bag full · New gear goes to overflow (' + count + '/' + limit + ').';
  if (free <= capacity(p) * 0.1)
    return 'Bag nearly full · ' + free + (free === 1 ? ' space' : ' spaces') + ' before overflow.';
  return '';
}
