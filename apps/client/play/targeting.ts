import { enemies, maps, weapons } from '../../../packages/content';
import type { Point } from '../../../packages/content/layout';
import { dist2 } from '../../../packages/sim/move';
import type { Enemy, Player } from '../../../packages/sim/types';

export type Sight = (from: Point, to: Point) => boolean;
type Camera = { yaw: number; pitch: number };
export function aimCenter(foe: Enemy): Point {
  const shape = foe.boss >= 0 ? maps[foe.boss] : enemies[foe.kind];
  return { x: foe.x, y: foe.y + (shape?.height ?? 1.8) * 0.55, z: foe.z };
}
function source(p: Player): Point {
  return { x: p.x, y: p.y + (p.state === 'down' ? 0.65 : 1.35), z: p.z };
}
function reach(p: Player) {
  const hero = p.deck[p.active],
    gun = weapons[hero.weapons[hero.weapon]];
  return gun.melee ? 9 : Math.min(96, gun.range);
}
export function lockable(foe: Enemy, p: Player, clear: Sight) {
  if (foe.hidden || foe.hp <= 0) return false;
  const from = source(p),
    to = aimCenter(foe);
  return dist2(from, to) <= reach(p) ** 2 && clear(from, to);
}

/** Manual lock favours the current view. Automatic melee assistance stays in front. */
export function selectTarget(foes: Enemy[], p: Player, camera: Camera, clear: Sight, meleeAssist = false) {
  const from = source(p),
    range = reach(p);
  const x = Math.sin(camera.yaw) * Math.cos(camera.pitch),
    y = Math.sin(camera.pitch),
    z = Math.cos(camera.yaw) * Math.cos(camera.pitch);
  let best = Infinity,
    chosen: Enemy | undefined;
  for (const foe of foes) {
    if (foe.hp <= 0 || foe.hidden) continue;
    const dest = aimCenter(foe),
      d = Math.sqrt(dist2(from, dest));
    if (d > range || d < 0.05) continue;
    const facing = ((dest.x - from.x) * x + (dest.y - from.y) * y + (dest.z - from.z) * z) / d;
    if (meleeAssist && facing < 0.32) continue;
    const score = d / range + (1 - facing) * (meleeAssist ? 0.42 : 1.35);
    if (score >= best || !clear(from, dest)) continue;
    chosen = foe;
    best = score;
  }
  return chosen;
}
export function aimAngles(p: Player, target: Enemy): Camera {
  const to = aimCenter(target),
    from = source(p);
  const dx = to.x - from.x,
    dz = to.z - from.z;
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(to.y - from.y, Math.hypot(dx, dz)) };
}
