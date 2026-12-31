import { cartTrack, localAxis, marketLane } from '../../../../packages/content/frontier/geography';
import {
  terrainSeed,
  biomeAt,
  shore,
  elevation,
  field,
  landSeed,
  sitesNear,
  type Cell,
} from '../../../../packages/content/frontier/land';
import { castleRules, cores } from '../../../../packages/content/frontier/rules';
import type { FrontierView } from '../../../../packages/sim/types';
import { trail } from './fieldSurface';

type Stop = 'fold' | 'garden' | 'trade' | 'waymark' | 'rest' | 'pasture' | 'wildlife';
export interface Wayside extends Cell {
  yaw: number;
  biome: number;
  kind: Stop;
  radius: number;
}

const { abs, sin, cos, hypot, PI } = Math;
const side = field.districts;
const local = (x: number) => localAxis(x, side);
const radius: Record<Stop, number> = {
  fold: 5.2,
  garden: 2.8,
  trade: 4.1,
  waymark: 1.4,
  rest: 2.85,
  pasture: 3.4,
  wildlife: 3.6,
};
function stop(seed: number, x: number, z: number, yaw: number, kind: Stop): Wayside {
  return { x, z, yaw, kind, radius: radius[kind], biome: biomeAt(seed, x, z) };
}

function vacant(seed: number, q: Wayside) {
  const { x, z, biome, radius: r } = q;
  const u = local(x),
    v = local(z);
  if (shore(seed, x, z, biome) < r + 2 || cartTrack(u, v) < r + 6 || trail(x, z, biome) < r + 3.45)
    return false;
  if (!biome && abs(u + 51) < 30 + r && abs(v + 76) < 24 + r) return false;
  const h = elevation(seed, x, z);
  for (const [a, b] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    if (abs(h - elevation(seed, x + a * r, z + b * r)) > r * 0.215) return false;
  }
  for (const p of sitesNear(seed, q, castleRules.settlementMargin * 1.5 + r)) {
    if (p.kind === 'settlement' && Math.max(abs(x - p.x), abs(z - p.z)) < r + castleRules.settlementMargin)
      return false;
    if (hypot(x - p.x, z - p.z) < r + (p.kind === 'fort' ? 17 : 11)) return false;
  }
  return true;
}

/** Follow the existing market entrance, outside the stable circuit and the cart's turn. */
function craftStop(seed: number, x: number, z: number) {
  const biome = biomeAt(seed, x, z);
  for (const along of [59, 54, 64, 49, 71, 81, 44, 93, 35, 102]) {
    const center = x + 14 + marketLane(biome, along);
    for (const dir of [1, -1]) {
      const q = stop(seed, center + dir * 8.46, z - 166 + along, -dir * 0.87, 'trade');
      if (vacant(seed, q)) return q;
    }
  }
}

function roadside(seed: number, x: number, z: number, vertical: boolean, t: number, k: number) {
  const u = vertical ? x + 12 * sin((z + t) * 0.026) : x + t;
  const v = vertical ? z + t : z - 7 * cos((x + t) * 0.042);
  const biome = biomeAt(seed, u, v);
  const meadow = biome === 0 || biome === 2 || biome === 4;
  const roll = k % 11;
  const kind = meadow && roll === 0 ? 'pasture' : roll < 5 ? 'wildlife' : roll < 7 ? 'rest' : 'waymark';
  const w = radius[kind] + 4.3 + ((k >>> 13) % 17) / 8;
  const turn = vertical ? -Math.atan(0.312 * cos(v * 0.026)) : Math.atan(0.294 * sin(u * 0.042));
  for (const d of [1, -1]) {
    const sign = (k >>> 11) & 1 ? d : -d;
    const q = vertical
      ? stop(seed, u + sign * w, v, (-sign * PI) / 2 - turn, kind)
      : stop(seed, u, v + sign * w, (sign === 1 ? PI : 0) - turn, kind);
    if (vacant(seed, q)) return q;
  }
}

const districts = new Map<string, Wayside[]>();
/** Cache land choices only. Never put a landowner, battle or active encounter in this table. */
export function districtWaysides(seed: number, i: number, j: number): readonly Wayside[] {
  const key = seed + '/' + i + '/' + j,
    cached = districts.get(key);
  if (cached) return cached;
  const x = i * side,
    z = j * side;
  const list: Wayside[] = [];
  if (i === 0 && j === 0) {
    list.push(stop(seed, -7.42, 8.52, 0, 'fold'), stop(seed, 11.38, 7.2, -1.34, 'garden'));
  }
  const shop = craftStop(seed, x, z);
  if (shop) list.push(shop);
  for (const axis of [0, 1]) {
    // Vary both the side and the longitudinal gaps. Never mirror the two shoulders.
    for (let n = -4; n <= 4; n++) {
      const index = landSeed(seed + 231 + axis, i * 13 + n, j);
      const t = n * 54 + ((index >>> 8) % 23) - 11;
      if (!n || index % 13 === 0) continue;
      const q = roadside(seed, x, z, !!axis, t, index);
      if (q && list.every((p) => hypot(p.x - q.x, p.z - q.z) > p.radius + q.radius + 12)) list.push(q);
    }
  }
  if (districts.size >= 24) districts.delete(districts.keys().next().value!);
  districts.set(key, list);
  return list;
}

/** Cut the entire vignette away when an estate grows into it. Keep player land, raids
 * and traveling encounters in charge of the ground, regardless of scenery detail. */
export function nearbyWaysides(world: FrontierView, eye: Cell, preview?: Cell) {
  const result: Wayside[] = [];
  const seed = terrainSeed(world.land);
  const reach = 111;
  for (let i = Math.round((eye.x - reach) / side); i <= Math.round((eye.x + reach) / side); i++)
    for (let j = Math.round((eye.z - reach) / side); j <= Math.round((eye.z + reach) / side); j++)
      for (const q of districtWaysides(seed, i, j)) {
        if (hypot(q.x - eye.x, q.z - eye.z) > reach) continue;
        if (preview && hypot(q.x - preview.x, q.z - preview.z) < cores[0].radius + q.radius + 15) continue;
        if (
          world.holdings.some((c) => hypot(c.x - q.x, c.z - q.z) < cores[c.level - 1].radius + q.radius + 3)
        )
          continue;
        if (
          world.sites.some(
            (p) => (p.kind === 'rift' || p.kind === 'caravan') && hypot(p.x - q.x, p.z - q.z) < q.radius + 6,
          )
        )
          continue;
        result.push(q);
      }
  return result;
}
