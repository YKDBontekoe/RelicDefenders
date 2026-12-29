import {
  type V,
  type Sculpt,
  T,
  Mat,
  PI,
  TAU,
  O,
  sides,
  sum,
  lerp,
  tint,
  blend,
  sin,
  cos,
  abs,
} from '../core/sculpt';
import { flute, shape, strand, piping } from '../actors/tailor';
import { garden, chaseChest } from './companion-finish';
import { plume, setting } from '../core/relief';
import { brass, cog } from '../actors/weapons';

import { type Coat, B, black, gold, peach, pearl, oval, eye, accessory } from './companion-kit';
/** Fractured guardian with layered basalt, gold repairs and a living sprout. */
export function golem(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, accent, age } = p;
  const moss = tint(light, 0.61);
  const lip = blend(main, pearl, 0.324);
  const rock = (a: V, size: V, c: number, tilt = 0) =>
    s.group(T(...a, 0, 0, tilt, ...size), () => s.box(O, [2, 2, 2], c, Mat.Stone, 0.535));
  function seam(points: V[], r = 0.005, color = brass) {
    if (s.detail) flute(s, points, r, color, Mat.Brass, 0.84, [0, 0, 1], 4, 1);
  }
  rock([0, 0.286, 0], [0.155, 0.076, 0.137], dark);
  s.lathe(
    [0, 0.409, 0],
    [
      [-0.109, 0.147, 0.131],
      [-0.069, 0.213, 0.158],
      [0.072, 0.264, 0.184],
      [0.116, 0.191, 0.135],
    ],
    main,
    Mat.Stone,
    8,
    false,
    true,
    lip,
  );
  s.crystal([0, 0.416, 0.176], 0.101, 0.264, dark, Mat.Stone, 4);
  s.crystal([0, 0.419, 0.219], 0.076, 0.205, brass, Mat.Brass, 4);
  s.crystal([0, 0.42, 0.251], 0.056, 0.146, accent, Mat.Crystal, 4);
  s.crystal([0, 0.421, 0.292], 0.022, 0.067, pearl, Mat.Light, 4);
  // A matching diamond and split seams make the back legible at walking distance.
  s.crystal([0, 0.433, -0.175], 0.074, 0.182, dark, Mat.Stone, 4);
  s.crystal([0, 0.433, -0.212], 0.043, 0.104, accent, Mat.Crystal, 4);
  for (const d of sides) {
    seam([
      [d * 0.115, 0.469, 0.16],
      [d * 0.143, 0.422, 0.135],
      [d * 0.124, 0.387, 0.139],
      [d * 0.133, 0.343, 0.119],
    ]);
    seam([
      [d * 0.059, 0.453, -0.181],
      [d * 0.09, 0.429, -0.164],
      [d * 0.136, 0.445, -0.141],
      [d * 0.17, 0.399, -0.112],
    ]);
    s.bind(d === 1 ? B.rightArm : B.leftArm, () => {
      const center: V = [d * 0.29, 0.477, 0.023];
      rock(center, [0.113, 0.103, 0.133], main, -d * 0.187);
      rock(sum(center, [0, 0.069, -0.012]), [0.112, 0.044, 0.129], moss, -d * 0.184);
      for (let j = 0; j <= age; j++) {
        const a: V = [d * (0.254 + 0.039 * j), 0.586, -0.022 - 0.032 * j];
        s.group(T(...a, 0, -0.331, -d * (0.441 + 0.183 * j)), () => {
          s.crystal(O, 0.037, 0.207 - 0.032 * j, accent, Mat.Crystal, 5);
        });
      }
      for (let j = 0; j < (s.detail ? 4 : 2); j++) {
        const a: V = [d * (0.264 + 0.031 * j), 0.57, 0.078 - 0.012 * j];
        strand(
          s,
          [a, sum(a, [d * 0.033, 0.016, 0.043]), sum(a, [d * 0.057, -0.043 - j * 0.013, 0.055])],
          0.042,
          j % 2 ? moss : light,
          [0, 0, 1],
          0.22,
          Mat.Leaf,
        );
      }
      const wrist: V = [d * 0.337, 0.313, 0.095];
      rock(wrist, [0.128, 0.119, 0.128], dark, -d * 0.075);
      s.lathe(
        sum(wrist, [0, 0.046, 0]),
        [
          [-0.028, 0.143],
          [-0.009, 0.156],
          [0.011, 0.156],
          [0.032, 0.136],
        ],
        main,
        Mat.Stone,
        8,
        false,
        false,
        lip,
      );
      if (s.detail) s.hoop(sum(wrist, [0, 0.046, 0]), 0.158, 0.008, brass, Mat.Brass, 8, 4);
      rock([d * 0.339, 0.244, 0.147], [0.124, 0.091, 0.094], tint(main, 0.701), d * 0.078);
      for (let j = -1; j <= 1; j++) {
        const a: V = [d * (0.341 + j * 0.073), 0.238 + 0.006 * j, 0.228 - 0.021 * abs(j)];
        rock(a, [0.037, 0.063, 0.043], main, d * j * 0.072);
        if (s.detail) s.crystal(sum(a, [0, 0.017, 0.038]), 0.016, 0.034, lip, Mat.Stone, 4);
      }
      rock([d * 0.236, 0.281, 0.196], [0.047, 0.047, 0.063], lip, d * 0.528);
      if (s.detail) {
        s.group(T(d * 0.465, 0.278, 0.127, (d * PI) / 2), () => {
          s.crystal(O, 0.055, 0.121, brass, Mat.Brass, 4);
          s.crystal([0, 0, 0.035], 0.034, 0.071, accent, Mat.Light, 4);
        });
      }
    });
    s.bind(d === 1 ? B.rightHip : B.leftHip, () => {
      rock([d * 0.109, 0.181, -0.018], [0.079, 0.102, 0.091], main, -d * 0.089);
      rock([d * 0.113, 0.105, 0.015], [0.091, 0.034, 0.102], lip);
      rock([d * 0.118, 0.056, 0.037], [0.101, 0.054, 0.138], dark);
      seam(
        [
          [d * 0.068, 0.061, 0.176],
          [d * 0.119, 0.044, 0.18],
          [d * 0.17, 0.061, 0.176],
        ],
        0.008,
        brass,
      );
    });
  }
  s.bind(B.head, () => golemHead(s, p, acc, rock, seam));
}

function golemHead(
  s: Sculpt,
  p: Coat,
  acc: number,
  rock: (a: V, size: V, c: number, tilt?: number) => void,
  seam: (points: V[], r?: number, color?: number) => void,
) {
  const { main, dark, light, accent, age } = p;
  const moss = tint(light, 0.61);
  const lip = blend(main, pearl, 0.324);
  rock([0, 0.677, 0.036], [0.227, 0.146, 0.174], main);
  rock([0, 0.693, 0.183], [0.199, 0.086, 0.047], tint(dark, 0.47));
  rock([0, 0.682, 0.206], [0.176, 0.065, 0.029], dark);
  rock([-0.018, 0.817, 0.033], [0.18, 0.035, 0.141], moss, -0.057);
  s.crystal([0, 0.782, 0.219], 0.043, 0.084, brass, Mat.Brass, 4);
  s.crystal([0, 0.784, 0.239], 0.024, 0.062, accent, Mat.Crystal, 4);
  for (const d of sides) {
    const xy: V = [d * 0.087, 0.687, 0.237];
    s.bind(B.iris, () => {
      oval(s, xy, [0.027, 0.039, 0.013], accent, Mat.Light);
      if (s.detail) oval(s, sum(xy, [-0.003, 0.01, 0.012]), [0.01, 0.018, 0.006], pearl, Mat.Light);
    });
    if (s.detail) {
      const edge: V = [d * 0.16, 0.663, 0.237];
      seam([edge, sum(edge, [-0.026 * d, -0.021, 0]), [d * 0.173, 0.601, 0.195]], 0.007, accent);
      rock([d * 0.103, 0.768, 0.212], [0.081, 0.021, 0.029], lip, -d * 0.135);
      seam([
        [d * 0.161, 0.747, 0.216],
        [d * 0.187, 0.759, 0.194],
        [d * 0.193, 0.8, 0.132],
      ]);
    }
    s.group(T(d * 0.215, 0.697, 0.04, (d * PI) / 2), () => {
      s.crystal(O, 0.087, 0.194, dark, Mat.Stone, 5);
      s.crystal([0, 0, 0.044], 0.057, 0.134, brass, Mat.Brass, 4);
      s.crystal([0, 0, 0.067], 0.035, 0.079, accent, Mat.Crystal, 4);
    });
    if (age) s.crystal([0.228 * d, 0.78, 0.029], 0.051, 0.149 + 0.054 * age, accent, Mat.Crystal, 5);
    if (s.detail) {
      for (let i = 0; i < 4; i++) {
        const a: V = [d * (0.046 + 0.039 * i), 0.822, 0.085 - 0.049 * i];
        oval(s, a, [0.057, 0.047, 0.067], moss, Mat.Leaf, tint(light, 0.747 + 0.093 * i));
      }
    }
  }
  garden(s, p);
  const stalk: V[] = [
    [-0.037, 0.839, 0.004],
    [-0.062, 0.951, -0.014],
    [0.027, 1.016, 0.014],
  ];
  flute(s, stalk, (t) => 0.018 - 0.009 * t, moss, Mat.Leaf);
  for (const d of sides) {
    const a = stalk[d === 1 ? 2 : 1],
      b = sum(a, [d * 0.103, 0.047, -0.022]),
      tip = sum(a, [0.209 * d, -0.011, -0.04]);
    plume(s, a, sum(b, [0, 0.068, 0.011]), tip, 0.084, [0, 0.69, 1], moss, light, Mat.Leaf);
    if (s.detail)
      flute(
        s,
        [sum(a, [0, 0, 0.011]), sum(b, [0, 0.006, 0.025]), tip],
        0.005,
        tint(light, 1.24),
        Mat.Leaf,
        1,
        [0, 0, 1],
        4,
      );
  }
  accessory(s, acc, p, 0.682, 0.043);
}
export function slime(s: Sculpt, p: Coat, acc: number) {
  const { dark, main, light, accent, age } = p;
  const profile: [number, number, number, number][] = [
    [0, 0.152, 0.151, 0],
    [0.025, 0.254, 0.251, 0],
    [0.086, 0.303, 0.306, 0],
    [0.211, 0.328, 0.318, 0],
    [0.361, 0.298, 0.288, -0.023],
    [0.449, 0.246, 0.217, -0.033],
    [0.535, 0.156, 0.132, -0.058],
    [0.584, 0.093, 0.102, -0.067],
    [0.631, 0.062, 0.073, -0.096],
    [0.666, 0.034, 0.054, -0.154],
    [0.696, 0.005, 0.004, -0.207],
  ];
  shape(
    s,
    profile,
    (u, v) => blend(dark, v > 0.67 ? light : main, 0.183 + 0.736 * v + 0.153 * sin(4 * PI * u + 3.211 * v)),
    Mat.Gel,
    s.detail === 2 ? 36 : 24,
    (a, b, v) =>
      sum(a, [
        sin(4 * b) * 0.019 * (1 - v) + 0.183 * v ** 4,
        0.022 * sin(v * PI) * sin(b + 0.7),
        cos(5 * b) * 0.018 * (1 - v),
      ]),
  );
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6;
    oval(s, [0.244 * sin(a), 0.079, 0.229 * cos(a)], [0.108, 0.079, 0.106], dark, Mat.Gel, main);
  }
  for (const d of sides) {
    eye(s, [0.124 * d, 0.296, 0.278], p, d, 0.054, 1.302);
    for (let i = 0; i < 2; i++)
      oval(
        s,
        [d * (0.171 + i * 0.024), 0.226 + i * 0.015, 0.269 - 0.021 * i],
        [0.012, 0.012, 0.008],
        peach,
        Mat.Light,
      );
  }
  flute(
    s,
    [
      [-0.055, 0.254, 0.324],
      [0, 0.225, 0.333],
      [0.061, 0.256, 0.324],
    ],
    (t) => 0.012 * (0.7 + sin(t * PI) * 0.36),
    black,
    Mat.Paint,
  );
  // A string of suspended air bubbles follows the upper skin. Keep the face clear.
  for (let j = 0; j < (s.detail ? 11 : 4); j++) {
    const q = (j * 0.618033 + 0.377) * TAU;
    const r = 0.018 + 0.012 * cos(2.651 * j);
    const y = 0.441 + 0.037 * sin(j * 3.509);
    const a: V = [(0.255 + 0.449 - y) * sin(q), y, -0.036 + (0.216 + 0.449 - y) * cos(q)];
    oval(s, a, [r, r, r], tint(main, 0.72), Mat.Gel, light);
    if (s.detail)
      oval(s, sum(a, [r * 0.44, r * 0.48, r * 0.671]), [r * 0.347, r * 0.326, r * 0.28], pearl, Mat.Light);
  }
  for (const d of sides) {
    const a: V = [d * 0.296, 0.197, 0.074];
    strand(
      s,
      [a, sum(a, [0.052 * d, -0.019, -0.011]), sum(a, [0.124 * d, 0.031, 0.053])],
      0.054,
      main,
      [0, 0, 1],
      0.731,
      Mat.Gel,
    );
    if (s.detail) {
      oval(s, [d * 0.258, 0.355, -0.184], [0.021, 0.035, 0.024], light, Mat.Light);
      s.group(T(d * 0.213, 0.282, -0.227, d * 2.39, PI / 2), () => {
        s.hoop(O, 0.049, 0.006, accent, Mat.Gel, 10, 3);
      });
    }
  }
  for (let j = 0; j <= age; j++) {
    const d = j % 2 ? 1 : -1;
    s.bind(B.crest, () => {
      const a: V = [d * (0.166 + 0.078 * j), 0.639 - 0.069 * j, -0.066];
      const r = 0.066 - 0.007 * j;
      oval(s, a, [r, r, r], main, Mat.Gel, accent);
      oval(s, sum(a, [0.019, 0.024, r * 0.87]), [0.011, 0.013, 0.008], light, Mat.Light);
    });
  }
  accessory(s, acc, p, 0.326, 0, 0.309);
}

export function mimic(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, accent, age } = p;
  for (const d of sides)
    for (const q of sides) {
      s.bind(q < 0 ? (d === 1 ? B.rightHip : B.leftHip) : d === 1 ? B.rightArm : B.leftArm, () => {
        s.oval([d * 0.193, 0.049, 0.156 * q], [0.073, 0.046, 0.071], dark, Mat.Wood, 8, 5);
        s.cylinder([d * 0.193, 0.087, 0.156 * q], 0.058, 0.039, brass, Mat.Brass, 8, 0.072);
      });
    }
  chaseChest(s, p);
  s.box([0, 0.233, 0], [0.568, 0.29, 0.444], dark, Mat.Wood, 0.037);
  for (const d of sides)
    for (let j = 0; j < 3; j++) {
      s.box(
        [0, 0.143 + 0.073 * j, 0.223 * d],
        [0.542, 0.067, 0.018],
        j % 2 ? main : tint(main, 0.79),
        Mat.Wood,
        0.007,
      );
    }
  s.box([0, 0.34, 0], [0.594, 0.059, 0.465], brass, Mat.Brass, 0.022);
  s.box([0, 0.374, 0], [0.541, 0.046, 0.421], 0x42172f, Mat.Skin, 0.018);
  s.box([0, 0.104, 0], [0.592, 0.05, 0.454], brass, Mat.Brass, 0.016);
  s.box([0, 0.253, 0.239], [0.151, 0.152, 0.036], tint(brass, 0.618), Mat.Brass, 0.027);
  s.group(T(0, 0.245, 0.259, 0, PI / 2), () => {
    s.cylinder(O, 0.077, 0.02, brass, Mat.Brass, 8);
    s.cylinder([0, 0.014, -0.013], 0.024, 0.012, black, Mat.Metal, 8);
    s.box([0, 0.014, 0.019], [0.026, 0.013, 0.044], black, Mat.Metal);
    if (s.detail) s.hoop([0, 0.014, 0], 0.064, 0.006, accent, Mat.Brass, 10, 4);
  });
  for (const d of sides) {
    s.box([0.232 * d, 0.225, 0], [0.049, 0.239, 0.478], brass, Mat.Brass, 0.009);
    for (const yy of [0.151, 0.279])
      for (const side of sides)
        oval(s, [0.231 * d, yy, 0.239 * side], [0.017, 0.017, 0.011], dark, Mat.Metal);
    s.group(T(d * 0.283, 0.246, 0, (d * PI) / 2), () => {
      s.crystal(O, 0.083, 0.156, brass, Mat.Brass, 4);
      s.crystal([0, 0, 0.047], 0.042, 0.091, accent, Mat.Crystal, 4);
      if (s.detail)
        s.group(T(0, -0.044, 0.058, 0, PI / 2), () => s.hoop(O, 0.074, 0.011, brass, Mat.Brass, 12, 4));
    });
    s.rod([0.081 * d, 0.385, -0.222], [0.223 * d, 0.385, -0.222], 0.033, brass, Mat.Brass, 0.035, 8);
  }
  for (let i = -3; i <= 3; i++)
    s.rod(
      [i * 0.071, 0.384, 0.176],
      [i * 0.071, 0.451 + 0.013 * abs(i), 0.202],
      0.032,
      light,
      Mat.Paint,
      0.002,
      6,
      true,
    );
  if (acc === 1) accessory(s, acc, p, 0.391, 0, 0.341);
  s.bind(B.tail, () => {
    const path: V[] = [
      [0, 0.414, -0.132],
      [0, 0.458, 0.128],
      [0.127, 0.454, 0.261],
      [0.167, 0.322, 0.333],
      [0.171, 0.284, 0.429],
      [0.134, 0.344, 0.453],
    ];
    flute(
      s,
      path,
      (t) => 0.082 * (1 - 0.98 * t ** 5),
      (_, t) => blend(0xaf1848, 0xff658a, t),
      Mat.Skin,
      0.42,
      [0, 1, 0],
      10,
      3,
    );
    if (s.detail)
      flute(
        s,
        path.map((a, i) => sum(a, [0, i < 3 ? 0.035 : 0, i < 3 ? 0 : 0.035])),
        0.004,
        0xb22446,
        Mat.Skin,
      );
  });
  s.bind(B.head, () => {
    s.box([0, 0.51, 0], [0.582, 0.087, 0.452], dark, Mat.Wood, 0.026);
    s.group(T(0, 0.516, 0, 0, 0, PI / 2, 0.114, 0.29, 0.225), () => {
      s.cylinder(O, 1, 2, main, Mat.Wood, s.detail ? 16 : 10);
      for (const d of sides)
        s.cylinder([0, d * 0.778, 0], 1.076, 0.174, brass, Mat.Brass, s.detail ? 16 : 10);
    });
    s.box([0, 0.46, 0], [0.601, 0.048, 0.471], brass, Mat.Brass, 0.008);
    for (let i = -3; i <= 3; i++)
      s.rod(
        [i * 0.073, 0.461, 0.201],
        [i * 0.073, 0.399 - 0.017 * abs(i), 0.229],
        0.031,
        light,
        Mat.Paint,
        0.002,
        6,
        true,
      );
    for (const d of sides) {
      s.box([d * 0.226, 0.514, 0], [0.051, 0.089, 0.471], brass, Mat.Brass, 0.013);
      s.oval([d * 0.226, 0.513, 0.237], [0.017, 0.017, 0.011], dark, Mat.Metal, 7, 4);
      if (acc === 2 || acc === 3)
        s.rod([d * 0.219, 0.588, 0], [d * 0.225, 0.705, 0.039], 0.021, brass, Mat.Brass, 0.018, 6);
      oval(s, [d * 0.116, 0.617, 0.158], [0.083, 0.091, 0.088], dark, Mat.Wood);
      eye(s, [d * 0.119, 0.623, 0.227], p, d, 0.055, 1.09);
    }
    for (let i = -age; i <= age; i++) s.crystal([i * 0.086, 0.63, 0.039], 0.041, 0.126, accent, Mat.Crystal);
    if (acc !== 1) accessory(s, acc, p, 0.524, -0.026, 0.256);
  });
}
export function beetle(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, accent, age } = p;
  oval(s, [0, 0.309, -0.018], [0.267, 0.161, 0.329], dark, Mat.Metal);
  oval(s, [0, 0.409, -0.044], [0.243, 0.125, 0.301], gold, Mat.Brass);
  for (const d of sides) {
    s.bind(d === 1 ? B.rightWing : B.leftWing, () => {
      oval(s, [d * 0.119, 0.43, -0.069], [0.169, 0.151, 0.303], dark, Mat.Metal, main);
      // Copper ribs trace the convex wing covers. Rivets follow the same surface.
      const shell = (a: number, t: number): V => [
        d * (0.119 + 0.173 * cos(t) * sin(a)),
        0.43 + 0.157 * cos(t) * cos(a),
        -0.069 + 0.308 * sin(t),
      ];
      if (s.detail)
        for (let i = 0; i < 3; i++) {
          const a = shell(0.083, 0.22 - i * 0.49);
          plume(
            s,
            a,
            sum(shell(0.76, 0.117 - i * 0.49), [0.048 * d, 0.067, 0]),
            shell(1.225, -0.149 - i * 0.49),
            0.044,
            [d, 1, 0],
            dark,
            light,
            Mat.Gilt,
          );
        }
      for (const a of [-0.411, 1.316]) {
        piping(s, s.detail ? 14 : 7, (t) => shell(a, -1.273 + 2.538 * t), 0.009, brass);
      }
      if (s.detail)
        for (let j = 0; j < 3; j++) {
          const angle = (j - 1) * 0.508;
          piping(s, 8, (t) => shell(-0.411 + t * 1.728, angle + 0.202 * t), 0.006, brass);
        }
      for (let j = 0; j < 3; j++) {
        const a = shell(0.172 + j * 0.139, 0.369 - j * 0.445);
        oval(s, a, [0.023, 0.014, 0.026], accent, Mat.Light);
      }
      s.group(T(0.262 * d, 0.48, -0.114, 0, 0, -d * 0.924), () => {
        if (s.detail) cog(s, O, 0.091, light, 8);
        else s.cylinder(O, 0.079, 0.025, light, Mat.Brass, 8);
        s.cylinder([0, 0.021, 0], 0.035, 0.021, brass, Mat.Brass, 7);
        s.group(T(0, 0.031, 0, 0, -PI / 2), () => setting(s, O, 0.036, gold, p.accent, 6));
      });
    });
    beetleLegs(s, p, d);
  }
  s.bind(B.head, () => {
    oval(s, [0, 0.333, 0.274], [0.202, 0.147, 0.179], main, Mat.Metal, light);
    s.hoop([0, 0.286, 0.267], 0.178, 0.012, brass);
    s.crystal([0, 0.381, 0.447], 0.027, 0.089, accent, Mat.Crystal, 4);
    for (const d of sides) {
      oval(s, [d * 0.108, 0.35, 0.402], [0.063, 0.069, 0.025], dark, Mat.Metal);
      eye(s, [d * 0.106, 0.35, 0.418], p, d, 0.046);
      if (s.detail)
        strand(
          s,
          [
            [d * 0.051, 0.416, 0.401],
            [d * 0.112, 0.441, 0.371],
            [d * 0.184, 0.429, 0.31],
          ],
          0.024,
          brass,
          [0, 0, 1],
          0.454,
          Mat.Brass,
        );
      flute(
        s,
        [
          [0.104 * d, 0.286, 0.381],
          [0.091 * d, 0.228, 0.492],
          [0.043 * d, 0.296, 0.51],
        ],
        (t) => 0.037 * (1 - t * 0.982),
        dark,
        Mat.Metal,
      );
    }
    const last: V = [0, 0.669 + age * 0.068, 0.479];
    flute(
      s,
      [[0, 0.451, 0.329], [0, 0.524, 0.426], last],
      (t) => 0.057 * (1 - 0.687 * t),
      (_, v) => (v > 0.763 ? brass : dark),
      Mat.Metal,
    );
    s.rod([0, 0.521, 0.412], [0, 0.545, 0.444], 0.051, brass, Mat.Brass, 0.047, 7);
    for (const d of sides) {
      const b = sum(last, [0.068 * d, 0.066, 0.032]);
      s.rod(last, b, 0.027, brass, Mat.Brass, 0.012);
      s.crystal(b, 0.027, 0.083, accent, Mat.Light);
    }
    accessory(s, acc, p, 0.328, 0.271, 0.194);
  });
}

function beetleLegs(s: Sculpt, p: Coat, d: number) {
  const { main, dark, light, eye: iris } = p;
  for (let j = 0; j < 3; j++) {
    const shift = j - 1;
    s.bind(
      j === 1
        ? d === 1
          ? B.rightMiddle
          : B.leftMiddle
        : j
          ? d === 1
            ? B.rightArm
            : B.leftArm
          : d === 1
            ? B.rightHip
            : B.leftHip,
      () => {
        const k: V = [d * 0.373, 0.247, 0.251 * shift];
        s.rod([d * 0.172, 0.322, 0.137 * shift], k, 0.024, brass, Mat.Brass, 0.04);
        oval(s, k, [0.057, 0.059, 0.057], dark, Mat.Metal, light);
        if (s.detail) {
          s.rod(sum(k, [0.034 * d, 0, 0]), sum(k, [0.066 * d, 0, 0]), 0.031, brass, Mat.Brass, 0.032, 8);
          oval(s, sum(k, [0.068 * d, 0, 0]), [0.009, 0.016, 0.016], iris, Mat.Light);
        }
        const foot: V = [d * (0.437 - 0.04 * abs(shift)), 0.021, 0.336 * shift];
        s.rod(k, foot, 0.049, main, Mat.Metal, 0.021);
        oval(s, foot, [0.041, 0.021, 0.057], dark, Mat.Metal);
        s.rod(lerp(k, foot, 0.237), lerp(k, foot, 0.347), 0.046, brass, Mat.Brass, 0.042, 7);
      },
    );
  }
}
