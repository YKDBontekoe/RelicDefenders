import { elevation, type Cell } from '../../../../packages/content/frontier/land';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import { type M, type Recipe, T, clamp, cos, sin, hypot, at, position } from '../core/sculpt';
import type { Wayside } from './waysides';

export interface Verge {
  q: Wayside;
  player?: Cell;
  stage: Stage;
  lens: Director;
  e: Environment;
  seed: number;
  time: number;
  range: number;
}

/** A local z offset is towards the road. Even the two ends of a fence can land
 * on different terrain triangles, so give each post and animal its own footing. */
export function rooted(v: Verge, dx = 0, dz = 0, turn = 0, size = 1) {
  const q = v.q;
  const x = q.x + dx * cos(q.yaw) + dz * sin(q.yaw),
    z = q.z - dx * sin(q.yaw) + dz * cos(q.yaw);
  return T(x, elevation(v.seed, x, z), z, q.yaw + turn, 0, 0, size);
}

/** Tilt low rigid objects onto the signed grade. Sampling both axes in the
 * object's frame keeps the downhill runner on the snow on a diagonal slope. */
export function grounded(seed: number, m: M, width: number, depth: number) {
  const size = m[5],
    yaw = Math.atan2(m[2], m[10]);
  function height(x: number, z: number) {
    const p = at(m, [x, 0, z]);
    return elevation(seed, p[0], p[2]);
  }
  const across = (height(width, 0) - height(-width, 0)) / (2 * width * size);
  const along = (height(0, depth) - height(0, -depth)) / (2 * depth * size);
  const pitch = -Math.atan(along),
    roll = Math.atan(across * cos(pitch));
  return T(...position(m), yaw, pitch, roll, size);
}

export function visible(v: Verge, root: M, radius: number, height: number) {
  const [x, y, z] = v.lens.eye;
  const distance = hypot(x - root[3], z - root[11]);
  if (distance > 9 + radius || y > root[7] + height + 7) return 1;
  if (v.lens.obscuresHero([root[3], root[7] + height * 0.52, root[11]], radius)) return 0;
  return clamp((distance - radius * 0.76) / 1.21);
}

export function prop(v: Verge, key: string, recipe: Recipe, root: M, radius = 1, height = 1.6) {
  const mask = visible(v, root, radius, height);
  if (!mask) return;
  const detail = Number(v.range < (v.e.low ? 13 : 29));
  v.stage.draw('wayside/' + key, recipe, root, 0xffffff, 1, 'opaque', undefined, detail, undefined, mask);
}
