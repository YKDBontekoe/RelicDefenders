import { type Sculpt, Mat, T, PI, sides, TAU, sin, cos, O, blend } from '../core/sculpt';
import type { Module } from './castleWalls';
import { wing } from './moonmoths';
import { broadleaf } from './landscape';

const gold = 0xffc364,
  bronze = 0xad6834,
  oak = 0x77412b,
  ivory = 0xffedcc,
  basalt = 0x474763;
function bell(s: Sculpt, dye: number, earned: boolean) {
  for (const d of sides) {
    s.box([d * 0.77, 1.22, 0], [0.22, 2.44, 0.27], oak, Mat.Wood, 0.037);
    for (const z of sides) s.rod([d * 0.77, 0.09, z * 0.56], [d * 0.77, 1.24, 0], 0.099, oak, Mat.Wood);
    for (const y of [0.23, 2.14]) s.box([d * 0.77, y, 0], [0.29, 0.109, 0.33], gold, Mat.Brass, 0.028);
    s.group(T(d * 0.472, 2.61, 0, 0, 0, -0.394 * d), () =>
      s.box(O, [1.09, 0.165, 1.39], dye, Mat.Tile, 0.045),
    );
  }
  s.box([0, 2.33, 0], [1.99, 0.23, 0.293], oak, Mat.Wood, 0.045);
  s.bind(1, () => {
    s.cylinder([0, 2.1, 0], 0.115, 0.55, bronze, Mat.Brass, 10);
    s.lathe(
      O,
      [
        [0.884, 0.605],
        [0.99, 0.6],
        [1.05, 0.515],
        [1.37, 0.41],
        [1.802, 0.32],
        [1.926, 0.126],
      ],
      gold,
      Mat.Brass,
      14,
      false,
    );
    for (const y of [1.124, 1.541]) s.hoop([0, y, 0], y < 1.3 ? 0.492 : 0.388, 0.032, bronze, Mat.Brass);
    s.crystal([0, 1.324, 0.424], 0.111, 0.342, dye);
  });
  if (earned)
    s.bind(2, () => {
      s.rod([0, 0.66, 0], [0, 1.625, 0], 0.042, bronze, Mat.Brass);
      s.oval([0, 0.735, 0], [0.139, 0.13, 0.139], gold, Mat.Brass);
    });
}
function elder(s: Sculpt, _dye: number, earned: boolean) {
  s.lathe(
    O,
    [
      [0, 1.19],
      [0.32, 0.9],
      [0.37, 1],
      [0.48, 1],
    ],
    basalt,
    Mat.Masonry,
    10,
  );
  s.ring([0, 0.481, 0], 0.976, 0.105, gold, Mat.Brass, 10);
  s.rod([0, 0.44, 0], [0.2, 2.17, 0.1], 0.307, oak, Mat.Wood, 0.178);
  s.bind(1, () => {
    for (let i = 0; i < 7; i++) {
      const a = 2.4 * i;
      const x = sin(a) * 0.649,
        z = cos(a) * 0.653,
        y = 2.47 + i * 0.175;
      s.rod([0.13, 1.665, 0.059], [x, y, z], 0.138, oak, Mat.Wood, 0.062);
      if (!earned) continue;
      broadleaf(s, [x, y, z], 0.604, blend(0x21917b, 0xace96b, i / 7), i + 28, !s.detail);
      s.rod([x, y, z], [x, y - 0.804, z], 0.012, bronze, Mat.Brass);
      s.crystal([x, y - 0.805, z], 0.062, 0.236, 0xffdc64, Mat.Light);
    }
    if (earned) broadleaf(s, [0.187, 4, 0], 0.834, 0x78cd60, 61, !s.detail);
  });
}
function hart(s: Sculpt, _dye: number, earned: boolean) {
  const ice = 0x8fe7f8;
  s.cylinder([0, 0.16, 0], 1, 0.32, basalt, Mat.Masonry, 9, 0.867);
  s.cylinder([0, 0.33, 0], 0.885, 0.087, gold, Mat.Brass, 9);
  for (const d of sides) {
    for (const z of sides) {
      s.rod([d * 0.203, 1.387, z * 0.487], [d * 0.211, 0.833, z * 0.578], 0.14, ice, Mat.Crystal, 0.077);
      s.rod([d * 0.211, 0.833, z * 0.578], [d * 0.28, 0.365, z * 0.55], 0.084, ice, Mat.Crystal, 0.049);
    }
  }
  s.oval([0, 1.329, 0], [0.366, 0.377, 0.786], ice, Mat.Crystal);
  s.bind(1, () => {
    if (earned)
      for (const d of sides) {
        s.rod([d * 0.109, 2.216, 0.541], [d * 0.589, 2.738, 0.406], 0.069, gold, Mat.Brass, 0.044);
        s.rod([d * 0.589, 2.738, 0.406], [d * 0.654, 3.151, 0.378], 0.05, gold, Mat.Brass, 0.012);
        for (let j = 1; j <= 3; j++)
          s.rod(
            [d * (0.112 + j * 0.149), 2.212 + j * 0.163, 0.54 - j * 0.04],
            [d * (0.096 + j * 0.133), 2.563 + j * 0.198, 0.441 - j * 0.04],
            0.038,
            gold,
            Mat.Brass,
            0.008,
          );
        s.rod([d * 0.393, 2.527, 0.451], [d * 0.886, 2.879, 0.393], 0.052, gold, Mat.Brass, 0.01);
      }
    s.rod([0, 1.324, 0.471], [0, 2.137, 0.57], 0.31, ice, Mat.Crystal, 0.154);
    s.oval([0, 2.157, 0.619], [0.204, 0.215, 0.305], ice, Mat.Crystal);
    s.oval([0, 2.081, 0.837], [0.156, 0.128, 0.165], ivory, Mat.Stone);
    for (const d of sides) {
      s.oval([d * 0.161, 2.198, 0.752], [0.038, 0.036, 0.044], basalt, Mat.Stone);
      s.rod([d * 0.098, 2.186, 0.528], [d * 0.303, 2.415, 0.519], 0.089, ice, Mat.Crystal, 0.008);
    }
  });
}
function wings(s: Sculpt, h: number, c: number, flap = false) {
  for (const d of sides)
    s.bind(flap && d > 0 ? 2 : 1, () => {
      for (let i = 0; i < 5; i++) {
        const x = d * (0.345 + 0.137 * i);
        s.rod(
          [0.12 * d, h + 0.13 * i, 0],
          [x, h + 0.35 + 0.172 * i, -0.168],
          0.103,
          i % 2 ? gold : c,
          Mat.Brass,
          0.018,
          6,
        );
      }
    });
  s.oval([0, h + 0.25, 0], [0.197, 0.365, 0.249], c, Mat.Brass);
  s.rod([0, h + 0.39, 0.04], [0, h + 0.724, 0.168], 0.126, gold, Mat.Brass, 0.109);
  s.oval([0, h + 0.746, 0.173], [0.157, 0.164, 0.179], gold, Mat.Brass);
  s.rod([0, h + 0.785, 0.307], [0, h + 0.693, 0.479], 0.094, ivory, Mat.Stone, 0.01);
  for (const d of sides) s.oval([d * 0.126, h + 0.786, 0.243], [0.033, 0.036, 0.039], basalt, Mat.Stone);
}
function firebird(s: Sculpt, _dye: number, earned: boolean) {
  s.lathe(
    O,
    [
      [0, 0.96],
      [0.245, 0.85],
      [0.314, 0.621],
      [1.045, 0.31],
      [1.351, 0.931],
      [1.484, 0.93],
    ],
    basalt,
    Mat.Masonry,
    10,
  );
  s.hoop([0, 1.411, 0], 0.912, 0.065, gold, Mat.Brass, 10);
  if (!earned) return;
  s.cylinder([0, 1.469, 0], 0.85, 0.068, 0xff8831, Mat.Hot, 12);
  wings(s, 1.51, 0xed512a, true);
  for (const d of sides)
    for (let i = 0; i < 3; i++)
      s.crystal([d * 0.478, 1.59, (i - 1) * 0.434], 0.119, 0.534, 0xff9a27, Mat.Hot);
}
function vane(s: Sculpt, dye: number, earned: boolean) {
  s.lathe(
    O,
    [
      [0, 0.86],
      [0.244, 0.683],
      [0.286, 0.418],
      [0.888, 0.16],
      [3.4, 0.048],
    ],
    bronze,
    Mat.Brass,
    10,
  );
  for (const y of [1.08, 2.79, 3.307]) s.oval([0, y, 0], [0.182, 0.18, 0.18], gold, Mat.Brass);
  s.bind(1, () => {
    s.rod([0, 3.043, -0.773], [0, 3.043, 0.779], 0.041, gold, Mat.Brass);
    s.rod([0, 3.043, 0.6], [0, 3.043, 0.895], 0.162, gold, Mat.Brass, 0.01, 4);
    s.box([0, 3.043, -0.59], [0.047, 0.298, 0.413], dye, Mat.Metal);
    if (earned) wings(s, 3.307, 0x52ab9b);
  });
}
function lotus(s: Sculpt, _dye: number, earned: boolean) {
  s.lathe(
    O,
    [
      [0, 1.585],
      [0.26, 1.48],
      [0.35, 1.58],
      [0.45, 1.58],
    ],
    0x93a3ab,
    Mat.Masonry,
    14,
  );
  s.hoop([0, 0.442, 0], 1.519, 0.066, gold, Mat.Brass, 14);
  if (earned) s.cylinder([0, 0.46, 0], 1.436, 0.032, 0x359fae, Mat.Water, 18);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    s.group(T(0, 0.35, 0, a), () => {
      s.oval([0, 0.136, 0.91], [0.298, 0.066, 0.523], 0x389073, Mat.Leaf, 8, 4);
      if (!earned) return;
      s.group(T(0, 0.466, 0.57, 0, -0.628), () =>
        s.oval(O, [0.205, 0.132, 0.556], i % 2 ? 0xfda3ba : 0xffe6c0, Mat.Silk, 9, 6),
      );
    });
  }
  s.lathe(
    O,
    [
      [0.493, 0.253],
      [1.04, 0.201],
      [1.246, 0.546],
      [1.33, 0.534],
    ],
    gold,
    Mat.Brass,
    12,
  );
  if (earned)
    s.bind(1, () => {
      s.crystal([0, 1.737, 0], 0.277, 0.898, 0x47dcff);
      s.group(T(0, 1.733, 0, 0, PI / 2), () => s.hoop(O, 0.434, 0.018, ivory, Mat.Brass));
    });
}

function moth(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.512],
      [0.098, 0.524],
      [0.191, 0.349],
      [0.34, 0.215],
      [0.556, 0.082],
      [1.337, 0.103],
      [1.427, 0.267],
    ],
    basalt,
    Mat.Masonry,
    8,
  );
  for (const [y, r] of [
    [0.147, 0.412],
    [0.514, 0.116],
    [1.341, 0.143],
    [1.449, 0.301],
    [2.124, 0.277],
  ]) {
    s.cylinder([0, y, 0], r, 0.059, gold, Mat.Brass, 10);
  }
  for (const d of sides) {
    s.rod([d * 0.247, 1.446, 0], [d * 0.246, 2.127, 0], 0.024, gold, Mat.Brass);
    s.group(T(0, 1.807, 0, 0, Math.PI / 2, d < 0 ? Math.PI : 0, 2.192), () => wing(s));
  }
  s.crystal([0, 1.788, 0], 0.229, 0.656, 0x6fffed, Mat.Light);
  s.cylinder([0, 2.213, 0], 0.371, 0.17, basalt, Mat.Tile, 8, 0.112);
  s.crystal([0, 2.331, 0], 0.072, 0.26, gold, Mat.Brass);
}

const designs: Partial<Record<Module, (s: Sculpt, dye: number, earned: boolean) => void>> = {
  bell,
  tree: elder,
  hart,
  phoenix: firebird,
  vane,
  lotus,
  moth,
};
/** Both the village keepsake and the unlocked castle piece use the same sculpture. */
export function heirloom(s: Sculpt, k: Module, dye: number, earned = true) {
  const make = designs[k];
  if (!make) return false;
  make(s, dye, earned);
  return true;
}
