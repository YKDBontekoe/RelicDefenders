import { improvePrice } from '../content/defenses';
import { ClassId, ModeId } from '../content/ids';
import { inField } from '../content/footprint';
import { decorBoxes, defenseBox, mapProps } from '../content/props';
import type { Decoration } from '../progression/types';
import { defenses, modes, twistScale, type FittedTwist, type Surface } from '../content';
import { waterAt, beneath, floorAt, layout, type Layout, type Point, type Solid } from '../content/layout';
import { clamp, dist2, distance2 } from './move';
import type { Player, Snapshot, Tower, Stats } from './types';

/**
 * Proposed mount in metres with yaw in radians. A relocation uses the existing tower’s kind instead
 * of the active hero’s slot. The surface still needs a geometry check.
 */
export interface Placement extends Point {
  yaw: number;
  slot: number;
  surface?: Surface;
  /** Existing defense ID when moving. */
  id?: number;
}
type BuildView = Pick<Snapshot, 'towers' | 'du' | 'objectives' | 'config' | 'phase' | 'map' | 'state'>;
const combatReach = 10;
const epsilon = 0.105;
function wallFace(scene: Layout, p: Point) {
  let face: { axis: 'x' | 'z'; coordinate: number; normal: number } | undefined;
  let nearest = epsilon;
  for (const s of scene.solids) {
    if (p.y < s.y + 0.85 || p.y > floorAt(s, p.x, p.z) - 0.15) continue;
    const dx = Math.abs(p.x - s.x) - s.w * 0.5,
      dz = Math.abs(p.z - s.z) - s.d * 0.5;
    const gap = Math.abs(Math.max(dx, dz));
    if (gap > nearest) continue;
    nearest = gap;
    if (dx > dz) {
      const sign = Math.sign(p.x - s.x);
      face = { axis: 'x', coordinate: s.x + sign * s.w * 0.5, normal: sign * Math.PI * 0.5 };
    } else {
      const sign = Math.sign(p.z - s.z);
      face = { axis: 'z', coordinate: s.z + sign * s.d * 0.5, normal: sign < 0 ? Math.PI : 0 };
    }
  }
  return face;
}

/** Match placement previews to the authoritative collision planes. A grid
 * rounds the tangent of a wall, never its depth, and follows sloping floors.
 * Mirror an inward-facing mount so its bracket and muzzle remain in the open. */
export function mountPoint(scene: Layout, hit: Point & { surface?: Surface }, yaw: number, snap: boolean) {
  const align = (n: number) => (snap ? Math.round(n * 2) * 0.5 : n);
  const p = { x: align(hit.x), y: hit.y, z: align(hit.z), yaw };
  if (hit.surface === 'wall') {
    const face = wallFace(scene, hit);
    if (face) {
      p[face.axis] = face.coordinate;
      const angle = 2 * (yaw - face.normal);
      const offset = Math.atan2(Math.sin(angle), Math.cos(angle)) * 0.5;
      p.yaw = face.normal + clamp(offset, -Math.PI / 3, Math.PI / 3);
    }
  } else if (snap && hit.surface !== 'ceiling') {
    const slope = scene.solids.find(
      (s) =>
        (s.kind === 'ramp' || s.crest) &&
        beneath(s, hit.x, hit.z) &&
        Math.abs(floorAt(s, hit.x, hit.z) - hit.y) < epsilon &&
        beneath(s, p.x, p.z),
    );
    if (slope) p.y = floorAt(slope, p.x, p.z);
  }
  return p;
}
/** Quote whole mana for a valid defense kind. Apply the bounded percentage discount and round up. */
export const buildPrice = (kind: number, discount = 0) =>
  Math.max(1, Math.ceil(defenses[kind].cost * clamp(1 - discount / 100, 0.35, 1.8)));
/** Quote the next upgrade in mana using the current tier. The caller enforces the tier limit. */
export function improveCost(tower: Tower) {
  return improvePrice(tower.kind, tower.tier);
}
/**
 * A wave can only be held for a lone defender. Daily times are compared between players, so nobody
 * may stop that clock to plan.
 */
export function canPause(view: Pick<Snapshot, 'phase' | 'config' | 'players'>) {
  return (
    view.phase === 'combat' &&
    view.config.mode !== ModeId.DailyChallenge &&
    view.config.mode !== ModeId.Frontier &&
    view.players.filter((p) => p.connected && p.state !== 'extracted').length === 1
  );
}
/** Quote mana for missing health using the active class and tower repair bonus. Full HP costs zero. */
export function repairCost(tower: Tower, player: Player) {
  return Math.ceil(
    ((1 - clamp(tower.hp / tower.maxHp, 0, 1)) *
      defenses[tower.kind].cost *
      (player.deck[player.active]?.classId === ClassId.Engineer ? 0.28 : 0.4)) /
      clamp(1 + (tower.repair ?? 0) / 100, 0.4, 4),
  );
}
/**
 * List the damaged defenses this player may repair right now, worst condition first. Combat reach
 * applies to each one, so a wave limits the list to those nearby.
 */
export function repairQueue(view: BuildView, p: Player) {
  const health = (t: Tower) => t.hp / t.maxHp;
  return view.towers
    .filter((t) => t.hp < t.maxHp && validateOperation(view, p, t) === null)
    .sort((a, b) => health(a) - health(b) || a.id - b.id);
}
/** Round the 80 percent refund down separately for each contributor. */
export const refund = (paid: number) => Math.floor(paid * 0.8);
/** Quote the builder's share of a sale. */
export function sellValue(tower: Tower) {
  return refund(tower.spent - (tower.allySpent ?? 0));
}
/**
 * Members of a mission are allies. Only the original builder may sell.
 * In combat the acting hero must be within ten metres, including elevation.
 */
export function validateOperation(
  view: BuildView,
  p: Player,
  t: Tower,
  operation: 'manage' | 'sell' = 'manage',
): string | null {
  if (view.phase !== 'prep' && view.phase !== 'combat' && view.phase !== 'fortress')
    return 'This match has ended.';
  if (!p.connected) return 'Reconnect first.';
  if (p.state !== 'alive') return 'Recover before managing defenses.';
  if (operation === 'sell' && t.owner !== p.id) return 'Only the builder can sell this defense.';
  if (t.hp <= 0) return 'This defense no longer exists.';
  if (t.temporary) return 'Summoned defenses cannot be changed.';
  if (view.phase === 'combat' && dist2(p, t) > combatReach ** 2) return 'Move within 10 m of this defense.';
  return null;
}
/**
 * Ground defenses can always be destroyed. Blocks substitute attack time for
 * traversal, while plates, fields and mounted weapons leave the lane passable.
 * Anchoring to moving platforms would make the footprint change without
 * validation, so reject those anchors before spending.
 */
export function validatePlacement(
  scene: Layout,
  view: BuildView,
  p: Player,
  a: Placement,
  costs?: number[],
  decor?: readonly Decoration[],
): string | null {
  if (view.phase !== 'prep' && view.phase !== 'combat' && view.phase !== 'fortress')
    return 'This match has ended.';
  if (modes[view.config.mode].rules.weaponsOnly) return 'Survival is weapons only.';
  if (p.state !== 'alive') return 'Recover before building.';
  if (![a.x, a.y, a.z, a.yaw].every(Number.isFinite)) return 'Invalid coordinates.';
  const moving = a.id === undefined ? undefined : view.towers.find((t) => t.id === a.id);
  if (a.id !== undefined && !moving) return 'This defense no longer exists.';
  if (moving) {
    const err = validateOperation(view, p, moving);
    if (err) return err;
  }
  const kind = moving?.kind ?? p.deck[p.active]?.defenses[a.slot];
  const def = defenses[kind];
  if (!def) return 'No defense equipped.';
  const surface = a.surface ?? 'ground';
  if (def.surface !== 'any' && surface !== def.surface)
    return def.surface === 'ceiling' ? 'Aim at the underside of a bridge or roof.' : 'Ground placement only.';
  if (view.phase === 'combat' && dist2(p, a) > combatReach ** 2) return 'Build within 10 m during combat.';
  if (!inField(scene, a.x, a.z, def.radius)) return 'Outside the build area.';
  if (scene.lanes.some((l) => distance2(l[0], a) < (2.5 + def.radius) ** 2)) return 'Leave the gate clear.';
  if (view.objectives.some((o) => distance2(a, o) < (1.7 + def.radius) ** 2))
    return 'Leave room for the Heartstone.';
  if (
    scene.npcs.some((n) => dist2(a, n) < (2 + def.radius) ** 2) ||
    scene.visits.some((q) => dist2(a, q) < (1.25 + def.radius) ** 2)
  )
    return 'Keep the steward and doorway clear.';
  if (
    [...scene.pads, ...scene.switches, ...scene.secrets, ...scene.facilities, ...scene.targets].some(
      (q) => dist2(q, a) < (1.15 + def.radius) ** 2,
    )
  )
    return 'Keep access to this landmark clear.';
  const error = validateAnchor(scene, a, surface, def.radius);
  if (error) return error;
  const body = defenseBox(scene, { ...a, kind, tier: moving?.tier });
  const intersects = (q: Solid) =>
    q.y < body.y + body.h &&
    body.y < q.y + q.h &&
    Math.abs(q.x - body.x) < (q.w + body.w) / 2 &&
    Math.abs(q.z - body.z) < (q.d + body.d) / 2;
  if (mapProps(scene).some(intersects) || (decor && decorBoxes(decor).some(intersects)))
    return 'Leave room for the nearby prop.';
  // A span may rotate or retract and a clear spot may be covered by returning ice.
  // The footprint must be legal after the next control activation as well.
  for (const other of arrangements(scene, view))
    if (validateAnchor(other, a, surface, def.radius) || mapProps(other).some(intersects))
      return 'Choose a permanent surface.';
  if (view.towers.some((t) => t.id !== a.id && dist2(a, t) < (def.radius + defenses[t.kind].radius) ** 2))
    return 'Defenses overlap.';
  if (!moving && view.du < def.du) return 'Not enough Defense Units.';
  if (!moving && p.mana < (costs?.[a.slot] ?? def.cost)) return 'Not enough mana.';
  return null;
}
// Layouts are immutable. Reuse the alternate arrangements across placement
// previews, then allow collection with the scene when the player leaves.
// Checking only the next toggle would miss a two-console combination.
const variants = new WeakMap<Layout, Layout[]>();
function arrangements(scene: Layout, view: BuildView) {
  let options = variants.get(scene);
  if (!options) {
    options = [];
    for (let state = 0; state < 2 ** scene.switches.length; state++)
      if (state !== view.state) options.push(layout(view.map, view.config.seed, state, view.config.mode));
    variants.set(scene, options);
  }
  return options;
}
/** Evaluate the actual plane and height, never trust the client's surface tag. */
function validateAnchor(scene: Layout, a: Placement, surface: Surface, radius: number) {
  if (surface === 'ground' && a.y <= 0.25 && waterAt(scene, a.x, a.z, radius * 0.7))
    return 'Build on the bridge or dry land.';
  if (
    surface === 'ground' &&
    waterAt(scene, a.x, a.z) &&
    !scene.solids.some(
      (s) => beneath(s, a.x, a.z, -radius * 0.6) && Math.abs(floorAt(s, a.x, a.z) - a.y) <= epsilon,
    )
  )
    return 'Keep the whole base on the bridge.';
  let anchored = surface === 'ground' && Math.abs(a.y) <= epsilon;
  if (surface === 'wall') {
    const face = wallFace(scene, a);
    if (face && Math.cos(a.yaw - face.normal) < 0.4) return 'Turn the mount away from the wall.';
    anchored = !!face;
  }
  for (const s of scene.solids) {
    const y = floorAt(s, a.x, a.z);
    const within = beneath(s, a.x, a.z, 0);
    const near = beneath(s, a.x, a.z, radius * 0.6);
    if (!near) continue;
    if ((s.kind === 'lift' || s.kind === 'ice') && a.y <= y + epsilon) return 'Choose a permanent surface.';
    if (surface === 'ground') {
      if (within && Math.abs(a.y - y) <= epsilon) {
        const c = s.crest;
        if (c) {
          const x = a.x - s.x,
            z = a.z - s.z;
          if (
            Math.min(
              s.w / 2 + x - c.west,
              s.w / 2 - x - c.east,
              s.d / 2 + z - c.south,
              s.d / 2 - z - c.north,
            ) <
            radius * 0.6
          )
            return 'Choose a level ledge away from the steep face.';
        }
        anchored = true;
      } else if (y > a.y + epsilon && s.y < a.y + 1.9) return 'Structure overlaps the terrain.';
    }
    if (surface === 'ceiling' && within && s.y >= 2.6 && Math.abs(s.y - a.y) <= epsilon) anchored = true;
  }
  if (!anchored) return 'Aim at a stable surface.';
  return null;
}

/**
 * Resolve effective range in metres and full arc in radians for a valid defense kind. Guidance can
 * widen directional arcs up to one complete turn.
 */
export function defenseProfile(
  kind: number,
  stats: Stats,
  element: number = defenses[kind].element,
  twist?: FittedTwist,
) {
  const spec = defenses[kind];
  const arc =
    spec.arc === 360
      ? 2 * Math.PI
      : Math.min(2 * Math.PI, (spec.arc * Math.PI) / 180 + Math.min(4, stats.homing ?? 0) * 0.3);
  const reach = clamp(1 + (stats.towerRange ?? 0) / 100, 0.2, 6) * twistScale(twist, 'reach');
  return { kind, range: spec.range * reach, arc, element };
}
