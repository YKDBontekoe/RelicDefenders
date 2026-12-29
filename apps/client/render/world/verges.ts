import { RegionId } from '../../../../packages/content/ids';
import { inField } from '../../../../packages/content/footprint';
import { beneath, floorAt, waterAt, type Layout } from '../../../../packages/content/layout';
import type { Director } from '../core/camera';
import { clearOfDevices, boulder } from './landscape';
import { inMillChannel } from './mill';
import { roadDistance } from './paving';
import type { Stage } from '../core/pipeline';
import type { Region } from './regions';
import { type M, type Sculpt, type V, Mat, T, TAU, sin, cos, random, blend, tint } from '../core/sculpt';
import { isTerrace, terraceAt } from './terraces';

interface Patch {
  root: M;
  kind: number;
}

/** Sample the path shoulders in fixed world cells. A new lane or a switch
 * can suppress a patch without consuming a neighbour's random numbers. */
export function vergeSites(scene: Layout, map: number): Patch[] {
  const edge = roadDistance(scene, map);
  const patches: Patch[] = [];
  const radius = 0.62;
  const step = 1.073;
  const cells = Math.floor(scene.bounds / step);
  const walls = scene.solids.filter((q) => !isTerrace(q) && q.y === 0);
  for (let i = -cells; i < cells; i++)
    for (let j = -cells; j < cells; j++) {
      const rng = random((i * 137 + j) * 114067 + 1913 + map);
      const x = (i + rng()) * step,
        z = (j + rng()) * step;
      const d = edge(x, z);
      if (d < 0.92 || d > 3.32 || (d > 1.653 && rng() < 0.57)) continue;
      if (
        !inField(scene, x, z, radius) ||
        !clearOfDevices(scene, x, z, radius) ||
        waterAt(scene, x, z, radius) ||
        (map === RegionId.BrasswaterMill && inMillChannel(x, z, radius + 0.19))
      )
        continue;
      if (
        walls.some((q) => beneath(q, x, z, radius)) ||
        scene.objectives.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 18.1)
      )
        continue;
      const surface = terraceAt(scene, x, z);
      if (surface?.grade || (surface && !beneath(surface, x, z, -radius))) continue;
      if (!surface && scene.solids.some((q) => isTerrace(q) && beneath(q, x, z, radius))) continue;
      const y = surface ? floorAt(surface, x, z) : 0;
      const size = 0.586 + 0.408 * rng();
      patches.push({ root: T(x, y, z, TAU * rng(), 0, 0, size), kind: Math.floor(6 * rng()) });
    }
  return patches;
}

export function vergePatch(s: Sculpt, r: Region, map: number, kind: number) {
  const rng = random(0x3712 + kind);
  const snow = map === RegionId.FrostveilPass;
  const base = blend(r.tree, r.turf, 0.458);
  const shoot = blend(base, snow ? 0xb6e5fc : 0xe9ed69, 0.593);
  const stone = blend(r.stone, r.trim, 0.347);
  if (snow || kind % 2 === 0) {
    boulder(s, [-0.124, -0.019, 0], 0.156 + kind * 0.011, stone, kind);
    if (s.detail) boulder(s, [0.069, -0.007, 0.128], 0.092, stone, kind + 11);
    if (snow) {
      s.oval([-0.124, 0.098, 0], [0.173, 0.089, 0.183], 0xc1dbed, Mat.Snow, 6, 3, false, 0xf2f9ff);
      if (kind < 3) return;
    }
  }
  const flower = [0xffd675, 0xfffcdd, 0xf99666, 0xffe184, 0xf4afc9, 0xc7bdff][kind];
  for (let i = 0; i < (s.detail ? 7 : 4); i++) {
    const a = (TAU * i) / 7;
    const d = 0.109 + 0.249 * rng();
    const x = sin(a) * d,
      z = cos(a) * d;
    const h = (snow ? 0.098 : 0.146) + 0.167 * rng();
    const color = tint(base, 0.61 + 0.271 * rng());
    for (let k = 0; k < 6; k++) {
      const b = k * 2.39 + 0.541 * i;
      const lean = 0.099 + 0.078 * rng();
      const dx = 0.048 * cos(b),
        dz = 0.048 * sin(b);
      const root: V = [x + sin(b) * 0.051, -0.012, z + cos(b) * 0.051];
      const tip: V = [x + sin(b) * lean, h * (0.39 + 0.439 * rng()), z + cos(b) * lean];
      const mid: V = [x + sin(b) * lean * 0.49, tip[1] * 0.673, z + cos(b) * lean * 0.49];
      s.quad(
        root,
        [mid[0] - dx, mid[1], mid[2] + dz],
        tip,
        [mid[0] + dx, mid[1], mid[2] - dz],
        color,
        Mat.Grass,
        undefined,
        blend(shoot, base, rng() * 0.671),
      );
    }
    if (!snow && kind % 3 !== 0 && i % 2 === 0) {
      const bud: V = [x + 0.056, h, z];
      s.tri([x - 0.017, 0, z], [x + 0.017, 0, z], bud, base, Mat.Grass);
      const radius = 0.048 + 0.018 * rng();
      for (let j = 0; j < 5; j++) {
        const b = (TAU * j) / 5;
        s.tri(
          bud,
          [bud[0] + sin(b) * radius, h + 0.037, z + cos(b) * radius],
          [bud[0] + sin(b + 1.123) * radius, h + 0.019, z + cos(b + 1.123) * radius],
          flower,
          Mat.Leaf,
        );
      }
    }
  }
}

const sites = new WeakMap<Layout, Patch[]>();

export function wayside(stage: Stage, lens: Director, r: Region, map: number, low: boolean) {
  if (
    map !== RegionId.EmberfallKeep &&
    map !== RegionId.VerdantRuins &&
    map !== RegionId.BrasswaterMill &&
    map !== RegionId.FrostveilPass &&
    map !== RegionId.GalehookIsles
  )
    return;
  const scene = lens.layout;
  let patches = sites.get(scene);
  if (!patches) {
    patches = vergeSites(scene, map);
    sites.set(scene, patches);
  }
  const far = low ? 20 : 32;
  const [x, y, z] = lens.eye;
  for (const { root, kind } of patches) {
    const dx = root[3] - x,
      dy = root[7] - y,
      dz = root[11] - z;
    const distance = dx * dx + dy * dy + dz * dz;
    if (distance > far * far || lens.forward[0] * dx + lens.forward[1] * dy + lens.forward[2] * dz < -0.83)
      continue;
    stage.draw(
      'verge/' + map + '/' + kind,
      (s) => vergePatch(s, r, map, kind),
      root,
      0xffffff,
      1,
      'opaque',
      undefined,
      low ? 0 : 1,
    );
  }
}
