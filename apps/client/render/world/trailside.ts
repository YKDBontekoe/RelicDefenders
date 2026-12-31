import { type Sculpt, type V, Mat, T, O, PI, TAU, sin, cos, sides } from '../core/sculpt';

const walnut = 0x663824,
  oak = 0xb57137,
  honey = 0xe6a24a,
  gold = 0xffce70,
  iron = 0x39435b,
  flax = 0xffe6bd;
const colours = [0xffd96f, 0xff884e, 0x71ffd3, 0x7dc7ff, 0xffc264, 0x88ef8c];

/** Match the glint on the lock to the seal represented by each little scene. */
export function findColour(seal: number) {
  return colours[seal] ?? colours[0];
}

function cart(s: Sculpt) {
  // A splintered shaft and the red, iron-bound wheel of a cider cart.
  s.group(T(-0.94, 0.833, 0.65, -0.273, PI / 2 - 0.224), () => {
    s.hoop(O, 0.798, 0.095, 0xac3d24, Mat.Wood, 18);
    s.hoop(O, 0.896, 0.032, iron, Mat.Metal, 18);
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10;
      const x = 0.796 * cos(a),
        z = 0.796 * sin(a);
      if (i !== 3) s.rod(O, [x, 0, z], 0.05, oak, Mat.Wood, 0.041);
      s.cylinder([x, 0.082, z], 0.029, 0.043, gold, Mat.Brass, 6);
    }
    s.cylinder(O, 0.175, 0.42, walnut, Mat.Wood);
    s.cylinder([0, 0.17, 0], 0.146, 0.092, iron, Mat.Metal);
    s.cylinder([0, 0.229, 0], 0.069, 0.055, honey, Mat.Brass, 6);
  });
  for (const side of sides) {
    s.rod(
      [-0.9, 0.41, 0.956 + side * 0.208],
      [1.68, 0.041, 0.37 + side * 0.208],
      0.084,
      oak,
      Mat.Wood,
      0.066,
      4,
    );
    s.box(
      [0.86, 0.132 + side * 0.092, 0.64],
      [0.64, 0.144, 0.386],
      side < 0 ? walnut : honey,
      Mat.DeckX,
      0.01,
    );
  }
  for (let i = 0; i < 7; i++) {
    const x = 0.57 + i * 0.138,
      z = -0.072 + 0.25 * sin(i * 2.4);
    s.oval([x, 0.119, z], [0.12, 0.116, 0.113], i % 3 === 0 ? 0xd4ac36 : 0xd43d23, Mat.Leaf, 7, 5);
    s.rod([x, 0.2, z], [x + 0.02, 0.292, z], 0.014, walnut, Mat.Wood);
    s.oval([x + 0.068, 0.255, z], [0.06, 0.023, 0.042], 0x769835, Mat.Leaf, 5, 3);
  }
}

function herbs(s: Sculpt) {
  s.group(T(-0.83, 0, 0.323, -0.27), () => {
    s.lathe(
      O,
      [
        [-0.12, 0.2],
        [0.071, 0.381],
        [0.456, 0.411],
        [0.606, 0.282],
        [0.69, 0.374],
      ],
      0xb37c4a,
      Mat.Canvas,
      10,
    );
    s.hoop([0, 0.594, 0], 0.321, 0.037, flax, Mat.Cloth, 11);
    for (const d of sides) s.rod([0, 0.625, -0.31], [d * 0.13, 0.346, -0.406], 0.022, flax, Mat.Cloth);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        r = 0.33 + 0.239 * sin(i * 4.29),
        h = 1.38 + 0.248 * cos(i * 4);
      const end: V = [r * sin(a), h, r * cos(a)];
      s.rod([0, 0.482, 0], end, 0.017, 0x508651, Mat.Leaf);
      s.group(T(end[0] * 0.61, h * 0.805, end[2] * 0.628, a, 0.702), () => {
        s.oval([0, 0, 0.076], [0.066, 0.19, 0.037], i % 2 === 0 ? 0x4ca06b : 0x9ac247, Mat.Leaf, 5, 4);
      });
      const c = [0xc47dfa, 0x8364ec, 0xffabce][i % 3];
      s.oval(end, [0.084, 0.148, 0.078], c, Mat.Leaf, 6, 5);
      if (s.detail)
        for (const d of sides)
          s.oval([end[0] + d * 0.065, h - 0.066, end[2] + 0.025], [0.055, 0.087, 0.051], c, Mat.Leaf, 5, 3);
      s.oval([end[0], h + 0.132, end[2]], [0.031, 0.051, 0.035], flax, Mat.Light, 5, 3);
    }
  });
  for (const d of sides)
    s.group(T(0.924 + 0.172 * d, 0.015, 0.056 + 0.204 * d, 0, 0, 0, 0.876 + 0.246 * d), () => {
      s.lathe(
        O,
        [
          [0, 0.121],
          [0.123, 0.207],
          [0.264, 0.185],
          [0.341, 0.081],
          [0.45, 0.088],
        ],
        d === 1 ? 0x2aaba7 : 0x774fbf,
        Mat.Crystal,
        8,
      );
      s.cylinder([0, 0.467, 0], 0.065, 0.115, oak, Mat.Wood, 8);
      s.hoop([0, 0.403, 0], 0.099, 0.022, gold);
      s.hoop([0, 0.174, 0], 0.195, 0.021, flax, Mat.Cloth, 8);
      s.crystal([0, 0.195, -0.205], 0.05, 0.133, d === 1 ? 0x60ffe1 : 0xffa6ef, Mat.Light);
    });
}
function quarry(s: Sculpt) {
  for (const d of sides) {
    s.group(T(0.881 * d, 0, 0.271, d * 0.471), () => {
      s.lathe(
        O,
        [
          [-0.32, 0.585],
          [0.124, 0.551],
          [0.314, 0.421],
          [0.419, 0.202],
        ],
        0x586881,
        Mat.Stone,
        7,
      );
      for (let i = 0; i < 6; i++) {
        const a = i * 2.399;
        s.group(T(0.345 * sin(a), 0.22, 0.366 * cos(a), a, 0.53), () => {
          s.crystal(
            [0, 0.253, 0],
            0.139,
            0.652 + 0.282 * sin(i * 3.58),
            i % 2 ? 0x48a7ce : 0x4273bd,
            Mat.Crystal,
          );
          s.crystal([0.107, 0.11, 0.08], 0.087, 0.533, 0x8fe6fb);
        });
      }
    });
  }
  s.group(T(-0.819, 0.491, 0.394, 0.156, -0.146, -0.265), () => {
    s.rod([0, -0.303, 0], [0, 1.336, 0], 0.057, oak, Mat.Wood);
    s.rod([0, 0.201, 0], [0, 0.54, 0], 0.063, walnut, Mat.Leather);
    s.box([0, 1.203, 0], [0.22, 0.213, 0.212], iron, Mat.Metal, 0.022);
    for (const d of sides) {
      s.rod([0, 1.215, 0], [d * 0.348, 1.155, 0], 0.105, 0x91aec2, Mat.Metal, 0.072, 5);
      s.rod([d * 0.348, 1.155, 0], [d * 0.629, 0.941, 0], 0.073, 0xc0e2f5, Mat.Metal, 0.006, 5);
      s.rod([d * 0.109, 1.2, 0], [d * 0.152, 1.193, 0], 0.119, gold, Mat.Brass, 0.119, 6);
    }
  });
}
function offerings(s: Sculpt) {
  const ash = 0x9a7766,
    vermilion = 0xb33629;
  for (const d of sides) {
    const x = d * 0.787;
    s.box([x, 0.088, 0.627], [0.419, 0.477, 0.44], ash, Mat.Stone, 0.041);
    s.cylinder([x, 0.998, 0.627], 0.106, 1.42, vermilion, Mat.Wood, 8);
    for (const y of [0.425, 1.411, 1.666]) s.cylinder([x, y, 0.627], 0.148, 0.074, gold, Mat.Gilt, 8);
    s.rod([0, 1.653, 0.627], [1.154 * d, 1.833, 0.627], 0.104, walnut, Mat.Wood, 0.119, 4);
    s.rod([0, 1.785, 0.627], [1.154 * d, 1.965, 0.627], 0.052, honey, Mat.Brass, 0.057, 4);
    s.box([x, 0.106, -0.045], [0.548, 0.26, 0.651], 0x604e5a, Mat.Stone, 0.041);
    for (let i = 0; i < 3; i++) {
      const h = [0.631, 0.414, 0.545][i],
        z = i * 0.163 - 0.204,
        at = x + d * [0.075, -0.089, 0.112][i];
      s.cylinder([at, 0.236 + h * 0.5, z], 0.086, h, flax, Mat.Cloth, 8);
      s.hoop([at, 0.28, z], 0.092, 0.014, honey, Mat.Brass, 8);
      s.crystal([at, h + 0.353, z], 0.058, 0.229, 0xff9638, Mat.Light, 6);
      s.crystal([at, h + 0.316, z - 0.034], 0.042, 0.149, 0xfff890, Mat.Light);
    }
  }
  s.box([0, 1.43, 0.611], [1.892, 0.095, 0.15], vermilion, Mat.Wood);
  s.group(T(0, 1.442, 0.424, 0, PI / 2), () => {
    s.hoop(O, 0.302, 0.044, gold, Mat.Gilt, 12);
    s.hoop(O, 0.237, 0.013, honey, Mat.Brass, 12);
  });
  s.crystal([0, 1.449, 0.412], 0.138, 0.444, 0xff9023, Mat.Light, 6);
}
function ranger(s: Sculpt) {
  const moss = 0x41653c,
    sage = 0x8a9b5b;
  s.group(T(-0.831, 0, 0.33, -0.184), () => {
    s.box([0, 0.429, 0], [0.75, 0.868, 0.449], moss, Mat.Canvas, 0.082);
    s.box([0, 0.373, -0.277], [0.619, 0.481, 0.173], oak, Mat.Leather, 0.052);
    s.box([0, 0.643, -0.312], [0.632, 0.177, 0.14], walnut, Mat.Leather, 0.039);
    s.rod([-0.543, 1, 0], [0.543, 1, 0], 0.22, sage, Mat.Cloth, 0.22, 10);
    for (const d of sides) {
      s.rod([d * 0.524, 1, 0], [d * 0.563, 1, 0], 0.144, moss, Mat.Cloth);
      const x = d * 0.217;
      s.rod([x - 0.049, 1, 0], [x + 0.049, 1, 0], 0.233, walnut, Mat.Leather, 0.233, 10);
      s.box([x, 0.735, -0.26], [0.074, 0.523, 0.05], walnut, Mat.Leather);
      s.box([x, 0.598, -0.385], [0.094, 0.12, 0.028], gold, Mat.Brass, 0.01);
    }
    for (const d of sides) {
      const knee: V = [-0.488 + 0.12 * d, 1.09 + 0.54 * d, -0.328];
      const tip: V = [-0.158 + 0.24 * d, 1.09 + 0.936 * d, -0.328];
      s.rod([-0.658, 1.09, -0.328], knee, 0.054, honey, Mat.Wood, 0.037);
      s.rod(knee, tip, 0.037, oak, Mat.Wood, 0.011);
    }
    s.rod([-0.398, 0.154, -0.328], [0.082, 2.026, -0.328], 0.009, flax, Mat.Cloth);
  });
  s.group(T(0.881, 0.024, 0.191, 0, 0, -0.165), () => {
    s.cylinder([0, 0.419, 0], 0.151, 0.917, 0x864533, Mat.Leather, 9, 0.229);
    for (const y of [0.081, 0.814]) s.cylinder([0, y, 0], 0.166 + y * 0.093, 0.087, gold, Mat.Brass, 9);
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6,
        h = 1.374 + 0.132 * sin(i * 7.741);
      s.group(T(0.112 * sin(a), 0.742, 0.112 * cos(a), a, 0.183), () => {
        s.rod([0, -0.132, 0], [0, h - 0.696, 0], 0.016, flax, Mat.Wood);
        for (const d of sides)
          s.rod(
            [0, h - 0.975, 0],
            [d * 0.043, h - 0.741, 0],
            0.018,
            i % 2 ? 0xa9d88f : 0xf0482b,
            Mat.Feather,
            0.054,
            4,
          );
      });
    }
  });
}

/** Stage each discovery around the lock, leaving the lid and the near side clear. */
export function trailside(s: Sculpt, seal: number) {
  [undefined, cart, herbs, quarry, offerings, ranger][seal]?.(s);
}
