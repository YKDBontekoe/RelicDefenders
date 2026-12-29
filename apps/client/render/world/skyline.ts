import { RegionId } from '../../../../packages/content/ids';
import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  type Recipe,
  type M,
  Mat,
  O,
  T,
  PI,
  TAU,
  sin,
  cos,
  multiply,
  sides,
  blend,
  tint,
  random,
} from '../core/sculpt';
import { alpineRange, broadleaf, oak, pine, turret } from './landscape';
import { wheel, windmill } from './machinery';
import { brass, iron, wood } from '../actors/weapons';
import { monuments } from './monuments';

/** Low-poly terrain and architecture outside the playable border. Shelves
 * support the landmarks even from the far side of the highest gate. */
function shelf(s: Sculpt, w: number, c: number, top: number) {
  s.lathe(
    O,
    [
      [-28, w * 1.17],
      [-6, w],
      [-1, w * 0.827],
      [0, w * 0.773],
    ],
    tint(c, 0.392),
    Mat.Distant,
    9,
    false,
    true,
    c,
  );
  s.lathe(
    O,
    [
      [-0.34, w * 0.815],
      [0.378, w * 0.783],
      [0.496, w * 0.741],
    ],
    tint(top, 0.535),
    Mat.Distant,
    9,
    false,
    true,
    top,
  );
}

function copse(s: Sculpt, r: Region, map: number, seed: number) {
  const gen = random(seed * 1783 + map);
  shelf(s, 9.12, r.stone, r.turf);
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    const h = 7.684 + gen() * 7.8;
    const c = blend(r.tree, r.leaves, gen() * (map === RegionId.EmberfallKeep ? 1 : 0.63));
    s.group(T(4.27 * sin(a), 0, 4.27 * cos(a), a), () => {
      if (map !== RegionId.FrostveilPass && (i === seed || (map === RegionId.VerdantRuins && i % 2)))
        oak(s, h, c, i, true);
      else pine(s, h, tint(r.tree, 0.62 + gen() * 0.547), map === RegionId.FrostveilPass, i, true);
    });
  }
}

function arcade(s: Sculpt, r: Region, count: number) {
  // Spandrels between the arches keep the valley visible below the flume.
  const length = count * 10;
  for (let i = 0; i <= count; i++) {
    const x = i * 10 - length * 0.5;
    s.box([x, -1.24, 0], [2.43, 27.7, 3.226], r.stone, Mat.Masonry);
    s.box([x, 12.363, 0], [3.432, 0.721, 3.836], r.trim, Mat.Stone);
    if (i === count) continue;
    const point = (k: number, z: number): V => [
      x + 5 + 3.983 * cos((PI * k) / 12),
      12.545 + 3.926 * sin((PI * k) / 12),
      z,
    ];
    for (let k = 0; k < 12; k++) {
      const a = point(k, -1.518),
        b = point(k + 1, -1.518);
      const c = point(k + 1, 1.518),
        d = point(k, 1.518);
      s.quad(a, b, c, d, tint(r.stone, 0.413), Mat.Stone);
      for (const [p, q] of [
        [a, b],
        [d, c],
      ]) {
        s.quad(p, q, [q[0], 17.812, q[2]], [p[0], 17.812, p[2]], r.stone, Mat.Masonry);
        s.rod(p, q, 0.227, k % 2 ? r.trim : r.stone, Mat.Stone, 0.231, 4);
      }
    }
  }
  s.box([0, 17.549, 0], [length + 2.647, 0.828, 3.771], r.trim, Mat.Stone);
  for (const d of sides) s.box([0, 18.341, d * 1.489], [length + 2.6, 0.914, 0.46], r.roof, Mat.Stone);
}

function keepValley(s: Sculpt, r: Region, b: number) {
  s.group(T(18.9, 5.193, b + 23), () => shelf(s, 18.35, r.roof, r.turf));
  for (const [x, z, yaw] of [
    [-33, b + 19, 0],
    [b + 22, -21, PI / 2],
    [-b - 23, 5, -PI / 2],
  ]) {
    s.group(T(x, 0, z, yaw), () => {
      arcade(s, r, 5);
      for (const d of sides) s.group(T(25 * d, 0, 0), () => turret(s, r, 19.372 + 1.481 * d, 2.911, false));
    });
  }
}

function canopy(s: Sculpt, r: Region) {
  const trunk = 0x5d4141;
  shelf(s, 13.43, r.stone, r.turf);
  s.lathe(
    O,
    [
      [0, 6.17],
      [5, 4.322],
      [14, 2.83, 3.09, 1.79],
      [23, 1.771, 1.68, -0.47],
      [29, 0.822],
    ],
    trunk,
    Mat.Wood,
    10,
  );
  const gen = random(1089);
  for (let j = 0; j < 14; j++) {
    const a = j * 2.39996,
      h = 20.73 + j * 1.08 + gen() * 2;
    const size = 5.29 + gen() * 3.239;
    const rad = 4.23 + (14 - j) * 0.707;
    const elbow: V = [rad * 0.526 * sin(a + 0.197), h * 0.746, rad * 0.526 * cos(a + 0.197)];
    const tip: V = [rad * sin(a), h, rad * cos(a)];
    s.rod([0, h * 0.616, 0], elbow, 1.663, trunk, Mat.Wood, 0.926, 7);
    s.rod(elbow, tip, 1.032, trunk, Mat.Wood, 0.48, 6);
    const green = blend(r.tree, j % 4 === 0 ? r.leaves : 0xbbd75a, 0.29 + 0.57 * gen());
    broadleaf(s, tip, size, green, 311 + j, true);
    for (const d of sides) {
      const offset = 0.704 * size * d;
      const p: V = [tip[0] + offset * sin(a), h - size * 0.162, tip[2] + offset * cos(a)];
      broadleaf(s, p, size * 0.57, tint(green, d < 0 ? 0.627 : 1.16), 117 + j, true);
      const reach = 4.572 + gen() * 4.316;
      s.rod(p, [p[0], h - reach, p[2]], 0.211, 0x356345, Mat.Leaf, 0.058, 4);
      s.crystal([p[0], h - reach, p[2]], 0.283, 1.132, 0xffd668, Mat.Window);
    }
  }
}

function headworks(s: Sculpt, r: Region) {
  for (const side of sides) {
    s.group(T(31 * side, 0, 0), () => arcade(s, r, 4));
    s.group(T(11 * side, -0.434, 0), () => {
      s.box([0, 9.873, 0], [6.201, 24.727, 8.13], r.stone, Mat.Masonry);
      s.box([0, 21.896, 0], [6.931, 1.275, 8.87], r.roof, Mat.Wood);
      for (let i = -1; i < 2; i++) {
        s.box([i * 1.65, 19.714, -4.108], [1.271, 2.331, 0.254], 0xffba57, Mat.Window);
        s.box([i * 1.65, 19.714, -4.255], [0.142, 2.394, 0.163], wood, Mat.Wood);
      }
      s.group(T(0, 22.313, 0, PI / 4), () =>
        s.lathe(
          O,
          [
            [0, 5.678],
            [1.23, 4.316],
            [5.649, 0.223],
          ],
          r.roof,
          Mat.Tile,
          4,
          false,
          true,
          0x89b0a7,
        ),
      );
    });
  }
  s.box([0, 17, -0.142], [24.675, 1.266, 2.937], wood, Mat.Wood);
  for (const d of sides) s.rod([0, 17.01, -1.707], [d * 9, 8.268, -1.707], 0.574, iron, Mat.Metal, 0.643, 6);
}

// Both the suspension wire and the rolling carriage follow the same sag.
const haulPoint = (t: number): V => [t * 44, 16.4 + t * 1.7 + 4.65 * t * t, 0];

function cableway(s: Sculpt, r: Region) {
  const rail = Array.from({ length: 33 }, (_, i) => haulPoint(i / 16 - 1));
  s.line(rail, 0.145, iron, Mat.Metal, 5);
  for (const d of sides) {
    const [x, y] = haulPoint(d);
    s.group(T(x, y, 0), () => {
      s.group(T(0, -9, 0), () => shelf(s, 5.32, r.stone, r.trim));
      for (const side of sides) {
        s.rod([side * 3, -9, 0], [side * 0.571, 0.455, 0], 0.556, wood, Mat.Wood, 0.372);
        s.rod([side * 3.92, -1.62, 0], [side * 2.15, -6.47, 0], 0.291, wood, Mat.Wood);
        s.rod([side * 3.377, -1.73, 0], [side * 3.377, -3.45, 0], 0.067, iron, Mat.Metal);
        s.crystal([side * 3.377, -3.99, 0], 0.523, 1.836, 0xff963a, Mat.Hot);
        s.rod([side * 2.65, -7.52, 0], [-side * 1.656, -3.373, 0], 0.214, r.metal, Mat.Metal);
      }
      s.box([0, -1.622, 0], [8.982, 0.533, 1.363], wood, Mat.Wood);
      s.rod([0, 0, -1.142], [0, 0, 1.142], 1.382, iron, Mat.Metal, 1.382, 16);
      s.rod([0, 0, -1.31], [0, 0, 1.31], 0.739, brass, Mat.Brass, 0.739, 14);
    });
  }
}

function oreBucket(s: Sculpt) {
  s.box([0, 0, 0], [1.781, 0.651, 0.671], iron, Mat.Metal);
  for (const d of sides) {
    s.rod([0, 0, 0], [d * 1.701, -3.62, 0], 0.081, brass, Mat.Metal);
    s.rod([d * 0.53, 0, -0.477], [d * 0.53, 0, 0.477], 0.276, brass, Mat.Brass);
    s.box([0, d * 0.721 - 4.291, 0], [3.851, 0.309, 2.489], iron, Mat.Metal);
  }
  s.box([0, -4.249, 0], [3.387, 1.542, 2.34], wood, Mat.Wood);
  for (let i = -1; i <= 1; i++) {
    s.box([i * 1.353, -4.307, 0], [0.197, 1.632, 2.537], brass, Mat.Brass);
    s.group(T(i * 0.834, -3.416, 0, 0, 0, -i * 0.373), () =>
      s.crystal(O, 0.564, 2.263 - 0.548 * Math.abs(i), 0x51d6ff, Mat.Light),
    );
  }
  s.box([0, -4.185, 0], [3.299, 0.19, 2.41], 0xff932d, Mat.Hot);
}

/** Split veins of topaz and aquamarine growing from the shaft walls. */
function seam(s: Sculpt, cool: boolean) {
  shelf(s, 7.387, 0x593751, 0x714459);
  const c = cool ? 0x40b8e3 : 0xff7947;
  for (let i = -3; i <= 3; i++) {
    const h = 16.812 - Math.abs(i) * 2.417 + 2.21 * sin(i * 3.651);
    const w = h * 0.118;
    s.group(T(i * 1.362, -0.53, -Math.abs(i % 2) * 2.83, 0, -0.081, -i * 0.18), () => {
      s.lathe(
        O,
        [
          [0, w],
          [h * 0.69, w],
        ],
        tint(c, 0.35),
        Mat.Crystal,
        10,
        false,
        false,
        c,
      );
      s.lathe(
        O,
        [
          [h * 0.69, w],
          [h * 0.756, w * 0.933],
          [h, 0],
        ],
        c,
        Mat.Window,
        10,
        false,
        false,
        cool ? 0xafffff : 0xffd979,
      );
    });
  }
}

function monastery(s: Sculpt, r: Region) {
  shelf(s, 17.428, r.roof, 0xf2f9ff);
  for (const d of sides) {
    s.group(T(d * 9.496, 0, 0), () =>
      turret(s, { ...r, light: 0xffad59 }, 15.431 + d * 1.322, 2.976, false, false),
    );
  }
  // Successively narrower galleries, with overhanging slate and snow.
  for (let j = 0; j < 3; j++) {
    const w = 6.881 - 1.355 * j,
      y = 0.36 + j * 7.05;
    s.box([0, y + 3.446, 0], [w * 2, 7.452, w * 1.513], r.roof, Mat.Masonry);
    for (const d of sides) {
      for (let i = -2; i <= 2; i++) {
        s.box([w * i * 0.361, y + 3.34, d * w * 0.757], [w * 0.177, 3.519, 0.182], 0xffa64a, Mat.Window);
        s.box([w * i * 0.361, y + 4.141, d * (w * 0.757 + 0.152)], [w * 0.24, 0.228, 0.222], wood, Mat.Wood);
      }
    }
    const a = 1.896 * w;
    s.group(T(0, y + 5.88, 0, PI / 4), () => {
      s.lathe(
        O,
        [
          [0, a],
          [0.817, a * 1.046],
          [1.473, a * 0.773],
          [j === 2 ? 6.662 : 3.325, j === 2 ? 0.34 : a * 0.411],
        ],
        r.roof,
        Mat.Tile,
        4,
        false,
        true,
        0xd7eaff,
      );
      s.cylinder([0, 0.932, 0], a * 1.049, 0.268, 0xeaf7ff, Mat.Snow, 4);
    });
  }
  s.rod([0, 26, 0], [0, 30, 0], 0.278, brass, Mat.Brass, 0.124);
  s.crystal([0, 29, 0], 0.837, 2.141, 0xffbc53, Mat.Light);
}

/** A pocket of air under each length of canvas, with belts looped over
 * the envelope and tied off to the gondola. Local +X is the bow. */
function airship(s: Sculpt) {
  const sail = 0xffefb4,
    trim = 0x12607a,
    vermilion = 0xfe552b;
  const point = (k: number, j: number): V => {
    const a = (PI * k) / 16,
      b = (TAU * j) / 24;
    const r = 6.21 * sin(a) ** 0.797 * (1 - 0.177 * cos(a)) * (j % 2 ? 1 : 0.968);
    return [-14.14 * cos(a), r * cos(b), r * sin(b)];
  };
  for (let k = 0; k < 16; k++) {
    const belt = k === 2 || k === 13;
    for (let i = 0; i < 24; i++) {
      const c = belt ? trim : k < 2 || k > 13 ? vermilion : i % 6 < 3 ? vermilion : sail;
      s.quad(point(k, i), point(k, i + 1), point(k + 1, i + 1), point(k + 1, i), c, Mat.Distant);
    }
    if (![3, 6, 10, 13].includes(k)) continue;
    const strap = Array.from({ length: 25 }, (_, i) => point(k, i));
    s.line(strap, 0.118, brass, Mat.Brass, 4);
    for (const d of sides) {
      const a = point(k, 6 * d);
      const b: V = [a[0] * 0.566, -8.44, d * (Math.abs(a[0]) > 10 ? 1.435 : 1.854)];
      s.rod(a, b, 0.092, wood, Mat.Wood);
      s.rod(point(k, d * 9), b, 0.077, brass, Mat.Brass);
    }
  }
  for (const d of sides) {
    // Rudder, stabilizers and a glass compass badge.
    const tip: V = [-16.662, d * 7.172, 0];
    s.quad([-9, 2 * d, 0], [-13.761, 0, 0], [-16.201, d * 4.6, 0], tip, trim, Mat.Cloth);
    s.rod(tip, [-8.673, 2 * d, 0], 0.192, brass, Mat.Brass);
    s.tri([-15.85, 0, 7.931 * d], [-13.984, 0, 0], [-7.443, 0, 2.1 * d], vermilion, Mat.Cloth);
    s.rod([-15.85, 0, 7.931 * d], [-7.443, 0, 2.1 * d], 0.183, wood, Mat.Wood);
    s.rod([0, 0, 5.89 * d], [0, 0, 6.311 * d], 2.377, brass, Mat.Brass, 2.371, 23);
    s.rod([0, 0, 6.311 * d], [0, 0, 6.421 * d], 2.091, trim, Mat.Cloth, 2.091, 23);
    for (let j = 0; j < 4; j++)
      s.group(T(0, 0, 6.492 * d, 0, 0, (j * PI) / 2), () => {
        s.tri([-0.592, 0, 0], [0.592, 0, 0], [0, 1.963, 0], sail, Mat.Cloth);
      });
  }
  s.lathe(
    [0, -10.981, 0],
    [
      [0, 3.813, 0.673],
      [0.638, 6.614, 1.68],
      [2.116, 8.782, 2.158],
      [2.489, 9.041, 2.233],
    ],
    0x4c2634,
    Mat.Wood,
    22,
    false,
    true,
    0xc67538,
  );
  s.lathe(
    [0, -8.573, 0],
    [
      [0, 9.213, 2.372],
      [0.387, 9.213, 2.372],
    ],
    brass,
    Mat.Brass,
    22,
  );
  s.box([2.625, -7.631, 0], [5.483, 1.754, 2.446], wood, Mat.Wood);
  s.box([2.625, -6.696, 0], [6.262, 0.432, 2.938], trim, Mat.Tile);
  for (const d of sides) {
    for (let i = 0; i < 4; i++)
      s.box([0.59 + 1.343 * i, -7.573, d * 1.229], [0.974, 0.925, 0.16], 0xffcc66, Mat.Window);
    for (let i = -3; i <= 3; i++) {
      const z = 1.986 * Math.sqrt(1 - (i / 4) ** 2);
      s.rod([i * 1.828, -9.438, 0], [i * 1.828, -9.438, d * z], 0.294, 0xffb858, Mat.Window, 0.28);
    }
  }
  s.rod([5.724, -8.857, 0], [12.776, -6.717, 0], 0.287, wood, Mat.Wood, 0.119);
  s.rod([-6.484, -9.282, 0], [-9.372, -9.282, 0], 0.439, iron, Mat.Metal);
}

export function skyline(stage: Stage, r: Region, map: number, b: number, e: Environment) {
  if (map === RegionId.Headquarters || map === RegionId.AshenFoundry) return;
  const draw = (name: string, model: Recipe, root?: M, detail = 0) =>
    stage.draw('skyline/' + map + '/' + name, model, root, 0xffffff, 1, 'backdrop', undefined, detail);
  if (map >= RegionId.HollowObservatory) return monuments(draw, r, map, b, e);
  if (map === RegionId.GalehookIsles) {
    for (const [x, y, z, yaw, size] of [
      [-44, 32, b + 17, 0.214, 1.135],
      [66, 31, b + 37, PI - 0.172, 0.664],
      [b + 22, 21, -4, 1.774, 0.998],
      [12, 26, -b - 19, -0.241, 1.067],
      [-b - 19, 25, 11, 1.357, 0.82],
    ]) {
      if (e.low && size < 0.7) continue;
      const t = e.time;
      const hull = T(x, y + 0.817 * sin(0.269 * t + z), z, yaw, 0, 0.047 * cos(t * 0.317 + x), size);
      draw('ship', airship, hull);
      draw(
        'propeller',
        (s) => windmill(s, 0xe37542),
        multiply(hull, T(-9.236, -9.282, 0, PI / 2, 0, t * 2.381, 0.835)),
      );
    }
    return;
  }
  if (map === RegionId.LanternQuarry) {
    for (let i = 0; i < 4; i++) {
      const face = T(0, 0, 0, (i * PI) / 2);
      const rail = multiply(face, T(0, 0, b + 6.6));
      draw('line', (s) => cableway(s, r), rail);
      const p = haulPoint(0.885 * sin(0.098 * e.time + i * 1.517 - 0.451));
      draw('ore', oreBucket, multiply(rail, T(...p)));
      for (let k = 0; k < 3; k++) {
        const cool = (i + k) % 2 === 0;
        const size = k === 1 ? 0.83 : 1.229;
        draw(
          'vein/' + cool,
          (s) => seam(s, cool),
          multiply(face, T(-29 + 28 * k, 2.31, b + 12, 0, 0, 0, size)),
        );
      }
    }
    return;
  }
  // Reuse three small groups around all four shores.
  const gen = random(map + 1138);
  for (let j = 0; j < 4; j++)
    for (let i = -3; i <= 3; i++) {
      const a = (j * PI) / 2;
      const along = (b * (i + 0.512 * gen() - 0.256)) / 3.3;
      const size = 0.613 + gen() * 0.881;
      const depth = b + 16.68 + gen() * 4.87;
      const variant = (i + j + 3) % 3;
      const x = along * cos(a) + depth * sin(a),
        z = depth * cos(a) - along * sin(a);
      const y = gen() * 4.68 - 3.32;
      if (
        j === 0 &&
        ((map === RegionId.BrasswaterMill && Math.abs(along) < 17) ||
          (map === RegionId.EmberfallKeep && along > 4) ||
          (map === RegionId.FrostveilPass && Math.abs(along - 33) < 14))
      )
        continue;
      if (e.low && i % 2) continue;
      draw('copse/' + variant, (s) => copse(s, r, map, variant), T(x, y, z, along, 0, 0, size));
    }
  if (map === RegionId.EmberfallKeep) draw('valley', (s) => keepValley(s, r, b));
  if (map === RegionId.VerdantRuins) {
    for (const [x, z, size] of [
      [23, b + 37, 1.148],
      [-b - 32, 3, 1.132],
      [b + 33, -22, 0.917],
      [1, -b - 30, 0.933],
    ])
      draw('canopy', (s) => canopy(s, r), T(x, 0, z, x, 0, 0, size));
  }
  if (map === RegionId.BrasswaterMill) {
    draw('headworks', (s) => headworks(s, r), T(1.075, 0, b + 14));
    draw(
      'wheel',
      (s) => wheel(s, 0x643a29, r.metal, false),
      T(1.075, 17.031, b + 10.97, PI, 0, 0.192 + e.time * 0.134, 3.704),
    );
  }
  if (map === RegionId.FrostveilPass) {
    draw('alps', (s) => alpineRange(s, r, map, b), T(0, -4.11, 0, 0, 0, 0, 1.16, 1.47, 1.16));
    draw('abbey', (s) => monastery(s, r), T(33, 8.483, b + 23, -0.216));
  }
}
