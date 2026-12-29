import type { RunChoice } from '../../../../packages/contracts';
import { ModeId } from '../../../../packages/content/ids';
import { indoorSiege, indoorMaps, maps, modes } from '../../../../packages/content';
import type { layout } from '../../../../packages/content/layout';
import { uniques, regions } from '../../../../packages/progression';

export function missionChoice(choice: RunChoice): RunChoice {
  if (choice.mode === ModeId.Headquarters) return { ...choice, mode: ModeId.Campaign, map: 0 };
  if (choice.mode === indoorSiege && !indoorMaps[choice.map]) return { ...choice, map: 0 };
  return choice;
}
export function scoutRoute(terrain: ReturnType<typeof layout> | null, gate: number) {
  const gates = terrain?.lanes.map(([p], i) => (p.y > 0 ? 'High gate ' : 'Gate ') + (i + 1));
  const lane = terrain?.lanes[gate];
  const selectedGate = lane ? gate : -1;
  const length = lane?.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p.x - lane[i - 1].x, p.y - lane[i - 1].y, p.z - lane[i - 1].z) : 0),
    0,
  );
  return { gates, selectedGate, length };
}
export function matchingSites(
  favorites: number[],
  indoor: boolean,
  dailyRun: boolean,
  search: string,
  star: boolean,
) {
  const sites = indoor ? indoorMaps : maps;
  const query = search.trim().toLowerCase();
  const matches = (i: number, inside: boolean) => {
    const site = inside ? indoorMaps[i] : maps[i];
    const fields = [site.name, site.boss, uniques[i].name, regions[i]];
    if (inside) fields.push(modes[indoorSiege].name, indoorMaps[i].briefing);
    return (!star || favorites.includes(i)) && fields.join(' ').toLowerCase().includes(query);
  };
  const ids = sites.flatMap((_, i) => (matches(i, indoor) ? [i] : []));
  const rooms =
    !indoor && !dailyRun && query ? indoorMaps.flatMap((_, i) => (matches(i, true) ? [i] : [])) : [];
  return { ids, rooms };
}
