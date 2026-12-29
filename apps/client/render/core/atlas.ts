import { RegionId } from '../../../../packages/content/ids';
import type { Director } from './camera';
import { atlas } from './camera';
import type { Stage, Environment } from './pipeline';
import { regions } from '../world/regions';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  min,
  max,
  abs,
  hypot,
  sides,
  random,
  lerp,
  clamp,
  tint,
  blend,
} from './sculpt';
import { brass, edge, wood, steel, bolt, ember } from '../actors/weapons';
import { halo, mote, lantern } from '../world/ambient';
import { turret, oak, pine, boulder, rockSpire, castle } from '../world/landscape';
import { isle, furnace, armillary, chain, dais, wheel } from '../world/machinery';
import { ogee } from '../world/architecture';
const sizes = [2.476, 2.284, 2.857, 2.445, 2.613, 2.288, 1.869, 2.177, 2.579, 2.388];
const hues = [
  0x679448, 0x30784e, 0x739c58, 0xb67869, 0xb0d0e7, 0x673340, 0x469791, 0x695895, 0x705160, 0x8e539f,
];
const links = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
  [2, 5],
  [3, 6],
  [4, 7],
  [5, 8],
  [6, 7],
  [7, 8],
  [4, 9],
  [3, 9],
  [1, 9],
  [6, 9],
  [0, 9],
];
const sea = 0x173558;

function field(x: number, z: number) {
  let first = -100,
    second = -100,
    index = 0,
    neighbor = 1;
  const u = x + 0.217 * sin(1.63 * z + x) + 0.125 * sin(z * 5.31),
    v = z + 0.198 * sin(x * 2.813 + z * 0.91);
  for (let i = 0; i < atlas.length; i++) {
    const p = atlas[i];
    const radial = hypot(u - p[0], v - p[2]) / sizes[i];
    const fall = 1 - Math.pow(radial, 1.612);
    if (fall > first) {
      neighbor = index;
      index = i;
      second = first;
      first = fall;
    } else if (fall > second) {
      neighbor = i;
      second = fall;
    }
  }
  const h = atlas[index][1];
  const edge = clamp(0.5 + (first - second) * 2);
  const rough =
    0.159 * sin(u * 3.1 + v * 1.527) * cos(3.21 * v + u * 0.927) +
    0.067 * sin(9 * u + v * 2.23) +
    0.039 * sin(14 * v + 11 * u);
  const land = min(h, h * (0.144 + 0.89 * first + 0.154 * (1 - edge))) + rough;
  const r = regions[index];
  const base = blend(hues[neighbor], hues[index], edge);
  const sand = blend(0xedcf8c, r.stone, 0.314);
  const hills = blend(tint(base, 0.622), tint(base, 1.263), clamp(0.47 + land * 0.328 + rough));
  const coast = land < 0.065 ? blend(0x288e97, 0x97e2b9, clamp((land + 0.184) * 4.11)) : sand;
  const color = blend(coast, hills, clamp((land - 0.127) * 3.177));
  return { y: land, c: tint(color, 1 + 0.072 * sin(x * 27 + z * 13) + 0.061 * sin(21 * z + x * 11)), index };
}
function relief(s: Sculpt) {
  const resolve = (q: number) => 19 * q - 9.5;
  const n = s.detail ? 158 : 105;
  const fieldAt = (x: number, z: number) => field(resolve(x), resolve(z));
  s.patch(
    n,
    n,
    (u, v) => [resolve(u), max(-1.22, fieldAt(u, v).y), resolve(v)],
    (u, v) => fieldAt(u, v).c,
    Mat.Floor,
  );
  const rng = random(995);
  for (let i = 0; i < (s.detail ? 1638 : 739); i++) {
    const x = rng() * 17 - 8.5,
      z = rng() * 17 - 8.5;
    const { y, c, index } = field(x, z);
    if (y < -0.329) continue;
    const p = atlas[index],
      r = regions[index];
    if (hypot(p[0] - x, p[2] - z) < 1.17) continue;
    if (y < 0.075) {
      boulder(s, [x, y - 0.046, z], 0.086 + rng() * 0.187, blend(r.stone, r.trim), i);
    } else if (y > 0.25 && rng() > 0.44) {
      if ([3, 5, 8, 9].includes(index)) {
        const c1 = rng() > 0.792 ? r.light : r.stone;
        if (rng() < 0.57)
          s.group(T(x, y - 0.027, z, rng() * TAU, rng() * 0.673), () =>
            s.crystal(
              O,
              0.043 + rng() * 0.062,
              0.222 + 0.463 * rng(),
              c1,
              c1 === r.light ? Mat.Crystal : Mat.Stone,
            ),
          );
        else boulder(s, [x, y, z], 0.083 + rng() * 0.14, c, i);
      } else {
        const h = 0.173 + rng() * 0.271;
        const silk = blend(r.tree, r.leaves, 0.157 + rng() * 0.631);
        s.cylinder([x, y + 0.171 * h, z], h * 0.052, h * 0.364, wood, Mat.Wood, 5);
        if (index === 4 || index === 6 || rng() > 0.67) {
          s.lathe(
            [x, y, z],
            [
              [0.045 * h, 0.351 * h],
              [0.511 * h, 0.218 * h],
              [0.478 * h, 0.291 * h],
              [h, 0.008],
            ],
            tint(silk, 0.63),
            Mat.Leaf,
            6,
            false,
            true,
            index === 4 ? 0xdcffff : tint(silk, 1.3),
          );
        } else
          s.oval(
            [x, y + 0.535 * h, z],
            [0.386 * h, 0.462 * h, 0.345 * h],
            tint(silk, 0.695),
            Mat.Leaf,
            6,
            4,
            false,
            tint(silk, 1.173),
          );
      }
    }
  }
  const ridges: [[number, number], [number, number], number][] = [
    [[-5.49, -4.547], [-4.312, -5.192], 0.514],
    [[1.54, -2.146], [3.268, 0.767], 0.942],
    [[-2.67, 4.611], [-1.284, 5.641], 0.488],
    [[-6.479, -0.392], [-7.024, 2.232], 0.641],
    [[3.143, 4.551], [5.314, 5.157], 0.578],
    [[4.879, -0.786], [6.615, 0.736], 0.614],
  ];
  for (const [[a, b], [c, d], size] of ridges) {
    for (let i = 0; i < 16; i++) {
      const k = i / 15,
        x = a + (c - a) * k + 0.355 * (rng() - 0.5),
        z = b + (d - b) * k + 0.336 * (rng() - 0.5);
      const { y, index } = field(x, z);
      if (y < 0) continue;
      const palette = regions[index];
      const q = size * (0.431 + 0.671 * rng());
      rockSpire(
        s,
        [x, y - 0.257, z],
        q * 0.681,
        q * 1.983,
        blend(palette.roof, palette.stone, 0.61),
        index === 4,
        i + 219,
      );
    }
  }
  // Raised roads and bridge ropes trace the connected lands.
  for (const [a, b] of links) {
    const u = atlas[a],
      v = atlas[b],
      m = lerp(u, v, 0.5);
    const mid = max(0.62, field(m[0], m[2]).y + 0.137);
    function node(k: number): V {
      const p = lerp(u, v, k);
      const y = max(field(p[0], p[2]).y + 0.049, mid - 0.225 - 0.312 * abs(k - 0.5));
      p[1] = y;
      return p;
    }
    for (let j = 2; j < 23; j++) {
      const p = node(j / 24),
        q = node((j + 1) / 24);
      const water = field(p[0], p[2]).y <= 0.13;
      if (water) s.rod(p, q, 0.069, wood, Mat.Wood, 0.067, 5);
      else s.rod(p, q, 0.034, 0xecc087, Mat.Cloth, 0.033, 5);
      if (j % 2 === 0) bolt(s, p, 0.04, edge);
    }
  }
}
function snowPeak(s: Sculpt, x: number, z: number, w: number, h: number, seed: number) {
  const rand = random(seed);
  const tilt = (rand() - 0.5) * w;
  const ring = (t: number, spread: number, roughness: number): V[] =>
    Array.from({ length: 9 }, (_, i) => {
      const a = (i * TAU) / 9;
      const r = w * spread * (0.826 + 0.336 * rand());
      return [x + t * tilt + r * sin(a), h * (t + (rand() - 0.5) * roughness), z + r * cos(a)];
    });
  const base = ring(-0.095, 1.16, 0.08);
  const flank = ring(0.318, 0.811, 0.18);
  const snow = ring(0.628, 0.49, 0.263);
  s.loft([base, flank, snow], 0x27558b, Mat.Stone, false, false, 0x719fc9);
  s.loft(
    [snow, ring(0.795, 0.324, 0.131), ring(1, 0.064, 0.021)],
    0xb5deff,
    Mat.Stone,
    false,
    true,
    0xf6ffff,
  );
}

export function landmark(s: Sculpt, id: number) {
  const r = regions[id];
  const rng = random(id * 17);
  s.lathe(
    O,
    [
      [-0.659, 0.922],
      [-0.148, 1.032],
      [-0.071, 0.969],
      [0, 0.953],
    ],
    blend(r.stone, r.turf),
    Mat.Stone,
    11,
    false,
    true,
    hues[id],
  );
  for (let j = 0; j < 7; j++) {
    const a = (TAU * (j + 0.63)) / 7,
      d = 0.972 + 0.264 * rng();
    boulder(s, [sin(a) * d, -0.277, cos(a) * d], 0.15 + rng() * 0.282, blend(r.turf, r.stone), j);
  }
  if (id === RegionId.EmberfallKeep) {
    s.group(T(0, 0.034, 0.176, 0.517, 0, 0, 0.129), () => castle(s, r, 12, false));
  } else if (id === RegionId.VerdantRuins) {
    for (const d of sides)
      s.group(T(d * 0.51, 0, 0.116, PI - 0.478 * d, 0, 0, 0.215), () =>
        ogee(s, 3.126, 1.252, 1.039, r.stone, r.trim),
      );
    s.group(T(0.014, 0.092, 0.592), () => oak(s, 1.453, 0x8cb343, 92));
    s.group(T(-0.798, -0.043, 0.623), () => oak(s, 1.15, r.leaves, 23, true));
  } else if (id === RegionId.BrasswaterMill) {
    s.group(T(0.42, 0, 0.217, PI + 0.643, 0, 0, 0.263), () => turret(s, r, 3.106, 0.868, false));
    s.box([-0.214, 0.322, 0.41], [0.766, 0.684, 0.633], r.trim, Mat.Stone, 0.014);
    s.lathe(
      [-0.214, 0.681, 0.41],
      [
        [0, 0.691, 0.594],
        [0.355, 0.344, 0.051],
      ],
      r.roof,
      Mat.Tile,
      4,
      false,
      true,
      r.roof,
      0.785,
    );
    s.group(T(-0.317, 0.473, -0.103, PI + 0.062, 0, 0, 0.171), () => wheel(s, wood, brass, false));
  } else if (id === RegionId.LanternQuarry) {
    for (let i = 0; i < 11; i++) {
      const k = (TAU * i) / 11;
      s.group(T(0.529 * sin(k), 0.423, 0.55 * cos(k), k, 0.286 + rng() * 0.78), () => {
        s.crystal(
          O,
          0.142 + 0.131 * rng(),
          0.958 + 0.779 * rng(),
          i % 2 ? 0xffbe6a : 0xdf7962,
          Mat.Crystal,
          5,
        );
      });
    }
    s.group(T(-0.628, 0.769, 0.476, 0, 0, 0, 1.225), () => lantern(s, O));
  } else if (id === RegionId.FrostveilPass) {
    // Frame the pass with an asymmetric ridgeline. Keep the centre clear so
    // both the atlas camera and the rotating miniature can see the beacon.
    for (const d of sides) {
      snowPeak(s, 0.61 * d, 0.418, 0.372, d > 0 ? 1.457 : 1.619, d + 2);
      snowPeak(s, 0.763 * d, -0.035, 0.324, d > 0 ? 0.985 : 0.736, d + 4);
      snowPeak(s, 0.69 * d, -0.386, 0.262, d > 0 ? 0.535 : 0.384, d + 6);
      s.group(T(0.448 * d, 0, -0.586), () => pine(s, d > 0 ? 0.414 : 0.582, 0x245272, true, d + 5, true));
    }
    s.lathe(
      O,
      [
        [-0.058, 0.569],
        [0.24, 0.431],
        [0.28, 0.451],
      ],
      0x4a6582,
      Mat.Stone,
      10,
      true,
      true,
      0xdaf6ff,
    );
    for (let j = 0; j < 5; j++) {
      const h = 0.056 * (5 - j);
      s.box([0, h * 0.5, -0.479 - j * 0.098], [0.348, h, 0.133], 0xc3ebff, Mat.Stone, 0.008);
    }
    s.group(T(0, 0.269, 0, 0, 0, 0, 0.15), () => turret(s, r, 7.287, 1.774, false));
    // The amber entry repeats the beacon windows at a warmer temperature.
    s.box([0, 0.418, -0.254], [0.194, 0.293, 0.079], 0x2c3956, Mat.Stone, 0.019);
    s.box([0, 0.413, -0.296], [0.128, 0.25, 0.021], 0x643343, Mat.Wood, 0.009);
    for (const d of sides) {
      s.box([0.03 * d, 0.453, -0.308], [0.045, 0.117, 0.015], 0xffad48, Mat.Light);
      s.group(T(0.074 * d, 0.572, -0.253, 0, 0, -0.48 * d), () =>
        s.box(O, [0.196, 0.042, 0.176], 0xb9e8ff, Mat.Stone, 0.009),
      );
      s.box([0.096 * d, 0.414, -0.269], [0.041, 0.257, 0.103], r.trim, Mat.Stone, 0.008);
    }
    s.crystal([0, 0.815, -0.252], 0.063, 0.219, 0x2b4978, Mat.Stone, 4);
    s.crystal([0, 0.815, -0.282], 0.041, 0.151, r.light, Mat.Light, 4);
  } else if (id === RegionId.AshenFoundry) {
    s.lathe(
      O,
      [
        [-0.012, 1.081],
        [0.415, 0.767],
        [0.775, 0.564],
        [0.901, 0.609],
      ],
      0x37283d,
      Mat.Stone,
      10,
    );
    s.cylinder([0, 0.916, 0], 0.581, 0.057, 0xff6821, Mat.Lava);
    for (const i of [-1, 0, 1])
      s.group(T(i * 0.46, 0.518, 0.338 - 0.563 * abs(i), 0, 0, 0, i === 0 ? 0.139 : 0.103), () =>
        furnace(s, r, false),
      );
    for (let j = 0; j < 5; j++) {
      const k = (TAU * j) / 5;
      s.rod(
        [0.446 * sin(k), 0.921, 0.446 * cos(k)],
        [1.179 * sin(k), 0.091, 1.179 * cos(k)],
        0.073,
        ember,
        Mat.Light,
        0.028,
        5,
      );
    }
  } else if (id === RegionId.GalehookIsles) {
    s.group(T(0.06, 0.388, 0.031), () => isle(s, r, 0.885));
    s.group(T(-0.98, 0.872, -0.277), () => isle(s, r, 0.399));
    s.group(T(0.85, 1.226, 0.694), () => isle(s, r, 0.459));
  } else if (id === RegionId.HollowObservatory) {
    s.group(T(0, 0, 0, 0, 0, 0, 0.297), () => dais(s, r));
    s.group(T(0, 1.256, 0, 0, 0, 0, 0.209), () => armillary(s, false));
  } else if (id === RegionId.CrownOfChains) {
    for (const d of sides)
      s.group(T(d * 0.638, 0, 0.283, 0, 0, 0, 0.168), () => turret(s, r, 5.596, 1.343, false));
    chain(s, [-0.611, 0.852, 0.172], [0, 0.262, -0.489], 0.068, steel);
    chain(s, [0.611, 0.852, 0.172], [0, 0.262, -0.489], 0.068, steel);
    s.crystal([0, 0.974, 0.251], 0.246, 1.36, r.light);
  } else {
    s.group(T(0, 0.198, 0, 0, 0, 0, 0.196), () => dais(s, r));
    s.group(T(0, 1.058, 0, 0.331, PI * 0.395), () => {
      s.hoop(O, 0.637, 0.067, r.metal, Mat.Metal, 20);
      s.hoop(O, 0.511, 0.054, 0xbe62ff, Mat.Light, 26);
    });
    s.crystal([0, 1.044, 0], 0.245, 1.271, 0xea9bfa);
  }
}
function chart(s: Sculpt) {
  const c = 0x47696c;
  for (const d of [8.982, 9.161, 9.844, 10.041, 12.41, 12.47, 15.123]) {
    s.ring([0, 0.009, 0], d, 0.019, c, Mat.Flat, 192);
  }
  for (let j = 0; j < 128; j++) {
    const k = (j * TAU) / 128;
    s.group(T(0, 0.016, 0, k), () => {
      const large = j % 16 === 0;
      const q = large ? 0.816 : j % 4 === 0 ? 0.387 : 0.145;
      const color = j % 4 === 0 ? 0xc1a772 : 0x8a928b;
      for (const d of sides) {
        s.tri(
          [0, 0, 9.111 + q],
          [d * (large ? 0.162 : 0.021), 0, 9.156],
          [0, 0, large ? 8.418 : 9.081],
          d < 0 ? color : tint(color, 0.621),
          Mat.Flat,
        );
      }
      if (large) s.rod([0, 0.008, 10], [0, 0.008, 17.245], 0.015, c, Mat.Flat, 0.015, 4);
    });
  }
}
function ship(s: Sculpt) {
  s.lathe(
    O,
    [
      [-0.172, 0.081, 0.271],
      [0.046, 0.139, 0.387],
      [0.114, 0.137, 0.42],
    ],
    wood,
    Mat.Wood,
    10,
    false,
    true,
    0xab7747,
  );
  s.rod([0, 0.061, 0], [0, 0.784, 0], 0.022, wood, Mat.Wood, 0.013, 6);
  s.rod([-0.272, 0.711, 0], [0.263, 0.711, 0], 0.014, wood, Mat.Wood);
  s.patch(
    7,
    6,
    (u, v) => [(u - 0.5) * (0.53 + 0.165 * v), 0.682 - 0.391 * v, 0.041 + 0.11 * sin(v * PI)],
    0xffdda2,
    Mat.Cloth,
  );
  s.tri([0, 0.776, 0], [0, 0.685, 0], [0.236, 0.743, 0], ember, Mat.Banner);
}
export function continent(stage: Stage, camera: Director, e: Environment, selected: number) {
  stage.draw('atlas ocean', (s) => s.cylinder([0, -0.268, 0], 74, 0.534, sea, Mat.Sea, 64));
  stage.draw('chart', chart, undefined, 0xffffff, 1, 'backdrop');
  stage.draw('mainland', relief, undefined, 0xffffff, 1, 'opaque', undefined, e.low ? 0 : 1);
  for (const [id, p] of atlas.entries()) {
    stage.draw(
      'landmark/' + id,
      (s) => landmark(s, id),
      T(...p),
      0xffffff,
      1,
      'opaque',
      undefined,
      e.low ? 0 : 1,
    );
    if (id === selected) {
      const t = e.time;
      const q: V = [p[0], p[1] + 0.15, p[2]];
      stage.draw(
        'atlas target',
        (s) => {
          s.ring(O, 1.182, 0.058, 0xffce61, Mat.Light, 50);
          s.ring(O, 1.302, 0.023, 0xffd46b, Mat.Light, 56);
          for (let i = 0; i < 10; i++) {
            const a = (i * TAU) / 10;
            s.group(T(sin(a) * 1.309, 0, cos(a) * 1.309, a), () =>
              s.crystal(O, 0.067, 0.281, edge, Mat.Light),
            );
          }
        },
        T(...q, t * 0.477),
      );
      stage.light([p[0], p[1] + 1.511, p[2] - 0.804], 0xffb335, 3.041, 1.135);
      halo(stage, camera, [p[0], p[1] + 0.689, p[2]], 2.176, 0xffad43, 0.257);
      for (let j = 0; j < 14; j++) {
        const a = (TAU * j) / 14 + t * 0.324;
        const k = (j * 0.863 + t * 0.381) % 1;
        mote(stage, [q[0] + sin(a), q[1] + 1.831 * k, q[2] + cos(a)], 0.079, edge, 0.742 * (1 - k));
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 - 0.843 + e.time * 0.036;
    const r = 8.631 + 0.129 * cos(a * 8);
    stage.draw(
      'atlas clipper',
      ship,
      T(
        r * sin(a),
        0.046 + 0.018 * sin(a * 7),
        r * cos(a),
        a + PI / 2,
        0.081 * sin(e.time * 2),
        0.093 * cos(i + e.time),
      ),
    );
  }
}
