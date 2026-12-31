import { tales } from '../../../../packages/content/frontier/tales';
import { type Sculpt, type V, Mat, T, O, PI, TAU, sin, cos, sides, tint, blend } from '../core/sculpt';
import { shield } from '../actors/weapons';
import { lantern } from './ambient';
import { leaf, lily } from './gardens';

const wood = 0x754028,
  rope = 0xb78445,
  brass = 0xe7a542,
  cream = 0xffe6aa,
  steel = 0x566074;

/** Each street workshop lays its wares on a cloth on the flat market verge. */
export function marketCloth(s: Sculpt, biome: number) {
  const c = tales[biome].hue;
  s.box([0, 0.008, 0], [3.41, 0.026, 2.64], tint(c, 0.53), Mat.Cloth);
  s.box([0, 0.019, 0], [2.91, 0.013, 2.16], c, Mat.Cloth);
  for (const d of sides) {
    s.box([0, 0.021, d * 1.197], [3.24, 0.012, 0.052], cream, Mat.Cloth);
    s.box([d * 1.566, 0.021, 0], [0.049, 0.012, 2.315], cream, Mat.Cloth);
    if (s.detail)
      for (let i = -10; i <= 10; i++) {
        const x = i * 0.15;
        s.rod(
          [x, 0.015, d * 1.28],
          [x, 0.012, d * (1.398 + 0.024 * sin(i))],
          0.013,
          cream,
          Mat.Cloth,
          0.009,
          4,
        );
      }
    for (let i = -4; i <= 4; i++) {
      s.group(T(i * 0.296, 0.027, d * 0.898, PI / 4), () => {
        s.box(O, [0.186, 0.009, 0.186], cream, Mat.Cloth);
        s.box([0, 0.004, 0], [0.106, 0.007, 0.106], brass, Mat.Cloth);
      });
    }
  }
}

function harvest(s: Sculpt) {
  for (let j = -1; j <= 1; j++) {
    s.group(T(j * 0.806, 0.03, 1.042), () => {
      s.lathe(
        O,
        [
          [0, 0.239],
          [0.283, 0.333],
          [0.337, 0.333],
        ],
        rope,
        Mat.Wood,
        9,
      );
      s.hoop([0, 0.324, 0], 0.324, 0.029, wood, Mat.Wood, 9, 4);
      for (let i = 0; i < 9; i++) {
        const k = i < 6 ? 0.201 : 0.101;
        const a = (i * PI) / (i < 6 ? 3 : 1.5);
        const x = k * sin(a),
          z = k * cos(a),
          y = i < 6 ? 0.352 : 0.487;
        s.oval([x, y, z], [0.116, 0.109, 0.114], [0xbb3124, 0xe59a29, 0x8dbf3a][j + 1], Mat.Paint, 7, 4);
        if (s.detail) leaf(s, [x, y + 0.092, z], [x + 0.114, y + 0.144, z - 0.033], 0.018, 0.041, 0x40752f);
      }
    });
  }
  for (const d of sides)
    for (let i = -2; i <= 2; i++) {
      const tip: V = [1.32 * d + i * 0.08, 2.351 + 0.19 * cos(i * 1.37), 1.029];
      s.rod([1.549 * d, 1.149, 1.188], tip, 0.021, 0xd59f2a, Mat.Leaf);
      s.oval(tip, [0.055, 0.18, 0.055], 0xf6c84c, Mat.Leaf, 5, 4);
    }
}

function nursery(s: Sculpt) {
  for (let i = -2; i <= 2; i++) {
    const h = 0.57 + 0.242 * cos(2.48 * i);
    s.group(T(i * 0.565, 0.024, 1.006), () => {
      s.cylinder([0, 0.126, 0], 0.149, 0.252, 0xbb5331, Mat.Stone, 8, 0.207);
      s.cylinder([0, 0.248, 0], 0.242, 0.082, 0xe78f49, Mat.Stone, 8);
      s.rod([0, 0.236, 0], [0, h, 0], 0.022, 0x457239, Mat.Leaf);
      for (let j = 0; j < 5; j++) {
        const a = j * 2.39;
        leaf(s, [0, 0.269, 0], [0.263 * cos(a), 0.313 + h * 0.195, 0.263 * sin(a)], 0.178, 0.092, 0x7db239);
      }
      lily(s, [0, h, 0], 0.219, i % 2 ? 0xf091c6 : cream, 7);
    });
  }
  const arch = (i: number): V => [1.549 * sin((i * PI) / 20), 1.116 + 2.09 * cos((i * PI) / 20), 1.131];
  for (let j = -10; j <= 10; j++) {
    const p = arch(j);
    if (j < 10) s.rod(p, arch(j + 1), 0.051, 0x457239, Mat.Wood, 0.051, 6);
    leaf(s, p, [p[0] + 0.211, p[1] - 0.346, 0.957], 0.146, 0.133, 0x7ab537);
    if (j % 2) lily(s, [p[0], p[1], 1.086], 0.167, j % 3 ? 0xe8829c : cream);
  }
}

function winterLights(s: Sculpt) {
  for (let j = -3; j <= 3; j++) {
    const x = 0.38 * j;
    const h = 2.466 + 0.316 * cos(j * 2.39);
    s.rod([x, 3.269, 1.136], [x, h + 0.345, 1.064], 0.016, brass, Mat.Brass);
    lantern(s, [x, h, 1.064], j % 2 ? 0x7cdfff : cream, 1.14);
    s.crystal([x, h - 0.366, 1.064], 0.098, 0.37, 0xb2edff, Mat.Crystal);
  }
  for (let j = -5; j <= 5; j++) {
    const h = 0.203 + 0.086 * cos(j * 2.385);
    s.cylinder([j * 0.22, h + 0.032, 1], 0.092, h * 2, cream, Mat.Paint, 7);
    s.crystal([j * 0.22, h * 2 + 0.077, 1], 0.042, 0.111, 0xffae43, Mat.Light);
  }
}

function forge(s: Sculpt) {
  for (const d of sides) {
    const x = 1.174 * d;
    s.rod([x, 0.026, 1.22], [x, 2.94, 1.22], 0.05, wood, Mat.Wood);
    s.crystal([x, 2.967, 1.22], 0.127, 0.579, steel, Mat.Metal, 4);
    s.rod([x, 1.234, 1.225], [x, 1.234, 1.093], 0.054, wood, Mat.Wood);
    s.group(T(x, 1.234, 1.093, PI, 0, 0, 1.14), () => shield(s, steel, brass, 0xff7334, 1, d < 0));
    for (let i = 0; i < 5; i++)
      s.box([x, i * 0.094 + 0.08, 1.058], [0.463, 0.095, 0.257], i % 2 ? 0xd76825 : steel, Mat.Metal, 0.018);
  }
}

function astronomer(s: Sculpt) {
  s.box([0, 2.024, 1.21], [2.965, 2.295, 0.032], 0x302a58, Mat.Banner);
  for (const d of sides) s.box([0, 2.02 + 1.108 * d, 1.21], [2.978, 0.086, 0.084], brass, Mat.Brass);
  for (let i = 0; i < 26; i++) {
    const r = Math.sqrt((i + 1) / 26);
    const x = 1.404 * r * sin(i * 2.39),
      y = 2.032 + 1.001 * r * cos(i * 2.39);
    s.crystal([x, y, 1.163], 0.034, 0.143, cream, Mat.Light, 4);
  }
  for (let j = -2; j <= 2; j++)
    s.group(T(1.09, 0.069 + 0.115 * (j + 2), 0.824, 0.187 * sin(j * 19)), () => {
      s.box(O, [0.582, 0.113, 0.378], j % 2 ? 0x814f79 : 0x3f6797, Mat.Leather, 0.023);
      s.box([0.03, 0, -0.01], [0.538, 0.076, 0.372], cream, Mat.Cloth);
    });
}

function lotusLight(s: Sculpt) {
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.559,
      h = 2.459 + 0.121 * cos(i * 2.34);
    s.rod([x, 3.259, 1.175], [x, h - 0.079, 1.008], 0.014, brass, Mat.Brass);
    s.oval([x, h, 1.008], [0.116, 0.178, 0.116], 0xffc674, Mat.Hot, 8, 5);
    for (let j = 0; j < 7; j++) {
      const a = (j * TAU) / 7;
      leaf(
        s,
        [x, h - 0.099, 1.008],
        [x + 0.238 * cos(a), h + 0.143, 1.008 + 0.238 * sin(a)],
        -0.035,
        0.113,
        j % 2 ? 0xff9cae : cream,
      );
    }
    const p: V = [x, 0.246, 0.951];
    s.cylinder([x, 0.126, 0.951], 0.151, 0.201, wood, Mat.Wood, 9, 0.245);
    s.cylinder(p, 0.227, 0.042, 0x4ab3c0, Mat.Paint, 10);
    s.hoop(p, 0.236, 0.031, brass, Mat.Brass, 10, 4);
    lily(s, [x, 0.267, 0.951], 0.198, i % 2 ? 0xe490b7 : cream, 7);
  }
}

const trades = [harvest, nursery, winterLights, forge, astronomer, lotusLight];

/** A light rack hangs behind the workers. Its crossbar carries the cloth and each local display. */
export function craftDisplay(s: Sculpt, biome: number) {
  const c = tales[biome].hue;
  for (const d of sides) {
    const x = d * 1.549;
    s.rod([x, 0.019, 1.188], [x, 3.509, 1.188], 0.078, wood, Mat.Wood, 0.064, 7);
    s.cylinder([x, 0.151, 1.188], 0.149, 0.286, brass, Mat.Brass, 7, 0.113);
    s.crystal([x, 3.562, 1.188], 0.126, 0.408, brass, Mat.Brass, 5);
    s.rod([x, 2.634, 1.188], [x, 3.021, 0.418], 0.045, rope, Mat.Wood);
    s.rod([x, 3.336, 1.188], [x, 2.928, 0.154], 0.041, wood, Mat.Wood);
    s.rod([x, 3.09, 1.189], [x * 0.618, 3.258, 1.19], 0.042, brass, Mat.Brass);
    lantern(s, [x, 2.554, 0.202], biome === 2 ? 0x86e1ff : 0xffbf55, 1.276);
  }
  s.rod([-1.701, 3.27, 1.169], [1.701, 3.27, 1.169], 0.079, wood, Mat.Wood);
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.502;
    const shade = i % 2 ? blend(c, cream, 0.205) : c;
    s.patch(
      1,
      5,
      (u, v) => [x + (u - 0.5) * 0.502, 2.99 + v * 0.392 - 0.092 * sin(PI * v), 0.116 + v * 1.22],
      shade,
      Mat.Cloth,
    );
    s.box([x, 2.896, 0.116], [0.501, 0.205, 0.053], shade, Mat.Cloth);
    s.tri(
      [x - 0.25, 2.798, 0.115],
      [x, 2.684, 0.113],
      [x + 0.25, 2.798, 0.115],
      shade,
      Mat.Cloth,
      [0, 0, -1],
    );
    s.rod([x - 0.251, 2.809, 0.084], [x, 2.694, 0.082], 0.016, brass, Mat.Brass);
    s.rod([x + 0.251, 2.809, 0.084], [x, 2.694, 0.082], 0.016, brass, Mat.Brass);
  }
  trades[biome](s);
}
