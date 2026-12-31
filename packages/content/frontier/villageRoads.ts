import type { Estate } from './estate';
import { field, type Site } from './land';
import { tales } from './tales';
import { onLand, signpost } from './trails';

const verges = [
  [13, -4.5],
  [7.5, -5],
  [8.5, -4.5],
  [8.5, -4.5],
  [15.5, -4],
  [7.5, -5],
] as const;

/** Keep the selection radius separate from the merchant and the stable flag. */
export const signReach = 2.8;

/** Each village has a clear verge on its east street, away from the riding gates. */
export function marketSign(seed: number, village: Site) {
  const [x, z] = verges[village.biome];
  return onLand(seed, village, x, z);
}

/** Find the nearest market of each other kind within three districts. First offer
 * places where a traveler has yet to discover a station, race or help the warden. */
export function villageRoads(seed: number, from: Site, e: Estate) {
  const best = new Map<number, { village: Site; distance: number }>();
  const { districts, bounds } = field;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      if (!i && !j) continue;
      const x = from.x + i * districts,
        z = from.z + j * districts;
      if (Math.max(Math.abs(x), Math.abs(z)) > bounds - 32) continue;
      const distance = Math.hypot(i * districts, j * districts);
      const { village } = signpost(seed, { x, z });
      if (village.biome === from.biome || (best.get(village.biome)?.distance ?? Infinity) <= distance)
        continue;
      best.set(village.biome, { village, distance });
    }
  const known = new Set(e.waypoints.filter((q) => q.kind === 'settlement').map((q) => q.biome));
  function rank(i: number) {
    if (!known.has(i) && !e.rides?.[i] && !e.rewards.includes(tales[i].relic)) return 0;
    if (!e.rides?.[i]) return 1;
    if (!e.rewards.includes(tales[i].relic)) return 2;
    return known.has(i) ? 4 : 3;
  }
  return [...best.values()].sort(
    (a, b) =>
      rank(a.village.biome) - rank(b.village.biome) ||
      a.distance - b.distance ||
      a.village.biome - b.village.biome,
  );
}
