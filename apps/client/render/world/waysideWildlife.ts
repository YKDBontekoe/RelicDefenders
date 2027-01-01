import {
  type M,
  type Sculpt,
  T,
  O,
  PI,
  Mat,
  clamp,
  cos,
  sin,
  multiply,
  sides,
  position,
} from '../core/sculpt';
import { contact } from './ambient';
import { type Verge, grounded, rooted, visible } from './waysideGround';

const ink = 0x2d2332,
  cream = 0xfdefcc;
const pelts = [0xb97543, 0xe56427, 0xe4eff7, 0x563548, 0xbc8b58, 0xb4e3e3];
const names = ['hare', 'fox', 'hare', 'fox', 'hare', 'heron'] as const;

function eyes(s: Sculpt, x: number, y: number, z: number) {
  for (const d of sides) {
    s.oval([d * x, y, z], [0.026, 0.03, 0.021], ink, Mat.Cornea, 6, 4);
    if (s.detail) s.oval([d * x, y + 0.009, z + 0.018], [0.008, 0.009, 0.006], 0xffffff, Mat.Paint, 5, 3);
  }
}
export function hare(s: Sculpt, c: number) {
  s.oval([0, 0.222, -0.023], [0.169, 0.197, 0.279], c, Mat.Fur, 8, 6);
  s.oval([0, 0.298, -0.321], [0.096, 0.088, 0.087], cream, Mat.Fur, 7, 5);
  s.bind(1, () => {
    s.oval(O, [0.131, 0.144, 0.158], c, Mat.Fur, 8, 5);
    s.oval([0, -0.041, 0.124], [0.071, 0.058, 0.061], cream, Mat.Fur, 7, 4);
    s.oval([0, -0.011, 0.173], [0.022, 0.023, 0.019], 0x773b3a, Mat.Fur, 6, 4);
    for (const d of sides)
      s.group(T(0.052 * d, 0.11, -0.032, 0, -0.194, -0.251 * d), () => {
        s.oval([0, 0.137, 0], [0.053, 0.183, 0.043], c, Mat.Fur, 7, 5);
        s.oval([0, 0.139, 0.033], [0.029, 0.124, 0.014], 0xe98576, Mat.Fur, 6, 4);
        s.oval([0, 0.282, 0], [0.034, 0.056, 0.029], ink, Mat.Fur, 6, 4);
      });
    eyes(s, 0.088, 0.017, 0.106);
  });
  for (const d of sides) {
    s.oval([0.127 * d, 0.17, -0.146], [0.087, 0.133, 0.123], c, Mat.Fur, 6, 4);
    s.oval([0.127 * d, 0.047, -0.111], [0.064, 0.052, 0.129], cream, Mat.Fur, 6, 4);
    s.oval([0.067 * d, 0.089, 0.147], [0.046, 0.101, 0.063], cream, Mat.Fur, 6, 4);
  }
}

export function fox(s: Sculpt, c: number) {
  s.oval([0, 0.512, 0], [0.178, 0.207, 0.403], c, Mat.Fur, 9, 6);
  s.oval([0, 0.504, 0.213], [0.151, 0.214, 0.203], cream, Mat.Fur, 7, 5);
  s.bind(1, () => {
    s.oval(O, [0.239, 0.199, 0.23], c, Mat.Fur, 8, 5);
    for (const d of sides) {
      s.rod([0.129 * d, 0.096, 0], [0.197 * d, 0.35, -0.054], 0.101, c, Mat.Fur, 0.004, 5);
      s.tri(
        [0.09 * d, 0.146, 0.094],
        [0.19 * d, 0.306, -0.023],
        [0.181 * d, 0.137, 0.094],
        0x7d3649,
        Mat.Skin,
      );
      s.rod([0.228 * d, -0.042, -0.011], [0, -0.102, 0.293], 0.062, cream, Mat.Fur, 0.071, 7);
    }
    s.rod([0, -0.031, 0.109], [0, -0.091, 0.337], 0.121, c, Mat.Fur, 0.064, 7);
    s.oval([0, -0.069, 0.328], [0.057, 0.036, 0.048], ink, Mat.Paint, 6, 4);
    eyes(s, 0.126, 0.024, 0.188);
  });
  s.bind(2, () => {
    s.rod(O, [0, 0.113, -0.379], 0.08, c, Mat.Fur, 0.154);
    s.rod([0, 0.113, -0.379], [0, 0.303, -0.62], 0.154, c, Mat.Fur, 0.109);
    s.rod([0, 0.303, -0.62], [0, 0.434, -0.789], 0.109, cream, Mat.Fur, 0.011);
  });
  for (const d of sides)
    for (const e of sides) {
      const x = d * 0.105,
        z = e * 0.266;
      s.rod([x, 0.53, z], [x, 0.206, z - 0.021], 0.079, c, Mat.Fur, 0.057, 6);
      s.rod([x, 0.233, z - 0.021], [x, 0.057, z], 0.05, ink, Mat.Fur, 0.033, 6);
      s.oval([x, 0.035, z + 0.019], [0.058, 0.041, 0.092], ink, Mat.Fur, 6, 4);
    }
}

function heron(s: Sculpt, c: number) {
  s.oval([0, 0.694, -0.089], [0.223, 0.191, 0.398], c, Mat.Feather, 8, 5);
  for (const d of sides) {
    const x = 0.071 * d;
    s.rod([x, 0.639, -0.034], [x, 0.263, -0.087], 0.027, 0xec903b, Mat.Skin, 0.021, 5);
    s.rod([x, 0.265, -0.087], [x, 0.025, 0.048], 0.021, 0xec903b, Mat.Skin, 0.014, 5);
    s.rod([x, 0.026, 0.046], [x, 0.015, 0.201], 0.018, 0xec903b, Mat.Skin, 0.007, 5);
    s.oval([0.161 * d, 0.69, -0.143], [0.083, 0.165, 0.328], 0x447495, Mat.Feather, 7, 5);
    s.tri([0.198 * d, 0.799, 0.068], [0.24 * d, 0.691, -0.609], [0.162 * d, 0.594, -0.202], ink, Mat.Feather);
  }
  s.bind(1, () => {
    s.line([O, [0, 0.236, 0.064], [0, 0.482, -0.073], [0, 0.691, 0.08]], 0.069, c, Mat.Feather, 7);
    s.oval([0, 0.682, 0.129], [0.098, 0.091, 0.143], cream, Mat.Feather, 7, 5);
    s.rod([0, 0.682, 0.221], [0, 0.639, 0.654], 0.045, 0xff983f, Mat.Paint, 0.002, 5);
    s.rod([0, 0.72, 0.141], [0, 0.838, -0.19], 0.029, ink, Mat.Feather, 0.004, 5);
    eyes(s, 0.061, 0.699, 0.201);
  });
}

export function smooth(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

/** Four short bounds, with the turn on the ground between each crossing. */
export function rabbitRun(t: number) {
  const cycle = t % 12;
  const dir = cycle < 6 ? 1 : -1;
  const u = cycle % 6;
  const step = Math.min(4, u * 2);
  const a = step % 1;
  const arc = 4 * a * (1 - a);
  const turn = smooth((u - 2.22) / 1.039) + smooth((u - 5.221) / 0.752);
  return { x: dir * (step - 2) * 0.873, yaw: ((dir * PI) / 2) * (1 - turn), lift: arc * 0.372 };
}

function fauna(v: Verge, i: number) {
  const b = v.q.biome;
  const kind = names[b];
  const size = i ? 0.843 : 1.168;
  const t = v.time + (v.e.still ? 3.5 + i * 6 : i * 3.16 + 0.771);
  const hop = kind === 'hare' ? rabbitRun(t) : undefined;
  const dx = hop?.x ?? (i ? 1.073 : -1.168);
  const dz = i ? -0.827 : 0.72;
  const yaw = hop?.yaw ?? (i ? -0.82 : 0.971);
  const m = grounded(v.seed, rooted(v, dx, dz, yaw, size), 0.111, kind === 'fox' ? 0.275 : 0.143);
  const mask = visible(v, m, 0.672, 1.323);
  if (!mask) return;
  const foot = position(m);
  const attention =
    !v.e.still && v.player
      ? smooth((11 - Math.hypot(v.player.x - foot[0], v.player.z - foot[2])) * 0.161)
      : 0;
  let matrices: M[];
  if (hop) {
    m[7] += hop.lift;
    matrices = [
      m,
      multiply(
        m,
        T(
          0,
          0.387,
          0.154,
          0.289 * sin(t * 2.174),
          0.216 * cos(t * 4.29) - attention * 0.312,
          -0.152 * sin(t * 1.471),
        ),
      ),
    ];
  } else if (kind === 'heron') {
    const feed = smooth(0.867 + sin(t * 1.217));
    matrices = [m, multiply(m, T(0, 0.756, 0.184, 0.441 * sin(t * 2.18), 1.558 * feed * (1 - attention)))];
  } else {
    const sniff = smooth(0.389 + cos(t * 1.427)) * (1 - attention);
    matrices = [
      m,
      multiply(
        m,
        T(0, 0.698 - 0.188 * sniff, 0.344, 0.713 * sin(t * 0.959), 0.79 * sniff - attention * 0.161),
      ),
      multiply(m, T(0, 0.576, -0.316, 0.627 * sin(t * 2.061), 0.095 * cos(t * 1.692))),
    ];
  }
  v.stage.draw(
    'wayside/' + kind + '/' + b,
    (s) => ({ hare, heron, fox })[kind](s, pelts[b]),
    m,
    0xffffff,
    1,
    'opaque',
    matrices,
    Number(v.range < 23),
    undefined,
    mask,
  );
  if (v.range < 28) contact(v.stage, foot, 0.345 * size, 0.44 * mask, 0.528 * size, v.q.yaw + yaw);
}

export function wildlife(v: Verge) {
  if (v.range > 49) return;
  fauna(v, 0);
  fauna(v, 1);
}
