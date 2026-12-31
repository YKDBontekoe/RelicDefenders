import { battlefield, indoorSiege, modes } from '../../../../packages/content';
import { biomes } from '../../../../packages/content/frontier/land';
import { ModeId } from '../../../../packages/content/ids';
import type { Playtime } from '../../../../packages/progression';

type Place = { key: string; name: string; map: number; mode: number; seconds: number };
/** Join a battlefield's activities. Indoor maps and regions reuse the same numbers, so keep them apart. */
export function battlegrounds(time: Playtime): Place[] {
  const places = new Map<string, Place>();
  for (const { mode, map, seconds } of time.places) {
    if (mode === ModeId.Frontier) {
      const area = biomes[map];
      if (!area) continue;
      const key = 'frontier-' + map;
      const prior = places.get(key)?.seconds ?? 0;
      places.set(key, { key, name: area.name, map: area.region, mode, seconds: prior + seconds });
      continue;
    }
    const site = battlefield(map, mode);
    if (mode !== ModeId.Headquarters && !site) continue;
    const indoor = mode === indoorSiege;
    const home = mode === ModeId.Headquarters;
    const key = home ? 'home' : (indoor ? 'indoor-' : 'region-') + map;
    const place = places.get(key);
    if (place) place.seconds += seconds;
    // The painted throne hall stands for Headquarters, which has no region art of its own.
    else
      places.set(key, {
        key,
        name: home ? 'Headquarters' : site.name,
        map: home ? 0 : map,
        mode: home ? indoorSiege : mode,
        seconds,
      });
  }
  return [...places.values()].sort((a, b) => b.seconds - a.seconds);
}
export function activities(time: Playtime) {
  const totals = modes.map((mode, id) => ({ id, name: mode.name, seconds: 0 }));
  for (const { mode, seconds } of time.places) if (mode in totals) totals[mode].seconds += seconds;
  return totals.filter((item) => item.seconds).sort((a, b) => b.seconds - a.seconds);
}
/** Monday-first weeks as columns. Blank cells pad the first week. */
export function calendar(days: number[], today: number) {
  const first = today - days.length + 1;
  // Day 0, 1 January 1970, was a Thursday.
  const pad = (first + 3) % 7;
  const peak = Math.max(...days, 1);
  const month = (day: number) =>
    new Date(day * 86400000).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const cells = days.map((seconds, i) => ({
    day: first + i,
    seconds,
    level: seconds ? Math.max(1, Math.ceil((seconds / peak) * 4)) : 0,
    column: Math.floor((pad + i) / 7) + 1,
    row: ((pad + i) % 7) + 1,
  }));
  const months = cells
    .filter((cell) => new Date(cell.day * 86400000).getUTCDate() === 1)
    .map(({ day, column }) => ({ name: month(day), column }));
  return { cells, months };
}
