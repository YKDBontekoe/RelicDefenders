import { defenses } from '../defenses';
import { floorAt, type Point, type Solid } from '../layout';
import { elevation, field, sitesNear, villageTrail, type Cell } from './land';
import { castleRules, cores, parts, specification, towerContact, type Design } from './rules';
import type { Castle, Territory } from './estate';
import { FieldGrid } from './grid';
import { inDrawbridgeArc, raisedDeck } from './passages';

/** All plans use offsets from the core. Land and interaction tests use metres in world space. */
export function absolute(core: Point, offset: Point): Point {
  return { x: core.x + offset.x, y: core.y + offset.y, z: core.z + offset.z };
}
/** Inverse transform for saving a preview, with no inherited entity or socket properties. */
export function relative(core: Point, position: Point): Point {
  return { x: position.x - core.x, y: position.y - core.y, z: position.z - core.z };
}
/** Horizontal separation is used for territory. Proximity to a service uses the full distance. */
export const metres = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.z - b.z);

type Piece = Pick<Design, 'x' | 'y' | 'z' | 'yaw' | 'kind' | 'defense'>;
/** Structural connectors stay square. Freestanding furnishings and spoils can face any heading. */
export function fineRotation(kind: Design['kind']) {
  if (kind === 'defense' || kind === 'rack') return true;
  const group = specification({ kind }).group;
  return (
    (group === 'Interior' || group === 'Prize') &&
    !['door', 'window', 'partition', 'moon', 'crown'].includes(kind)
  );
}

/** Use the same horizontal bounds for walk blockers, projects, placement and service reach.
 * Circular bases have the same silhouette at every angle. */
function roundBase(kind: Design['kind']) {
  return kind === 'defense' || kind === 'trophy' || kind === 'urn' || kind === 'light';
}
function placedSize(shape: { w: number; d: number }, kind: Design['kind'], yaw: number) {
  const { w, d } = shape;
  if (roundBase(kind)) return { w, d };
  if (Math.abs(Math.sin(2 * yaw)) <= 1e-5) return Math.abs(Math.sin(yaw)) > 0.71 ? { w: d, d: w } : { w, d };
  const s = Math.abs(Math.sin(yaw)),
    c = Math.abs(Math.cos(yaw));
  return { w: w * c + d * s, d: w * s + d * c };
}

/** The volume a player can aim at or repair, including the raised face of a drawbridge. */
export function envelope(core: Point, piece: Piece & { open?: boolean }): Solid {
  const q = footprint(core, piece);
  return piece.kind === 'drawbridge' && piece.open ? raisedDeck(q, piece.yaw) : q;
}
/** Reserve the walkable deck even when the owner moves a raised drawbridge. */
export function footprint(core: Point, piece: Piece): Solid {
  const shape = specification(piece);
  const { w, d } = placedSize(shape, piece.kind, piece.yaw);
  const p = absolute(core, piece);
  const h = shape.h;
  if (piece.defense?.surface === 'ceiling') p.y -= h;
  if (piece.defense?.surface === 'wall') p.y -= h / 2;
  const q: Solid = { ...p, w, d, h, kind: 'platform' };
  if (['ramp', 'floor', 'balcony', 'bridge', 'drawbridge'].includes(piece.kind)) q.timber = true;
  return q;
}

/** Walking and construction agree on the height of the landing or ridge.
 * The full box still reserves the space underneath the slope. */
export function supportSurface(q: Solid, piece: Pick<Design, 'kind' | 'yaw'>): Solid {
  const { kind, yaw } = piece;
  if (kind !== 'stairs' && kind !== 'ramp' && kind !== 'roof') return q;
  const xAxis = Math.abs(Math.sin(yaw)) > 0.71;
  if (kind === 'roof') {
    const ridge = parts.roof.d * 0.49;
    const inset = xAxis ? ridge : 0,
      end = xAxis ? 0 : ridge;
    return {
      ...q,
      kind: 'roof',
      crest: { rise: q.h - 0.18, west: inset, east: inset, north: end, south: end },
    };
  }
  const rise = (xAxis ? Math.sin(yaw) : Math.cos(yaw)) > 0;
  return {
    ...q,
    kind: 'ramp',
    grade: { axis: xAxis ? 'x' : 'z', low: rise ? 0 : q.h, high: rise ? q.h : 0 },
  };
}

/** Match the authoritative anchor to both the terrain vertices and the stored integer index. */
export function anchor(seed: number, p: Cell) {
  const x = Math.round(p.x),
    z = Math.round(p.z);
  return { x, z, y: elevation(seed, x, z) };
}

/** Check the permanent expansion and deployment ring before acquiring a claim. The transaction
 * independently checks all overlapping estates, including ones outside the viewer's interest. */
export function landProblem(seed: number, at: Point, owners: readonly Territory[], except?: string) {
  const radius = castleRules.reserve;
  if (Math.max(Math.abs(at.x), Math.abs(at.z)) + radius + castleRules.approach >= field.bounds)
    return 'Too close to the world edge.';
  if (metres(at, field.spawn) < 5) return 'Leave room for new arrivals.';
  if (owners.some((t) => t.owner !== except && metres(at, t) < 2 * radius))
    return 'This land is already reserved.';
  for (const q of sitesNear(seed, at, radius + castleRules.settlementMargin + 50)) {
    const gap = metres(q, at);
    if (q.kind === 'settlement') {
      const { hunt, shrine } = villageTrail(seed, q);
      if (
        gap < radius + castleRules.settlementMargin ||
        metres(hunt, at) < radius + 18 ||
        metres(shrine, at) < radius + 18
      )
        return 'Leave space around ' + q.name + '.';
    }
    if (q.kind === 'stone' && gap < radius + castleRules.stoneMargin)
      return 'Leave space around ' + q.name + '.';
  }
  for (const dx of [-2, 0, 2])
    for (const dz of [-2, 0, 2])
      if (Math.abs(elevation(seed, at.x + dx, at.z + dz) - at.y) > 0.68)
        return 'Find flatter ground for the core.';
  return '';
}

function supports(q: Solid, solid: Solid, side: boolean) {
  const dx = Math.abs(q.x - solid.x) - (q.w + solid.w) / 2,
    dz = Math.abs(q.z - solid.z) - (q.d + solid.d) / 2;
  const above = q.y - solid.y - solid.h,
    below = solid.y - q.y - q.h;
  const overlap = dx < -0.01 && dz < -0.01;
  if (overlap && above < -0.01 && below < -0.01) return 'overlap';
  if (overlap && Math.abs(above) < 0.035)
    return Math.abs(q.y - floorAt(solid, q.x, q.z)) < 0.035 ? 'foot' : 'slope';
  if (overlap && Math.abs(below) < 0.035) return 'cap';
  if (side && dx < 0.065 && dz < 0.065 && Math.min(dx, dz) < -0.18 && Math.max(above, below) < 0.065)
    return 'side';
  return '';
}

function clearances(core: Territory, piece: Design, q: Solid) {
  const limit = cores[core.level - 1];
  if (Math.hypot(Math.abs(piece.x) + q.w / 2, Math.abs(piece.z) + q.d / 2) > limit.radius + 0.001)
    return 'Outside the building radius.';
  const height = piece.kind === 'drawbridge' ? raisedDeck(q, piece.yaw).h : q.h;
  if (q.y + height > core.y + limit.height + 0.001) return 'Above the height limit.';
  if (
    Math.hypot(Math.max(0, Math.abs(piece.x) - q.w / 2), Math.max(0, Math.abs(piece.z) - q.d / 2)) <
    castleRules.coreClearance - 0.001
  )
    return 'Leave a path around the core.';
  if (Math.abs(field.spawn.x - q.x) < q.w / 2 + 2 && Math.abs(field.spawn.z - q.z) < q.d / 2 + 2)
    return 'Leave the arrival path open.';
  if (Math.abs(Math.sin(piece.yaw * 2)) > 1e-5 && !fineRotation(piece.kind))
    return 'Turn this piece by a quarter circle.';
  const link = piece.defense;
  if (link && defenses[link.kind].surface !== 'any' && defenses[link.kind].surface !== link.surface)
    return 'Wrong mounting surface.';
  return '';
}

function terrainProblem(seed: number, q: Solid) {
  const middle = elevation(seed, q.x, q.z);
  if (q.y < middle - castleRules.floorTolerance) return 'Below ground.';
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) {
      const y = elevation(seed, q.x + (dx * q.w) / 2, q.z + (dz * q.d) / 2);
      if (y - q.y > Math.min(0.9, q.h * 0.68)) return 'Terrain crosses the structure.';
    }
  return '';
}

function overlapsHero(q: Solid, player: Point) {
  return (
    Math.abs(q.x - player.x) < q.w / 2 + 0.42 &&
    Math.abs(q.z - player.z) < q.d / 2 + 0.42 &&
    q.y + q.h > player.y + 0.3 &&
    q.y < player.y + 1.87
  );
}

type Neighbour = Solid & { readonly module: Design['kind']; bearing: boolean; bridgeYaw?: number };

/** A corner of the reservation is empty. Allow a base to overhang when it
 * still touches the inscribed deck or one of the four rectangular piers. */
function onTower(q: Solid, kind: Design['kind'], tower: Solid) {
  const radius = roundBase(kind) ? q.w / 2 : 0;
  const x = Math.max(0, Math.abs(q.x - tower.x) - q.w / 2 + radius);
  const z = Math.max(0, Math.abs(q.z - tower.z) - q.d / 2 + radius);
  return towerContact(tower.w, x, z, radius, 0.01);
}

function supportsMount(q: Solid, piece: Design, other: Neighbour, contact: ReturnType<typeof supports>) {
  const mount = piece.defense?.surface ?? 'ground';
  if (mount === 'ceiling') return contact === 'cap';
  if (mount === 'wall') return contact === 'side';
  if (contact === 'side') return true;
  if (contact !== 'foot') return false;
  return (other.module !== 'watch' && other.module !== 'bastion') || onTower(q, piece.kind, other);
}

function blocksBridge(q: Solid, piece: Design, other: Neighbour) {
  return (
    (piece.kind === 'drawbridge' && inDrawbridgeArc(q, piece.yaw, other)) ||
    (other.bridgeYaw != null && inDrawbridgeArc(other, other.bridgeYaw, q))
  );
}

/** Quotes and server transactions run the same physical checks. Add successful placements in
 * order so a second piece in a batch can attach to the first, including across chunk seams. */
export class BuildingSite {
  readonly grid = new FieldGrid<Neighbour>(5);
  constructor(
    readonly seed: number,
    readonly core: Territory,
    existing: readonly Design[] = [],
  ) {
    for (const piece of existing) this.insert(piece);
  }
  insert(piece: Design) {
    const q = {
      ...supportSurface(footprint(this.core, piece), piece),
      module: piece.kind,
      bearing: !['farm', 'yard', 'drawbridge'].includes(piece.kind),
      bridgeYaw: piece.kind === 'drawbridge' ? piece.yaw : undefined,
    };
    this.grid.insert(q, q, q.w / 2, q.d / 2);
  }
  /** A replaced support can appear after the piece it holds. Only accepted
   * pieces may support a later one, so a floating cycle never gets a foothold. */
  rebuildOrder(saved: readonly Design[], player: Point) {
    const pieces: Design[] = [];
    let remaining = saved;
    while (remaining.length) {
      const deferred: Design[] = [];
      let issue = '';
      for (const piece of remaining) {
        const problem = this.problem(piece, player);
        if (problem) {
          issue ||= problem;
          deferred.push(piece);
        } else {
          this.insert(piece);
          pieces.push(piece);
        }
      }
      if (deferred.length === remaining.length) return { issue, pieces: [] };
      remaining = deferred;
    }
    return { issue: '', pieces };
  }
  problem(piece: Design, player?: Point, retained = false) {
    const q = footprint(this.core, piece);
    const issue = clearances(this.core, piece, q) || terrainProblem(this.seed, q);
    if (issue) return issue;
    if (player && overlapsHero(q, player)) return 'Step out of the footprint.';
    const mount = piece.defense?.surface ?? 'ground';
    let supported =
      mount === 'ground' && Math.abs(q.y - elevation(this.seed, q.x, q.z)) <= castleRules.floorTolerance;
    let slope = false;
    const side =
      mount === 'wall' || ['floor', 'bridge', 'walk', 'balcony', 'roof', 'drawbridge'].includes(piece.kind);
    for (const other of this.grid.unique(q, Math.max(q.w, q.d) / 2 + 0.1)) {
      if (blocksBridge(q, piece, other)) return 'Leave room for the drawbridge to rise.';
      const contact = supports(q, other, side);
      if (contact === 'overlap') return 'Components cannot overlap.';
      if (!other.bearing) continue;
      if (contact === 'slope') slope = true;
      supported ||= supportsMount(q, piece, other, contact);
    }
    if (!supported && !retained && slope && mount === 'ground')
      return 'Move to the top of the slope or onto a flat surface.';
    if (!supported && !retained)
      return mount === 'ground' ? 'Needs a surface or a supporting edge.' : 'Needs a matching mount.';
    return '';
  }
}

/** Translate the entire design without discarding a component or changing any relative offset. */
export function relocationProblem(seed: number, castle: Castle, to: Point) {
  const core = { ...castle, ...to };
  const site = new BuildingSite(seed, core);
  for (const item of core.parts) {
    const problem = site.problem(item, undefined, true);
    if (problem) return specification(item).name + ' · ' + problem;
    const base = absolute(core, item);
    if (
      Math.abs(elevation(seed, castle.x + item.x, castle.z + item.z) - castle.y - item.y) < 0.18 &&
      Math.abs(elevation(seed, base.x, base.z) - base.y) > 0.46
    )
      return 'Terrain leaves a gap beneath ' + specification(item).name + '.';
    site.insert(item);
  }
  return '';
}
