import { FacilityId } from '../../../../packages/content/facilities';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import {
  type V,
  type M,
  type Sculpt,
  T,
  Mat,
  O,
  PI,
  TAU,
  sin,
  cos,
  abs,
  at,
  multiply,
  clamp,
  tint,
  blend,
  scale,
  random,
  sum,
  sides,
} from '../core/sculpt';
import {
  brass,
  steel,
  ink,
  iron,
  edge,
  arc,
  ember,
  wood,
  cream,
  flask,
  cog,
  shield,
} from '../actors/weapons';
import { chandelier, contact, halo, lantern, mote, fire } from './ambient';
import { drawPet } from '../companions/companions';

const oak = 0x5d3525,
  honey = 0xc57f43,
  cherry = 0x963639,
  copper = 0xd27d3b;
const paper = 0xffefcb;
const colors = [0xd93658, 0xffac37, 0x33a092, 0x4788c1, 0x7f5aaf, 0xffca88];

// Keep the prism stands and their suspended crystals behind the guides' carpets.
const prismBase = (side: number, y: number): V => [side * 4.5, y, -0.86];

function steam(stage: Stage, lens: Director, e: Environment, p: V, c: number, force: number, seed = 0) {
  const count = e.low ? 4 : 9;
  for (let i = 0; i < count; i++) {
    const k = (i / count + e.time * 0.696 + seed) % 1;
    const spread = 0.094 + 0.281 * k;
    const pos = sum(p, [
      spread * sin(i * 1.79 + k * 2.85),
      k * 0.94 + 0.025,
      spread * 0.6 * cos(i * 2.18 + k * 1.11),
    ]);
    const x = scale(lens.right, 0.141 + 0.319 * k),
      z = scale(lens.up, 0.176 + 0.523 * k),
      n = lens.forward;
    const m: M = [x[0], n[0], z[0], pos[0], x[1], n[1], z[1], pos[1], x[2], n[2], z[2], pos[2]];
    stage.draw(
      'stalls/steam',
      (s) => s.ring(O, 1, 1, 0xffffff, Mat.Smoke, 16),
      m,
      c,
      force * sin(k * PI) * (1 - k * 0.623),
      'translucent',
    );
  }
}
function bubbles(stage: Stage, e: Environment, center: V, r: number, c: number) {
  for (let i = 0; i < (e.low ? 6 : 15); i++) {
    const t = (i * 0.618 + e.time * (0.578 + 0.29 * sin(i * 4.44))) % 1;
    const a = 2.399 * i + e.time * 0.31,
      d = r * (0.481 + 0.378 * cos(i * 4.94));
    const pos = sum(center, [d * sin(a), 0.001 + 0.161 * t * t, d * cos(a)]);
    const size = 0.023 + 0.046 * sin(t * PI) ** 1.72;
    stage.draw(
      'stalls/bubble',
      (s) => s.oval(O, [1, 0.867, 1], 0xffffff, Mat.Crystal, 7, 5),
      T(...pos, 0, 0, 0, size),
      blend(c, 0xffffff, 0.127 + 0.367 * t),
      1 - t * t,
      'add',
    );
  }
}
function stockPot(s: Sculpt, c: number) {
  s.lathe(
    O,
    [
      [0, 0.326],
      [0.073, 0.364],
      [0.126, 0.314],
      [0.207, 0.381],
      [0.341, 0.494],
      [0.533, 0.558],
      [0.72, 0.519],
      [0.779, 0.473],
      [0.829, 0.522],
    ],
    iron,
    Mat.Metal,
    16,
    true,
    false,
    0x633f44,
  );
  for (const [y, r] of [
    [0.076, 0.359],
    [0.334, 0.491],
    [0.694, 0.521],
    [0.834, 0.517],
  ])
    s.hoop([0, y, 0], r, 0.027, copper, Mat.Brass, 16, 5);
  s.cylinder([0, 0.787, 0], 0.478, 0.036, tint(c, 0.86), Mat.Crystal, 21);
  s.ring([0, 0.809, 0], 0.443, 0.019, c, Mat.Crystal, 21);
  for (const d of sides) {
    s.group(T(0.574 * d, 0.653, 0, 0, PI / 2), () => s.hoop(O, 0.123, 0.032, iron, Mat.Metal, 11, 4));
    for (let j = 0; j < 4; j++) {
      const a = ((j + 0.276) * PI) / 4;
      s.rod(
        [0.323 * d * sin(a), 0.079, 0.323 * cos(a)],
        [0.307 * d * sin(a), 0.3, 0.307 * cos(a)],
        0.019,
        brass,
        Mat.Brass,
        0.027,
      );
    }
  }
}
function foldedSilk(s: Sculpt, p: V, size: number, c: number, skew: number) {
  s.group(T(...p, skew, 0, 0, size), () => {
    s.box(O, [0.561, 0.117, 0.448], c, Mat.Cloth, 0.047);
    for (const d of sides) {
      s.box([d * 0.169, 0.061, 0.002], [0.023, 0.008, 0.38], edge, Mat.Cloth, 0.002);
      s.box([d * 0.169, 0.017, 0.222], [0.024, 0.071, 0.008], edge, Mat.Cloth, 0.002);
    }
    for (let j = 0; j < 12; j++) {
      const x = 0.033 * (j - 5.5);
      s.rod([x, -0.021, 0.218], [x, -0.074, 0.243], 0.007, tint(c, 1.306), Mat.Cloth, 0.008, 4);
    }
  });
}
function stall(s: Sculpt, w: number, h: number, c: number) {
  for (const d of sides)
    for (const e of sides) {
      s.box([d * w * 0.387, h * 0.5, e * 0.321], [0.116, h, 0.133], oak, Mat.Wood, 0.029);
      s.box([d * w * 0.387, 0.134, e * 0.321], [0.142, 0.092, 0.154], copper, Mat.Brass, 0.013);
    }
  s.box([0, h - 0.134, 0], [w - 0.067, 0.161, 0.84], oak, Mat.Wood, 0.033);
  for (let j = -1; j < 2; j++)
    s.box([0, h - 0.031, j * 0.311], [w, 0.073, 0.301], j ? wood : honey, Mat.Wood, 0.017);
  for (const d of sides) s.box([0, h - 0.136, d * 0.412], [w - 0.31, 0.036, 0.059], brass, Mat.Brass, 0.013);
  const cover = (u: number, v: number): V => [
    (u - 0.5) * w * 0.613,
    h + 0.017 - 0.448 * clamp((v - 0.769) * 4.33),
    -0.416 + Math.min(1, v / 0.769) * 0.913 + 0.011 * sin(u * TAU * 4) * v,
  ];
  s.patch(18, 16, cover, (u, v) => tint(c, 0.84 + 0.143 * cos(u * PI * 8 + v * 0.913)), Mat.Cloth);
  for (const d of [0.067, 0.902])
    s.patch(1, 16, (u, v) => sum(cover(d + u * 0.026, v), [0, 0.01, 0.004]), edge, Mat.Cloth);
}
function hamper(s: Sculpt, fruit: number) {
  s.lathe(
    O,
    [
      [0, 0.266],
      [0.038, 0.269],
      [0.231, 0.344],
      [0.269, 0.328],
    ],
    honey,
    Mat.Wood,
    14,
    true,
    true,
    wood,
  );
  for (let i = 0; i < 5; i++)
    s.hoop([0, 0.068 + i * 0.047, 0], 0.281 + i * 0.019, 0.016, i === 4 ? brass : 0x9a592e, Mat.Wood, 14, 4);
  for (let i = 0; i < 14; i++) {
    const k = (i * TAU) / 14;
    s.rod(
      [sin(k) * 0.268, 0, cos(k) * 0.268],
      [sin(k) * 0.339, 0.272, cos(k) * 0.339],
      0.011,
      0xb87c46,
      Mat.Wood,
      0.013,
      4,
    );
  }
  for (let j = 0; j < 16; j++) {
    const a = j * 2.399,
      r = j < 10 ? 0.247 : j < 15 ? 0.129 : 0;
    const c = tint(fruit, 0.764 + 0.225 * cos(j * 4.82));
    const p: V = [r * sin(a), j < 10 ? 0.296 : j < 15 ? 0.364 : 0.431, r * cos(a)];
    s.oval(p, [0.079, 0.084, 0.082], c, Mat.Paint, 7, 5, true, fruit);
    if (j % 2 === 0) {
      s.rod(sum(p, [0, 0.059, 0]), sum(p, [0.008, 0.109, 0]), 0.006, oak, Mat.Wood, 0.003, 4);
      s.tri(
        sum(p, [0, 0.074, 0]),
        sum(p, [0.026, 0.111, 0.032]),
        sum(p, [0.073, 0.104, 0.013]),
        0x749c47,
        Mat.Leaf,
      );
    }
  }
}
function bazaar(s: Sculpt) {
  s.group(T(-2.218, 0.052, 1.017, -0.236), () => {
    stall(s, 1.238, 0.789, 0x306294);
    for (let i = 0; i < 4; i++)
      foldedSilk(s, [0, 0.875 + i * 0.119, 0], 1.13, colors[4 - i], 0.126 * sin(i * 2.82));
    for (const d of sides)
      s.rod([d * 0.456, 0, -0.309], [d * 0.456, 2.699, -0.309], 0.033, wood, Mat.Wood, 0.029, 7);
    s.rod([-0.531, 2.666, -0.317], [0.531, 2.666, -0.317], 0.046, copper, Mat.Brass, 0.047, 8);
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.302;
      const fabric = (u: number, v: number): V => [
        x + (u - 0.5) * 0.291,
        2.698 - v * (1.027 + i * 0.168),
        -0.267 + 0.037 * sin(v * PI * 1.71 + u * PI * 2.641),
      ];
      s.patch(7, 14, fabric, (u, v) => tint(colors[i + 2], 0.823 + 0.135 * cos(u * PI * 2 + v)), Mat.Curtain);
      for (const k of [0.093, 0.821])
        s.patch(6, 1, (u, v) => sum(fabric(u, k + 0.024 * v), [0, 0, 0.005]), 0xfbd68a, Mat.Curtain);
    }
  });
  for (let i = 0; i < 3; i++) {
    const p: V = [-2.47 + 0.407 * i, 0.056, 1.841 + 0.117 * sin(2.42 * i)];
    s.group(T(...p, 0.432 * i, 0, 0, 0.684), () => hamper(s, [0xd8492e, 0x91bc31, 0xff9842][i]));
  }
  s.group(T(2.219, 0.053, 0.822), () => {
    stockPot(s, 0x914bc2);
    for (const d of sides) {
      s.rod([d * 0.606, 0, -0.279], [d * 0.606, 2.478, -0.279], 0.041, oak, Mat.Wood, 0.036, 7);
      s.cylinder([d * 0.606, 2.423, -0.279], 0.064, 0.138, brass, Mat.Brass, 7);
    }
    s.rod([-0.714, 2.433, -0.279], [0.714, 2.433, -0.279], 0.039, copper, Mat.Brass, 0.044, 8);
    const fabric = (u: number, v: number): V => [
      (u - 0.5) * (0.714 - 0.317 * v),
      2.441 - v * 1.711,
      -0.242 + 0.28 * v + 0.031 * sin(u * PI * 4.861 + v * 2.815) + 0.064 * sin(v * PI),
    ];
    s.patch(
      14,
      24,
      fabric,
      (u, v) =>
        tint(blend(0xf7a1bd, 0x5935a6, clamp((v - 0.233) * 1.712)), 0.936 + 0.083 * cos(u * PI * 4.861 + v)),
      Mat.Silk,
    );
    for (const k of [0.059, 0.913])
      s.patch(1, 24, (u, v) => sum(fabric(k + 0.028 * u, v), [0, 0, 0.007]), 0xf7dba4, Mat.Silk);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.164;
      s.box([x, 2.427, -0.228], [0.044, 0.18, 0.074], honey, Mat.Wood, 0.011);
      s.box([x, 2.439, -0.202], [0.05, 0.043, 0.037], iron, Mat.Metal, 0.007);
    }
    for (let i = 0; i < 4; i++) {
      const p: V = [-0.39 + i * 0.24, 0.198, 0.717 + 0.053 * cos(i)];
      s.cylinder(p, 0.097, 0.192, honey, Mat.Wood, 9, 0.082);
      s.cylinder(p, 0.106, 0.114, colors[i], Mat.Cloth, 11, 0.106);
      s.rod(sum(p, [0, -0.196, 0]), sum(p, [0, 0.164, 0]), 0.036, oak, Mat.Wood, 0.032, 7);
    }
  });
}
function forge(s: Sculpt) {
  s.group(T(-2.763, 0.053, 0.438, 0.133), () => {
    stall(s, 1.863, 0.766, 0x672b36);
    for (let i = 0; i < 4; i++) {
      const x = i * 0.288 - 0.367;
      const h = 0.853 + 0.079 * (i % 2);
      s.box([x, h, 0.116], [0.246, 0.077, 0.401], steel, Mat.Metal, 0.023);
    }
    for (const d of sides)
      s.rod([d * 0.788, 0, -0.409], [d * 0.788, 2.37, -0.409], 0.071, wood, Mat.Wood, 0.063, 8);
    s.rod([-0.951, 2.278, -0.409], [0.951, 2.278, -0.409], 0.049, iron, Mat.Metal, 0.049);
    for (let j = -2; j <= 2; j++) {
      const x = 0.279 * j;
      s.group(T(x, 2.196, -0.409, 0, PI / 2), () => s.hoop(O, 0.084, 0.019, copper, Mat.Brass, 11, 4));
      s.rod([x, 2.123, -0.407], [x, 1.559, -0.407], 0.031, wood, Mat.Wood, 0.041);
      const span = 0.089 + 0.034 * Math.abs(j);
      s.box([x, 1.586, -0.407], [span, 0.153, 0.351], iron, Mat.Metal, 0.019);
      s.box([x, 1.586, -0.249], [span + 0.025, 0.177, 0.054], steel, Mat.Metal, 0.015);
    }
  });
  s.group(T(2.614, 0.054, 0.394, -0.216), () => {
    stockPot(s, 0x26839a);
    s.rod([0, 0.216, -0.061], [0.423, 1.243, 0.17], 0.047, steel, Mat.Metal, 0.03, 7);
    s.rod([0.315, 1.001, 0.147], [0.459, 1.348, 0.174], 0.043, oak, Mat.Wood, 0.041, 7);
    s.rod([0.243, 0.997, 0.137], [0.478, 0.914, 0.12], 0.031, brass, Mat.Brass, 0.023, 7);
  });
  const rand = random(313);
  for (let i = 0; i < 44; i++) {
    const d = i % 2 === 0 ? 1 : -1;
    const p: V = [d * (1.827 + rand() * 1.578), 0.068, 0.011 + rand() * 1.031];
    s.oval(p, [0.161, 0.151, 0.116], 0x352428, Mat.Stone, 6, 3, false, i % 11 === 1 ? 0xab4121 : 0x443836);
  }
  // Paired ironwork suspended from the beams, high above the doorway.
  for (const d of sides) {
    const x = d * 3.834;
    for (let k = 0; k < 11; k++) {
      s.group(T(x, 4.099 - 0.163 * k, 1.351, k % 2 ? PI / 2 : 0, PI / 2, 0, 1, 1, 1.433), () =>
        s.hoop(O, 0.064, 0.017, iron, Mat.Metal, 10, 4),
      );
    }
    s.rod([x, 2.338, 1.351], [x, 2.147, 1.351], 0.021, iron, Mat.Metal);
    s.hoop([x, 2.126, 1.351], 0.216, 0.026, copper, Mat.Brass, 11, 4);
    s.rod([x, 2.337, 1.351], [x + 0.196, 2.13, 1.351], 0.012, brass, Mat.Brass);
    s.rod([x, 2.337, 1.351], [x - 0.196, 2.13, 1.351], 0.012, brass, Mat.Brass);
    s.cylinder([x, 2.054, 1.351], 0.151, 0.141, iron, Mat.Metal, 12, 0.213);
    s.cylinder([x, 2.122, 1.351], 0.183, 0.025, ember, Mat.Hot, 11);
  }
}

function engine(s: Sculpt) {
  // A pair of toothed wheels share a pitch of .198m per tooth.
  for (const [x, y] of [
    [-0.413, 1.173],
    [0.327, 1.173],
  ]) {
    s.rod([x, y, -0.248], [x, y, 0.194], 0.051, steel, Mat.Metal, 0.071);
    s.rod([x, 0, -0.249], [x, y, -0.249], 0.089, oak, Mat.Wood, 0.081);
    s.box([x, 0.176, -0.229], [0.454, 0.294, 0.481], iron, Mat.Metal, 0.041);
    s.box([x, 0.273, -0.224], [0.511, 0.058, 0.504], brass, Mat.Brass, 0.021);
  }
  s.box([0, 0.688, -0.31], [1.431, 0.14, 0.132], oak, Mat.Wood, 0.018);
}
function balance(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.211],
      [0.058, 0.241],
      [0.131, 0.176],
      [0.177, 0.079],
      [0.744, 0.035],
      [0.816, 0.072],
    ],
    brass,
    Mat.Brass,
    12,
  );
  s.rod([0, 0.808, -0.137], [0, 0.808, 0.127], 0.047, copper, Mat.Brass, 0.068);
  for (const d of sides) s.rod([0, 0.531, 0], [d * 0.167, 0.696, 0], 0.033, copper, Mat.Brass, 0.018);
}
function hangingSack(s: Sculpt) {
  s.hoop([0, -0.914, 0], 0.214, 0.031, iron, Mat.Metal, 12);
  for (let i = 0; i < 4; i++) {
    const a = PI * 0.5 * i;
    s.rod(O, [sin(a) * 0.214, -0.917, cos(a) * 0.214], 0.018, honey, Mat.Wood);
  }
  s.lathe(
    O,
    [
      [-2.038, 0.073],
      [-2.017, 0.196],
      [-1.972, 0.263],
      [-1.819, 0.301],
      [-1.142, 0.292],
      [-1.03, 0.256],
      [-0.936, 0.222],
    ],
    0x883537,
    Mat.Cloth,
    14,
    true,
    true,
    0xc16937,
  );
  for (const y of [-1.873, -1.799, -1.137, -1.081]) s.hoop([0, y, 0], 0.299, 0.022, honey, Mat.Wood, 14, 4);
  for (let i = 0; i < 13; i++) {
    const y = -1.751 + i * 0.045;
    s.rod([-0.017, y, 0.296], [0.031, y + 0.028, 0.295], 0.006, edge, Mat.Cloth, 0.007, 4);
  }
}
function expedition(s: Sculpt) {
  stall(s, 2.214, 0.821, 0x33488e);
  s.box([0, 0.855, 0], [1.968, 0.034, 0.836], paper, Mat.Cloth, 0.009);
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.136;
    const z = sin(i * 1.27) * 0.11 + 0.063;
    const next = sin((i + 1) * 1.27) * 0.11 + 0.063;
    s.rod([x, 0.877, z], [x + 0.136, 0.877, next], 0.011, 0x296383, Mat.Wood, 0.013, 4);
    if (i % 3 === 0) {
      s.cylinder([x, 0.912, z], 0.086, 0.072, ink, Mat.Stone, 8, 0.071);
      s.cylinder([x, 0.992, z], 0.049, 0.106, tint(iron, 1.31), Mat.Stone, 7);
      s.cylinder([x, 1.071, z], 0.066, 0.084, i % 2 ? cherry : 0x295a84, Mat.Cloth, 7, 0.009);
    }
  }
  for (const d of sides) {
    s.rod([d * 0.968, 0.946, -0.448], [d * 0.968, 0.946, 0.448], 0.067, cream, Mat.Cloth, 0.071, 9);
    s.rod([d * 0.968, 0.946, -0.472], [d * 0.968, 0.946, 0.472], 0.027, wood, Mat.Wood, 0.027, 7);
  }
}

function tankard(s: Sculpt) {
  s.cylinder([0, 0.109, 0], 0.103, 0.219, wood, Mat.Wood, 10, 0.091);
  for (const y of [0.029, 0.197]) s.cylinder([0, y, 0], 0.107, 0.032, brass, Mat.Brass, 10);
  s.group(T(0.103, 0.107, 0, 0, PI / 2), () => s.hoop(O, 0.061, 0.016, brass, Mat.Brass, 8, 4));
  s.oval([0, 0.219, 0], [0.094, 0.034, 0.094], cream, Mat.Cloth, 8, 4);
}

function cask(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.336],
      [0.111, 0.371],
      [0.472, 0.417],
      [0.871, 0.371],
      [0.977, 0.336],
    ],
    oak,
    Mat.Wood,
    12,
    false,
    true,
    wood,
  );
  for (const y of [0.084, 0.278, 0.699, 0.892]) {
    const r = y < 0.2 || y > 0.8 ? 0.382 : 0.409;
    s.cylinder([0, y, 0], r, 0.069, iron, Mat.Metal, 12);
  }
  s.cylinder([0, 0.981, 0], 0.304, 0.019, honey, Mat.Wood, 12);
  if (s.detail) {
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      s.line(
        [
          [0.336 * sin(a), 0, 0.336 * cos(a)],
          [0.418 * sin(a), 0.479, 0.418 * cos(a)],
          [0.336 * sin(a), 0.977, 0.336 * cos(a)],
        ],
        0.013,
        oak,
        Mat.Wood,
        4,
      );
    }
    tankardAt(s, -0.109, 0.991, 0.097);
  }
}

function tankardAt(s: Sculpt, x: number, y: number, z: number) {
  s.group(T(x, y, z), () => tankard(s));
}

function feast(s: Sculpt) {
  // Keep the central aisle free for the Captain and her visitors.
  for (const d of sides) {
    s.group(T(4.363 * d, 0.052, 0.862), () => cask(s));
    s.group(T(4.731 * d, 0.052, 0.028, 0, 0, 0, 0.771), () => cask(s));
    for (let j = 0; j < 4; j++) {
      const x = d * (1.381 + 0.674 * j);
      s.box([x, 1.959, -2.962], [0.196, 3.8, 0.257], oak, Mat.Wood);
      if (j === 3) continue;
      const c = j % 2 ? 0x943632 : 0xbf5337;
      s.box([x + 0.335 * d, 2.483, -2.974], [0.496, 2.214, 0.134], c, Mat.Cloth);
      s.box([x + 0.335 * d, 1.456, -2.893], [0.509, 0.068, 0.062], brass, Mat.Brass);
    }
    s.box([2.431 * d, 1.239, -2.936], [2.248, 0.151, 0.283], wood, Mat.Wood);
  }
  s.group(T(0, 3.176, 0.872), () => chandelier(s, oak, 1.103));
}

function libraryLadder(s: Sculpt) {
  const angle = 0.271;
  for (const d of sides) {
    const x = d * 0.317;
    s.rod([x, 0, 0.451], [x, 3.126, -0.448], 0.059, oak, Mat.Wood, 0.044, 6);
    for (const y of [0.118, 2.917]) s.cylinder([x, y, 0.453 - 0.288 * y], 0.067, 0.168, brass, Mat.Brass, 7);
  }
  for (let j = 0; j < 8; j++) {
    const y = 0.27 + 0.364 * j;
    s.group(T(0, y, 0.453 - y * 0.288, 0, angle), () =>
      s.box(O, [0.743, 0.058, 0.17], wood, Mat.Wood, 0.016),
    );
  }
}
function books(s: Sculpt, p: V, count: number) {
  for (let j = 0; j < count; j++) {
    s.group(T(p[0], p[1] + 0.067 + j * 0.133, p[2], sin(j * 3.822 + p[0]) * 0.42), () => {
      const c = colors[(j + 2) % colors.length];
      s.box(O, [0.431, 0.113, 0.277], paper, Mat.Cloth, 0.012);
      for (const d of sides) s.box([0, d * 0.057, 0], [0.462, 0.018, 0.296], c, Mat.Wood, 0.006);
      s.rod([-0.219, 0, 0.138], [0.219, 0, 0.138], 0.073, c, Mat.Cloth, 0.073, 7);
      for (const d of sides)
        s.rod([d * 0.152, 0, 0.138], [d * 0.17, 0, 0.138], 0.076, brass, Mat.Brass, 0.076, 7);
    });
  }
}
function sundries(s: Sculpt, id: number, dye: number) {
  switch (id) {
    case FacilityId.GreatHall:
      feast(s);
      s.group(T(2.939, 0.052, 0.418, -0.266), () => expedition(s));
      s.group(T(-2.87, 0.052, 0.395, 0.215), () => {
        stall(s, 1.81, 0.764, dye);
        tankardAt(s, -0.173, 0.787, 0.292);
        tankardAt(s, 0.634, 0.787, -0.283);
        s.oval([0.278, 0.807, 0.101], [0.326, 0.035, 0.233], honey, Mat.Wood, 10, 4);
        s.oval([0.278, 0.86, 0.101], [0.299, 0.141, 0.144], 0xb95623, Mat.Cloth, 10, 5, false, 0xffcb6b);
        for (let i = 0; i < 3; i++)
          s.group(T(0.144 + 0.129 * i, 0.976, 0.103, 0.369), () =>
            s.oval(O, [0.024, 0.021, 0.087], cream, Mat.Cloth, 6, 3),
          );
        lantern(s, [-0.54, 1.054, 0.043], 0xffb664, 1.174);
      });
      break;
    case FacilityId.Blacksmith:
      forge(s);
      break;
    case FacilityId.ArcaneLibrary:
      s.group(T(2.644, 0.052, -1.774), () => libraryLadder(s));
      for (const d of sides) {
        s.group(T(2.484 * d, 0.052, 0.354, -d * 0.294), () => {
          stall(s, 1.514, 0.714, dye);
          books(s, [-0.373, 0.73, 0.027], 3);
          books(s, [0.262, 0.73, 0.117], 5);
          lantern(s, [0.311, 1.597, 0.102], 0xe9a36a, 1.017);
        });
      }
      break;
    case FacilityId.RuneLaboratory:
      s.group(T(-2.048, 0.052, 0.667), () => stockPot(s, 0x77c493));
      s.group(T(2.119, 0.052, 0.573, -0.144), () => {
        stall(s, 1.114, 0.873, dye);
        for (let i = 0; i < 5; i++) {
          const c = colors[i],
            h = 0.391 + 0.161 * sin(i * 1.763);
          flask(s, [(i - 2) * 0.21, 0.911 + h * 0.449, 0.127 * cos(i * 2.33)], h, c);
        }
      });
      break;
    case FacilityId.TrainingGrounds:
      s.group(T(-2.09, 0.052, 0.064, 0.167), () => {
        stall(s, 1.204, 0.637, dye);
        for (const d of sides)
          s.group(T(0.262 * d, 0.887, 0, 0, -1.144, 0, 0.56), () =>
            shield(s, iron, brass, 0xaa572b, 0.899, true),
          );
      });
      break;
    case FacilityId.PetSanctuary:
      for (const d of sides)
        s.group(T(d * 2.345, 0.052, 1.188, d * 0.417), () => {
          s.lathe(
            O,
            [
              [0, 0.282],
              [0.093, 0.393],
              [0.234, 0.531],
              [0.297, 0.483],
            ],
            wood,
            Mat.Wood,
            16,
          );
          for (let j = 0; j < 5; j++)
            s.hoop([0, 0.114 + j * 0.039, 0], 0.41 + 0.034 * j, 0.027, j % 2 ? honey : wood, Mat.Wood, 16, 5);
          s.oval([0, 0.304, 0], [0.463, 0.086, 0.467], 0xc68448, Mat.Fur, 10, 5, true, 0xf5bd71);
        });
      break;
    case FacilityId.TrophyHall:
      for (const d of sides) {
        s.group(T(d * 3.943, 0.058, 0.644, -0.322 * d), () => {
          stall(s, 1.399, 0.756, dye);
          s.cylinder([0, 0.846, 0], 0.413, 0.141, ink, Mat.Stone, 14);
          s.hoop([0, 0.94, 0], 0.397, 0.017, brass, Mat.Brass, 14, 4);
          s.cylinder([0, 1.016, 0], 0.24, 0.226, brass, Mat.Brass, 8, 0.19);
          s.cylinder([0, 1.151, 0], 0.226, 0.07, steel, Mat.Metal, 8);
        });
      }
      break;
    case FacilityId.Armory:
      for (const j of sides) {
        const x = j * 3.779;
        for (const d of sides) {
          s.rod([x + 0.283 * d, 4.27, -1.285], [x + 0.143 * d, 3.215, -1.285], 0.022, iron, Mat.Metal, 0.021);
          s.hoop([x + 0.143 * d, 3.215, -1.285], 0.057, 0.011, brass, Mat.Brass, 9, 4);
        }
      }
      break;
    case FacilityId.PortalChamber:
      for (const d of sides) {
        s.group(T(...prismBase(d, 0.052)), () => {
          s.lathe(
            O,
            [
              [0, 0.57],
              [0.28, 0.573],
              [0.416, 0.471],
              [0.637, 0.296],
              [1.003, 0.25],
              [1.124, 0.423],
              [1.237, 0.383],
            ],
            0x395069,
            Mat.Stone,
            8,
            true,
            true,
            0xbeb9be,
          );
          s.hoop([0, 1.121, 0], 0.417, 0.034, brass, Mat.Brass, 8, 4);
          s.hoop([0, 0.357, 0], 0.544, 0.029, arc, Mat.Light, 8, 4);
          s.cylinder([0, 1.236, 0], 0.241, 0.022, arc, Mat.Crystal, 12);
        });
      }
      break;
    case FacilityId.Marketplace:
      bazaar(s);
      break;
    case FacilityId.Vault:
      s.group(T(2.186, 0.052, 0.611, -0.163), () => {
        stall(s, 1.303, 0.754, 0x476267);
        s.group(T(0, 0.761, 0), () => balance(s));
      });
      s.group(T(-2.146, 0.052, 0.518, 0.273), () => {
        stall(s, 1.382, 0.728, 0x623343);
        books(s, [0.139, 0.747, 0], 4);
      });
      break;
    case FacilityId.DefenseWorkshop:
      s.group(T(-2.166, 0.052, 0.336, 0.301), () => engine(s));
      s.group(T(2.095, 0.052, 0.658, -0.317), () => {
        stall(s, 1.374, 0.843, 0x396581);
        cog(s, [0.263, 0.937, 0], 0.257, copper, 13, 0.128);
        cog(s, [-0.244, 0.942, 0.112], 0.183, steel, 8, 0.127);
      });
      break;
  }
}

function swingPan(s: Sculpt) {
  for (let i = 0; i < 3; i++) {
    const a = (TAU * i) / 3;
    s.rod(O, [sin(a) * 0.151, -0.377, cos(a) * 0.151], 0.005, brass, Mat.Brass, 0.005, 4);
  }
  s.cylinder([0, -0.394, 0], 0.089, 0.066, copper, Mat.Brass, 12, 0.17);
  s.hoop([0, -0.356, 0], 0.166, 0.013, brass, Mat.Brass, 12, 4);
}
function balanceMotion(stage: Stage, lens: Director, work: M, t: number) {
  const roll = 0.136 * sin(t * 2.35) * (0.593 + 0.371 * sin(t * 0.614)) - 0.072;
  const m = multiply(work, T(0, 0.808, 0, 0, 0, roll));
  stage.draw(
    'vault/swing',
    (s) => {
      s.box(O, [1.016, 0.043, 0.039], copper, Mat.Brass, 0.011);
      s.crystal([0, 0.164, 0], 0.041, 0.371, brass, Mat.Brass, 4);
      for (const d of sides)
        s.group(T(0.476 * d, 0.021, 0, 0, PI / 2), () => s.hoop(O, 0.047, 0.009, brass, Mat.Brass, 9, 4));
    },
    m,
  );
  for (const d of sides) {
    const tilt = 0.093 * sin(t * 2.35 - d * 0.88);
    const p = multiply(m, T(d * 0.474, 0.057, 0, 0, tilt, -roll));
    stage.draw('vault/pan', swingPan, p);
    if (d < 0) {
      stage.draw('vault/rock', (s) => s.crystal([0, -0.287, 0], 0.079, 0.141, 0xa159ff, Mat.Crystal), p);
      halo(stage, lens, at(p, [0, -0.279, 0]), 0.189, 0xaf66ff, 0.367);
    } else {
      stage.draw(
        'vault/coins',
        (s) => {
          for (let i = 0; i < 5; i++)
            s.cylinder(
              [0.014 * cos(i * 2), -0.352 + 0.019 * i, 0],
              0.066,
              0.018,
              i % 2 ? edge : brass,
              Mat.Brass,
              10,
            );
        },
        p,
      );
    }
  }
}
function page(s: Sculpt) {
  const bend = (u: number, v: number): V => [u * 0.177, 0.017 * sin(v * PI * 1.72), 0.221 * v];
  s.patch(3, 8, bend, paper, Mat.Cloth);
  for (let i = 0; i < 5; i++) {
    s.patch(
      1,
      1,
      (u, v) => sum(bend(0.107 + u * (0.667 + 0.067 * sin(i)), 0.157 + 0.132 * i + v * 0.046), [0, 0.001, 0]),
      0x5b4639,
      Mat.Paint,
    );
  }
}
function cinders(stage: Stage, e: Environment, p: V, seed: number) {
  for (let j = 0; j < (e.low ? 6 : 14); j++) {
    const k = (j * 0.618 + 0.543 * e.time + seed) % 1;
    const a = j * 2.39 + k * 1.191;
    const q = 0.139 + k * 0.357;
    const origin = sum(p, [q * sin(a), 0.156 + 1.073 * k, q * cos(a)]);
    mote(stage, origin, 0.011 + 0.012 * abs(cos(j)), j % 2 ? edge : ember, 1 - k, 2.4);
  }
}
export function activity(
  stage: Stage,
  lens: Director,
  e: Environment,
  root: M,
  id: number,
  dye: number,
  near: boolean,
) {
  const t = e.time;
  stage.draw(
    'activity/' + id,
    (s) => sundries(s, id, dye),
    root,
    0xffffff,
    1,
    'opaque',
    undefined,
    near && !e.low ? 1 : 0,
  );
  switch (id) {
    case FacilityId.GreatHall: {
      if (!near) break;
      const map = multiply(root, T(2.939, 0.052, 0.418, -0.266));
      const k = (sin(t * 0.781) + 1) * 0.5;
      for (let j = 0; j < 3; j++) {
        const f = (j * 0.081 + k) * 0.966;
        const p = at(map, [-0.68 + 1.328 * f, 0.937, 0.173 * sin(f * 6 + 1.32 * j)]);
        stage.draw(
          'guild/pawn',
          (s) => {
            s.cylinder(O, 0.036, 0.105, brass, Mat.Brass, 7, 0.021);
            s.crystal([0, 0.067, 0], 0.048, 0.107, arc);
          },
          T(...p),
        );
        halo(stage, lens, p, 0.163, arc, 0.341);
      }
      break;
    }
    case FacilityId.Blacksmith: {
      for (const d of sides) {
        const p = at(root, [d * 3.834, 2.127, 1.351]);
        fire(stage, lens, p, t + d, 0.427, !near || e.low);
        halo(stage, lens, p, 0.81, ember, 0.438);
        if (near) cinders(stage, e, p, d + 2);
      }
      const bath = at(root, [2.614, 0.864, 0.394]);
      if (near) {
        steam(stage, lens, e, bath, 0xc0e8ff, 0.31);
        bubbles(stage, e, bath, 0.314, 0x758bbe);
      }
      break;
    }
    case FacilityId.ArcaneLibrary: {
      const desk = multiply(
        root,
        T(
          -0.573,
          1.418 + 0.056 * sin(t * 1.941),
          -1.127,
          0.153 * sin(t * 0.71),
          -0.471,
          0.042 * sin(t * 1.178),
        ),
      );
      const pass = (0.302 * t) % 1;
      const turn = PI * (0.054 + 0.892 * clamp(pass * 1.411));
      stage.draw('scribe/page', page, multiply(desk, T(0.018, 0.138, -0.316, 0, 0, turn, 2.927)));
      break;
    }
    case FacilityId.RuneLaboratory: {
      const p = at(root, [-2.048, 0.863, 0.667]);
      halo(stage, lens, p, 0.91, 0x37ed9f, 0.246);
      if (near) {
        steam(stage, lens, e, p, 0xa6ffdb, 0.389, 0.136);
        bubbles(stage, e, p, 0.419, 0x7effa9);
      }
      break;
    }
    case FacilityId.TrainingGrounds: {
      const rig = multiply(root, T(2.117, 4.132, 1.351, 0, 0.097 * sin(t * 2.766), 0.149 * sin(t * 2.216)));
      stage.draw('yard/sack', hangingSack, rig);
      contact(stage, at(root, [2.12, 0.071, 1.349]), 0.413, 0.42);
      break;
    }
    case FacilityId.PetSanctuary: {
      for (const d of sides) {
        const p = at(root, [2.345 * d, 0.422, 1.188]);
        const heading = Math.atan2(root[2], root[10]) + sin(t * 0.59) * 0.298 - d * 0.41;
        drawPet(
          stage,
          lens,
          e,
          p,
          heading,
          { kind: d < 0 ? 2 : 9, stage: 0 },
          { scale: 0.478, phase: 2.187 * d, hover: 0.059, detail: near ? 1 : 0 },
        );
      }
      break;
    }
    case FacilityId.TrophyHall: {
      for (const d of sides) {
        const frame = multiply(
          root,
          T(d * 3.943, 1.575 + 0.071 * sin(t * 1.62 + d), 0.644, t * 0.391 * d, 0.181 * sin(t * 1.4)),
        );
        stage.draw(
          'victory/crown',
          (s) => {
            s.cylinder(O, 0.249, 0.119, brass, Mat.Brass, 12, 0.298);
            s.hoop([0, 0.069, 0], 0.286, 0.021, edge, Mat.Brass, 12, 4);
            for (let n = 0; n < 6; n++) {
              const a = (n * PI) / 3;
              s.crystal([0.258 * sin(a), 0.141, 0.258 * cos(a)], 0.074, 0.304, brass, Mat.Brass, 4);
              s.crystal([0.257 * sin(a), 0.286, 0.257 * cos(a)], 0.029, 0.073, 0xf35456, Mat.Crystal, 5);
            }
          },
          frame,
        );
        halo(stage, lens, at(frame, [0, 0.141, 0]), 0.724, edge, 0.261);
      }
      break;
    }
    case FacilityId.Armory: {
      for (const j of sides) {
        const frame = multiply(
          root,
          T(3.779 * j, 3.184, -1.285, 0.022 * sin(t * 1.702 + j), 0.111 * sin(t * 1.977 + j)),
        );
        stage.draw(
          'armory/heraldry',
          (s) => {
            s.box([0, 0, 0], [0.573, 0.061, 0.084], oak, Mat.Wood, 0.019);
            s.group(T(0, -0.254, 0, 0, 0, 0, 0.66), () => shield(s, 0x375692, brass, arc, 0.951, true));
          },
          frame,
        );
      }
      break;
    }
    case FacilityId.PortalChamber: {
      for (const d of sides) {
        const base = at(root, prismBase(d, 1.324));
        const pos = sum(base, [0, 0.703 + 0.111 * sin(1.862 * t + d), 0]);
        stage.draw(
          'waygate/prism',
          (s) => {
            s.crystal(O, 0.134, 0.677, arc, Mat.Crystal, 7);
            for (const d of sides) s.hoop([0, d * 0.107, 0], 0.264, 0.021, brass, Mat.Brass, 17, 5);
          },
          T(...pos, t * d, 0, 0.142 * sin(t + d)),
        );
        halo(stage, lens, pos, 0.722, arc, 0.364);
        if (near)
          for (let k = 0; k < (e.low ? 5 : 12); k++) {
            const a = k * 2.396 + d * t * 1.63;
            const h = (k * 0.369 + 0.541 * t) % 1;
            mote(stage, sum(base, [sin(a) * 0.21, h, cos(a) * 0.21]), 0.019, arc, 1 - h);
          }
      }
      break;
    }
    case FacilityId.Marketplace: {
      const p = at(root, [2.219, 0.863, 0.822]);
      halo(stage, lens, p, 0.687, 0x9951ff, 0.296);
      if (near) {
        steam(stage, lens, e, p, 0xebbfff, 0.444);
        bubbles(stage, e, p, 0.449, 0xcf74ff);
      }
      break;
    }
    case FacilityId.Vault: {
      balanceMotion(stage, lens, multiply(root, T(2.186, 0.813, 0.611, -0.163)), t);
      break;
    }
    case FacilityId.DefenseWorkshop: {
      const machine = multiply(root, T(-2.166, 0.052, 0.336, 0.301));
      for (const d of sides) {
        const size = d < 0 ? 0.423 : 0.317;
        const theta = d < 0 ? t * 0.891 : -t * 1.188 + PI / 9;
        stage.draw(
          'engine/wheel/' + d,
          (s) => cog(s, O, size, d < 0 ? brass : steel, d < 0 ? 12 : 9, 0.133),
          multiply(multiply(machine, T(d < 0 ? -0.413 : 0.327, 1.173, 0, 0, PI / 2)), T(0, 0, 0, theta)),
        );
      }
      break;
    }
  }
}
