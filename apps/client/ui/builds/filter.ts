import {
  type Profile,
  type Gear,
  fits,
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

type GearFilters = {
  query: string;
  type: number;
  tier: number;
  sort: number;
  location: number;
  forge: boolean;
};
export function visibleGear(p: Profile, { query, type, tier, sort, location, forge }: GearFilters) {
  const values = p.items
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
        .includes(query.trim().toLowerCase());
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
