import type * as Rapier from '@dimforge/rapier3d-compat';
import type { Layout, Point } from '../content/layout';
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

/** Static collision proxies for weapons, visibility and projectile sweeps. */
export class Geometry {
  readonly world: Rapier.World;
  constructor(scene: Layout) {
    if (!engine) throw Error('Call await initPhysics() before creating a mission.');
    const { World, ColliderDesc } = engine;
    this.world = new World({ x: 0, y: -24, z: 0 });
    this.world.timestep = 1 / 30;
    this.world.createCollider(
      ColliderDesc.cuboid(scene.bounds, 0.5, scene.bounds).setTranslation(0, -0.5, 0),
    );
    for (const s of scene.solids) {
      const x = s.w / 2,
        z = s.d / 2,
        h = s.h;
      const shape =
        s.kind === 'ramp'
          ? ColliderDesc.convexHull(
              new Float32Array([-x, 0, -z, x, 0, -z, -x, 0, z, x, 0, z, -x, h, z, x, h, z]),
            )
          : ColliderDesc.cuboid(x, h / 2, z);
      if (!shape) throw Error('Bad collider for ' + s.kind);
      this.world.createCollider(shape.setTranslation(s.x, s.kind === 'ramp' ? s.y : s.y + h / 2, s.z));
    }
    // Static broad phase is populated once. Dynamic targets use their own swept hit volumes.
    this.world.step();
  }
  trace(from: Point, dir: Point, range: number) {
    const ray = new engine!.Ray(from, dir);
    const impact = this.world.castRayAndGetNormal(ray, range, true);
    return impact
      ? { point: plus(from, dir, impact.timeOfImpact), normal: impact.normal, t: impact.timeOfImpact }
      : null;
  }
  clear(from: Point, to: Point) {
    const ray = new engine!.Ray(from, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
    return !this.world.castRay(ray, 0.998, true);
  }
  free() {
    this.world.free();
  }
}
