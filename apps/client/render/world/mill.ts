import { innerBounds } from '../../../../packages/content/layout';
import { type Sculpt, Mat, T, PI, sides } from '../core/sculpt';
import type { Region } from './regions';
import { wood, brass, iron } from '../actors/weapons';

// Brasswater's channels are shallow wetting strips in tickMap, separate
// from the bridge canals in Layout.water. The floor stays walkable.
const offset = 7,
  halfWidth = 3,
  cross = -2,
  halfDepth = 2.8;
const south = cross - halfDepth,
  north = cross + halfDepth;
const inner = offset - halfWidth,
  outer = offset + halfWidth;

export function inMillChannel(x: number, z: number, margin: number) {
  if (Math.max(Math.abs(x), Math.abs(z)) > innerBounds(2) + margin) return false;
  return Math.abs(Math.abs(x) - offset) < halfWidth + margin || Math.abs(z - cross) < halfDepth + margin;
}

/** Split the timber caps at each junction, with exactly one water
 * surface through it. The seams coincide at all four corners. */
export function millChannels(s: Sculpt, b: number, active: boolean, r: Region) {
  const water = active ? 0x4951c3 : 0x2091a5;
  const light = active ? 0xafa1ff : r.light;
  const y = 0.04;
  const channel = (left: number, right: number, near: number, far: number) => {
    s.quad([left, y, near], [left, y, far], [right, y, far], [right, y, near], water, Mat.Channel);
  };
  const lip = (x: number, z: number, length: number, across: boolean) => {
    s.group(T(x, 0, z, across ? PI * 0.5 : 0), () => {
      s.box([0, 0.021, 0], [0.186, 0.076, length], wood, Mat.Wood, 0.011);
      s.box([0, 0.065, 0], [0.047, 0.015, length], light, Mat.Light);
      const count = Math.ceil(length / 4.7);
      if (!s.detail) return;
      for (let j = 1; j < count; j++) {
        const along = length * (j / count - 0.5);
        s.box([0, 0.045, along], [0.253, 0.069, 0.112], brass, Mat.Brass);
      }
    });
  };
  for (const [left, right] of [
    [-b, -outer],
    [-inner, inner],
    [outer, b],
  ]) {
    channel(left, right, south, north);
    for (const z of [south - 0.093, north + 0.093]) lip((left + right) * 0.5, z, right - left, true);
  }
  for (const x of [-offset, offset]) {
    channel(x - halfWidth, x + halfWidth, south, north);
    for (const [near, far] of [
      [-b, south],
      [north, b],
    ]) {
      channel(x - halfWidth, x + halfWidth, near, far);
      for (const d of sides) lip(x + (halfWidth + 0.093) * d, (near + far) * 0.5, far - near, false);
    }
    for (const d of sides)
      for (const z of [south - 0.171, north + 0.171]) {
        const u = x + d * (halfWidth + 0.171);
        s.cylinder([u, 0.043, z], 0.234, 0.098, iron, Mat.Metal, 8, 0.183);
        s.cylinder([u, 0.098, z], 0.182, 0.032, brass, Mat.Brass, 8, 0.137);
        s.cylinder([u, 0.119, z], 0.108, 0.033, light, Mat.Light, 8);
      }
  }
}
