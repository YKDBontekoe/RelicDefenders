import { DefenseId } from './ids';
import { defenses } from './index';
import { beneath, floorAt, gradient, type FacingPoint, type Layout, type Point, type Solid } from './layout';

type Site = Point & { kind: number; surface?: string; tier?: number };
/** Scale factor for both the visible chassis and its movement collider, starting at tier one. */
export const towerScale = (tier = 1) => 1 + 0.025 * (tier - 1);
/**
 * Wall-mounted chassis offsets in metres relative to the anchor and a uniform model scale before tier
 * scaling.
 */
export const wallMount = { up: -0.565, forward: 0.532, scale: 0.752 };
/** Uniform size multiplier for hanging defenses, shared by geometry and collision. */
export const ceilingScale = 0.797;

/** A construction point is on the collision plane. The feet sit above the
 * uphill edge of their footprint. The foundation is independent of aim. */
export function footing(layout: Layout, t: Site) {
  if (t.surface && t.surface !== 'ground') return;
  const ramp = (layout.spatial?.at(t.x, t.z) ?? layout.solids).find(
    (s) => s.kind === 'ramp' && beneath(s, t.x, t.z) && Math.abs(floorAt(s, t.x, t.z) - t.y) < 0.105,
  );
  if (!ramp) return;
  const r = defenses[t.kind].radius * (t.kind === DefenseId.IronWall ? 0.955 : 0.889) * towerScale(t.tier);
  const slope = gradient(ramp);
  const rise = r * Math.abs(slope);
  const yaw = (ramp.grade?.axis === 'x' ? Math.PI / 2 : 0) + (slope < 0 ? Math.PI : 0);
  return { r, rise, lift: rise + 0.122, yaw };
}

/** Movement boxes use the same bottom centre and full lengths as terrain.
 * Use the projected footprint for a turned wall, bench or chest. */
export function box(p: Point, w: number, h: number, d = w, yaw = 0): Solid {
  const x = Math.abs(Math.cos(yaw)),
    z = Math.abs(Math.sin(yaw));
  return { kind: 'wall', x: p.x, y: p.y, z: p.z, w: w * x + d * z, h, d: d * x + w * z };
}

// Heights of the solid chassis in catalog order. Leave moving barrels,
// drones and particles out of the box so firing never shoves a rider.
// Recessed plates and traps fit within the ordinary step height.
const chassisHeight = [
  1.53, 0.24, 1.27, 1.96, 0.33, 1.56, 1.28, 1.38, 1.35, 0.91, 1.39, 1.39, 1.17, 0.23, 0.93, 1.84, 1.86, 1.63,
  1.9, 1.1, 0.35, 1.16, 0.39, 0.4,
];
/**
 * Build the static movement collider for a placed defense. Match the mounted base and ramp footing
 * while leaving moving weapon parts outside collision.
 */
export function defenseBox(scene: Layout, t: Site & FacingPoint) {
  const size = towerScale(t.tier);
  const h = chassisHeight[t.kind] * size;
  const w = defenses[t.kind].radius * 1.46 * size;
  if (t.surface === 'wall') {
    const offset = wallMount.forward * size;
    const p = {
      x: t.x + Math.sin(t.yaw) * offset,
      y: t.y + wallMount.up * size,
      z: t.z + Math.cos(t.yaw) * offset,
    };
    return box(p, w * wallMount.scale, h * wallMount.scale);
  }
  if (t.surface === 'ceiling')
    return box({ ...t, y: t.y - h * ceilingScale }, w * ceilingScale, h * ceilingScale);
  const fit = footing(scene, t);
  const height = h + (fit?.lift ?? 0);
  if (t.kind === DefenseId.IronWall) return box(t, 2.45 * size, height, 0.86 * size, t.yaw);
  if (t.kind === DefenseId.GraveGate) return box(t, 1.82 * size, height, 0.69 * size, t.yaw);
  return box(t, w, height);
}

// Shared with the crossing models. Raised bridges have a through lane.
/** Distance in metres from each staircase edge to its post centres. */
export const stairInset = 0.111;
/** Fraction along a staircase for post index zero through three, measured from the low Z edge. */
export const stairPost = (i: number) => (i + 0.091) / 3.18;
/** Side clearance in metres from a bridge edge to its row of posts. */
export const bridgeInset = 0.103;
/** Distance in metres from the end of a bridge to the centre of its end posts. */
export const bridgeEnd = 0.287;
const fixtures = new WeakMap<Layout, Solid[]>();
/**
 * Return collision boxes for static fixtures and railings. The cache uses scene identity, so finish
 * authoring before calling and leave the returned array unchanged.
 */
export function mapProps(scene: Layout) {
  const cached = fixtures.get(scene);
  if (cached) return cached;
  const props: Solid[] = [];
  for (const p of scene.switches) props.push(box(p, 0.8, 1.18));
  for (const p of scene.secrets) props.push(box(p, 1.04, 0.81, 0.65, Math.atan2(-p.x, -p.z)));
  for (const q of scene.solids) {
    if (q.approach === 'steps') {
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const x = q.x + side * (q.w / 2 - stairInset);
          const z = q.z + (stairPost(i) - 0.5) * q.d;
          const end = i === 0 || i === 3;
          props.push(box({ x, y: floorAt(q, x, z), z }, 0.36, end ? 1.21 : 0.45));
        }
    }
    if (q.approach === 'crossing') {
      const across = !q.y && q.w > q.d;
      for (const side of [-1, 1]) {
        const edge = side * ((across ? q.d : q.w) / 2 - bridgeInset);
        const at = (along: number) => ({
          x: q.x + (across ? along : edge),
          y: q.y + q.h,
          z: q.z + (across ? edge : along),
        });
        for (const k of q.y ? [-1, 0, 1] : [0]) props.push(box(at((k * q.d) / 4), 0.36, 0.38));
        for (const end of [-1, 1]) {
          const p = at(end * ((across ? q.w : q.d) / 2 - bridgeEnd));
          // Use the flat part of the abutment, inside its bevelled edges.
          props.push(
            q.y ? box(p, 0.36, 1.14) : box({ ...p, y: 0 }, across ? 0.7 : 0.46, 1.3, across ? 0.46 : 0.7),
          );
        }
      }
    }
  }
  fixtures.set(scene, props);
  return props;
}

// Decorations belong to the visible host's home. Keep the centre of an arch
// and the flat rune circle traversable.
type Decor = readonly (FacingPoint & { kind: number })[];
const furnishings = new WeakMap<Decor, Solid[]>();
/**
 * Build movement boxes for the visible home’s decorations, leaving archways open. Replace the input
 * array on edits because the cache keys by identity.
 */
export function decorBoxes(decor: Decor) {
  const cached = furnishings.get(decor);
  if (cached) return cached;
  const props: Solid[] = [];
  for (const p of decor) {
    switch (p.kind) {
      case DecorationId.Brazier:
        props.push(box(p, 0.79, 1.15));
        break;
      case DecorationId.Banner:
        props.push(box(p, 0.38, 2.7));
        break;
      case DecorationId.Oak:
        props.push(box(p, 0.83, 2.92));
        break;
      case DecorationId.Spire:
        props.push(box(p, 0.94, 2.38));
        break;
      case DecorationId.Statue:
        props.push(box(p, 1.03, 2.05));
        break;
      case DecorationId.Bench:
        props.push(box(p, 1.71, 0.98, 0.63, p.yaw));
        break;
      case DecorationId.Chest:
        props.push(box(p, 1.04, 0.81, 0.65, p.yaw));
        break;
      case DecorationId.Crystal:
        props.push(box(p, 0.87, 1.93));
        break;
      case DecorationId.Trophy:
      case DecorationId.WeaponStand:
        props.push(box(p, 1.03, 1.76));
        break;
      case DecorationId.Archway:
        for (const side of [-1, 1]) {
          const x = p.x + side * 1.163 * Math.cos(p.yaw);
          const z = p.z - side * 1.163 * Math.sin(p.yaw);
          props.push(box({ x, y: p.y, z }, 0.57, 2.17, 0.68, p.yaw));
        }
        break;
    }
  }
  furnishings.set(decor, props);
  return props;
}

/** Stable decoration identifiers. Keep numeric values when changing display names. */
export const DecorationId = {
  Brazier: 0,
  Banner: 1,
  Oak: 2,
  Spire: 3,
  Statue: 4,
  Bench: 5,
  Chest: 6,
  Crystal: 7,
  Trophy: 8,
  WeaponStand: 9,
  RuneCircle: 10,
  Archway: 11,
} as const;
