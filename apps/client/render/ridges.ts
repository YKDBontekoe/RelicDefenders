import type { Solid } from '../../../packages/content/layout';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  Mat,
  min,
  max,
  sin,
  cos,
  TAU,
  random,
  lerp,
  tint,
  blend,
  T,
  O,
  sides,
} from './sculpt';
import { tuft } from './landscape';

type Rib = { foot: V; cap: V; n: V };

function rim(q: Solid, d: number): Rib[] {
  const c = q.crest!;
  const u = q.w / 2,
    v = q.d / 2;
  const bottom: V[] = [
    [-u, 0, v],
    [u, 0, v],
    [u, 0, -v],
    [-u, 0, -v],
  ];
  const roof: V[] = [
    [-u + c.west, q.h, v - c.north],
    [u - c.east, q.h, v - c.north],
    [u - c.east, q.h, -v + c.south],
    [-u + c.west, q.h, -v + c.south],
  ];
  const ribs: Rib[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4,
      j = (i + 1) % 4;
    const divisions = max(3, Math.ceil((i % 2 ? q.d : q.w) / (d ? 1.09 : 1.55)));
    for (let k = 0; k < divisions; k++) {
      const n: V = k ? [sin(a), 0, cos(a)] : [sin(a - TAU / 8), 0, cos(a - TAU / 8)];
      ribs.push({
        foot: lerp(bottom[i], bottom[j], k / divisions),
        cap: lerp(roof[i], roof[j], k / divisions),
        n,
      });
    }
  }
  return ribs;
}

/** Crag vertices travel from the rectangular bed to an off-centre
 * summit. The same four insets drive the camera, hero feet and Rapier.
 * Facets below the snow line break into ribs, with no lid across the sky. */
export function ridge(s: Sculpt, r: Region, q: Solid, map: number) {
  const c = q.crest!;
  const h = q.h - c.rise;
  const ice = map === 4,
    green = map === 1 || map === 6,
    rift = map === 9;
  const rock = ice ? 0x526980 : green ? 0x5d6960 : rift ? 0x50335a : 0x684459;
  const seam = ice ? 0x74b7d2 : green ? 0x879277 : rift ? 0xf981fc : 0xb87867;
  const crown = ice ? 0xe8f7ff : green ? r.turf : rift ? 0x9367be : 0xb06e65;
  const flank = ice ? 0x6a8aab : green ? 0x879562 : rift ? 0x594695 : 0x895576;
  const rng = random(Math.round(923 * q.z + 1863 * q.x + q.w * 19));
  const ribs = rim(q, s.detail);
  const rows: V[][] = Array.from({ length: 9 }, () => []);
  for (const [j, { foot, cap, n }] of ribs.entries()) {
    const buff = (p: V, y: number, offset: number): V => [p[0] + n[0] * offset, y, p[2] + n[2] * offset];
    const frost = ice ? 0.12 + 0.51 * rng() : 0.4 + 0.38 * rng();
    const cut = h * (0.24 + 0.202 * rng());
    const ridge = (j % 3 === 0 ? 0.174 : -0.126) + 0.146 * rng();
    const point = (k: number, d: number) => buff(lerp(foot, cap, k), h + c.rise * k, d);
    rows[0].push(buff(foot, -0.063, 0.072));
    rows[1].push(buff(foot, cut, ridge - 0.085));
    rows[2].push(buff(foot, cut + 0.065, ridge + 0.01));
    rows[3].push(buff(foot, h * (0.57 + 0.29 * rng()), ridge));
    rows[4].push(buff(foot, h, ridge));
    rows[5].push(point(frost * 0.59, ridge * 1.38));
    rows[6].push(point(frost, -0.064 + 0.158 * rng()));
    rows[7].push(point(frost + 0.039, ridge * 0.85));
    rows[8].push(cap);
    if (!s.detail && j % 2) continue;
    // Herringbone pressure fractures, leaning with the face of the mountain.
    const tip = point(0.37 + 0.56 * rng(), 0.107);
    const base = buff(foot, 0.03, 0.009);
    const joint = buff(foot, h * 0.73, 0.109);
    const width = 0.136 + rng() * 0.193;
    const shade = tint(rock, 0.947 + 0.371 * rng());
    s.rod(base, joint, width, shade, Mat.Stone, width * 0.764, 5);
    s.rod(joint, tip, width * 0.764, blend(shade, flank, 0.51), Mat.Stone, 0.019, 5);
    if (ice) {
      // Wind-packed snow gathers on the leeward side and fills the
      // hollows between blue buttresses. Small shards grow in clusters.
      const loading = 0.28 + 0.75 * rng();
      s.group(T(...buff(foot, 0, 0.075), Math.atan2(n[0], n[2])), () => {
        const spread = 0.47 + 0.54 * rng();
        s.lathe(
          O,
          [
            [-0.124, spread, loading * 0.68],
            [0.085, spread * 0.844, loading * 0.52],
            [0.292 * loading, spread * 0.523, loading * 0.33, 0.046, -0.076],
            [0.48 * loading, spread * 0.206, 0.094, 0.124, -0.159],
          ],
          0xa0c0d8,
          Mat.Snow,
          7,
          true,
          true,
          0xe7f9ff,
        );
        if (rng() > 0.31) return;
        for (let i = 0; i < 3; i++) {
          const h = loading * (0.64 + rng() * 1.14);
          s.lathe(
            [(i - 1) * 0.178, 0, 0.076],
            [
              [0, 0.12],
              [h * 0.69, 0.113, 0.107, 0.088 * (i - 1), 0.097],
              [h, 0.009, 0.009, 0.186 * (i - 1), 0.144],
            ],
            0x326b89,
            i === 1 ? Mat.Crystal : Mat.Stone,
            5,
            false,
            true,
            0xacefff,
          );
        }
      });
      // Striations climb obliquely to the summit. Interrupted snowfields
      // expose alternating pale and dark bands across adjacent facets.
      if (rng() > 0.44) {
        const k = 0.345 + rng() * 0.32;
        const a = point(k * 0.42, 0.004);
        const b = point(k, 0.19);
        const v = point(k + 0.248, 0.136);
        const cone = 0.173 + 0.194 * rng();
        s.rod(a, b, cone * 0.785, 0x74a7c7, Mat.Stone, cone, 6);
        s.rod(b, v, cone, 0xb7d9e8, Mat.Snow, 0.016, 6);
      }
      const root = buff(foot, h * 0.967, 0.134);
      if (rng() < 0.306)
        for (const d of sides) {
          const scale = (d > 0 ? 0.422 : 0.68) + 0.29 * rng();
          const x = root[0] + n[2] * d * 0.117,
            z = root[2] - n[0] * d * 0.117;
          s.rod(
            [x, root[1], z],
            [x + n[0] * 0.111, root[1] - min(1.33, h * 0.69) * scale, z + n[2] * 0.111],
            d > 0 ? 0.124 : 0.072,
            0x93d9ed,
            Mat.Crystal,
            0.003,
            5,
          );
        }
    } else if (green) {
      const p = point(frost + 0.063, 0.114);
      tuft(s, p, tint(r.tree, 1.16), 0.238 + rng() * 0.155, j + map);
      if (j % 3 === 2) {
        const a = buff(foot, h * 0.95, 0.177);
        for (let i = 0; i < 6; i++) {
          const y = a[1] - i * 0.178;
          s.tri(
            [a[0], y + 0.19, a[2]],
            [a[0] + n[2] * (i % 2 ? 0.321 : -0.321), y, a[2] - n[0] * (i % 2 ? 0.321 : -0.321)],
            [a[0] + n[0] * 0.042, y - 0.189, a[2] + n[2] * 0.042],
            i % 3 ? r.tree : r.leaves,
            Mat.Leaf,
          );
        }
      }
    } else if (j % 3 === 2) {
      const a = buff(foot, h * 0.41, 0.129);
      const color = rift ? 0xe179ff : j % 2 ? 0xff9842 : 0x65cad2;
      for (const d of sides)
        s.group(T(...a, Math.atan2(n[0], n[2]), 0.181, d * 0.513), () =>
          s.crystal(O, 0.125 + rng() * 0.073, 0.66 + rng() * 0.88, color, Mat.Crystal, 5),
        );
    }
  }
  for (const [i, row] of rows.entries()) {
    const j0 = i - 1;
    if (j0 < 0) continue;
    const color = [
      tint(rock, 0.63),
      seam,
      rock,
      tint(flank, 0.746),
      flank,
      blend(flank, crown, 0.27),
      ice ? 0xa9d2ec : seam,
      crown,
    ][j0];
    const mat = ice && j0 === 7 ? Mat.Snow : rift && j0 === 1 ? Mat.Crystal : Mat.Stone;
    for (let j = 0; j < row.length; j++) {
      const k = (j + 1) % row.length;
      const a = rows[j0][j],
        b = rows[j0][k];
      s.tri(a, b, row[k], tint(color, 0.818 + rng() * 0.264), mat);
      s.tri(a, row[k], row[j], tint(color, 0.934 + rng() * 0.247), mat);
    }
  }
  const cap = rows[8];
  const summit: V = [(c.west - c.east) * 0.5, q.h, (c.south - c.north) * 0.5];
  for (let j = 0; j < cap.length; j++)
    s.tri(cap[j], cap[(j + 1) % cap.length], summit, crown, ice ? Mat.Snow : green ? Mat.Floor : Mat.Stone);
}
