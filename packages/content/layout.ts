import { ModeId, RegionId } from './ids';
import { FacilityId } from './facilities';
import { elevation, field, ford } from './frontier/land';
import { towerContact } from './frontier/rules';
import type { FieldGrid } from './frontier/grid';
/** Game world is left handed. Coordinates in metres relative to arena centre. */
export interface Point {
  x: number;
  y: number;
  z: number;
}
/** A world position with yaw in radians measured from positive Z toward positive X. */
export interface FacingPoint extends Point {
  yaw: number;
}
/** Axis-aligned plan view in metres. The centre is (x, z) and w and d are full spans along X and Z. */
export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}
/** A pool’s footprint and surface elevation in world metres. */
export interface Water extends Footprint {
  y: number;
}
/** Axis aligned collider. Position is bottom centre. Ungraded ramps rise toward +z. */
export interface Solid extends Point {
  /** Finished round tower with four stone piers inside the square reservation. */
  towerDeck?: true;
  /** Timber deck underfoot. Slopes keep their own grade and collision. */
  timber?: true;
  /** Height of each dry bank below a finished bridge, ordered by world coordinate. */
  banks?: { axis: 'x' | 'z'; low: number; high: number };
  /** Permanent frontier weapons obstruct feet but shoot from inside their own hulls. */
  chassis?: true;
  /** Enemy roads can use these surfaces. Other spans retain their lower through lane. */
  approach?: 'steps' | 'crossing' | 'landing' | 'shelf' | 'slope';
  /** Heights relative to the base at the low and high *coordinates* of the
   * selected axis. A descending slope has low > high. */
  grade?: { axis: 'x' | 'z'; low: number; high: number };
  /** A flat-footed outcrop or pitched roof. The top rectangle sits
   * rise metres above the eaves and is inset independently on each side.
   * Zero inset keeps that particular face vertical. */
  crest?: { rise: number; west: number; east: number; north: number; south: number };
  /** Matched by a fortress interior model instead of a generic wall. */
  alcove?: true;
  /** Structural pieces shared by the castle interior and collision. */
  castle?: CastlePiece;
  /** Full-height chamber geometry with a matching cutaway model. */
  indoor?: IndoorPiece;
  /** A regional structure with a matching physical footprint and buildable cap. */
  landmark?:
    | 'cliff'
    | 'ward'
    | 'grove'
    | 'mill'
    | 'kiln'
    | 'mast'
    | 'lens'
    | 'chain'
    | 'rift'
    | 'arcade'
    | 'flue'
    | 'gable'
    | 'terrace'
    | 'spire';
  w: number;
  h: number;
  d: number;
  kind: 'platform' | 'wall' | 'bridge' | 'ramp' | 'ice' | 'roof' | 'lift';
}
/**
 * Shared geometry for movement, placement, rendering and routing. Each lane uses the same index in
 * routes to select its destination objective.
 */
export interface Layout {
  /** Local terrain key, including the generator selector. Never a saved seed. */
  land?: { seed: number };
  spatial?: FieldGrid<Solid>;
  indoor?: true;
  /** World and tactical frame. The floor excludes the authored cutouts. */
  bounds: number;
  cutouts: Footprint[];
  spawn: Point;
  /** In order from gates (index 0) to Heartstones (last). */
  lanes: Point[][];
  /** Destination index by lane. */
  routes: number[];
  objectives: Point[];
  pads: Point[];
  switches: Point[];
  solids: Solid[];
  water: Water[];
  secrets: Point[];
  /** HQ only, in facility index order. */
  facilities: Point[];
  /** Stewards face the courtyard. Fast-travel arrivals face their steward. */
  npcs: FacingPoint[];
  visits: FacingPoint[];
  /** HQ training dummies. */
  targets: Point[];
}

import { type CastlePiece, castle, extendCastle } from './castle';
import { type IndoorPiece, indoorLayout, indoorSiege, indoorSites } from './indoor';
import { terrain } from './terrain';
import { outskirts } from './outskirts';
import { missions } from './missions';

/** Construct a world point from horizontal X and Z in metres, with optional elevation Y last. */
export const point = (x: number, z: number, y = 0): Point => ({ x, y, z });
/** Signed rise per metre along the grade axis. */
export function gradient(s: Solid) {
  if (s.kind !== 'ramp') return 0;
  const g = s.grade;
  return g ? (g.high - g.low) / (g.axis === 'x' ? s.w : s.d) : s.h / s.d;
}

/**
 * Sample a solid’s top elevation in metres at both horizontal coordinates. Graded surfaces clamp at
 * their edges. Check the footprint separately for containment.
 */
export function floorAt(s: Solid, x: number, z: number) {
  const c = s.crest;
  if (c) {
    const dx = x - s.x,
      dz = z - s.z;
    // The highest plane allowed by all four shoulders. Clamp outside
    // the footprint for swept bodies and the flying approach envelope.
    const u = Math.min(
      1,
      c.west ? (s.w / 2 + dx) / c.west : 1,
      c.east ? (s.w / 2 - dx) / c.east : 1,
      c.south ? (s.d / 2 + dz) / c.south : 1,
      c.north ? (s.d / 2 - dz) / c.north : 1,
    );
    return s.y + s.h - c.rise * (1 - Math.max(0, u));
  }
  if (s.kind !== 'ramp') return s.y + s.h;
  const g = s.grade;
  const t = g?.axis === 'x' ? (x - s.x) / s.w : (z - s.z) / s.d;
  const amount = Math.max(0, Math.min(1, t + 0.5));
  return s.y + (g ? g.low + (g.high - g.low) * amount : s.h * amount);
}
/**
 * Test a horizontal point against inclusive footprint edges. A positive margin expands each edge by
 * that many metres.
 */
export function beneath(s: Footprint, x: number, z: number, margin = 0) {
  return Math.abs(x - s.x) <= s.w / 2 + margin + 1e-7 && Math.abs(z - s.z) <= s.d / 2 + margin + 1e-7;
}
/** Use the same projection at the cap and the base so a fall clears both.
 * The square bounds remain available for construction, routing and combat. */
export function bodyContact(s: Solid, x: number, z: number, radius = 0) {
  return (
    beneath(s, x, z, radius) &&
    (!s.towerDeck || towerContact(s.w, Math.abs(x - s.x), Math.abs(z - s.z), radius, -1e-7))
  );
}
/** Height of the walkable gate route. Ordinary high walkways have a separate through lane. */
export function approachHeight(scene: Layout, x: number, z: number) {
  let y = 0;
  for (const s of scene.spatial?.at(x, z) ?? scene.solids)
    if (s.approach && beneath(s, x, z)) y = Math.max(y, floorAt(s, x, z));
  return y;
}
/**
 * Find the first pool under a horizontal point, allowing a margin in metres. Returns undefined on dry
 * ground.
 */
export function waterAt(scene: Layout, x: number, z: number, margin = 0) {
  if (scene.land) return ford(scene.land.seed, x, z);
  return scene.water.find((w) => beneath(w, x, z, margin));
}
/** Highest usable ground under the query. */
export function groundAt(scene: Layout, x: number, z: number, ceiling = Infinity) {
  let y = scene.land ? elevation(scene.land.seed, x, z) : 0;
  for (const s of scene.spatial?.at(x, z) ?? scene.solids) {
    if (!bodyContact(s, x, z)) continue;
    const floor = floorAt(s, x, z);
    if (floor <= ceiling && floor > y) y = floor;
  }
  return y;
}
/** The Nexus starts with mismatched consoles. All other mechanisms start idle. */
export function openingState(map: number) {
  return map === RegionId.RiftNexus ? 1 : 0;
}
/** Radius of the inner district, including its original gatehouses. */
export function innerBounds(map: number) {
  return [24, 25, 29, 30, 31, 34, 35, 37, 42, 45, castle.court][map];
}
/** Entry into the inner district. Reinforcements from a secondary breach
 * meet the oncoming column here, after the outer pass. */
export function innerGate(map: number, lane: Point[]) {
  const b = innerBounds(map);
  return lane.find((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) === b)!;
}
function arenaBounds(map: number, mode: number) {
  const site = mode === indoorSiege ? indoorSites[map] : undefined;
  if (mode === indoorSiege && !site) throw Error('Unknown indoor arena');
  const bounds = site ? Math.max(site.halfWidth, site.halfDepth) : innerBounds(map);
  if (!bounds) throw Error('Unknown arena');
  return { bounds, site };
}
/**
 * Build an independent scene from a map ID, seed, switch state and chosen mode. Throws for an unknown
 * map or a region without the requested interior.
 */
export function layout(map: number, seed = 0, state = 0, mode = 0): Layout {
  const { bounds, site } = arenaBounds(map, mode);
  const scene: Layout = {
    bounds,
    cutouts: [],
    spawn: point(0, -8),
    lanes: [],
    routes: [],
    objectives: [],
    pads: [],
    switches: [],
    solids: [],
    water: [],
    secrets: [],
    facilities: [],
    npcs: [],
    visits: [],
    targets: [],
  };
  if (mode === ModeId.Frontier) {
    scene.land = { seed };
    scene.bounds = field.bounds;
    scene.spawn = { ...field.spawn, y: elevation(seed, field.spawn.x, field.spawn.z) };
    return scene;
  }
  const { solids, secrets, pads, facilities, targets } = scene;
  const add = (kind: Solid['kind'], x: number, z: number, w: number, d: number, h: number, y = 0) =>
    solids.push({ ...point(x, z, y), w, d, h, kind });
  const springs = (...list: [number, number][]) => pads.push(...list.map(([x, z]) => point(x, z)));
  if (map === RegionId.Headquarters) {
    scene.spawn = point(0, -9);
    // Four groups of three open alcoves. The centre remains free for decorations.
    for (const x of [-14, 0, 14]) facilities.push(point(x, -21));
    for (const z of [-12, 0, 12]) facilities.push(point(-22, z));
    for (const x of [-14, 0, 14]) facilities.push(point(x, 21));
    for (const z of [12, 0, -12]) facilities.push(point(22, z));
    for (const [id, room] of facilities.entries()) {
      // The Armory counter faces south beside the carpet, leaving a
      // straight walk through the middle of the workshop into the keep.
      const p = id === castle.armory ? point(3.43, room.z) : room;
      const side = Math.abs(p.x) > Math.abs(p.z);
      const dx = side ? -Math.sign(p.x) : 0,
        dz = side ? 0 : -Math.sign(p.z);
      scene.npcs.push({ ...p, yaw: Math.atan2(dx, dz) });
      scene.visits.push({ ...point(p.x + dx * 2.2, p.z + dz * 2.2), yaw: Math.atan2(0 - dx, 0 - dz) });
    }
    targets.push(point(-16, 3), point(-16, 0), point(-16, -3), point(16, -12));
    for (const x of [-26, 26]) {
      for (const z of [-18, -6, 6, 18]) add('wall', x, z, 4, 1.8, 5);
      for (const z of [-24, 24]) add('roof', x, z, 4, 5, 0.65, 4.2);
    }
    for (const x of [-7, 7]) for (const z of [-25, 25]) add('wall', x, z, 1.8, 6, 5);
    for (const x of [-22, 22]) for (const z of [-12, 0, 12]) add('roof', x, z, 8, 7, 0.55, 4.3);
    for (const x of [-14, 0, 14]) for (const z of [-22, 22]) add('roof', x, z, 11, 8, 0.55, 4.3);
    // Keep the central doorways open. Each post meets the exact underside
    // of its roof, leaving a clear path from the courtyard to the facility.
    const alcove = (x: number, z: number, w: number, d: number) =>
      solids.push({ ...point(x, z), kind: 'wall', w, d, h: 4.3, alcove: true });
    for (const sign of [-1, 1]) {
      for (const x of [-14, 0, 14]) {
        if (sign < 0 || x !== 0) alcove(x, sign * 26.55, 11, 2.9);
        for (const side of [-1, 1]) alcove(x + side * 5.11, sign * 18.41, 0.78, 0.82);
      }
      for (const z of [-12, 0, 12]) {
        alcove(sign * 26.55, z, 2.9, 7);
        for (const side of [-1, 1]) alcove(sign * 18.41, z + side * 3.11, 0.82, 0.78);
      }
    }
    // The four courtyard trees use dedicated scenery rather than wall art.
    for (const x of [-4.44, 4.44])
      for (const z of [-9.51, 9.51])
        solids.push({ ...point(x, z), kind: 'wall', w: 0.54, d: 0.54, h: 2.45, alcove: true });
    addStall(scene);
    // Both guides share the Portal Chamber and its approach. Give Rowan his own
    // station on the left, away from the courtyard launch pad on the right.
    const portal = FacilityId.PortalChamber;
    facilities.push(facilities[portal]);
    const keeper = scene.npcs[portal],
      arrival = scene.visits[portal];
    const guide = { ...keeper, x: keeper.x - 3 };
    scene.npcs.push(guide);
    scene.visits.push({ ...arrival, x: guide.x });
    extendCastle(scene);
    springs([-16, -17], [16, 17]);
    secrets.push(point(-26, 24, 4.85), point(26, -24, 4.85));
    return scene;
  }
  const survey = terrain(scene, seed, map, state);
  if (site) indoorLayout(scene, map, survey);
  else {
    missions[map](survey);
    for (const [gate] of scene.lanes) gate.y = approachHeight(scene, gate.x, gate.z);
    outskirts(scene, survey, map);
  }
  for (const lane of scene.lanes) for (const p of lane) p.y = approachHeight(scene, p.x, p.z);
  return scene;
}

function addStall(scene: Layout) {
  const { solids, facilities } = scene;
  // A ground-level stall beyond the left stairs, tucked against the
  // north wall. Separate from the twelve upgradable courtyard rooms.
  const stall = point(castle.merchant.x, castle.merchant.z);
  facilities.push(stall);
  scene.npcs.push({ ...stall, yaw: Math.PI });
  scene.visits.push({ ...point(stall.x, stall.z - 2.2), yaw: 0 });
  for (const sign of [-1, 1])
    solids.push({
      ...point(stall.x + sign * 1.177, stall.z - 0.106),
      kind: 'wall',
      w: 1.174,
      d: 0.881,
      h: 0.93,
      alcove: true,
    });
}
