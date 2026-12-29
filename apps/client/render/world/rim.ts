import { RegionId } from '../../../../packages/content/ids';
import { fieldEdges, inField } from '../../../../packages/content/footprint';
import type { Layout } from '../../../../packages/content/layout';
import type { Region } from './regions';
import { type Sculpt, Mat, T, O, sin, cos, abs, random, min, tint, sides } from '../core/sculpt';
import { wood, iron } from '../actors/weapons';
import { oak, pine, rockSpire, banner, boulder } from './landscape';

function railing(s: Sculpt, r: Region, map: number, length: number) {
  const high = map === RegionId.CrownOfChains,
    nautical = map === RegionId.LanternQuarry || map === RegionId.GalehookIsles;
  const n = Math.max(1, Math.ceil(length / 3.3));
  const span = length / n,
    h = high ? 1.92 : nautical ? 0.83 : 1.04;
  const tone = nautical ? wood : map === RegionId.AshenFoundry || high ? iron : r.roof;
  const mat = nautical ? Mat.Wood : map === RegionId.AshenFoundry || high ? Mat.Metal : Mat.Stone;
  for (let i = 0; i < n; i++) {
    const x = span * (i + 0.5) - length * 0.5;
    s.group(T(x, 0, -0.18), () => {
      const u = span * 0.5;
      if (nautical) {
        for (const y of [0.42, 0.78]) {
          s.line(
            [
              [-u, y, 0],
              [-u * 0.5, y - 0.11, 0],
              [0, y - 0.139, 0],
              [u * 0.5, y - 0.11, 0],
              [u, y, 0],
            ],
            0.041,
            map === RegionId.GalehookIsles ? 0xd4b885 : iron,
            Mat.Wood,
            5,
          );
        }
      } else {
        for (const y of [h - 0.22, 0.32]) s.box([0, y, 0], [span, 0.122, 0.151], tone, mat);
        if (high)
          for (let k = 0; k < 6; k++) {
            const a = ((k + 0.5) / 6 - 0.5) * span;
            s.box([a, h * 0.5, 0], [0.083, h, 0.09], iron, Mat.Metal);
            s.rod([a, h - 0.1, 0], [a, h + 0.16, 0], 0.139, r.metal, Mat.Brass, 0.01, 4);
          }
        else if (map === RegionId.HollowObservatory || map === RegionId.RiftNexus) {
          for (const d of sides)
            s.rod([u * d, 0.33, 0], [0, h - 0.23, 0], 0.062, r.metal, Mat.Brass, 0.064, 5);
        }
      }
      s.box([-u, h / 2, 0], [0.23, h, 0.235], tone, mat);
      s.box([-u, h - 0.04, 0], [0.305, 0.098, 0.31], r.metal, Mat.Brass);
      if (i % 3 === 0) {
        s.crystal([-u, h + 0.13, 0], 0.12, 0.243, r.light, Mat.Window);
        if (map === RegionId.GalehookIsles && length > 5 && i === 0) {
          s.rod([-u, 0, 0], [-u, 3.8, 0], 0.077, wood, Mat.Wood, 0.047);
          banner(s, [-u + 0.35, 3.31, 0.04], 0, r.cloth, 1.63, 0.66, r.metal);
        }
      }
    });
  }
}

/** The cut face descends below each exposed edge. A thin lip, rope or
 * railing follows the true movement boundary, including the sides of bays. */
export function shoreline(s: Sculpt, r: Region, scene: Layout, map: number, overhead: boolean) {
  const rng = random(129 + map);
  for (const { x, z, length, yaw } of fieldEdges(scene)) {
    const half = length * 0.5;
    const portals = scene.lanes
      .map(([a]) => [
        (a.x - x) * cos(yaw) - (a.z - z) * sin(yaw),
        (a.x - x) * sin(yaw) + (a.z - z) * cos(yaw),
      ])
      .filter(([along, depth]) => abs(depth) < 0.01 && abs(along) < half + 0.01)
      .map(([v]) => v)
      .sort((a, b) => a - b);
    const natural = map === RegionId.VerdantRuins || map === RegionId.FrostveilPass;
    s.group(T(x, 0, z, yaw), () => {
      const rock =
        map === RegionId.GalehookIsles ||
        map === RegionId.VerdantRuins ||
        map === RegionId.FrostveilPass ||
        map === RegionId.LanternQuarry;
      const stone = tint(r.stone, 0.687);
      s.box([0, -1.62, 0], [length, 3.22, 0.25], stone, Mat.Stone);
      s.box(
        [0, -0.206, -0.12],
        [length, 0.464, 0.415],
        map === RegionId.FrostveilPass ? 0xdeedff : r.trim,
        map === RegionId.FrostveilPass ? Mat.Snow : Mat.Stone,
      );
      if (!rock) s.box([0, -0.63, -0.121], [length, 0.085, 0.38], r.metal, Mat.Brass);
      let left = -half;
      for (const gate of [...portals, half + 2.86]) {
        const end = min(gate - 2.86, half);
        const w = end - left,
          mid = left + w * 0.5;
        left = gate + 2.86;
        if (w < 0.18) continue;
        if (overhead) {
          s.box([mid, 0.06, -0.02], [w, 0.105, 0.325], r.roof, Mat.Stone);
          continue;
        }
        if (!natural) s.group(T(mid, 0, 0), () => railing(s, r, map, w));
        const count = Math.ceil(w / (natural ? 2.16 : 4.1)),
          spacing = w / count;
        for (let i = 0; i < count; i++) {
          const p = mid + (i - (count - 1) * 0.5) * spacing;
          if (natural) {
            boulder(
              s,
              [p, 0, -0.53],
              0.6 + rng() * 0.49,
              map === RegionId.FrostveilPass ? 0xb7d4ee : r.stone,
              i + 33,
            );
            // Test the neighbouring bank too. At a short bend a tree set
            // outside one edge can otherwise grow through an adjacent road.
            const distance = map === RegionId.VerdantRuins ? 4.7 : 2.58;
            const tx = x + cos(yaw) * p - sin(yaw) * distance;
            const tz = z - sin(yaw) * p - cos(yaw) * distance;
            if (
              (map === RegionId.FrostveilPass ? i % 8 === 4 : i % 3 !== 1) &&
              spacing > 1.3 &&
              !inField(scene, tx, tz, map === RegionId.VerdantRuins ? -3.88 : -2.3)
            )
              s.group(T(p, -0.77, -distance), () => {
                if (map === RegionId.VerdantRuins) {
                  boulder(s, [0, -1.47, 0.863], 2.837, r.stone, i);
                  oak(s, 5.2 + rng() * 3.74, rng() < 0.7 ? r.tree : r.leaves, i + 27, true);
                } else {
                  rockSpire(s, O, 1.95, 6 + 6 * rng(), 0x7794ad, true, i + 29);
                  boulder(s, [0.93, -0.271, 0.848], 1.35, 0xacc7dd, i);
                  s.group(T(0.93, 0.212, 0.848), () => pine(s, 5.2, r.tree, true, i, true));
                }
              });
          }
          if (rock) {
            const h = map === RegionId.FrostveilPass ? 19 + rng() * 12 : 4 + rng() * 5;
            if (map === RegionId.FrostveilPass)
              rockSpire(s, [p, -35, -1.45], 3.517, 29 + rng() * 6.311, r.stone, true, i + 47);
            s.lathe(
              [p, -h - 0.55, 0.11],
              [
                [-0.22, 0.16],
                [h * 0.46, 1.25, 1.124],
                [h, min(spacing * 0.68, 2.1), 0.966],
              ],
              stone,
              Mat.Stone,
              7,
            );
          } else {
            s.box([p, -2.24, -0.05], [0.851, 4.35, 0.67], r.roof, Mat.Masonry);
            s.box([p, -1.16, -0.052], [1.04, 0.19, 0.81], r.trim, Mat.Stone);
            if (map === RegionId.HollowObservatory || map === RegionId.RiftNexus)
              s.crystal([p, -3.15, -0.435], 0.238, 1.73, r.light, Mat.Crystal);
          }
        }
      }
    });
  }
}
