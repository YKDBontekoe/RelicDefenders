import type { Point } from '../layout';
import { districtSpan } from './biomeField';
import { RegionId } from '../ids';
import { finds, findAt } from './finds';
import { random } from '../random';
import { tales } from './tales';
import { bank, landform, localAxis, waterline, cartTrack } from './geography';
import { regionAt, shapedHeight, watershed } from './relief';

/** World generation is append-only. An occupied world keeps its original generator. */
export interface Land {
  seed: number;
  version: number;
}

/** Signed world coordinates in metres. The boundary preserves centimetre-scale GPU precision. */
export const field = {
  version: 2,
  bounds: 262144,
  chunk: 48,
  step: 4,
  view: 144,
  active: 112,
  farUpdate: 6,
  districts: districtSpan,
  clearing: 42,
  moths: 42,
  glade: 12,
  spawn: { x: 0, z: -6 },
} as const;

// Keep raw uint32 seeds in storage, snapshots and command validation. In
// memory only, an extra bit distinguishes the original generator in caches
// and spatial queries. Integer draw streams see the same lower 32 bits.
const legacyBit = 0x100000000;
/** Test whether a terrain query targets the first, district-based generator. */
export function isLegacy(seed: number) {
  return seed >= legacyBit;
}

/** Tag a validated seed in memory so terrain caches distinguish saved generation versions. */
export function terrainSeed(land: Land) {
  checkLand(land);
  return land.version === 1 ? legacyBit + land.seed : land.seed;
}

/** Stable biome indices. Region selects materials and the local encounter family. */
export const biomes = [
  { name: 'Greenvale', region: RegionId.EmberfallKeep, boosts: 'farm', bonus: 0.15, color: 0x8db458 },
  { name: 'Oldwood', region: RegionId.VerdantRuins, boosts: 'lumber', bonus: 0.2, color: 0x398468 },
  { name: 'Frostpass', region: RegionId.FrostveilPass, boosts: 'mine', bonus: 0.2, color: 0xbad9df },
  { name: 'Ashlands', region: RegionId.AshenFoundry, boosts: 'workshop', bonus: 0.15, color: 0xa86953 },
  { name: 'Highlands', region: RegionId.LanternQuarry, boosts: 'mine', bonus: 0.15, color: 0xa7a35a },
  { name: 'Wetlands', region: RegionId.BrasswaterMill, boosts: 'farm', bonus: 0.2, color: 0x70ac90 },
] as const;

/** Seed a coordinate without consuming any other chunk's or battle's stream. */
export function landSeed(seed: number, x: number, z: number) {
  let n = seed ^ Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return (n ^ (n >>> 16)) >>> 0;
}

/** Keep the original districts on every world created before the climate generator. */
export function biomeAt(seed: number, x: number, z: number) {
  if (!isLegacy(seed)) return regionAt(seed, x, z);
  const size = field.districts;
  const u = Math.floor((x + size / 2 + 22 * Math.sin(z / 74)) / size);
  const v = Math.floor((z + size / 2 + 22 * Math.sin(x / 79)) / size);
  if (!u && !v) return 0;
  // Guarantee all six regions within a short ride of the crossroads.
  if (Math.abs(u) <= 1 && Math.abs(v) <= 1) return [1, 2, 3, 4, 0, 5, 3, 4, 1][(u + 1) * 3 + (v + 1)];
  return landSeed(seed, u, v) % biomes.length;
}

function noise(seed: number, x: number, z: number, scale: number) {
  const i = Math.floor(x / scale),
    j = Math.floor(z / scale);
  const dx = x / scale - i,
    dz = z / scale - j;
  const u = dx * dx * (3 - 2 * dx),
    v = dz * dz * (3 - 2 * dz);
  const a = landSeed(seed, i, j) * (1 - u) + landSeed(seed, i + 1, j) * u;
  const b = landSeed(seed, i, j + 1) * (1 - u) + landSeed(seed, i + 1, j + 1) * u;
  return (a * (1 - v) + b * v) / 4294967296;
}

// Each vertex can be sampled by many weapons in a single tick. A fixed-size direct-mapped
// cache also serves rapid travel. Verify all integer coordinates and seed before reusing a value.
const slots = 32768,
  addresses = new Float64Array(slots * 3),
  heights = new Float64Array(slots);
function vertex(seed: number, x: number, z: number) {
  if (Math.abs(x) <= field.clearing && Math.abs(z) <= field.clearing) return 3;
  const slot = (Math.imul(x / field.step, 16777619) ^ Math.imul(z / field.step, 712973)) & (slots - 1);
  const i = slot * 3;
  if (addresses[i] === seed && addresses[i + 1] === x && addresses[i + 2] === z) return heights[slot];
  addresses[i] = seed;
  addresses[i + 1] = x;
  addresses[i + 2] = z;
  const u = localAxis(x, field.districts),
    v = localAxis(z, field.districts);
  const town = 5.5 + (landSeed(seed + 178, x - u, z - v) / 4294967296) * 3.76;
  if (!isLegacy(seed)) return (heights[slot] = shapedHeight(seed, x, z, field.clearing, town));
  const f = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - field.clearing) / 46));
  const plateau = noise(seed, x, z, 108);
  const rise = noise(seed + 13, x, z, 44);
  const ripple = noise(seed - 7, x, z, 18);
  const h = 3 + f * (plateau * 11 + rise * 4 + ripple * 0.9 - 3);
  return (heights[slot] = landform(biomeAt(seed, x, z), u, v, h, plateau, rise, town));
}

/** Triangle plane used by both the streamed mesh and collision, including negative chunk seams. */
export function elevation(seed: number, x: number, z: number) {
  const d = field.step,
    left = Math.floor(x / d) * d,
    south = Math.floor(z / d) * d;
  const u = (x - left) / d,
    v = (z - south) / d;
  const a = vertex(seed, left, south);
  if (!u && !v) return a;
  const b = vertex(seed, left + d, south),
    c = vertex(seed, left, south + d);
  return u + v <= 1
    ? a + (b - a) * u + (c - a) * v
    : b * (1 - v) + c * (1 - u) + vertex(seed, left + d, south + d) * (u + v - 1);
}

/** Signed metres from the coast of the selected type, in world coordinates. */
export function shore(seed: number, x: number, z: number, biome: number) {
  if (biome !== 2 && biome !== 5) return Infinity;
  if (isLegacy(seed)) return bank(biome, localAxis(x, field.districts), localAxis(z, field.districts));
  const water = watershed(seed, x, z);
  return water.biome === biome ? water.edge : Infinity;
}

/** Water is shallow enough to cross on foot. Only the wet part of each bank emits splashes. */
export function ford(seed: number, x: number, z: number) {
  if (shore(seed, x, z, 5) > 4 || biomeAt(seed, x, z) !== 5) return;
  if (elevation(seed, x, z) < waterline) return { x, y: waterline, z, w: 0, d: 0 };
}

/** Address a terrain square by signed integer indices. */
export interface Cell {
  x: number;
  z: number;
}
/** Inclusive interest square with a stable south-to-north iteration order. */
export function cellsAround(p: Cell, radius: number) {
  const cells: Cell[] = [];
  for (let z = Math.floor((p.z - radius) / field.chunk); z <= Math.floor((p.z + radius) / field.chunk); z++)
    for (let x = Math.floor((p.x - radius) / field.chunk); x <= Math.floor((p.x + radius) / field.chunk); x++)
      cells.push({ x, z });
  return cells;
}
/** Cell keys never alias opposite sides of the world. */
export const cellKey = ({ x, z }: Cell) => x + ',' + z;

/** Durable landmark IDs use their generating cell. Temporary events derive from a time slot. */
type SiteKind =
  'settlement' | 'stone' | 'camp' | 'ruins' | 'fort' | 'treasure' | 'hollow' | 'boss' | 'caravan' | 'rift';
/** World-space interaction point and stable terrain identity. */
export interface Site extends Point {
  id: string;
  kind: SiteKind;
  name: string;
  biome: number;
  yaw?: number;
  trail?: true;
  /** A permanent variety on an existing treasure square. */
  seal?: number;
  /** Visible company cleared. This flag never conveys a personal claim. */
  cleared?: true;
  /** A stopped caravan has only two public states. The spoils are private. */
  signal?: 'distress' | 'rescued';
}
const landmarks: Record<SiteKind, string> = {
  settlement: 'Hearthcross',
  stone: 'Waystone',
  camp: 'Raider camp',
  ruins: 'Sunken shrine',
  fort: 'Silent keep',
  treasure: 'Buried coffer',
  hollow: 'Secret glade',
  boss: 'Ancient guardian',
  caravan: 'Amber caravan',
  rift: 'Rift storm',
};

function landmark(seed: number, cell: Cell, kind: SiteKind, x: number, z: number): Site {
  const biome = biomeAt(seed, x, z);
  const seal = kind === 'treasure' ? findAt(seed, cell) : undefined;
  return {
    x,
    z,
    y: elevation(seed, x, z),
    kind,
    id: cellKey(cell),
    biome,
    name: kind === 'settlement' ? tales[biome].home : seal == null ? landmarks[kind] : finds[seal].name,
    ...(seal == null ? {} : { seal }),
  };
}

/** District trails keep their endpoints on the same road, including west of the origin. */
export function villageTrail(seed: number, village: Cell) {
  const tale = tales[biomeAt(seed, village.x, village.z)];
  const x = Math.floor(village.x / field.chunk),
    z = Math.floor(village.z / field.chunk);
  const west = landmark(seed, { x: x - 1, z }, 'ruins', village.x - 46, village.z);
  const east = landmark(seed, { x: x + 1, z }, tale.danger, village.x + 49, village.z);
  return {
    shrine: { ...west, name: tale.ruin, trail: true as const },
    hunt: { ...east, name: tale.lair, trail: true as const },
  };
}

/** Villages, their trails and a waystone are permanent. Other discoveries use independent draws. */
export function siteAt(seed: number, cell: Cell): Site | undefined {
  const { x, z } = cell,
    size = field.chunk;
  const col = ((x % 10) + 10) % 10,
    row = ((z % 10) + 10) % 10;
  if (col === 0 && row === 6) return landmark(seed, cell, 'settlement', x * size + 14, z * size + 26);
  if (row === 6 && (col === 9 || col === 1)) {
    const station = { x: (x + (col === 9 ? 1 : -1)) * size + 14, z: z * size + 26 };
    const trail = villageTrail(seed, station);
    return col === 9 ? trail.shrine : trail.hunt;
  }
  if (col === 4 && row === 1) return landmark(seed, cell, 'stone', x * size + 22, z * size + 20);
  if (x === 0 && z === 0) return landmark(seed, cell, 'ruins', 29, 32);
  if (x === -1 && z === 0) return landmark(seed, cell, 'treasure', -28, 16);
  if (x === -4 && z === 0) return landmark(seed, cell, 'hollow', -166, 31);
  if (x === 0 && z === 1) return landmark(seed, cell, 'camp', 16, 78);
  return wildSite(seed, cell);
}

function wildSite(seed: number, cell: Cell) {
  const { x, z } = cell,
    size = field.chunk;
  const rng = random(landSeed(seed + 83, x, z));
  if (rng() > 0.33) return;
  const px = (x + 0.2 + rng() * 0.6) * size,
    pz = (z + 0.2 + rng() * 0.6) * size;
  if (
    Math.hypot(px, pz) < 60 ||
    cartTrack(localAxis(px, field.districts), localAxis(pz, field.districts)) < 15
  )
    return;
  const roll = rng();
  const kind =
    roll < 0.08
      ? 'boss'
      : roll < 0.28
        ? 'camp'
        : roll < 0.45
          ? 'ruins'
          : roll < 0.6
            ? 'fort'
            : roll < 0.85
              ? 'treasure'
              : 'hollow';
  return landmark(seed, cell, kind, px, pz);
}

/** Generate just the landmarks inside a streamed area. */
export function sitesNear(seed: number, p: Cell, radius: number) {
  const result: Site[] = [];
  for (const cell of cellsAround(p, radius)) {
    const site = siteAt(seed, cell);
    if (site && Math.hypot(p.x - site.x, p.z - site.z) <= radius) result.push(site);
  }
  return result;
}

/** Reject unsupported world data before constructing collision or streaming a baseline. */
export function checkLand(land: Land) {
  if (
    (land.version !== 1 && land.version !== field.version) ||
    !Number.isSafeInteger(land.seed) ||
    land.seed < 0 ||
    land.seed > 0xffffffff
  )
    throw Error('Unsupported world generation. Keep the saved seed and install its generator.');
  return land;
}

function boundary(start: number, delta: number) {
  const size = field.step;
  if (Math.abs(delta) < 1e-10) return Infinity;
  const line = delta > 0 ? Math.floor(start / size) + 1 : Math.ceil(start / size) - 1;
  return (line * size - start) / delta;
}

/** Exact piecewise-linear ray intersection. Every triangle edge lies on an X, Z or X+Z grid line. */
export function landRay(seed: number, origin: Point, dir: Point, limit: number, pad = 0) {
  const { x, y, z } = origin;
  let t = 0,
    gap = y - elevation(seed, x, z) - pad;
  if (gap <= 0) return 0;
  let tx = boundary(x, dir.x),
    tz = boundary(z, dir.z),
    td = boundary(x + z, dir.x + dir.z);
  const sx = field.step / Math.abs(dir.x),
    sz = field.step / Math.abs(dir.z),
    sd = field.step / Math.abs(dir.x + dir.z);
  // Callers use a finite weapon range or a normalised segment through the world.
  while (t < limit) {
    const next = Math.min(limit, tx, tz, td);
    const end = y + dir.y * next - elevation(seed, x + dir.x * next, z + dir.z * next) - pad;
    if (end <= 0) return t + ((next - t) * gap) / (gap - end);
    if (tx === next) tx += sx;
    if (tz === next) tz += sz;
    if (td === next) td += sd;
    t = next;
    gap = end;
  }
  return Infinity;
}
