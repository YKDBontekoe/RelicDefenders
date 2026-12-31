import { circuitRules } from '../../../../packages/content/frontier/circuits';
import { mounts } from '../../../../packages/content/frontier/roads';
import { type Sculpt, type V, Mat, T, PI, sides, tint } from '../core/sculpt';

const tack = 0x532e29,
  brass = 0xeeaf4b;
const elk = 1;
type Coat = (typeof mounts)[number];

function saddle(s: Sculpt, h: Coat) {
  s.oval([0, 1.416, -0.086], [0.386, 0.205, 0.512], h.cloth, Mat.Cloth);
  s.oval([0, 1.507, -0.049], [0.344, 0.122, 0.332], tack, Mat.Leather);
  for (const side of sides) {
    s.rod(
      [-0.27, 1.573, 0.281 * side - 0.055],
      [0.27, 1.573, 0.281 * side - 0.055],
      0.074,
      tack,
      Mat.Leather,
    );
    s.group(T(0.345 * side, 1.24, -0.081, 0, 0, 0.056 * side), () => {
      s.box([0, 0, 0], [0.052, 0.459, 0.76], h.cloth, Mat.Cloth, 0.024);
      s.box([0, -0.209, 0], [0.061, 0.026, 0.759], brass, Mat.Brass);
      s.box([0.054 * side, 0.026, -0.299], [0.162, 0.289, 0.227], 0x835136, Mat.Leather, 0.03);
      s.box([0.096 * side, 0.071, -0.299], [0.117, 0.18, 0.251], 0x9e6542, Mat.Leather, 0.022);
      s.box([0.159 * side, 0.012, -0.299], [0.015, 0.049, 0.048], brass, Mat.Brass);
      s.rod([0.018 * side, 0.242, 0.043], [0.056 * side, -0.355, 0.162], 0.023, tack, Mat.Leather);
      s.box([0.07 * side, -0.372, 0.174], [0.163, 0.031, 0.13], brass, Mat.Brass, 0.01);
    });
    s.rod([0.263 * side, 1.385, 0.333], [0.263 * side, 1.135, 0.706], 0.041, tack, Mat.Leather);
    s.rod([0.263 * side, 1.135, 0.706], [0, 1.104, 0.87], 0.041, tack, Mat.Leather);
    s.rod([0.092 * side, 1.598, -0.401], [0.362 * side, 1.483, -0.4], 0.124, h.cloth, Mat.Cloth);
    s.rod([0.234 * side, 1.535, -0.4], [0.276 * side, 1.52, -0.4], 0.131, tack, Mat.Leather);
  }
  s.crystal([0, 1.099, 0.875], 0.078, 0.202, brass, Mat.Gilt);
}

function antlers(s: Sculpt, side: number) {
  const horn = 0xffe6be;
  const point = (x: number, y: number, z: number): V => [side * x, y, z];
  const root = point(0.081, 2.139, 1.03),
    branch = point(0.276, 2.355, 0.943),
    tip = point(0.472, 2.572, 0.714);
  s.rod(root, branch, 0.044, horn, Mat.Scale, 0.041);
  s.rod(branch, tip, 0.042, horn, Mat.Scale, 0.027);
  s.rod(tip, point(0.436, 2.763, 0.573), 0.029, horn, Mat.Scale, 0.003);
  s.rod(tip, point(0.539, 2.759, 0.825), 0.021, horn, Mat.Scale, 0.004);
  s.rod(branch, point(0.378, 2.661, 1.021), 0.032, horn, Mat.Scale, 0.004);
  s.rod(point(0.174, 2.242, 0.992), point(0.202, 2.38, 1.183), 0.022, horn, Mat.Scale, 0.002);
}

function head(s: Sculpt, h: Coat, stag: boolean) {
  s.rod([0, 1.263, 0.491], [0, 2.029, 0.938], 0.307, h.coat, Mat.Fur, 0.159, 10, true);
  for (let i = 0; i < 6; i++) {
    const y = 1.542 + i * 0.12,
      z = 0.385 + 0.075 * i;
    s.rod([0, y, z + 0.118], [0, y + 0.045, z - 0.096], 0.128, h.mane, Mat.Hair, 0.03);
  }
  s.oval([0, 2.01, 1.012], [0.173, 0.208, 0.249], h.coat, Mat.Fur);
  s.rod([0, 2.042, 1.074], [0, 1.767, 1.384], 0.154, h.coat, Mat.Fur, 0.113, 9, true);
  s.oval([0, 1.765, 1.386], [0.127, 0.106, 0.145], tint(h.mane, 1.4), Mat.Fur);
  s.rod([0, 2.133, 1.172], [0, 1.846, 1.467], 0.047, h.mark, Mat.Fur, 0.026);
  s.rod([0, 2.197, 0.973], [0, 2.096, 1.148], 0.089, h.mane, Mat.Hair, 0.014);
  for (const side of sides) {
    const d = side;
    if (stag) antlers(s, side);
    s.rod(
      [d * 0.092, 2.116, 0.937],
      [d * (stag ? 0.297 : 0.151), 2.345, 0.937],
      0.073,
      h.coat,
      Mat.Fur,
      0.013,
    );
    s.rod(
      [d * 0.097, 2.158, 0.988],
      [d * (stag ? 0.27 : 0.145), 2.311, 0.946],
      0.033,
      0xc17f62,
      Mat.Fur,
      0.004,
    );
    s.oval([d * 0.153, 2.047, 1.089], [0.026, 0.041, 0.045], 0x161225, Mat.Cornea, 7, 5);
    s.oval([d * 0.174, 2.059, 1.104], [0.009, 0.01, 0.009], 0xfff3bb, Mat.Light, 5, 4);
    s.oval([d * 0.085, 1.798, 1.474], [0.023, 0.022, 0.028], 0x271c29, Mat.Paint, 6, 4);
    s.line(
      [
        [d * 0.116, 2.163, 0.964],
        [d * 0.178, 1.972, 1.058],
        [d * 0.124, 1.787, 1.325],
      ],
      0.017,
      tack,
      Mat.Leather,
    );
    s.line(
      [
        [d * 0.075, 1.715, 1.287],
        [d * 0.128, 1.813, 1.373],
        [0, 1.897, 1.432],
      ],
      0.02,
      tack,
      Mat.Leather,
    );
    s.group(T(d * 0.131, 1.808, 1.327, PI * 0.5), () =>
      s.hoop([0, 0, 0], 0.05, 0.011, brass, Mat.Brass, 10, 5),
    );
  }
}

function limb(s: Sculpt, i: number, h: Coat) {
  const first = 3 + i * 4;
  s.bind(first, () => {
    s.rod([0, 0, 0], [0, 1, 0], i < 2 ? 0.135 : 0.163, h.coat, Mat.Fur, 0.076, 8, true);
    s.oval([0, 0.148, 0], [0.135, 0.47, i < 2 ? 0.16 : 0.188], h.coat, Mat.Fur, 8, 5);
  });
  s.bind(first + 1, () => {
    s.oval([0, 0, 0], [0.081, 0.21, 0.076], h.coat, Mat.Fur, 7, 4);
    s.rod([0, 0, 0], [0, 1, 0], 0.068, h.coat, Mat.Fur, 0.044);
    s.rod([0, 0.65, 0], [0, 1.03, 0], 0.056, h.mark, Mat.Fur, 0.047);
  });
  s.bind(first + 2, () => s.rod([0, 0, 0], [0, 1, 0], 0.058, h.mark, Mat.Fur, 0.054));
  s.bind(first + 3, () => {
    s.cylinder([0, 0.063, 0.021], 0.084, 0.117, 0x302532, Mat.Fur, 8, 0.066);
    s.cylinder([0, 0.022, 0.021], 0.086, 0.034, 0x594550, Mat.Metal, 8);
  });
}

function horn(s: Sculpt) {
  const at = (u: number): V => [0, 2.127 + u * 0.802, 1.116 + u * 0.349];
  s.rod(at(0), at(1), 0.101, 0x8feaff, Mat.Crystal, 0.004, 9);
  for (let turn = 0; turn < 4; turn++) {
    const u = turn * 0.199;
    s.rod(at(u), at(u + 0.045), 0.111 * (1 - u), 0xffdc83, Mat.Gilt, 0.105 * (1 - u));
  }
  s.crystal(at(0.952), 0.038, 0.1, 0xeafcff, Mat.Light);
  for (const d of sides) {
    s.rod([d * 0.138, 2.14, 0.984], [d * 0.091, 2.138, 1.19], 0.026, brass, Mat.Gilt);
    s.rod([d * 0.091, 2.138, 1.19], [0, 2.037, 1.25], 0.019, brass, Mat.Gilt);
    s.crystal([d * 0.157, 2.026, 1.114], 0.036, 0.123, 0xdafafe, Mat.Rune);
    for (let i = 0; i < 3; i++) {
      const y = 2.23 - 0.179 * i,
        z = 0.874 - 0.115 * i;
      s.rod(
        [d * 0.088, y, z],
        [d * (0.187 + 0.039 * i), y + 0.136, z - 0.446],
        0.062,
        0xa9d9ff,
        Mat.Hair,
        0.008,
      );
    }
  }
}

function stars(s: Sculpt) {
  for (const d of sides) {
    const x = d * 0.38;
    for (const z of [-0.105, 0.149]) {
      s.crystal([x, 1.237, z], 0.05, 0.211, 0xb4efff, Mat.Rune);
      s.rod([x, 1.237, z - 0.074], [x, 1.237, z + 0.074], 0.017, 0xffdc83, Mat.Gilt);
    }
    for (let i = 0; i < 7; i++) {
      const z = i * 0.071 - 0.142;
      s.rod(
        [x, 1.02, z],
        [x, 0.812 + Math.abs(i - 3) * 0.035, z - 0.063],
        0.032,
        i % 2 ? 0x8f74cd : 0x92e4ff,
        Mat.Cloth,
        0.018,
      );
    }
  }
}

/** One skinned instance. All movement and terrain fitting live in the pose, independent of tint and detail. */
export function steed(s: Sculpt, id: number) {
  const h = mounts[id];
  const stag = id === elk;
  s.oval([0, 1.202, 0.032], [0.346, 0.388, 0.823], h.coat, Mat.Fur, 12, 8, true, tint(h.coat, 1.085));
  s.oval([0, 1.238, -0.51], [0.341, 0.367, 0.437], h.coat, Mat.Fur);
  s.oval([0, 1.241, 0.53], [0.314, 0.381, 0.373], h.coat, Mat.Fur);
  saddle(s, h);
  if (id === circuitRules.mount) stars(s);
  s.bind(1, () => {
    head(s, h, stag);
    if (id === circuitRules.mount) horn(s);
  });
  s.bind(2, () => {
    const base: V = [0, 1.392, -0.833];
    const tip: V = stag ? [0, 1.53, -1.092] : [0, 0.376, -1.258];
    s.rod(base, [0, 1.226, -1.062], 0.075, h.mane, Mat.Hair, 0.133);
    s.rod([0, 1.226, -1.062], tip, 0.14, stag ? h.mark : h.mane, Mat.Hair, 0.03);
    if (!stag)
      for (const d of sides)
        s.rod(
          [d * 0.059, 1.251, -1.07],
          [d * 0.081, 0.502, -1.344],
          0.075,
          tint(h.mane, 1.32),
          Mat.Hair,
          0.014,
        );
  });
  for (let i = 0; i < 4; i++) limb(s, i, h);
  for (let i = 0; i < 2; i++) s.bind(19 + i, () => s.rod([0, 0, 0], [0, 1, 0], 0.013, tack, Mat.Leather));
}
