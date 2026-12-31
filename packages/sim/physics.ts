import { landRay } from '../content/frontier/land';
import { floorSections } from '../content/footprint';
import type * as Rapier from '@dimforge/rapier3d-compat';
import { floorAt, type Layout, type Point, type Solid } from '../content/layout';
import { plus } from './move';

let engine: typeof Rapier | undefined;
let boot: Promise<void> | undefined;
/** Only authority and offline simulations load WASM. Prediction needs no WASM or async setup. */
export function initPhysics() {
  boot ??= import('@dimforge/rapier3d-compat').then(async (runtime) => {
    await runtime.init();
    engine = runtime;
  });
  return boot;
}

/** A ramp may connect two raised shelves. Including the lower four vertices
 * keeps the volume below a raised ramp solid, matching movement and aim. */
function slopeHull(s: Solid) {
  const vertices: number[] = [];
  for (const x of [-s.w * 0.5, s.w * 0.5])
    for (const z of [-s.d * 0.5, s.d * 0.5]) {
      vertices.push(x, 0, z);
      const h = floorAt(s, s.x + x, s.z + z) - s.y;
      if (h > 1e-6) vertices.push(x, h, z);
    }
  return new Float32Array(vertices);
}

/** Convex envelope from the lower rectangle, its vertical shoulder and
 * the inset crown. A slanted side meets the cap at the same line used by
 * floorAt and the client's picking ray. */
function crestHull(q: Solid, c: NonNullable<Solid['crest']>) {
  const { w, d, h } = q;
  const vertices: number[] = [];
  for (const x of [-w / 2, w / 2])
    for (const z of [-d / 2, d / 2]) {
      vertices.push(
        x,
        0,
        z,
        x,
        h - c.rise,
        z,
        x + (x < 0 ? c.west : -c.east),
        h,
        z + (z < 0 ? c.south : -c.north),
      );
    }
  return new Float32Array(vertices);
}

/** Static collision proxies for weapons, visibility and projectile sweeps. */
export class Geometry {
  readonly world: Rapier.World;
  private scenery = new Map<Solid, Rapier.Collider>();
  private lifts: { solid: Solid; collider: Rapier.Collider }[] = [];
  constructor(private readonly scene: Layout) {
    if (!engine) throw Error('Call await initPhysics() before creating a mission.');
    const { World, ColliderDesc } = engine;
    this.world = new World({ x: 0, y: -24, z: 0 });
    this.world.timestep = 1 / 30;
    for (const q of scene.land ? [] : floorSections(scene))
      this.world.createCollider(
        ColliderDesc.cuboid(q.w * 0.5, 0.5, q.d * 0.5).setTranslation(q.x, -0.5, q.z),
      );
    this.insert(scene.solids);
    // Static broad phase is populated once. Dynamic targets use their own swept hit volumes.
    this.world.step();
  }
  private insert(solids: Solid[]) {
    const { ColliderDesc } = engine!;
    for (const s of solids) {
      if (s.chassis) continue;
      const x = s.w / 2,
        z = s.d / 2,
        h = s.h;
      const shape = s.crest
        ? ColliderDesc.convexHull(crestHull(s, s.crest))
        : s.kind === 'ramp'
          ? ColliderDesc.convexHull(slopeHull(s))
          : ColliderDesc.cuboid(x, h / 2, z);
      if (!shape) throw Error('Bad collider for ' + s.kind);
      const collider = this.world.createCollider(
        shape.setTranslation(s.x, s.crest || s.kind === 'ramp' ? s.y : s.y + h / 2, s.z),
      );
      if (this.scene.land) this.scenery.set(s, collider);
      if (s.kind === 'lift') this.lifts.push({ solid: s, collider });
    }
  }
  /** Preserve unaffected colliders and refit the static broad phase once for a batch of edits. */
  update(changes: { added: Solid[]; removed: Solid[] } | undefined) {
    if (!changes) return;
    const { removed, added } = changes;
    if (!removed.some((s) => !s.chassis) && !added.some((s) => !s.chassis)) return;
    for (const q of removed) {
      const shape = this.scenery.get(q);
      if (!shape) continue;
      this.world.removeCollider(shape, false);
      this.scenery.delete(q);
    }
    this.insert(added);
    this.world.step();
  }
  /** Update the two existing hulls and refit the broad phase once.
   * Neither the navigation grid nor the rest of the map is rebuilt. */
  moveLifts() {
    for (const { solid: q, collider } of this.lifts) {
      collider.setHalfExtents({ x: q.w * 0.5, y: q.h * 0.5, z: q.d * 0.5 });
      collider.setTranslation({ x: q.x, y: q.y + q.h * 0.5, z: q.z });
    }
    this.world.step();
  }
  trace(from: Point, dir: Point, range: number) {
    const ray = new engine!.Ray(from, dir);
    const impact = this.world.castRayAndGetNormal(ray, range, true);
    if (this.scene.land) {
      const t = landRay(this.scene.land.seed, from, dir, impact?.timeOfImpact ?? range);
      if (Number.isFinite(t)) return { point: plus(from, dir, t), normal: { x: 0, y: 1, z: 0 }, t };
    }
    return impact
      ? { point: plus(from, dir, impact.timeOfImpact), normal: impact.normal, t: impact.timeOfImpact }
      : null;
  }
  clear(from: Point, to: Point) {
    const ray = new engine!.Ray(from, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
    return (
      !this.world.castRay(ray, 0.998, true) &&
      (!this.scene.land || !Number.isFinite(landRay(this.scene.land.seed, from, ray.dir, 0.998)))
    );
  }
  free() {
    this.world.free();
  }
}
