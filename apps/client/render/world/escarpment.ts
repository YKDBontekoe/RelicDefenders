import { RegionId } from '../../../../packages/content/ids';
import type { TerraceEdge } from './terraces';
import type { Region } from './regions';
import { type V, type Sculpt, Mat, max, min, mix, tint, random, sides, sin } from '../core/sculpt';

type Section = { x: number; top: number; base: number };
const reach = (p: Section) => max(0, p.top - p.base);
const at = (p: Section, u: number, z: number): V => [p.x, mix(p.base, p.top, u), z];
const down = (p: Section, h: number, z: number): V => [p.x, p.top - min(reach(p), h), z];

function crystalSeam(s: Sculpt, p: Section, rib: number, pigment: number, rng: () => number) {
  const { x, base } = p;
  const height = reach(p);
  const offset = height * (0.18 + rng() * 0.247);
  const h = min(height - offset - 0.389, 0.398 + 1.347 * rng());
  const span = 0.097 + rng() * 0.119;
  // Split, broken and faceted ore. Stagger the short satellite crystal.
  for (const side of sides) {
    const length = h * (side > 0 ? 0.514 : 1);
    const size = span * (side > 0 ? 0.68 : 1);
    s.lathe(
      [x + side * 0.169, base + offset, 0.177],
      [
        [0, size * 0.673, 0.108],
        [length * 0.273, size, 0.13, side * 0.067, 0.046],
        [length * 0.684, size * 0.81, 0.116, side * 0.113, 0.079],
        [length, 0.006, 0.003, side * 0.151, 0.15],
      ],
      tint(rib, 0.436),
      side === 1 ? Mat.Stone : Mat.Crystal,
      5,
      false,
      true,
      pigment,
    );
  }
}

/** Irregular outcrops meet the exact edge of the playable top. The banks
 * below the lip are a single strip, so even a tapered ramp has no holes. */
function cliff(s: Sculpt, edge: TerraceEdge, r: Region, map: number) {
  const ice = map === RegionId.FrostveilPass,
    mine = map === RegionId.LanternQuarry,
    voidstone = map === RegionId.RiftNexus;
  const rock = ice
    ? 0x5377a0
    : mine
      ? 0x705272
      : voidstone
        ? 0x503571
        : map === RegionId.GalehookIsles
          ? 0x827565
          : 0x5d7158;
  const cap = ice ? 0xd4eafa : mine ? r.stone : voidstone ? 0x7d57a4 : r.turf;
  const seam = ice ? 0x83c1e3 : mine ? 0xab695e : voidstone ? 0xa05ddb : 0x809262;
  const count = Math.ceil(edge.length / (s.detail ? 1.376 : 2.069));
  const rng = random(Math.round(edge.x * 997 + edge.z * 1613 + edge.yaw * 143));
  let previous: V[] = [];
  for (let i = 0; i <= count; i++) {
    const end = i === 0 || i === count;
    const t = (i + (end ? 0 : (rng() - 0.5) * 0.394)) / count;
    const x = edge.length * (t - 0.5);
    const top = mix(...edge.top, t),
      base = mix(...edge.foot, t) - 0.051;
    const p = { x, top, base };
    const amount = min(1, reach(p) * 0.632, edge.length * 0.67);
    const depth = end ? 0 : (0.036 + rng() * 0.228) * amount;
    const fault = 0.285 + 0.298 * rng();
    const crown = top - min(0.082 + 0.185 * rng(), reach(p) * 0.143);
    const rows: V[] = [
      [x, base, depth * 0.393],
      at(p, fault, depth),
      at(p, fault + 0.038, depth * 0.541),
      at(p, fault + 0.115, depth * 0.686),
      [x, crown, depth * 0.855],
      [x, top, 0],
    ];
    if (i > 0) {
      const strength = 0.823 + rng() * 0.412;
      const colors = [
        tint(rock, 0.566),
        tint(rock, 0.829),
        tint(seam, 0.822 + rng() * 0.263),
        tint(rock, 0.723),
        rock,
        cap,
      ];
      for (let j = 0; j < rows.length - 1; j++) {
        s.quad(
          previous[j],
          rows[j],
          rows[j + 1],
          previous[j + 1],
          tint(colors[j], strength),
          Mat.Stone,
          undefined,
          tint(colors[j + 1], strength),
        );
      }
    }
    previous = rows;
    if (end || reach(p) < 0.88) continue;
    // Slanted spurs break up the strata. Their root stays partway in the
    // bank and their tip stays below the grade even on a steep descent.
    const rib = ice ? 0x659bc7 : mine ? 0x93676e : voidstone ? 0x7d52a8 : 0x788468;
    const width = min(x + edge.length * 0.5, edge.length * 0.5 - x, 0.29 + 0.483 * rng());
    const height = reach(p);
    const tip = min(top - 0.283, base + height * (0.484 + 0.474 * rng()));
    const lean = (rng() - 0.5) * 0.371;
    const crest = tint(rib, 0.871 + 0.432 * rng());
    if (i % 3 || rng() > 0.48) {
      s.lathe(
        [x, base, 0.004],
        [
          [0, width, 0.237],
          [height * 0.316, width * 0.772, 0.292, lean * 0.21],
          [(tip - base) * 0.921, width * 0.61, 0.207, lean],
          [tip - base, width * 0.36, 0.156, lean * 0.76],
        ],
        tint(rock, 0.607),
        Mat.Stone,
        6,
        false,
        true,
        crest,
      );
    }
    if (!s.detail || reach(p) < 1.351 || rng() > 0.591) continue;
    if (ice) {
      for (const side of sides) {
        const w = 0.074 + rng() * 0.114;
        const length = min(0.357 + 1.052 * rng(), height * 0.738);
        s.rod(
          [x + side * 0.121, crown - 0.138, 0.123],
          [x + side * 0.127, crown - length, 0.326],
          w,
          side > 0 ? 0xb7e6fb : 0x7cb6d9,
          side > 0 ? Mat.Crystal : Mat.Stone,
          0.005,
          5,
        );
      }
    } else if (mine || voidstone) {
      const pigment = voidstone ? 0xba77f3 : i % 3 === 0 ? 0x67c2e9 : 0xff9a54;
      crystalSeam(s, p, rib, pigment, rng);
    } else {
      const length = min(0.369 + 1.11 * rng(), height * 0.744);
      const n = Math.ceil(length / 0.139);
      for (let j = 0; j < n; j++) {
        const side = j % 2 ? 1 : -1;
        const px = x - 0.117 * sin(0.88 * j),
          y = crown - (length * j) / n;
        const size = mix(0.251, 0.102, j / n);
        s.tri(
          [px - 0.045, y + 0.021, 0.176],
          [px + side * size, y - 0.055, 0.261],
          [px + side * 0.087, y - size * 1.11, 0.283],
          j % 3 ? tint(r.tree, 1.396) : r.leaves,
          Mat.Leaf,
        );
      }
    }
  }
}

function retainingWall(s: Sculpt, a: Section, b: Section, r: Region, map: number) {
  const timber = map === RegionId.BrasswaterMill,
    brass = map === RegionId.HollowObservatory,
    iron = map === RegionId.AshenFoundry || map === RegionId.CrownOfChains;
  const c = timber ? 0x633f31 : iron ? 0x424054 : r.stone;
  const edge = timber ? 0xba7b42 : iron ? 0x905848 : brass ? r.metal : r.trim;
  const coat = timber ? Mat.Wood : map === RegionId.AshenFoundry ? Mat.Metal : Mat.Masonry;
  const trim = timber ? Mat.Wood : iron || brass ? Mat.Brass : Mat.Stone;
  // The cut face is solid even on the timber docks. Only relief extends
  // past the collider and the cap finishes flush with the walkable top.
  s.quad(at(a, 0, 0), at(b, 0, 0), at(b, 1, 0), at(a, 1, 0), tint(c, 0.529), coat, undefined, c);
  if (max(reach(a), reach(b)) < 0.291) return;
  s.quad(
    down(a, 0.284, 0.064),
    down(b, 0.284, 0.064),
    down(b, 0.068, 0.064),
    down(a, 0.068, 0.064),
    tint(edge, 0.67),
    trim,
    undefined,
    edge,
  );
  s.quad(down(a, 0.068, 0.064), down(b, 0.068, 0.064), down(b, 0, 0), down(a, 0, 0), edge, trim);
  if (!s.detail || b.x - a.x < 0.776) return;
  const left = reach(a),
    right = reach(b);
  if (min(left, right) > 0.84) {
    s.quad(
      down(a, 0.466, 0.016),
      down(b, 0.466, 0.016),
      down(b, 0.411, 0.016),
      down(a, 0.411, 0.016),
      edge,
      trim,
    );
  }
  if (min(left, right) < 1.029) return;
  if (timber) {
    const l: V = [a.x + 0.083, a.base + 0.271, 0.051],
      h: V = [b.x - 0.083, b.top - 0.43, 0.051];
    s.rod(l, h, 0.093, 0x875332, Mat.Wood, 0.093, 4);
    s.rod(
      [b.x - 0.083, b.base + 0.278, 0.07],
      [a.x + 0.083, a.top - 0.442, 0.07],
      0.086,
      0x97633f,
      Mat.Wood,
      0.086,
      4,
    );
  } else if (map === RegionId.AshenFoundry) {
    const y = min(a.top, b.top) - 0.53;
    const base = max(a.base, b.base) + 0.317;
    if (y - base > 0.517) {
      const x = (a.x + b.x) / 2;
      for (let i = -1; i <= 1; i++)
        s.box(
          [x + 0.181 * i, (y + base) / 2, 0.019],
          [0.096, y - base, 0.032],
          i === 0 ? 0xff9446 : 0xdb5e2e,
          Mat.Window,
        );
    }
  } else if (brass) {
    const mid = (a.x + b.x) * 0.5;
    const h = mix(a.top, b.top, 0.5) - 0.361;
    const y = mix(a.base, b.base, 0.5) + 0.038;
    if (h - y > 0.5) {
      s.cylinder([mid, (y + h) / 2, 0.041], 0.151, h - y, c, Mat.Stone, 7);
      s.cylinder([mid, h, 0.041], 0.207, 0.205, r.metal, Mat.Brass, 7);
      s.cylinder([mid, y, 0.041], 0.209, 0.151, r.trim, Mat.Stone, 7);
    }
  }
  if (!brass && left > 1.113) {
    const h = a.top - 0.326;
    const x = a.x + 0.161;
    const y = a.base;
    const width = iron ? 0.231 : 0.277;
    s.box(
      [x, (y + h) / 2, 0.046],
      [width, h - y, 0.187],
      c,
      timber ? Mat.Wood : iron ? Mat.Metal : Mat.Stone,
    );
    s.box([x, h - 0.088, 0.062], [width + 0.067, 0.146, 0.219], edge, trim);
    if (iron) s.cylinder([x, h - 0.291, 0.147], 0.054, 0.051, edge, Mat.Brass, 6);
  }
}

export function escarpment(s: Sculpt, edge: TerraceEdge, r: Region, map: number) {
  if (
    map === RegionId.VerdantRuins ||
    map === RegionId.LanternQuarry ||
    map === RegionId.FrostveilPass ||
    map === RegionId.GalehookIsles ||
    map === RegionId.RiftNexus
  ) {
    cliff(s, edge, r, map);
    return;
  }
  const count = Math.ceil(edge.length / 2.739);
  const section = (i: number): Section => ({
    x: edge.length * (i / count - 0.5),
    top: mix(...edge.top, i / count),
    base: mix(...edge.foot, i / count) - 0.048,
  });
  for (let i = 0; i < count; i++) retainingWall(s, section(i), section(i + 1), r, map);
}
