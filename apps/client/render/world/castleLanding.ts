import { elevation, ford } from '../../../../packages/content/frontier/land';
import { bridgeBank } from '../../../../packages/content/frontier/passages';
import { parts } from '../../../../packages/content/frontier/rules';
import { type M, type Sculpt, at, T, Mat, multiply, sides } from '../core/sculpt';
import type { Stage } from '../core/pipeline';

const { d } = parts.drawbridge;
type Tile = { pose: M; color: number };
const landings = new WeakMap<M, Tile[]>();

/** Fit a shallow apron to the two banks. A deck can start in midair or
 * over a ford, so only dress terrain that actually touches a short end. */
export function bankStones(root: M, seed: number) {
  const tiles: Tile[] = [];
  const height = (u: number, v: number) => {
    const [x, y, z] = at(root, [u, 0, v]);
    return elevation(seed, x, z) - y;
  };
  for (const dir of sides) {
    const run = (dir * d) / 2;
    const [x0, y0, z0] = at(root, [0, 0, run]);
    if (bridgeBank(seed, x0, y0, z0, parts.drawbridge.w, Math.abs(root[2]) > 0.71) == null) continue;
    const rows = dir < 0 ? 2 : 5;
    for (let row = 0; row < rows; row++) {
      const n = [6, 7, 8, 7, 6][row];
      const v = run + dir * (row + 0.5) * 0.55;
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * 0.733;
        const [x, , z] = at(root, [u, 0, v]);
        const y = height(u, v);
        if (ford(seed, x, z) || Math.abs(y) > 0.42) continue;
        const grade = height(u, v + 0.275) - height(u, v - 0.275);
        const cross = height(u + 0.366, v) - height(u - 0.366, v);
        if (Math.abs(grade) > 0.16 || Math.abs(cross) > 0.16) continue;
        const pitch = -Math.atan2(grade, 0.55);
        const roll = Math.atan2(cross, 0.733);
        const trim = !i || i === n - 1;
        const cap = row === 0 && Math.abs(y) < 0.22;
        const shade = trim ? 0x7d818b : [0xbdb7a5, 0xa9a6a2, 0xb8b3a5, 0xaaa79f][(i + row * 3) % 4];
        const rise = (cap ? 0.087 : 0.049) + (trim ? 0.009 : 0);
        const mat = T(u, y + rise, v, 0, pitch, roll);
        tiles.push({ pose: multiply(root, mat), color: shade });
      }
    }
  }
  return tiles;
}
function ashlar(s: Sculpt) {
  s.box([0, -0.092, 0], [0.721, 0.184, 0.539], 0xffffff, Mat.Stone, 0.033);
}

export function approach(stage: Stage, root: M, seed: number) {
  let tiles = landings.get(root);
  if (!tiles) {
    tiles = bankStones(root, seed);
    landings.set(root, tiles);
  }
  for (const { pose, color } of tiles) stage.draw('castle/landing', ashlar, pose, color);
}
