import type { Surface } from '../defenses';
import { defenses } from '../defenses';
import type { Point } from '../layout';

/** Costs in existing gold, timers in seconds, sizes in metres. Level index zero represents a fresh core. */
export const cores = [
  { radius: 25, height: 8, hp: 2200, cost: 80, seconds: 0 },
  { radius: 40, height: 14, hp: 3250, cost: 650, seconds: 300 },
  { radius: 60, height: 22, hp: 4800, cost: 1900, seconds: 600 },
  { radius: 85, height: 32, hp: 6800, cost: 5000, seconds: 1200 },
  { radius: 120, height: 45, hp: 9500, cost: 12500, seconds: 1800 },
] as const;

/** Shared purchase, settlement, placement, travel and recovery parameters. */
export const castleRules = {
  reserve: cores.at(-1)!.radius,
  approach: 24,
  settlementMargin: 28,
  stoneMargin: 8,
  coreClearance: 3,
  floorTolerance: 0.14,
  builderBase: 2,
  builderCost: 180,
  queueBatch: 32,
  reach: 14,
  service: 6,
  repairReach: 5,
  repairRate: 0.5,
  emergencyRate: 2,
  discount: 0.7,
  refund: 0.5,
  relocation: 0.15,
  moveCooldown: 72 * 3600 * 1000,
  ruinsLifetime: 7 * 86400 * 1000,
  defenseRate: 0.58,
  defenseSeconds: 20,
  plans: 12,
  history: 24,
  levels: 5,
  productionFactor: 0.5,
  priceGrowth: 1.55,
  mountSpeed: 2.1,
  combatLock: 8,
  maxWaypoints: 256,
} as const;

const piece = (
  name: string,
  group: 'Structure' | 'Fortification' | 'Interior' | 'Facility' | 'Production' | 'Prize',
  w: number,
  d: number,
  h: number,
  hp: number,
  cost: number,
  seconds: number,
  level = 1,
) => ({ name, group, w, d, h, hp, cost, seconds, level });
const interior = (name: string, w: number, d: number, h: number, cost = 8) =>
  piece(name, 'Interior', w, d, h, 135, cost, 2);

/** Named component references are stable across save versions. Dimensions are the unrotated envelope. */
export const parts = {
  foundation: piece('Foundation', 'Structure', 4, 4, 0.4, 950, 18, 5),
  floor: piece('Oak floor', 'Structure', 4, 4, 0.24, 620, 12, 5),
  platform: piece('Raised platform', 'Structure', 4, 4, 3.2, 840, 35, 12),
  wall: piece('Curtain wall', 'Structure', 4, 0.6, 3.2, 1020, 22, 5),
  corner: piece('Corner wall', 'Structure', 2, 2, 3.2, 1280, 29, 6),
  half: piece('Half wall', 'Structure', 2, 0.6, 1.6, 640, 12, 4),
  battlement: piece('Battlements', 'Structure', 4, 0.6, 1, 640, 19, 6),
  parapet: piece('Parapet', 'Structure', 4, 0.45, 0.8, 380, 12, 4),
  pillar: piece('Pillar', 'Structure', 0.7, 0.7, 3.2, 720, 12, 5),
  stairs: piece('Staircase', 'Structure', 2, 4, 3.2, 690, 25, 10),
  ramp: piece('Ramp', 'Structure', 4, 6, 3.2, 650, 26, 10),
  bridge: piece('Timber bridge', 'Structure', 3, 8, 0.4, 890, 30, 15, 2),
  arch: piece('Stone arch', 'Structure', 4, 1, 3.2, 900, 23, 10),
  roof: piece('Gabled roof', 'Structure', 4, 4, 2, 500, 18, 5, 2),
  balcony: piece('Balcony', 'Structure', 4, 2, 0.4, 510, 20, 6, 2),
  walk: piece('Wall walk', 'Structure', 4, 2, 3.2, 1350, 38, 10),
  reinforced: piece('Reinforced wall', 'Fortification', 4, 1, 3.2, 2400, 58, 15, 2),
  gate: piece('Castle gate', 'Fortification', 4, 1, 3.2, 1840, 65, 30),
  gatehouse: piece('Gatehouse', 'Fortification', 8, 4, 6.4, 3200, 155, 60, 3),
  drawbridge: piece('Drawbridge', 'Fortification', 4, 8, 0.4, 1320, 88, 30, 2),
  watch: piece('Watchtower', 'Fortification', 4, 4, 6.4, 2150, 102, 60),
  bastion: piece('Defense tower', 'Fortification', 6, 6, 9.6, 3650, 210, 90, 3),
  barricade: piece('Barricade', 'Fortification', 3, 1, 1.2, 720, 15, 5),
  deck: piece('Firing platform', 'Fortification', 6, 6, 3.2, 1240, 66, 18, 2),
  corridor: piece('Defensive corridor', 'Fortification', 4, 8, 3.2, 2500, 104, 30, 3),
  door: interior('Door', 2, 0.25, 2.4),
  window: interior('Window wall', 4, 0.35, 3.2, 14),
  partition: interior('Interior wall', 4, 0.25, 3.2, 10),
  divider: interior('Room divider', 2.4, 0.3, 1.8),
  light: interior('Lantern', 0.45, 0.45, 2, 5),
  table: interior('Feast table', 2.4, 1.2, 1),
  chair: interior('Oak chair', 0.65, 0.65, 1.15, 4),
  bed: interior('Canopy bed', 1.8, 2.4, 1.8, 14),
  chest: interior('Travel trunk', 1.4, 0.8, 0.8),
  banner: interior('Keep banner', 1.4, 0.5, 2.8),
  rug: interior('Rug', 3, 2, 0.04, 5),
  trophy: interior('Trophy display', 1.6, 1.6, 2.2, 22),
  urn: interior('Garden urn', 0.8, 0.8, 1.1),
  store: piece('Storehouse', 'Facility', 6, 6, 4, 1400, 130, 120, 2),
  forge: piece('Crafting bench', 'Facility', 3, 2, 2, 950, 160, 180, 2),
  yard: piece('Training yard', 'Facility', 6, 6, 3, 1110, 180, 180, 3),
  market: piece('Merchant stall', 'Facility', 4, 4, 3.2, 920, 220, 180, 3),
  rack: piece('Equipment stand', 'Facility', 1.8, 1.2, 2.4, 540, 40, 30, 2),
  farm: piece('Farm', 'Production', 8, 8, 3.2, 1150, 115, 120),
  lumber: piece('Lumber mill', 'Production', 8, 8, 5, 1300, 165, 120, 2),
  mine: piece('Mine', 'Production', 8, 8, 4.4, 1750, 280, 120, 3),
  workshop: piece('Workshop', 'Production', 10, 10, 7, 2100, 800, 180, 4),
  royal: piece('Sun court banner', 'Prize', 1.6, 0.6, 3, 550, 22, 2),
  lion: piece('Gilded lion', 'Prize', 2, 2, 2.6, 710, 38, 4),
  victory: piece('Victor’s plinth', 'Prize', 2, 2, 2.8, 810, 50, 5),
  spire: piece('Crystal spire', 'Prize', 3, 3, 7, 1300, 120, 30),
  moon: piece('Moonstone arch', 'Prize', 4, 1, 3.2, 1450, 45, 10),
  crown: piece('Crown parapet', 'Prize', 4, 0.6, 1, 1040, 28, 5),
  bell: piece('Hearthcross bell', 'Prize', 2, 1.4, 2.9, 525, 12, 4),
  tree: piece('Elder sapling', 'Prize', 2.4, 2.4, 4.8, 620, 19, 5),
  hart: piece('Frost hart', 'Prize', 2.2, 2, 3.2, 650, 18, 4),
  phoenix: piece('Firebird brazier', 'Prize', 2, 2, 2.7, 580, 21, 5),
  vane: piece('Gryphon weathervane', 'Prize', 1.8, 1.8, 4.4, 540, 20, 5),
  lotus: piece('Lotus fountain', 'Prize', 3.2, 3.2, 2.2, 650, 20, 5),
  moth: piece('Moonmoth lantern', 'Prize', 1.4, 1.4, 2.48, 390, 16, 3),
  cartography: piece('Cartographer’s table', 'Prize', 2.4, 1.64, 1.86, 530, 34, 4),
} as const;
/** Contact surface of the Watchtower and Defense tower, in their square reservations. */
export const towerCap = { radiusRatio: 0.47, pierWidth: parts.reinforced.d + 0.16, sides: 12 } as const;
/** Test the inscribed deck and the four pier ends. Supply unsigned offsets to the
 * centre of a disc or the nearest point of a box. Placement requires a small overlap. */
export function towerContact(w: number, x: number, z: number, radius: number, overlap: number) {
  const deck = w * towerCap.radiusRatio * Math.cos(Math.PI / towerCap.sides);
  if (Math.hypot(x, z) < deck + radius - overlap) return true;
  const along = Math.max(x, z) - w / 2;
  const across = Math.min(x, z) - towerCap.pierWidth / 2;
  if (!radius) return across < -overlap && along < -overlap;
  return Math.hypot(Math.max(0, along), Math.max(0, across)) < radius - overlap;
}
/** Workshop rates are units per day before growth and terrain bonuses. */
export const production = { farm: 24, lumber: 5, mine: 2, workshop: 0.2 } as const;
/** Component and optional source hero reference used in server-validated blueprints. */
export type PartKind = keyof typeof parts | 'defense';
/** A defense is permanently associated with its builder. Never accept stats from the wire. */
export interface DefenseLink {
  hero: string;
  kind: number;
  priority: number;
  surface: Surface;
  branch: number;
  evolution: number;
}
/** Coordinates and elevation relative to the core. Yaw is measured from north in radians. */
export interface Design extends Point {
  kind: PartKind;
  yaw: number;
  tier: number;
  defense?: DefenseLink;
  variant?: number;
  /** Public weapon or boss catalog ID selected at a completed stand. */
  display?: number;
}
/** Purchase price and envelope for one individual piece, before upgrades. */
export function specification(item: Pick<Design, 'kind' | 'defense'>) {
  if (item.kind !== 'defense') return parts[item.kind];
  const d = defenses[item.defense!.kind];
  const diameter = Math.max(1.2, d.radius * 2);
  return piece(
    d.name,
    'Fortification',
    diameter,
    diameter,
    d.trap ? 0.34 : 2.2,
    d.hp,
    Math.ceil(d.cost * castleRules.defenseRate),
    castleRules.defenseSeconds,
  );
}
