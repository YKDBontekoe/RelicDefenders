import { field, sitesNear, cellKey, biomeAt, landSeed, elevation, type Site, type Cell } from './land';
import { excursions } from './encounters';
import { cartTrack, carriageway } from './geography';
import type { Estate } from './estate';

/** All mounts share hoof timing, collision and pace. */
export const mounts = [
  { name: 'Orchard courser', coat: 0xb65a31, mane: 0x372135, cloth: 0x197e80, mark: 0xf9dfac },
  { name: 'Frost elk', coat: 0xc2dade, mane: 0x647999, cloth: 0x386fb1, mark: 0xefffff },
  { name: 'Cinder charger', coat: 0x413953, mane: 0x231e35, cloth: 0xc22b43, mark: 0xfb9142 },
  { name: 'Starlight unicorn', coat: 0xe9ebff, mane: 0x5c4ba7, cloth: 0x213572, mark: 0xa8efff },
] as const;

/** Server time controls moving encounters. Every district has a caravan road and a rotating rift. */
export const roadRules = {
  camp: field.spawn,
  searchDelay: 6 * 3600000,
  eventSeconds: 600,
  stormMargin: 18,
  plaza: 20,
  caravanSeconds: 360,
  stopSeconds: 90,
  reach: 6,
  rideDelay: 24,
  travelDelay: 90,
  travelMargin: 5,
} as const;

/** Only an earned marker or an owned castle can supply the destination. */
export function destination(e: Estate, key: string): Cell | undefined {
  if (key === 'outskirts') return field.spawn;
  const home = e.castle ?? e.ruins;
  if (key === 'home') return home ? { x: home.x, z: home.z - (e.ruins ? 5.5 : 2.38) } : undefined;
  const site = e.waypoints.find((q) => q.id === key);
  if (site) return { x: site.x, z: site.z - roadRules.travelMargin };
}
function activeSite(seed: number, at: Cell, id: string, kind: 'caravan' | 'rift', name: string): Site {
  return { ...at, id, kind, name, y: elevation(seed, at.x, at.z), biome: biomeAt(seed, at.x, at.z) };
}
function carriage(seed: number, seconds: number, a: number, b: number, k: number, id: string): Site {
  const side = field.districts,
    { caravanSeconds, stopSeconds } = roadRules;
  const time = seconds + (k % caravanSeconds),
    lap = Math.floor(time / caravanSeconds);
  const local = time - lap * caravanSeconds;
  const paused = local < stopSeconds;
  const arc = Math.max(0, local - stopSeconds) / (caravanSeconds - stopSeconds);
  const phase = (k % 2 ? -0.5 : 0.5) * Math.PI + arc * 2 * Math.PI;
  const { x, z, rx, rz } = carriageway;
  const cart = { x: a * side + x + Math.sin(phase) * rx, z: b * side + z + Math.cos(phase) * rz };
  const encounter = paused ? 'rescue/' + id + '/' + lap : 'cart/' + id;
  return {
    ...activeSite(seed, cart, encounter, 'caravan', paused ? 'Caravan ambush' : 'Amber caravan'),
    yaw: Math.atan2(rx * Math.cos(phase), -rz * Math.sin(phase)),
    ...(paused ? { signal: 'distress' as const } : {}),
  };
}
// A storm belongs to the district and time slot. All approaches must lead to the same fight,
// even when one rider cannot yet see the neighboring village. Only ever cache terrain here.
const stormSites = new Map<string, Cell | undefined>();

function stormAt(seed: number, x: number, z: number, k: number, turn: number) {
  const key = seed + '/' + x + '/' + z + '/' + turn;
  if (stormSites.has(key)) return stormSites.get(key);
  const angle = (landSeed(k, turn, 3) % 628) / 100;
  let site: Cell | undefined;
  for (let i = 0; i < 16; i++) {
    // Preserve the original point when possible. Spread alternatives around the same ring.
    const bearing = angle + i * (Math.PI * (3 - Math.sqrt(5)));
    const u = Math.round(Math.sin(bearing) * 167),
      v = Math.round(Math.cos(bearing) * 167);
    if (cartTrack(u, v) <= roadRules.stormMargin) continue;
    const at = { x: x * field.districts + u, z: z * field.districts + v };
    const nearby = sitesNear(seed, at, excursions.leash + roadRules.plaza);
    if (
      nearby.some((q) => {
        const gap =
          q.kind === 'settlement'
            ? excursions.leash + roadRules.plaza
            : q.kind === 'stone'
              ? excursions.sanctuary
              : roadRules.stormMargin;
        return Math.hypot(at.x - q.x, at.z - q.z) <= gap;
      })
    )
      continue;
    site = at;
    break;
  }
  if (stormSites.size >= 256) stormSites.clear();
  stormSites.set(key, site);
  return site;
}

/** Recompute a handful of active landmarks. Their timestamps are never stored as permanent terrain. */
export function traveling(seed: number, p: Cell, now: number, radius: number) {
  const result: Site[] = [];
  const side = field.districts,
    seconds = now / 1000;
  const col = Math.floor((p.x + side / 2) / side),
    row = Math.floor((p.z + side / 2) / side);
  const turn = Math.floor(seconds / roadRules.eventSeconds);
  const near = (q: Cell) => Math.hypot(p.x - q.x, p.z - q.z) <= radius;
  for (let a = col - 1; a <= col + 1; a++)
    for (let b = row - 1; b <= row + 1; b++) {
      const k = landSeed(seed, a, b),
        id = cellKey({ x: a, z: b });
      const cart = carriage(seed, seconds, a, b, k, id);
      if (near(cart)) result.push(cart);
      if (Math.hypot(a * side - p.x, b * side - p.z) > radius + 168) continue;
      const rift = stormAt(seed, a, b, k, turn);
      if (rift && near(rift))
        result.push(activeSite(seed, rift, 'rift/' + id + '/' + turn, 'rift', 'Rift storm'));
    }
  return result;
}
