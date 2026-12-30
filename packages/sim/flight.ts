import { DefenseId } from '../content/ids';
import { mortarFlight } from '../content';
import type { Point } from '../content/layout';
import { type Arena, type EnemyState, centerOf, at } from './arena';
import { dist2, HZ } from './move';

/** Metres per second for defenses whose shots cross the field instead of landing at once. The heavy
 * ball is slow enough to follow by eye. Lighter bolts stay quick but visible. */
export const shotSpeed: Partial<Record<number, number>> = {
  [DefenseId.SiegeCannon]: 18,
  [DefenseId.BoltTurret]: 50,
  [DefenseId.Ballista]: 40,
};

/** Metres a mortar aims behind the predicted position, inside its 5.2 metre blast. */
const mortarTrail = 3.5;

/** Whole ticks a defense's shot needs to cover a distance in metres. */
export function flightTicks(kind: number, metres: number) {
  const seconds = kind === DefenseId.Mortar ? mortarFlight(metres) : metres / (shotSpeed[kind] ?? Infinity);
  return Math.max(1, Math.round(seconds * HZ));
}

/** Where a walking foe will be after some ticks at its present pace. A foe on its lane turns with the
 * road and halts beside the Heartstone. Any other foe keeps its heading. */
function ahead(a: Arena, foe: EnemyState, ticks: number): Point {
  const v = foe.view;
  const { x, z } = foe.step!;
  const pace = Math.hypot(x, z);
  const lane = a.scene.lanes[v.lane];
  const next = lane?.[foe.waypoint];
  let left = pace * ticks;
  const p = { x: v.x, y: v.y, z: v.z };
  const onRoad =
    !v.flying &&
    next &&
    x * (next.x - v.x) + z * (next.z - v.z) > 0.8 * pace * Math.hypot(next.x - v.x, next.z - v.z);
  if (onRoad) {
    const core = a.scene.objectives[a.scene.routes[v.lane]];
    for (let i = foe.waypoint; i < lane.length && left > 0; i++) {
      const dx = lane[i].x - p.x,
        dz = lane[i].z - p.z;
      const length = Math.hypot(dx, dz);
      let part = Math.min(1, left / Math.max(0.001, length));
      if (core) {
        // Stop the estimate at striking distance, where the foe stops too.
        const gap = Math.hypot(core.x - p.x - dx * part, core.z - p.z - dz * part);
        const reach = foe.reach + 1;
        if (gap < reach) {
          const now = Math.hypot(core.x - p.x, core.z - p.z);
          part *= Math.max(0, Math.min(1, (now - reach) / Math.max(0.001, now - gap)));
          left = 0;
        }
      }
      p.x += dx * part;
      p.z += dz * part;
      left -= length;
    }
  } else {
    p.x += x * ticks;
    p.z += z * ticks;
  }
  if (!v.flying) p.y = a.nav.height(p.x, p.z);
  return p;
}

/** Aim where a walking foe will be when the shot arrives. A foe that turns off its path, stops or is
 * rooted afterwards can still be missed. Aim at its present position if cover hides the point ahead. */
export function intercept(a: Arena, kind: number, origin: Point, foe: EnemyState) {
  const direct = kind !== DefenseId.Mortar;
  const present = direct ? centerOf(foe.view) : at(foe.view);
  const time = (p: Point) => flightTicks(kind, Math.sqrt(dist2(origin, p)));
  let to = present;
  let ticks = time(present);
  const { step } = foe;
  if (!step || (!step.x && !step.z) || foe.stunned || foe.rooted) return { to, ticks };
  for (let i = 0; i < 3; i++) {
    to = at(ahead(a, foe, ticks), present.y - foe.view.y);
    ticks = time(to);
  }
  if (!direct) {
    // Land the shell just behind the leader. It still catches that foe and covers the pack following.
    const x = foe.view.x - to.x,
      z = foe.view.z - to.z;
    const back = Math.min(1, mortarTrail / Math.max(0.001, Math.hypot(x, z)));
    to = { x: to.x + x * back, y: to.y, z: to.z + z * back };
    if (!foe.view.flying) to.y = a.nav.height(to.x, to.z);
  }
  if (direct && !a.physics.clear(origin, to)) return { to: present, ticks: time(present) };
  return { to, ticks };
}
