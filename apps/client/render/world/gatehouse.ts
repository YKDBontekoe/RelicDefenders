import type { Region } from './regions';
import { type V, type Sculpt, Mat, O, T, TAU, PI, cos, sin, sides, blend, tint } from '../core/sculpt';
import { brass, edge, iron, ink } from '../actors/weapons';
import { banner, turret } from './landscape';

const amber = 0xffb94d;
const garnet = 0xac2540;
const bronze = 0xa26232;

// The high gate stands on the far side of the northern wall. The smaller
// vault springs from the existing Armory piers, under its walkable roof.
export const dial: V = [0, 12.26, 0.6];
export const dialRadius = 1.87;
export const towerX = 7.042;
export const poleHeight = 19.96;

export function arch(s: Sculpt, span: number, rise: number, band: number, depth: number, color: number) {
  const count = 21;
  const point = (angle: number, w: number, z: number): V => [
    (span + band * w) * cos(angle),
    (rise + band * w) * sin(angle),
    z,
  ];
  for (let i = 0; i < count; i++) {
    const a = (i * PI) / count;
    const b = ((i + 1) * PI) / count;
    const key = i === (count - 1) / 2;
    const z = depth + (key ? 0.049 : 0);
    const c = tint(color, i % 2 ? 0.91 : 1.05);
    const face = (
      from: number,
      to: number,
      offset: number,
      pigment: number,
      mat: typeof Mat.Stone | typeof Mat.Brass,
    ) =>
      s.quad(
        point(a, from, offset),
        point(a, to, offset),
        point(b, to, offset),
        point(b, from, offset),
        pigment,
        mat,
      );
    face(0, 1, -depth, c, Mat.Stone);
    face(0, 1, z, tint(c, 0.56), Mat.Stone);
    // A continuous brass arris and individually bedded voussoirs.
    face(0.06, 0.16, z + 0.01, brass, Mat.Brass);
    face(0.89, 0.97, z + 0.01, bronze, Mat.Brass);
    s.quad(
      point(a + 0.004, 0.19, z + 0.012),
      point(a + 0.004, 0.85, z + 0.012),
      point(b - 0.004, 0.85, z + 0.012),
      point(b - 0.004, 0.19, z + 0.012),
      key ? brass : c,
      Mat.Stone,
    );
    for (const w of [0, 1])
      s.quad(
        point(a, w, -depth),
        point(b, w, -depth),
        point(b, w, z),
        point(a, w, z),
        tint(c, w ? 1 : 0.68),
        Mat.Stone,
      );
    if (key)
      for (const t of [a, b])
        s.quad(point(t, 0, depth), point(t, 1, depth), point(t, 1, z), point(t, 0, z), bronze, Mat.Brass);
  }
}

// A glazier's lancet, repeated across the lantern galleries.
export function lancet(
  s: Sculpt,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: number,
  depth = w,
) {
  s.group(T(x, y, z, 0, 0, 0, w, h, depth), () => {
    const pane = (half: number, bottom: number, tip: number, depth: number, c: number, lit: boolean) => {
      const mat = lit ? Mat.Window : Mat.Stone;
      const a: V = [-half, 0.74, depth],
        b: V = [half, 0.74, depth];
      s.quad([-half, bottom, depth], [half, bottom, depth], b, a, c, mat);
      s.tri(a, b, [0, tip, depth], c, mat);
    };
    pane(0.52, 0, 1.04, 0.008, ink, false);
    pane(0.346, 0.076, 0.929, 0.042, color, true);
    if (s.detail) {
      s.box([0, 0.408, 0.067], [0.067, 0.691, 0.059], iron, Mat.Metal);
      s.box([0, 0.56, 0.067], [0.733, 0.041, 0.058], iron, Mat.Metal);
    }
    s.box([0, 0, 0.025], [1.23, 0.079, 0.358], 0xe2c393, Mat.Stone);
  });
}

export function watchtower(s: Sculpt, r: Region) {
  const stone = blend(r.stone, 0xd7c2ad, 0.42);
  const trim = blend(r.trim, 0xf5ddb7, 0.45);
  const slate = blend(r.roof, 0x18477c, 0.48);
  // Keep the twelve flat faces aligned with their windows in both LODs.
  const sidesCount = s.detail ? 12 : 21;
  const course = (h: number, radius: number, thick: number, c: number, metal = false) =>
    s.lathe(
      [0, h, 0],
      [
        [-thick / 2, radius],
        [thick / 2, radius],
      ],
      c,
      metal ? Mat.Brass : Mat.Stone,
      sidesCount,
      false,
      true,
      c,
      PI / 12,
    );
  s.lathe(
    O,
    [
      [0, 2.95],
      [5.3, 2.71],
      [5.94, 2.46],
      [10.27, 2.46],
      [11.28, 2.96],
      [11.76, 2.96],
      [11.99, 2.46],
      [14.12, 2.46],
    ],
    tint(stone, 0.67),
    Mat.Masonry,
    sidesCount,
    false,
    true,
    stone,
    PI / 12,
  );
  for (const y of [5.82, 10.17, 13.87]) course(y, 2.62, 0.286, trim);
  for (const y of [6.04, 10.37, 13.67]) course(y, 2.536, 0.111, brass, true);
  course(11.18, 3.015, 0.29, trim);
  course(11.38, 3.064, 0.165, brass, true);
  for (let i = 0; i < 12; i++) {
    s.group(T(0, 0, 0, (i * TAU) / 12), () => {
      s.box([0, 11.86, 2.668], [0.892, 0.921, 0.673], stone, Mat.Stone);
      s.box([0, 12.277, 2.673], [1.006, 0.184, 0.801], trim, Mat.Stone);
      s.box([0, 10.724, 2.603], [0.536, 0.882, 0.569], trim, Mat.Stone);
      if (i > 3 && i < 9) return;
      lancet(s, 0, 12.047, 2.386, 0.796, 1.562, amber);
      if (i !== 0) lancet(s, 0, 7.138, 2.386, 0.84, 2.428, amber);
    });
  }
  banner(s, [0, 11.027, 3.017], 0, garnet, 5.664, 1.95, edge);
  s.rod([-1.16, 11.103, 3.012], [1.16, 11.103, 3.012], 0.081, brass, Mat.Brass);
  // Swept, overlapping slate skirts above a dark cornice.
  course(14.03, 3.181, 0.38, iron);
  for (const [y, rad, top, h] of [
    [14.18, 3.38, 1.792, 1.68],
    [15.77, 2.061, 0.95, 1.62],
    [17.31, 1.178, 0.117, 2.003],
  ]) {
    s.lathe(
      [0, y, 0],
      [
        [0, rad],
        [h * 0.326, rad * 0.53 + top * 0.47],
        [h, top],
      ],
      tint(slate, 0.657),
      Mat.Tile,
      sidesCount,
      false,
      true,
      tint(slate, 1.42),
      PI / 12,
    );
    course(y, rad, 0.125, brass, true);
  }
  s.rod([0, 19.18, 0], [0, poleHeight + 0.96, 0], 0.077, brass, Mat.Brass, 0.046);
  s.crystal([0, 19.367, 0], 0.257, 0.542, brass, Mat.Brass);
  s.crystal([0, poleHeight + 0.97, 0], 0.108, 0.363, edge, Mat.Brass);
}

export function pennon(s: Sculpt) {
  const cloth = (u: number, v: number): V => [
    (2.184 + 0.863 * Math.abs(2 * v - 1)) * u,
    0.834 - 1.36 * v - 0.46 * u + 0.294 * sin(u * 6.37),
    u * 0.536 * sin(6.78 * u + 0.61 * v),
  ];
  s.patch(13, 4, cloth, (u) => tint(garnet, 1.12 + 0.224 * sin(u * 6.64)), Mat.Banner);
  s.patch(
    1,
    4,
    (u, v) => {
      const p = cloth(0.149 + 0.051 * u, v);
      return [p[0], p[1], p[2] + 0.019];
    },
    edge,
    Mat.Banner,
  );
}

// A radial fanlight in the same turquoise and amber as the Heartstone.
function gallery(s: Sculpt, trim: number) {
  const point = (i: number, k: number, z: number): V => [
    3.956 * k * cos((PI * i) / 18),
    2.404 * k * sin((PI * i) / 18),
    z,
  ];
  for (let i = 0; i < 18; i++) {
    s.tri([0, 0, -0.085], point(i, 1, -0.085), point(i + 1, 1, -0.085), ink, Mat.Stone);
    for (const [a, b] of [
      [0.171, 0.458],
      [0.487, 0.879],
      [0.91, 0.97],
    ]) {
      const tone = b < 0.5 ? 0x4ea795 : a > 0.9 ? 0xc4995e : i % 2 ? 0xf59847 : 0xe9bb72;
      s.quad(
        point(i + 0.067, a, 0),
        point(i + 0.067, b, 0),
        point(i + 0.933, b, 0),
        point(i + 0.933, a, 0),
        tone,
        Mat.Window,
      );
    }
    if (i % 3 === 0) s.rod(point(i, 0, 0.014), point(i, 1, 0.014), 0.041, bronze, Mat.Brass, 0.076, 5);
  }
  for (const d of sides) s.box([d * 4.242, -1.298, 0], [1.207, 2.617, 0.484], trim, Mat.Stone);
  arch(s, 3.95, 2.404, 0.658, 0.242, trim);
  s.box([0, 0.014, 0.087], [8.014, 0.201, 0.287], bronze, Mat.Brass);
  s.group(T(0, 0.046, 0.188, 0, 0, PI / 4), () => {
    s.box(O, [0.81, 0.81, 0.242], brass, Mat.Brass, 0.061);
    s.box([0, 0, 0.138], [0.613, 0.613, 0.182], ink, Mat.Metal, 0.061);
    s.box([0, 0, 0.21], [0.405, 0.405, 0.132], 0x64ece7, Mat.Crystal, 0.048);
  });
}

export function highGate(s: Sculpt, r: Region) {
  const trim = blend(r.trim, 0xf2d6ac, 0.482);
  // This is a lintel above a walkable gallery. The walls on each
  // side of the opening belong to the shared castle plan.
  // The roof path looks directly into the vaulted gallery. Reveal its
  // depth in layers, with a fanlight and mullions beneath the clock.
  s.group(T(0, 7.473, 0.283), () => gallery(s, trim));
  for (const d of sides) {
    s.box([3.447 * d, 11.796, 0.071], [0.367, 3.63, 0.547], trim, Mat.Stone);
    lancet(s, 2.734 * d, 10.807, 0.022, 0.722, 2.211, amber);
    // A second, more distant pair breaks the symmetry of the roofline.
    s.group(T(13.779 * d, -1.178, -7.42), () => turret(s, r, 9.73, 1.614, false, false));
  }
  s.box([0, 13.793, 0.114], [13.65, 0.436, 0.919], trim, Mat.Stone);
  s.box([0, 13.506, 0.161], [13.21, 0.147, 0.788], brass, Mat.Brass);
  for (let i = -3; i <= 3; i++) {
    const h = i === 0 ? 1.526 : 1.021;
    s.box([i * 1.413, 13.952 + h / 2, 0], [0.877, h, 0.761], r.stone, Mat.Stone);
    s.box([i * 1.413, 13.916 + h, 0], [1.022, 0.233, 0.942], trim, Mat.Stone);
  }
  s.group(T(0, dial[1], 0.319, 0, PI / 2), () => {
    s.cylinder(O, 2.189, 0.586, trim, Mat.Stone, 24);
    s.hoop([0, 0.32, 0], 2.08, 0.109, brass, Mat.Brass, 24, 5);
  });
  s.crystal([0, 16.078, 0], 0.372, 1.45, r.light, Mat.Crystal);
  for (const d of sides)
    s.rod([d * 0.587, 15.389, 0], [d * 0.253, 16.005, 0], 0.157, brass, Mat.Brass, 0.035);
}

export function portico(s: Sculpt, r: Region) {
  const trim = blend(r.trim, 0xf6d8a1, 0.308);
  s.group(T(0, 2.69, 3.819), () => {
    arch(s, 4.675, 1.279, 0.581, 0.326, trim);
    // The raised portcullis follows the vault. Even the outermost points
    // finish well above head height, inside the existing lintel.
    for (let j = -8; j <= 8; j++) {
      const x = j * 0.52;
      const y = 1.279 * Math.sqrt(1 - (x / 4.675) ** 2);
      s.box([x, y + 0.08, -0.099], [0.099, 0.49, 0.114], iron, Mat.Metal);
      s.lathe(
        [x, y - 0.123, -0.099],
        [
          [-0.212, 0.003],
          [0, 0.122],
          [0.049, 0.106],
        ],
        brass,
        Mat.Brass,
        4,
      );
    }
    // Spandrels between the arch stones and the flat battlement.
    const p = (i: number): V => [5.235 * cos((i * PI) / 21), 1.811 * sin((i * PI) / 21), 0.178];
    for (let i = 0; i < 21; i++) {
      const a = p(i),
        b = p(i + 1);
      s.quad(a, [a[0], 2.032, 0.178], [b[0], 2.032, 0.178], b, r.stone, Mat.Masonry);
    }
    for (const d of sides) {
      s.box([d * 5.1, 0.691, 0], [0.843, 1.415, 0.623], r.stone, Mat.Masonry, 0.041);
      s.box([d * 5.089, 0.026, 0], [1.093, 0.214, 0.741], trim, Mat.Stone, 0.029);
      s.box([d * 5.089, -0.088, 0], [0.952, 0.096, 0.694], brass, Mat.Brass);
      banner(s, [d * 5.03, 1.962, 0.451], 0, garnet, 1.537, 0.968, edge);
      for (let i = 0; i < 3; i++) {
        const x = d * (3.816 + i * 0.236);
        s.rod([x, 1.573, 0.21], [x, 1.573, 0.303], 0.057, edge, Mat.Brass, 0.048, 6);
      }
    }
    s.box([0, 1.979, 0.164], [11.117, 0.257, 0.286], trim, Mat.Stone, 0.034);
    s.box([0, 1.826, 0.268], [10.934, 0.057, 0.076], brass, Mat.Brass);
  });
}

/** Continue the inlaid Armory carpet up to the north bridge. All detailing
 * is flush with the paving so visitors and player furnishings can cross. */
export function processional(s: Sculpt, dye: number) {
  const end = 11.961;
  const length = end - 3.398;
  const middle = end - length / 2;
  s.box([0, 0.054, middle], [2.491, 0.019, length], tint(dye, 0.835), Mat.Cloth);
  for (const d of sides) {
    s.box([d * 1.091, 0.066, middle], [0.048, 0.006, length], edge, Mat.Cloth);
    s.box([d * 1.189, 0.066, middle], [0.017, 0.006, length], edge, Mat.Cloth);
    for (let i = 0; i < 15; i++) {
      const z = 3.63 + i * 0.57;
      s.quad(
        [d * 0.957, 0.066, z - 0.192],
        [d * 1.031, 0.066, z],
        [d * 0.957, 0.066, z + 0.192],
        [d * 0.871, 0.066, z],
        brass,
        Mat.Cloth,
      );
    }
  }
  const center = end - 1.189;
  s.ring([0, 0.067, center], 0.754, 0.034, brass, Mat.Cloth, 32);
  for (let i = 0; i < 8; i++) {
    s.group(T(0, 0.069, center, (i * PI) / 4), () => {
      const tip: V = [0, 0, i % 2 ? 0.45 : 0.87];
      s.tri([0, 0, 0], [0.089, 0, 0.213], tip, edge, Mat.Cloth);
      s.tri([0, 0, 0], [-0.089, 0, 0.213], tip, brass, Mat.Cloth);
    });
  }
  for (let i = 0; i < 21; i++)
    s.box([(i - 10) * 0.116, 0.058, end + 0.047], [0.063, 0.014, 0.116], edge, Mat.Cloth);
}
