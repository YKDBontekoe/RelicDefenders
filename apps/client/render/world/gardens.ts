import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  type Material,
  Mat,
  T,
  O,
  PI,
  TAU,
  sin,
  cos,
  sides,
  at,
  random,
  lerp,
  sum,
  tint,
  blend,
  abs,
  clamp,
  sub,
  hypot,
  dot,
} from '../core/sculpt';
import { brass, iron } from '../actors/weapons';
import { lantern, halo, mote, contact } from './ambient';

const flora = [0xffba57, 0xff8167, 0xf5ebca, 0x9dabf7, 0xe99bda, 0xffec72];
/** A folded leaf has a midrib and two faces. Both halves sample the same
 * wind at their shared edge. Stems and petals are part of the same mesh. */
export function leaf(s: Sculpt, p: V, to: V, lift: number, w: number, c: number, mat: Material = Mat.Leaf) {
  const v = sub(to, p),
    length = Math.max(0.001, hypot(v[0], v[2]));
  const mid = sum(lerp(p, to, 0.54), [0, lift, 0]);
  const dx = (v[2] * w) / length,
    dz = (-v[0] * w) / length;
  const left = sum(mid, [dx, -w * 0.49, dz]),
    right = sum(mid, [-dx, -w * 0.31, -dz]);
  s.tri(p, mid, left, tint(c, 0.817), mat);
  s.tri(p, right, mid, c, mat);
  s.tri(mid, to, left, c, mat);
  s.tri(mid, right, to, tint(c, 1.176), mat);
}
export function lily(s: Sculpt, p: V, rad: number, c: number, n = 5) {
  const h = rad * 0.462;
  s.oval(p, [rad * 0.35, h * 0.73, rad * 0.35], 0xffc64a, Mat.Leaf, 5, 3);
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + p[0] * 4.71;
    leaf(s, p, sum(p, [sin(a) * rad, h * (0.78 + 0.367 * cos(i)), cos(a) * rad]), -h * 0.311, rad * 0.428, c);
  }
}
export function peonies(s: Sculpt, seed: number) {
  const rng = random(seed * 7 + 125);
  const c = [0x6a9c48, 0x3f9158, 0x658842, 0x6a9c56][seed % 4],
    flower = flora[seed % flora.length];
  const base: V = [0, -0.071, 0];
  s.oval([0, 0.063, 0], [0.419, 0.137, 0.37], tint(c, 0.451), Mat.Leaf, 7, 4, false, tint(c, 1.084));
  for (let i = 0; i < (s.detail ? 30 : 14); i++) {
    const a = i * 2.39;
    const r = 0.185 + 0.456 * rng();
    const tip: V = [sin(a) * r, 0.646 - r * 0.93 + rng() * 0.151, cos(a) * r];
    const start: V = [tip[0] * 0.183, -0.021, tip[2] * 0.183];
    leaf(s, start, tip, 0.068 + rng() * 0.133, 0.049 + rng() * 0.089, tint(c, 0.648 + rng() * 0.526));
  }
  for (let i = 0; i < (s.detail ? 8 : 4); i++) {
    const a = i * 2.399 + seed;
    const r = 0.1 + rng() * 0.237;
    const top: V = [sin(a) * r, 0.314 + rng() * 0.181, cos(a) * r];
    const mid = sum(lerp(base, top, 0.64), [0.028, 0.051, -0.041]);
    if (s.detail) {
      s.rod(base, mid, 0.012, 0x52863e, Mat.Leaf, 0.011, 4);
      s.rod(mid, top, 0.011, 0x67934c, Mat.Leaf, 0.008, 4);
    }
    const col = tint(flower, 0.766 + 0.278 * rng());
    if (i === 2 && s.detail) {
      for (let j = 0; j < 5; j++) {
        const d = 2.392 * j;
        const center: V = [top[0] + sin(d) * 0.046, top[1] + 0.061 * j, top[2] + cos(d) * 0.033];
        if (j > 0) s.rod(sum(top, [0, 0.061 * (j - 1), 0]), center, 0.008, c, Mat.Leaf, 0.006, 4);
        lily(s, center, 0.066 - j * 0.005, col, 4);
      }
    } else lily(s, top, 0.071 + 0.036 * rng(), col, seed % 2 ? 5 : 6);
  }
}
function verge(s: Sculpt, r: Region) {
  const gen = random(7519);
  for (let i = 0; i < 164; i++) {
    const a = 0.198 + gen() * 1.173;
    const distance = 9.174 + gen() * 1.21;
    const x = sin(a) * distance,
      z = cos(a) * distance;
    if (abs(x - 7) < 0.63 || abs(z - 7) < 0.63 || z > 10.285) continue;
    const c = tint(blend(r.tree, r.turf, gen()), 0.78 + gen() * 0.44);
    const root: V = [x, -0.021, z];
    const height = 0.104 + 0.167 * gen();
    for (let n = 0; n < 6; n++) {
      const t = gen() * TAU;
      const end: V = [x + sin(t) * 0.172, height * (0.706 + gen() * 0.631), z + cos(t) * 0.172];
      leaf(s, root, end, 0.038, 0.028 + gen() * 0.029, c);
    }
  }
  // Reed beds along the outside bank, beside the lawns.
  for (let j = 0; j < 11; j++) {
    const a = 0.222 + j * 0.111;
    const size = 0.134 + gen() * 0.137;
    const p: V = [9.174 * sin(a), 0.017, 9.174 * cos(a)];
    for (let i = 0; i < 4; i++) {
      const q = a + 2.399 * i,
        d = size * gen();
      const c = blend(r.stone, r.trim, gen());
      s.oval(
        sum(p, [sin(q) * d, 0, cos(q) * d]),
        [size, size * (0.244 + 0.278 * gen()), size * 0.579],
        tint(c, 0.647),
        Mat.Stone,
        6,
        3,
        false,
        c,
      );
    }
  }
}
function channel(s: Sculpt, r: Region) {
  const n = 28,
    begin = 0.192,
    end = PI / 2 - begin;
  // Carved stone arches remain level with the underlying passable surface.
  s.ring([0, 0.034, 0], 9.196, 1.138, iron, Mat.Stone, n, begin, end);
  for (let i = 0; i < n; i++) {
    const a = begin + ((end - begin) * i) / n,
      b = begin + ((end - begin) * (i + 1)) / n;
    const col = tint(r.trim, 0.794 + 0.169 * sin(i * 2.376));
    s.ring([0, 0.066, 0], 8.221, 0.173, col, Mat.Stone, 1, a + 0.0008, b - 0.0008);
    s.ring([0, 0.061, 0], 9.279, 0.207, col, Mat.Stone, 1, a + 0.0008, b - 0.0008);
  }
  s.ring([0, 0.067, 0], 8.209, 0.033, r.metal, Mat.Brass, n, begin, end);
  s.ring([0, 0.064, 0], 9.133, 0.033, r.metal, Mat.Brass, n, begin, end);
  s.patch(
    70,
    4,
    (u, v) => {
      const a = begin + u * (end - begin),
        rad = 9.104 - v * 0.91;
      return [sin(a) * rad, 0.049, cos(a) * rad];
    },
    (_, v) => blend(0x115067, 0x218fa2, sin(PI * v)),
    Mat.Channel,
  );
  s.ring([0, 0.036, 0], 9.27, 1.239, iron, Mat.Metal, 16, -begin - 0.003, begin + 0.003);
  for (let j = 0; j < 17; j++) {
    const k = (begin * 2) / 17,
      a = -begin + j * k,
      b = a + k;
    s.ring(
      [0, 0.051, 0],
      9.248,
      1.183,
      j % 2 ? r.road : blend(r.road, r.trim, 0.22),
      Mat.Ground,
      1,
      a + 0.00087,
      b - 0.00087,
    );
    for (const rad of [8.194, 9.14])
      s.ring([0, 0.053, 0], rad, 0.051, brass, Mat.Brass, 1, a + 0.00087, b - 0.00087);
  }
  for (const d of sides) {
    s.group(T(0, 0, 0, d * 0.174), () => {
      s.box([0, 0.05, 8.658], [0.237, 0.037, 1.267], iron, Mat.Metal, 0.013);
      for (const side of sides)
        s.box([side * 0.107, 0.071, 8.658], [0.029, 0.026, 1.234], r.metal, Mat.Brass, 0.01);
      for (let j = 0; j < 8; j++)
        s.box([0, 0.069, 8.151 + 0.143 * j], [0.192, 0.031, 0.046], r.metal, Mat.Brass, 0.009);
    });
  }
  // Small lily pads grow at the edges, leaving the middle channel open.
  for (let i = 0; i < 7; i++) {
    const a = 0.278 + i * 0.158;
    for (let j = 0; j < 4; j++) {
      const b = a + j * 0.017,
        rad = 8.871 + 0.122 * sin(i * 4 + j * 9.39);
      const p: V = [sin(b) * rad, 0.074 + 0.003 * j, cos(b) * rad];
      const size = 0.078 + 0.031 * cos(i * 4 + j);
      s.ring(p, size, size, j % 2 ? 0x59a776 : 0x549852, Mat.Leaf, 8, i + j, i + j + TAU - 0.391);
      if (j === 2) lily(s, sum(p, [0, 0.013, 0]), 0.11, i % 2 ? 0xff96c2 : 0xffddbe, 7);
    }
  }
}

/** A cluster of bent boughs under overlapping sprays of leaves. Reused
 * between the four trees, with independent orientation, blossom and light. */
function crown(s: Sculpt) {
  const rng = random(11527);
  for (let j = 0; j < 9; j++) {
    const a = 2.399 * j,
      size = 0.24 + 0.886 * rng();
    const p: V = [sin(a) * 0.632, 0.157 + (rng() - 0.5) * 0.394, cos(a) * 0.624];
    const c = tint(0xcfddbb, 0.71 + rng() * 0.233);
    s.oval(p, [size * 0.874, size * 0.503, size * 0.979], tint(c, 0.49), Mat.Leaf, 8, 4, true, tint(c, 1.18));
    if (!s.detail) continue;
    for (let i = 0; i < 11; i++) {
      const angle = a + i * 2.39;
      const x = 0.66 * sin(angle) * size,
        z = 0.752 * cos(angle) * size;
      const base = sum(p, [x, (rng() - 0.517) * size * 0.579, z]);
      const tip = sum(base, [x * 0.69, (rng() - 0.693) * 0.379, z * 0.576]);
      leaf(s, base, tip, 0.037, 0.119 + rng() * 0.101, tint(c, 0.812 + rng() * 0.487));
    }
  }
}
function blossom(s: Sculpt) {
  const rng = random(9285);
  for (let j = 0; j < (s.detail ? 7 : 4); j++) {
    const a = j * 2.398;
    const h = 0.29 + rng() * 0.538;
    const x = sin(a) * 0.189,
      z = cos(a) * 0.173;
    const end: V = [x * 0.681, -h, z * 0.731];
    const p: V = [x, 0, z];
    s.rod(p, end, 0.011, 0x645378, Mat.Leaf, 0.006, 3);
    const c = tint(0xdbc0ff, 1.113 - rng() * 0.274);
    for (let i = 0; i < (s.detail ? 8 : 4); i++) {
      const u = i / (s.detail ? 8 : 4),
        b = i * 2.399 + a;
      const from = lerp(p, end, u);
      const q = 0.124 * (1 - u * 0.68);
      const tip = sum(from, [q * sin(b), -0.115, q * cos(b)]);
      leaf(s, from, tip, 0.021, q * 0.578, tint(c, 0.857 + u * 0.36));
      if (i % 3 === 0) leaf(s, from, sum(from, [-q * cos(b), -0.088, q * sin(b)]), 0.031, q * 0.548, c);
    }
  }
}
const hung: V = [1.436, 2.088, 0.422];
function bough(s: Sculpt) {
  const bark = 0x5a392d;
  s.lathe(
    O,
    [
      [-0.073, 0.358, 0.356],
      [0.139, 0.291],
      [0.654, 0.224, 0.214, -0.036, 0.018],
      [1.573, 0.178, 0.174, 0.059, -0.035],
      [2.26, 0.17, 0.179, -0.017, 0.054],
      [2.57, 0.146, 0.141, -0.09, 0.076],
      [3.038, 0.106, 0.102, 0.017, 0.097],
    ],
    bark,
    Mat.Wood,
    10,
  );
  for (let j = 0; j < 6; j++) {
    const a = j * 2.39;
    const p: V = [sin(a) * 0.358, 0.045, cos(a) * 0.378];
    s.rod([0, 0.813, 0], p, 0.128, bark, Mat.Wood, 0.079, 6);
    s.rod(p, [p[0] * 1.68, -0.031, p[2] * 1.68], 0.082, bark, Mat.Wood, 0.021, 5);
  }
  for (const d of sides) {
    s.rod([0, 2.17, 0.071], [0.656 * d, 2.726, 0.158], 0.137, bark, Mat.Wood, 0.089, 8);
    s.rod([0.656 * d, 2.726, 0.158], [1.62 * d, 2.932, 0.49], 0.099, bark, Mat.Wood, 0.041, 6);
    s.rod([0.935 * d, 2.778, 0.257], [1.107 * d, 3.126, 0.648], 0.066, bark, Mat.Wood, 0.026, 6);
  }
  s.rod([hung[0], hung[1], hung[2]], [hung[0], 2.922, hung[2]], 0.012, iron, Mat.Metal, 0.014, 5);
  for (const y of [2.709, 2.771]) s.cylinder([hung[0], y, hung[2]], 0.032, 0.053, brass, Mat.Brass, 6);
  for (let j = 0; j < 9; j++) {
    const a = j * 2.399,
      wide = j % 3 !== 0;
    const p: V = [sin(a) * (wide ? 0.574 : 0.293), 2.95 + 0.101 * j, cos(a) * (wide ? 0.704 : 0.281)];
    const peak: V = [
      sin(a) * (wide ? 1.849 : 1.074),
      (wide ? 3.289 : 4.091) + 0.087 * j,
      cos(a) * (wide ? 1.834 : 1.077),
    ];
    s.rod([0, 2.166 + 0.083 * j, 0], p, 0.126, tint(bark, 0.826), Mat.Wood, 0.079, 7);
    s.rod(p, peak, 0.087, bark, Mat.Wood, 0.036, 6);
    const end = sum(peak, [sin(a + 0.418) * 0.42, 0.352, cos(a + 0.418) * 0.378]);
    s.rod(peak, end, 0.039, bark, Mat.Wood, 0.011, 5);
  }
  // An old votive band and silk streamers mark the entry.
  s.hoop([0.048, 1.462, -0.026], 0.187, 0.023, brass, Mat.Brass, 11, 4);
  s.hoop([0.052, 1.524, -0.032], 0.183, 0.013, brass, Mat.Brass, 11, 4);
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6;
    s.group(T(0.048 + 0.199 * sin(a), 1.467, -0.026 + 0.199 * cos(a), a), () => {
      s.patch(
        2,
        7,
        (u, v) => [
          (u - 0.5) * 0.088 + v * 0.033,
          0.01 - v * (0.283 + 0.094 * sin(j + 2)),
          0.026 + 0.042 * v + 0.024 * sin(v * PI * 2),
        ],
        j % 2 ? 0xa64e34 : 0x337f85,
        Mat.Banner,
      );
    });
  }
}
function wistaria(stage: Stage, lens: Director, e: Environment, r: Region, x: number, z: number) {
  const yaw = x < 0 ? -0.13 : PI + 0.131;
  const root = T(x, 0, z, yaw);
  const close = hypot(x - lens.eye[0], z - lens.eye[2]) < 19;
  const lod = close && !e.low ? 1 : 0;
  const color = blend(r.tree, z > 0 ? 0xc1db76 : 0x77c490, 0.47);
  stage.draw('arboretum/trunk', bough, root);
  for (let j = 0; j < 10; j++) {
    const a = j * 2.399,
      wide = j % 3 !== 0;
    const p = at(root, [
      sin(a) * (wide ? 1.849 : 1.074),
      (wide ? 3.438 : 4.219) + 0.087 * j,
      cos(a) * (wide ? 1.834 : 1.077),
    ]);
    const size = 0.816 + 0.423 * (0.5 + 0.5 * cos(j * 4.185));
    const col = blend(color, 0xd7e269, 0.147 + 0.132 * sin(j * 6.988));
    stage.draw(
      'arboretum/leaves',
      crown,
      T(...p, a, 0, 0, size),
      tint(col, 0.941 + 0.143 * sin(j)),
      1,
      'opaque',
      undefined,
      lod,
    );
    if (wide) {
      for (let k = 0; k < 3; k++) {
        const d = a + 2.008 * k;
        const top = sum(p, [0.644 * sin(d), -0.191, 0.619 * cos(d)]);
        const angle = sin(d + e.time * 1.713) * 0.067;
        stage.draw(
          'arboretum/wisteria',
          blossom,
          T(...top, d, angle, angle * 0.733, 0.844 + 0.322 * cos(a + k)),
          z < 0 ? 0xd4a5fd : 0xffc4df,
          1,
          'opaque',
          undefined,
          lod,
        );
      }
    }
  }
  const lamp = at(root, hung);
  const swing = 0.045 * sin(e.time * 1.864 + z);
  stage.draw('arboretum/lamp', (s) => lantern(s, O, 0xffae52, 1.181), T(...lamp, yaw, swing, 0));
  halo(stage, lens, lamp, 0.846, 0xffb05b, 0.496);
  contact(stage, [x, 0.039, z], 1.162, 0.774, 0.749, yaw);
  if (e.low || !close) return;
  for (let j = 0; j < 24; j++) {
    const q = (j * 0.618 + e.time * (0.088 + 0.021 * sin(j))) % 1;
    const a = j * 2.398 + e.time * 0.096;
    const rad = 1.617 + 0.483 * sin(1.46 * j);
    const p = at(root, [
      rad * sin(a) + 0.371 * sin(9 * q + a),
      3.548 * (1 - q),
      rad * cos(a) + 0.172 * sin(a + q),
    ]);
    const size = 0.031 + 0.017 * sin(j);
    stage.draw(
      'arboretum/petal',
      (s) => leaf(s, [-0.6, 0, 0], [0.6, 0, 0], 0.179, 0.313, 0xffe6fc),
      T(...p, a, q * TAU * 1.653, q * 8, size),
      0xf5c9ef,
      1,
      'opaque',
    );
  }
}

/** Narrow rills ring the plaza, leaving all four crossings at path height.
 * Ground coverage remains terrain, blossoms and petals never receive stamps. */
// Span from the wisteria boughs to the corner posts of the side halls.
// The central sight line from the arrival bridge to the clock stays clear.
function garland(s: Sculpt, span: number, count: number) {
  const rope = (t: number): V => [span * t, 0.435 * t - 3.59 * t * (1 - t), 0];
  for (let i = 0; i < count; i++) {
    const a = rope(i / count),
      b = rope((i + 1) / count);
    s.rod(a, b, 0.021, 0x60352a, Mat.Wood, 0.021, 4);
    if (i === 0 || i === count - 1) continue;
    const p = lerp(a, b, 0.5);
    if (i % 3 === 1) {
      s.rod(p, sum(p, [0, -0.244, 0]), 0.019, brass, Mat.Brass, 0.023, 4);
      s.lathe(
        p,
        [
          [-0.571, 0.066],
          [-0.508, 0.142],
          [-0.306, 0.157],
          [-0.224, 0.091],
        ],
        0xe88b26,
        Mat.Window,
        7,
        false,
        true,
        0xffd988,
      );
      for (const y of [-0.559, -0.244]) s.cylinder(sum(p, [0, y, 0]), 0.122, 0.063, brass, Mat.Brass, 7);
    } else {
      const top = lerp(a, b, 0.108),
        end = lerp(a, b, 0.892);
      const tip = sum(p, [0, i % 2 ? -0.567 : -0.476, 0.078]);
      const c = [0xbd3742, 0x236e83, 0x345692, 0xd78c37][i % 4];
      const l = lerp(top, tip, 0.618),
        r = lerp(end, tip, 0.618);
      const u = lerp(top, tip, 0.707),
        v = lerp(end, tip, 0.707);
      s.quad(top, end, r, l, c, Mat.Cloth);
      s.quad(l, r, v, u, 0xffdf96, Mat.Cloth);
      s.tri(u, v, tip, c, Mat.Cloth);
    }
  }
}

function festivities(stage: Stage, low: boolean) {
  for (const x of sides)
    for (const z of sides) {
      for (const [dx, dz, count] of [
        [13.53, -0.62, 18],
        [4.45, 8.48, 12],
      ]) {
        stage.draw(
          'garden/garland/' + count,
          (s) => garland(s, hypot(dx, dz), count),
          T(4.44 * x, 3.98, 9.51 * z, -Math.atan2(z * dz, x * dx)),
          0xffffff,
          1,
          'opaque',
          undefined,
          low ? 0 : 1,
        );
      }
    }
  for (const side of sides)
    for (let j = 0; j < 5; j++) {
      const seed = j % 3;
      stage.draw(
        'garden/border/' + seed,
        (s) => peonies(s, seed),
        T(side * (2.44 + j * 0.633), 0.018, 17.386 + 0.26 * sin(j * 1.754), j, 0, 0, 0.84 + 0.102 * j),
        0xffffff,
        1,
        'opaque',
        undefined,
        0,
      );
    }
}

export function gardens(stage: Stage, lens: Director, e: Environment, r: Region, overhead: boolean) {
  if (!overhead) festivities(stage, e.low);
  for (let i = 0; i < 4; i++) {
    const yaw = (i * PI) / 2;
    const root = T(0, 0, 0, yaw);
    stage.draw('garden/rill/' + r.roof, (s) => s.terrain(() => channel(s, r)), root);
    stage.draw('garden/verge/' + r.roof, (s) => verge(s, r), root);
    if (!overhead && !e.low)
      for (let k = 0; k < 8; k++) {
        const angle = 0.233 + k * 0.141;
        const t = e.time;
        const a = clamp(angle + 0.112 * sin(k + t * 0.341 + i), 0.211, PI * 0.5 - 0.211);
        const p = at(root, [sin(a) * 8.699, 0.074, cos(a) * 8.699]);
        const f = clamp(sin(t * 1.421 + k * 5.61 + i));
        const d = hypot(p[0] - lens.eye[0], p[2] - lens.eye[2]);
        if (d < 18 && f > 0.06) mote(stage, p, 0.021, 0xc0fff8, f * 0.73, 2.38, a + PI / 2 + yaw, PI / 2);
      }
    const rng = random(i * 123 + 773);
    for (let j = 0; j < 20; j++) {
      const a = 0.242 + (j / 19) * 1.087;
      const d = 9.486 + rng() * 0.647;
      // Draw-distance changes must never reseed the next clump of flowers.
      const size = 0.394 + 0.737 * rng();
      const p = at(root, [sin(a) * d, 0.007, cos(a) * d]);
      if (abs(abs(p[0]) - 9.66) < 0.611 && p[2] < 3.2) continue;
      const distance = hypot(...sub(lens.eye, p));
      if (distance > 14 && (j % 2 || dot(lens.forward, sub(p, lens.eye)) < 0)) continue;
      const seed = Math.floor((j + 2 * i) / 3) % 6;
      stage.draw(
        'garden/border/' + seed,
        (s) => peonies(s, seed),
        T(...p, a, 0, 0, size),
        0xffffff,
        1,
        'opaque',
        undefined,
        e.low || distance > 14 ? 0 : 1,
      );
    }
    if (!overhead) {
      const x = i % 2 ? 4.44 : -4.44,
        z = i < 2 ? -9.51 : 9.51;
      wistaria(stage, lens, e, r, x, z);
    }
  }
}
