import type { Point } from '../layout';
import { field, siteAt, elevation, villageTrail, type Site, type Cell } from './land';
import { cores } from './rules';
import type { Estate, Territory } from './estate';
import { runes, tales } from './tales';

type Errand = NonNullable<Estate['errands']>[number];

/** One high point on the terrain, shared between interaction tests and the visible model. */
export function onLand(seed: number, site: Cell, dx: number, dz: number): Point {
  const x = site.x + dx,
    z = site.z + dz;
  return { x, z, y: elevation(seed, x, z) };
}

/** Keep the merchant and the warden far enough apart for unambiguous interaction prompts. */
export const wardenAt = (seed: number, site: Site) => onLand(seed, site, -7, -6);

/** Each pair of stones has a different rhythm. Only the next one will glow gold. */
export function rite(seed: number, site: Site) {
  const start = site.biome % 3,
    dir = site.biome >= 3 ? 2 : 1;
  return runes.map((_, i) => {
    const stone = (start + dir * i) % 3,
      r = runes[stone];
    return { ...onLand(seed, site, r.x, r.z), stone, color: r.color, name: r.name };
  });
}

/** Regional progress belongs to the player. A different village of the same kind can guide them. */
export function errand(e: Estate, q: Site) {
  return e.errands?.find((r) => r.village.biome === q.biome);
}

/** Short objective and a physical target. The target is never supplied by a client command. */
export function trailGoal(seed: number, task: Errand) {
  const village = task.village,
    t = tales[village.biome],
    road = villageTrail(seed, village);
  if (!task.shrine) return { at: road.shrine, text: 'Light the runes at ' + t.ruin };
  if (!task.hunt) return { at: road.hunt, text: t.goal + ' · ' + t.lair };
  return { at: wardenAt(seed, village), text: 'Return to ' + t.warden + ' in ' + t.home };
}

/** The visual guide is local to the active settlement. Walking away dismisses it. */
export function nearbyTrail(seed: number, p: Cell, e: Estate) {
  const task = e.errands?.find((r) => Math.hypot(p.x - r.village.x, p.z - r.village.z) < 108);
  return task ? trailGoal(seed, task).at : undefined;
}

/** A physical sign at each crossroads points to its district's warden. */
export function signpost(seed: number, p: Cell, claims: readonly Territory[] = []) {
  const i = Math.round(p.x / field.districts),
    j = Math.round(p.z / field.districts);
  let post = onLand(seed, { x: i * field.districts, z: j * field.districts }, 3.84, -1.73);
  const village = siteAt(seed, { x: i * 10, z: j * 10 - 4 })!;
  const occupied = claims.some((c) => Math.hypot(c.x - post.x, c.z - post.z) < cores[c.level - 1].radius + 2);
  // A new arrival always has a sign in the protected strip, even after the first claim.
  if (occupied && !i && !j) post = onLand(seed, field.spawn, 1.52, 1.58);
  return { post, village, occupied, hidden: occupied && !!(i || j) };
}
