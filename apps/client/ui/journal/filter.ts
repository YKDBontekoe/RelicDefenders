import {
  codex,
  type Profile,
  type Discovery,
  milestones,
  regions,
  effects,
  uniques,
} from '../../../../packages/progression';
import { maps, indoorMaps, powers } from '../../../../packages/content';
const powerText = (boss: number) => {
  const { name, description } = powers[boss];
  return ` ${name} ${description}`;
};
export const isKnown = (p: Profile, d: Discovery) => (p.collection ?? p.discovered).includes(d.id);
export const secret = (p: Profile, d: Discovery) =>
  d.category === 'Achievements' && milestones[d.kind].category === 'hidden' && !isKnown(p, d);

export function matchingEntries(p: Profile, term: string, category: Discovery['category'] | '', tab: number) {
  const q = term.trim().toLowerCase();
  return codex.filter(
    (d) =>
      (!category || d.category === category) &&
      (!tab ||
        (tab === 1 && !isKnown(p, d)) ||
        (tab === 2 && p.tracked.includes(d.id)) ||
        (tab === 3 && isKnown(p, d))) &&
      (secret(p, d)
        ? 'Hidden achievement'
        : [
            d.name,
            d.category,
            d.source,
            maps[d.map]?.name ?? '',
            d.category === 'Maps' || d.category === 'Bosses' ? (indoorMaps[d.map]?.name ?? '') : '',
            regions[d.map] ?? '',
            d.category === 'Uniques'
              ? effects[uniques[d.kind].signature].description + powerText(d.kind)
              : '',
          ].join(' ')
      )
        .toLowerCase()
        .includes(q),
  );
}
