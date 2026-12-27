import type { DisplayHero } from './api';
import type { Environment, Stage } from './pipeline';
import type { Director } from './camera';
import {
  type V,
  type M,
  type Material,
  type Sculpt,
  T,
  Mat,
  PI,
  TAU,
  O,
  sides,
  at,
  pivot,
  multiply,
  sum,
  mix,
  lerp,
  clamp,
  tint,
  blend,
  sin,
  cos,
  abs,
} from './sculpt';
import { flute, shape, strand, piping, curve } from './tailor';
import { arc, brass, iron, cog } from './weapons';
import { contact, mote, halo, band, line } from './ambient';

export type Companion = NonNullable<DisplayHero['pet']>;
const B = {
  body: 0,
  head: 1,
  leftWing: 2,
  rightWing: 3,
  tail: 4,
  leftHip: 5,
  rightHip: 6,
  leftArm: 7,
  rightArm: 8,
  crest: 9,
  iris: 10,
};
const H: V = [0, 0.619, 0.208];
const wingOrigin: V = [0.131, 0.471, -0.044];
const rump: V = [0, 0.384, -0.194];
const black = 0x171628;
const gold = 0xffbc2f;
const peach = 0xff917a;
const pearl = 0xfff1de;
type Coat = {
  main: number;
  dark: number;
  light: number;
  accent: number;
  eye: number;
  age: number;
  id: number;
  rare: boolean;
};
const colors = [
  [0x57b8a0, 0x174861, 0xffde8a, 0xff7a37, gold], // Baby dragon
  [0xc97f3d, 0x174354, 0xffe7a6, 0x2adcd1, arc], // Mechanical owl
  [0xef743a, 0x853331, pearl, 0x83ffeb, 0x58eccd],
  [0x798884, 0x30374c, 0xa3ce57, 0x6af4e9, 0x77ffff],
  [0xe53535, 0x771b3c, 0xffc64a, 0xff671d, 0xffd758],
  [0x34cfb4, 0x10768c, 0xbeffcc, 0x7aff87, gold],
  [0x586893, 0x26344b, 0xb6e9ff, 0xffff5d, 0xffd638],
  [0xc36a37, 0x793329, 0xfdf0ba, 0xffb132, 0x69f5ee],
  [0x9f542d, 0x502e2d, 0xffdda5, 0xaad949, 0x82e981],
  [0x308780, 0x1d2b37, 0xe68c47, 0xffad39, 0x6de5df],
  [0x8653d9, 0x323459, 0x98f6ff, 0xfc8ee4, 0xffd280],
  [0xa26746, 0x422638, 0xffe3b2, 0x38dbdc, 0x69f4fb],
  [0xf8852c, 0x642435, 0xffdf8d, 0xff4a29, 0x70edb0],
  [0x5ca4ed, 0x14356e, 0xf2f9ff, 0x98ffff, 0x57edff],
  [0x6347af, 0x281943, 0x96a6fd, 0xe087ff, 0x63ffe5],
];
const flying = (id: number) => [0, 1, 4, 10, 13, 14].includes(id);
const quadruped = (id: number) => [2, 6, 8, 12].includes(id);
function coat({ kind, stage = 0, rare = false }: Companion): Coat {
  const [main, dark, light, accent, eye] = colors[kind] ?? colors[0];
  return {
    id: kind,
    age: stage,
    rare,
    main: rare ? blend(0xe4f6ff, main, 0.258) : main,
    dark: rare ? blend(0x1e3f64, dark, 0.24) : dark,
    light: rare ? 0xffdea6 : light,
    accent: rare ? 0xffbc43 : accent,
    eye: rare ? 0xb47dff : eye,
  };
}
function oval(s: Sculpt, p: V, r: V, c: number, m: Material = Mat.Fur, upper = c) {
  s.oval(p, r, c, m, s.detail > 1 ? 18 : 12, s.detail > 1 ? 12 : 7, true, upper);
}
function eye(s: Sculpt, p: V, c: number, d: number, r = 0.055, scaleY = 1) {
  s.group(T(...p, d * 0.377, 0, 0, r, r * scaleY, r), () => {
    s.oval(O, [1.12, 1.18, 0.53], black, Mat.Paint, 12);
    s.oval([-0.096 * d, -0.039, 0.18], [0.885, 1.02, 0.446], c, Mat.Crystal, 12, 8, true, tint(c, 0.41));
    s.oval([-0.118 * d, 0.098, 0.35], [0.654, 0.852, 0.318], black, Mat.Paint, 10, 7);
    s.oval([0.168, 0.477, 0.648], [0.228, 0.235, 0.081], pearl, Mat.Light, 8, 4);
    if (s.detail) s.oval([-0.326, -0.474, 0.631], [0.101, 0.113, 0.047], pearl, Mat.Light, 6, 4);
  });
}
function accessory(s: Sculpt, id: number, p: Coat, y: number, z: number, r = 0.236) {
  const color = p.rare ? 0x514ea9 : p.id === 4 || p.id === 7 || p.id === 12 ? 0x307b9f : 0xbe2c43;
  if (id === 1) {
    s.group(T(0, y - 0.183, z, 0, 0.146, 0, r / 0.236), () => {
      s.hoop([0, 0.021, 0], 0.192, 0.046, color, Mat.Cloth, 20);
      s.hoop([0, 0.059, 0], 0.198, 0.032, tint(color, 1.28), Mat.Cloth, 20);
      oval(s, [0.185, 0.047, 0.107], [0.073, 0.063, 0.071], color, Mat.Cloth);
      for (const i of [1, -1]) {
        const f = (t: number): V => [
          0.201 + 0.13 * t,
          0.044 - 0.227 * t - 0.076 * i * t,
          0.106 - 0.14 * t + 0.068 * sin(t * PI * 1.6) + 0.138 * i * t,
        ];
        s.patch(
          5,
          9,
          (u, t) => sum(f(t), [(u - 0.5) * 0.084, 0.018 * sin(PI * u), 0.031 * (0.5 - u)]),
          (u, t) => tint(t > 0.74 && t < 0.87 ? gold : color, 0.7 + 0.36 * sin(PI * u)),
          Mat.Cloth,
        );
      }
    });
  } else if (id === 2) {
    s.group(T(0, y + 0.151, z, 0, 0.23, 0, r / 0.236), () => {
      s.hoop(O, 0.211, 0.021, brass);
      for (let j = -2; j <= 2; j++) {
        s.group(T(0, 0, 0, j * 0.497), () => {
          const k = 1 - abs(j) * 0.24;
          s.crystal([0, 0.028, 0.212], 0.045 * k, 0.152 * k, brass, Mat.Brass, 4);
          s.crystal([0, 0.029, 0.245], 0.028 * k, 0.084 * k, p.eye, Mat.Light, 4);
        });
      }
    });
  } else if (id === 3) {
    s.group(T(0, y + 0.141, z + 0.008, 0, -0.478, 0, r / 0.236), () => {
      s.hoop([0, -0.024, 0], 0.228, 0.028, 0x532e29, Mat.Cloth);
      for (const d of sides)
        s.group(T(0.089 * d, -0.019, 0.211, 0.272 * d, PI / 2), () => {
          s.cylinder(O, 0.092, 0.057, iron, Mat.Metal, 14);
          s.hoop([0, 0.033, 0], 0.079, 0.015, brass);
          oval(s, [0, 0.031, 0], [0.071, 0.024, 0.071], 0x277b94, Mat.Crystal);
          s.oval([0.016, 0.057, -0.021], [0.023, 0.008, 0.01], pearl, Mat.Light, 7, 3);
        });
    });
  }
}
function crown(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  const dragon = id === 0,
    stag = id === 8,
    fox = id === 2,
    wolf = id === 6,
    lynx = id === 12;
  if (dragon) {
    for (const d of sides) {
      for (let j = 0; j <= age; j++) {
        const a: V = [d * (0.134 + 0.042 * j), 0.137 - 0.069 * j, -0.076 + 0.037 * j];
        const b: V = sum(a, [d * (0.082 + 0.033 * j), 0.157 - 0.036 * j + 0.04 * age, -0.173]);
        flute(
          s,
          [a, lerp(a, b, 0.44), sum(b, [-0.021 * d, -0.024, 0.029]), b],
          (t) => 0.053 * (1 - t * 0.944),
          (_, v) => (v < 0.24 ? dark : v < 0.32 ? brass : blend(light, 0xfffeeb, v)),
          Mat.Paint,
          1,
          [0, 0, 1],
          9,
          3,
        );
      }
      for (let j = 0; j < 3; j++) {
        strand(
          s,
          [
            [0.146 * d, -0.034 * j, -0.012],
            [0.253 * d, -0.049 * j, -0.082],
            [0.322 * d, -0.071 * j + 0.006, -0.151],
          ],
          0.052,
          j % 2 ? dark : main,
        );
      }
    }
    for (let i = 0; i < 3; i++)
      s.crystal([0, 0.195 + i * 0.016, 0.108 - i * 0.099], 0.038, 0.129 + i * 0.023, accent, Mat.Crystal);
  } else if (stag) {
    for (const d of sides) {
      const f = 0.805 + age * 0.145;
      const stalk: V[] = [
        [0.097 * d, 0.131, -0.063],
        [0.142 * d, 0.238, -0.107],
        [0.245 * d, 0.322, -0.108],
        [0.282 * d, 0.457, -0.147],
        [0.25 * d, 0.547, -0.229],
      ];
      s.group(T(0, 0.154 * (1 - f), 0, 0, 0, 0, f), () => {
        flute(
          s,
          stalk,
          (t) => 0.042 * (1 - 0.944 * t),
          (_, v) => blend(0x8c4d2c, light, v),
          Mat.Wood,
          1,
          [0, 0, 1],
          7,
          2,
        );
        for (let i = 0; i < age + 1; i++) {
          const v = 0.204 + i * 0.226;
          const a = curve(stalk, v),
            sign = i === 1 ? -1 : 1;
          const b = sum(a, [0.092 * d * sign, 0.126, 0.041]);
          flute(s, [a, lerp(a, b, 0.417), b], (t) => 0.025 * (1 - t * 0.956), light, Mat.Wood);
          strand(
            s,
            [
              lerp(a, b, 0.5),
              sum(b, [0.021 * d * sign, -0.037, 0.028]),
              sum(b, [0.085 * d * sign, -0.033, 0.052]),
            ],
            0.032,
            accent,
            [0, 0, 1],
            0.257,
            Mat.Leaf,
          );
        }
        if (age) s.oval([0.237 * d, 0.473, -0.155], [0.028, 0.051, 0.035], accent, Mat.Light, 6, 4);
      });
    }
  } else if (wolf || fox || lynx) {
    for (const d of sides) {
      const tip: V = [d * (fox ? 0.246 : 0.211), 0.318 + age * 0.022, fox ? -0.159 : -0.068];
      const base: V = [0.145 * d, 0.114, -0.037],
        mid = lerp(base, tip, 0.538);
      flute(
        s,
        [base, mid, tip],
        (t) => 0.137 * (1 - t ** 1.254 * 0.983),
        (_, v) => (v > 0.674 ? dark : main),
        Mat.Fur,
        0.521,
        [0, 0, 1],
        10,
        3,
      );
      flute(
        s,
        [sum(base, [0.006 * d, 0.015, 0.048]), sum(mid, [0, 0, 0.05]), sum(tip, [0, -0.031, 0.016])],
        (t) => 0.076 * (1 - t * 0.982),
        peach,
        Mat.Skin,
        0.362,
        [0, 0, 1],
        8,
        3,
      );
      if (lynx || wolf)
        strand(s, [lerp(base, tip, 0.395), tip, sum(tip, [0.042 * d, 0.106, -0.112])], 0.025, dark);
      for (let i = 0; i < 3; i++) {
        const root: V = [0.152 * d, -i * 0.054 + 0.018, 0.062];
        strand(
          s,
          [
            root,
            sum(root, [0.082 * d, -0.005, 0]),
            sum(root, [(0.17 - i * 0.019) * d, 0.043 - i * 0.055, -0.047]),
          ],
          0.05,
          i === 1 ? light : i ? dark : main,
        );
      }
    }
  } else if (id === 11) {
    for (const d of sides) {
      oval(s, [0.181 * d, 0.113, -0.019], [0.081, 0.081, 0.071], dark);
      oval(s, [0.183 * d, 0.113, 0.021], [0.059, 0.063, 0.043], peach, Mat.Skin);
    }
  }
  if (stag)
    for (const d of sides) {
      strand(
        s,
        [
          [0.129 * d, 0.076, -0.033],
          [0.242 * d, 0.123, -0.019],
          [0.364 * d, 0.17, -0.082],
        ],
        0.081,
        main,
      );
      strand(
        s,
        [
          [0.17 * d, 0.083, 0.012],
          [0.26 * d, 0.124, 0.021],
          [0.321 * d, 0.16, -0.023],
        ],
        0.049,
        light,
      );
    }
}
function face(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  s.bind(B.head, () =>
    s.group(
      T(...H, 0, 0, 0, id === 8 ? 0.817 : id === 6 ? 0.968 : 1, id === 8 ? 1.029 : 1, id === 8 ? 1.088 : 1),
      () => {
        const dragon = id === 0,
          wolf = id === 6,
          otter = id === 11,
          fox = id === 2;
        const r = dragon ? 0.26 : 0.248,
          fur = dragon ? Mat.Paint : Mat.Fur;
        oval(s, O, [r, 0.216, 0.224], tint(main, 0.71), fur, tint(main, 1.15));
        crown(s, p);
        for (const d of sides) {
          const cheek: V = [(dragon ? 0.122 : 0.101) * d, -0.086, 0.12];
          oval(s, cheek, [0.119, 0.092, 0.095], dragon ? main : light, fur);
          if (!dragon && !otter) {
            strand(
              s,
              [
                [0.04 * d, 0.057, 0.186],
                [0.12 * d, 0.076, 0.178],
                [0.228 * d, 0.096, 0.073],
              ],
              0.039,
              light,
            );
          }
          eye(
            s,
            [0.129 * d, 0.011, 0.172],
            iris,
            d,
            otter ? 0.047 : 0.055,
            dragon || id === 8 ? 1.196 : wolf ? 0.848 : 1.074,
          );
          if (id === 12 || wolf) {
            const c = wolf ? accent : dark;
            for (let j = 0; j < 2; j++)
              strand(
                s,
                [
                  [0.174 * d, -0.039 * j + 0.008, 0.139],
                  [0.216 * d, -0.037 * j - 0.018, 0.099],
                  [0.249 * d, -0.044 * j - 0.03, 0.01],
                ],
                0.014,
                c,
              );
          } else if (s.detail) {
            s.oval([0.173 * d, -0.061, 0.193], [0.029, 0.014, 0.006], peach, Mat.Skin, 8, 4);
          }
        }
        if (dragon) {
          oval(s, [0, -0.113, 0.204], [0.145, 0.067, 0.115], light, Mat.Paint);
          oval(s, [0, -0.09, 0.212], [0.157, 0.068, 0.123], dark, Mat.Paint);
          oval(s, [0, -0.067, 0.215], [0.166, 0.084, 0.127], main, Mat.Paint, tint(main, 1.22));
          for (const d of sides) {
            oval(s, [0.068 * d, -0.033, 0.318], [0.02, 0.012, 0.014], dark, Mat.Paint);
            s.rod([0.112 * d, -0.088, 0.296], [0.107 * d, -0.145, 0.308], 0.02, pearl, Mat.Paint, 0.002);
          }
        } else {
          const z = wolf ? 0.276 : id === 8 ? 0.282 : 0.239;
          for (const d of sides) {
            oval(s, [0.042 * d, -0.081, z - 0.036], [0.077, 0.059, wolf || id === 8 ? 0.091 : 0.085], light);
            if (otter || id === 12)
              for (let i = 0; i < 3; i++) {
                flute(
                  s,
                  [
                    [0.074 * d, -0.09 + i * 0.014, z + 0.038],
                    [0.149 * d, -0.098 + i * 0.021, z + 0.02],
                    [0.267 * d, -0.124 + i * 0.037, z + 0.09],
                  ],
                  (t) => 0.0039 * (1 - 0.95 * t),
                  pearl,
                  Mat.Fur,
                );
              }
          }
          oval(s, [0, -0.041, z + 0.047], [0.047, 0.031, 0.028], dark, Mat.Paint, black);
          oval(s, [0.012, -0.031, z + 0.068], [0.009, 0.005, 0.006], pearl, Mat.Light);
          flute(
            s,
            [
              [-0.033, -0.124, z + 0.027],
              [0, -0.133, z + 0.022],
              [0.033, -0.124, z + 0.027],
            ],
            0.005,
            black,
            Mat.Paint,
          );
          if (fox || id === 8 || wolf || id === 12) {
            s.crystal(
              [0, 0.118, 0.185],
              0.036,
              0.119,
              age === 2 ? accent : light,
              age > 0 ? Mat.Light : Mat.Paint,
              4,
            );
            if (age === 2)
              for (const d of sides) s.crystal([0.062 * d, 0.123, 0.163], 0.017, 0.063, accent, Mat.Light, 4);
          }
        }
        accessory(s, acc, p, 0, 0, r);
      },
    ),
  );
}
function legs(s: Sculpt, p: Coat) {
  const { id, dark, light, main, accent, age } = p;
  const quad = quadruped(id),
    stag = id === 8,
    dragon = id === 0;
  for (const d of sides)
    for (const j of [0, 1]) {
      const arm = j && !quad;
      const foot: V = arm ? [d * 0.264, 0.313, 0.248] : [0.13 * d, 0.061, j ? 0.188 : -0.157];
      const hip: V = arm ? [0.142 * d, 0.468, 0.033] : [0.125 * d, 0.375, j ? 0.129 : -0.131];
      const knee: V = arm ? [0.258 * d, 0.336, 0.081] : [0.157 * d, 0.216, j ? 0.105 : -0.218];
      s.bind(j ? (d === 1 ? B.rightArm : B.leftArm) : d === 1 ? B.rightHip : B.leftHip, () => {
        const r = arm ? 0.066 : stag ? 0.047 : 0.071;
        flute(
          s,
          [hip, lerp(hip, knee, 0.55), knee, lerp(knee, foot, 0.54), foot],
          (t) => r * (1.61 - 0.97 * t + 0.13 * sin(t * TAU)),
          (_, v) => (v > 0.76 ? dark : main),
          dragon ? Mat.Paint : Mat.Fur,
          1,
          [1, 0, 0],
          8,
          2,
        );
        if (stag) {
          s.lathe(
            foot,
            [
              [-0.06, 0.049, 0.067, 0, 0.031],
              [0.007, 0.043, 0.051, 0, 0.018],
              [0.032, 0.04, 0.05],
            ],
            dark,
            Mat.Wood,
            7,
          );
        } else {
          oval(
            s,
            sum(foot, [0, 0.003, 0.026]),
            [r, r * 0.879, r * 1.476],
            arm ? main : light,
            dragon ? Mat.Paint : Mat.Fur,
          );
          if (s.detail)
            for (let k = -1; k <= 1; k++) {
              const z = 0.096 - 0.012 * abs(k);
              const a = sum(foot, [k * 0.037, 0.001, z]);
              if (dragon) s.rod(a, sum(a, [k * 0.012, -0.03, 0.057]), 0.021, light, Mat.Paint, 0.002, 5);
              else oval(s, a, [0.024, 0.028, 0.036], light);
            }
        }
        if ((age === 2 && j) || id === 6 || id === 11)
          s.group(T(...lerp(knee, foot, 0.713), 0, arm ? PI / 2 : -0.216), () => {
            s.hoop(O, r * 0.88, 0.013, brass, Mat.Brass, 12, 4);
            if (age === 2) s.hoop([0, 0.017, 0], r * 0.931, 0.008, accent, Mat.Light, 12, 4);
          });
      });
    }
}
function body(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  const dragon = id === 0,
    otter = id === 11;
  const material = dragon ? Mat.Paint : Mat.Fur;
  const width = dragon ? 0.249 : id === 8 ? 0.185 : 0.211;
  oval(s, [0, 0.376, -0.054], [width, 0.222, 0.329], dark, material, tint(main, 1.123));
  oval(s, [0, 0.346, 0.173], [0.163, 0.199, 0.151], tint(light, 0.69), material, light);
  if (dragon) {
    for (let i = 0; i < 4; i++)
      oval(
        s,
        [0, 0.254 + i * 0.053, 0.247],
        [0.128 - 0.005 * i, 0.045, 0.086],
        tint(light, 0.817 + i * 0.051),
        material,
      );
    for (let i = 0; i < 3 + age; i++)
      s.crystal([0, 0.593 - 0.021 * i, -0.107 - i * 0.061], 0.044, 0.103 - 0.009 * i, accent, Mat.Crystal);
  } else if (otter) {
    s.group(T(0, 0.311, 0.331, 0.152, 0, -0.189), () => {
      for (let k = -3; k <= 3; k++) {
        const f = k * 0.317;
        s.rod(
          O,
          [sin(f) * 0.164, cos(f) * 0.19, 0.013],
          0.013,
          k % 2 ? 0xffbc94 : 0xffe4bd,
          Mat.Paint,
          0.042,
          6,
        );
      }
      s.oval([0, 0.032, 0.031], [0.029, 0.028, 0.026], 0xdfffff, Mat.Crystal);
    });
  } else {
    for (const d of sides)
      for (let j = 0; j < 3; j++) {
        const k: V = [0.082 * d, 0.463, 0.106 - j * 0.079];
        strand(
          s,
          [k, sum(k, [0.061 * d, -0.061, 0.021]), sum(k, [0.124 * d, -0.16, -0.042])],
          0.074,
          j === 1 ? main : light,
        );
      }
    if (id === 6) {
      for (const d of sides)
        for (let j = 0; j < 4; j++) {
          const root: V = [0.114 * d, 0.499, 0.033 - 0.064 * j];
          strand(
            s,
            [root, sum(root, [0.118 * d, 0.089, -0.04]), sum(root, [0.188 * d, 0.184 - j * 0.051, -0.156])],
            0.082,
            j % 2 ? dark : main,
          );
        }
    }
    if (id === 8 || id === 12) {
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          oval(
            s,
            [d * (0.172 + 0.011 * (i % 2)), 0.482 - (i % 2) * 0.027, -0.004 - i * 0.087],
            [0.022, 0.03, 0.024],
            id === 8 ? light : dark,
          );
    }
  }
  legs(s, p);
  s.bind(B.tail, () => {
    const count = id === 2 ? 1 + age * 2 : 1;
    for (let j = 0; j < count; j++) {
      const d = j - (count - 1) * 0.5;
      const end: V =
        dragon || otter
          ? [0.162, 0.272, -0.747]
          : [d * 0.172 + 0.041, 0.779 - 0.137 * abs(d), -0.769 + 0.086 * abs(d)];
      const path: V[] = [
        rump,
        [d * 0.083 - 0.037, 0.302, -0.371],
        [d * 0.167 - 0.072, 0.318, -0.589],
        lerp(end, [d * 0.147, 0.56, -0.825], 0.431),
        end,
      ];
      if (dragon || otter) path.splice(3, 1, [0.034, 0.243, -0.712]);
      const radius = dragon || otter ? 0.103 : id === 2 ? 0.121 : 0.104;
      flute(
        s,
        path,
        (t) => radius * (dragon || otter ? 1 - t * 0.987 : sin(PI * t * 0.987) ** 0.517),
        (_, t) => (t > (dragon ? 0.835 : 0.691) ? light : t > 0.59 && id === 12 ? dark : main),
        material,
        otter ? 0.663 : 0.932,
        [0, 1, 0],
        11,
        3,
      );
      if (dragon || id === 12 || id === 6) {
        strand(
          s,
          [lerp(path.at(-2)!, end, 0.331), end, sum(end, [0.084, 0.13, -0.049])],
          0.073,
          accent,
          [1, 0, 0],
          0.71,
          Mat.Light,
        );
      } else if (id === 2 && age > 0) oval(s, end, [0.022, 0.036, 0.023], accent, Mat.Light);
    }
  });
}

function wings(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  for (const d of sides)
    s.bind(d === 1 ? B.rightWing : B.leftWing, () => {
      const length = 0.807 + age * 0.089;
      s.group(
        T(wingOrigin[0] * d, wingOrigin[1], wingOrigin[2], d * 0.098, 0, 0, d * length, length, length),
        () => {
          if (id === 0) {
            const elbows: V[] = [
              [0, -0.015, 0.026],
              [0.193, 0.168, 0.022],
              [0.298, 0.287, 0.019],
              [0.502, 0.304, -0.009],
              [0.696, 0.271, -0.087],
            ];
            const tips: V[] = [
              [0.042, -0.13, -0.049],
              [0.207, -0.238, -0.078],
              [0.442, -0.171, -0.087],
              [0.612, -0.088, -0.138],
              [0.73, 0.124, -0.124],
            ];
            for (let i = 0; i < 4; i++) {
              s.patch(
                7,
                8,
                (u, v) => {
                  const x = lerp(elbows[i], elbows[i + 1], u),
                    y = lerp(tips[i], tips[i + 1], u);
                  return sum(lerp(x, y, v), [0, 0.052 * sin(PI * u) * v, -0.054 * sin(PI * u) * sin(PI * v)]);
                },
                (u, v) =>
                  tint(v < 0.86 ? accent : dark, 0.58 + 0.48 * sin(PI * (0.02 + 0.947 * u)) - 0.27 * v),
                Mat.Skin,
              );
            }
            for (let i = 1; i < 5; i++) {
              const a = elbows[i],
                b = tips[i];
              flute(s, [a, lerp(a, b, 0.352), b], (t) => 0.024 * (1 - t * 0.845), main, Mat.Paint);
              s.rod(b, sum(b, [0.021, -0.063, -0.004]), 0.013, light, Mat.Paint, 0.002);
            }
            flute(s, elbows, (t) => 0.047 * (1 - 0.79 * t), main, Mat.Paint);
            for (let i = 0; i <= age; i++)
              s.rod(
                elbows[2 + i],
                sum(elbows[2 + i], [0.04, 0.096 - i * 0.018, -0.044]),
                0.029,
                light,
                Mat.Paint,
                0.001,
                8,
              );
          } else if (id === 10) {
            for (const z of [-1, 1]) {
              const top = z === 1;
              const arc = (u: number, v: number): V => {
                const a = top ? 0.16 + u * 1.168 : -0.996 + 0.942 * u;
                const r = top
                  ? 0.47 + 0.256 * sin(1.38 * PI * u) - 0.122 * sin(2.64 * PI * u)
                  : 0.461 + 0.167 * sin(1.2 * PI * u);
                const k = (0.22 + 0.78 * sin(PI * u) ** 0.352) * r;
                const x = v * k * cos(a),
                  y = v * k * sin(a);
                return [x, y, -0.062 * v + 0.096 * sin(v * PI) - 0.172 * v * x];
              };
              s.patch(
                29,
                12,
                arc,
                (u, v) =>
                  v > 0.872 || u < 0.07 || u > 0.93
                    ? dark
                    : v > 0.81
                      ? light
                      : blend(main, top ? accent : light, v * 0.71),
                Mat.Crystal,
              );
              for (const u of [0.012, 0.24, 0.46, 0.704, 0.982])
                piping(s, 7, (t) => sum(arc(u, t), [0, 0, 0.006]), 0.005, brass);
              for (const u of [0.286, 0.487, 0.676]) {
                const a = sum(arc(u, 0.656), [0, 0, 0.016]);
                const k = (u === 0.487 ? 0.071 : 0.034) * (top ? 1 : 0.76);
                oval(s, a, [k, k, 0.014], dark, Mat.Paint);
                oval(s, sum(a, [0, 0, 0.007]), [k * 0.762, k * 0.762, 0.014], light, Mat.Light);
                oval(s, sum(a, [0, 0, 0.018]), [k * 0.531, k * 0.531, 0.012], accent, Mat.Crystal);
              }
            }
          } else if (id === 14) {
            const sail = (u: number, v: number): V => {
              const x = 0.746 * v;
              return [
                x,
                0.024 - 0.173 * sin(v * PI) + 0.162 * v - 0.032 * sin(PI * u),
                mix(-0.461, 0.36, u) * (1 - v ** 1.218) - 0.355 * v,
              ];
            };
            s.patch(
              12,
              21,
              sail,
              (u, v) => (v > 0.947 || u > 0.93 ? light : blend(dark, main, sin(PI * v))),
              Mat.Crystal,
            );
            for (const u of [0.096, 0.932]) piping(s, 16, (t) => sail(u, t), 0.013, light, Mat.Light);
            for (let i = 0; i < 7 + age * 3; i++) {
              const a = sum(sail(0.48 + 0.23 * sin(i * 8), 0.13 + i * 0.057), [0, 0.007, 0]);
              oval(s, a, [0.022, 0.023, 0.023], i % 2 ? accent : light, Mat.Light);
            }
            for (let i = 0; i < 2 + age; i++) {
              const a = sail(0.001, 0.12 + 0.17 * i);
              strand(
                s,
                [a, sum(a, [0.124, 0.075, -0.152]), sum(a, [0.172, 0.163, -0.32])],
                0.036,
                accent,
                [0, 1, 0],
                0.49,
                Mat.Light,
              );
            }
          } else {
            const owl = id === 1,
              bird = id === 4;
            const n = (owl ? 5 : 7) + age;
            for (let i = 0; i < n; i++) {
              const u = i / (n - 1);
              const z = -0.08 + 0.149 * u;
              const base: V = [0.037 + 0.23 * u, 0.057 + 0.051 * u, z - 0.043];
              const tip: V = [0.154 + 0.624 * u, -0.264 + 0.166 * u + 0.374 * u * u, z - 0.044];
              const path: V[] = [base, sum(lerp(base, tip, 0.623), [0.047, -0.042, -0.015]), tip];
              if (owl) {
                flute(
                  s,
                  path,
                  (t) => 0.099 * (1 - 0.273 * t - 0.624 * t * t),
                  (_, v) => (v > 0.79 ? light : v > 0.684 ? dark : i % 2 ? main : brass),
                  Mat.Brass,
                  0.219,
                  [0, 0, 1],
                  8,
                  3,
                );
                if (s.detail) flute(s, path, 0.009, accent, Mat.Light, 0.46);
              } else {
                flute(
                  s,
                  path,
                  (t) => 0.089 * (1 - 0.977 * t ** 2),
                  (_, v) =>
                    v > 0.82
                      ? bird
                        ? accent
                        : light
                      : v > 0.58
                        ? bird
                          ? light
                          : accent
                        : i % 2
                          ? main
                          : dark,
                  Mat.Fur,
                  0.27,
                  [0, 0, 1],
                  8,
                  4,
                );
                if (s.detail) strand(s, path, 0.023, light, [0, 0, 1], 0.21, Mat.Light);
              }
            }
            for (let i = 0; i < 4; i++) {
              const root: V = [0.129 * i, 0.071 + 0.031 * i, 0.077];
              const tip: V = [0.149 + 0.13 * i, 0.01 + 0.019 * i, 0.129];
              strand(
                s,
                [root, sum(lerp(root, tip, 0.553), [0.011, 0.023, 0.036]), tip],
                0.098,
                i % 2 ? main : light,
                [0, 0, 1],
                0.332,
                owl ? Mat.Brass : Mat.Fur,
              );
            }
            if (owl)
              s.group(T(0.127, 0.092, 0.146, 0, PI / 2), () => {
                cog(s, O, 0.095, brass, 8);
                s.cylinder([0, 0.017, 0], 0.028, 0.027, arc, Mat.Light, 8);
              });
          }
        },
      );
    });
}
function bird(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  const owl = id === 1,
    phoenix = id === 4;
  const mat = owl ? Mat.Brass : Mat.Fur;
  oval(s, [0, 0.396, -0.025], [0.232, 0.244, 0.268], dark, mat, main);
  oval(s, [0, 0.359, 0.116], [0.171, 0.194, 0.143], main, mat, light);
  for (let j = 0; j < (owl ? 3 : 2); j++) {
    for (let i = -1; i <= 1; i++) {
      const k: V = [i * 0.081, 0.283 + j * 0.069, 0.234 - 0.019 * abs(i) - 0.012 * abs(j - 1)];
      strand(
        s,
        [sum(k, [0, 0.037, 0]), sum(k, [0, -0.012, 0.013]), sum(k, [0, -0.079, -0.027])],
        0.053,
        j % 2 ? main : light,
        [0, 0, 1],
        0.381,
        mat,
      );
    }
  }
  s.bind(B.tail, () => {
    const n = phoenix ? 5 + age * 2 : 5;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5;
      const tip: V = [
        k * (phoenix ? 0.905 : 0.623),
        0.342 + 0.174 * cos(k * TAU),
        phoenix ? -0.991 + 0.415 * abs(k) : -0.556,
      ];
      const path: V[] = [
        [0.176 * k, 0.35, -0.087],
        sum(lerp(rump, tip, 0.663), [0, phoenix ? -0.231 : -0.073, 0]),
        tip,
      ];
      flute(
        s,
        path,
        (t) => 0.083 * (1 - 0.98 * t ** 2.664),
        (_, v) => (v > 0.741 ? accent : i % 2 ? main : light),
        mat,
        0.266,
        [0, 1, 0],
        8,
        3,
      );
      if (phoenix && i % 2 === 0)
        strand(
          s,
          [lerp(path[1], tip, 0.443), tip, sum(tip, [0.056, 0.092, -0.088])],
          0.054,
          light,
          [0, 1, 0],
          0.272,
          Mat.Light,
        );
    }
  });
  for (const d of sides) {
    s.bind(d === 1 ? B.rightHip : B.leftHip, () => {
      const a: V = [d * 0.081, 0.164, -0.048];
      s.rod([d * 0.092, 0.236, -0.02], a, 0.041, dark, mat, 0.027, 7);
      for (let j = -1; j < 2; j++)
        flute(
          s,
          [a, sum(a, [j * 0.029, -0.035, 0.037]), sum(a, [j * 0.046, -0.057, 0.069])],
          (t) => 0.019 * (1 - 0.94 * t),
          brass,
          mat,
        );
    });
  }
  s.bind(B.head, () =>
    s.group(T(...H), () => {
      oval(s, O, [0.249, 0.217, 0.227], dark, mat, main);
      for (const d of sides) {
        if (owl) {
          s.group(T(0.112 * d, 0.009, 0.181, d * 0.296, PI / 2), () => {
            s.cylinder(O, 0.129, 0.072, dark, Mat.Metal, 16);
            s.hoop([0, 0.042, 0], 0.117, 0.021, brass, Mat.Brass, 18);
            s.hoop([0, 0.046, 0], 0.088, 0.009, light, Mat.Brass, 18);
            s.cylinder([0, 0.042, 0], 0.078, 0.034, 0x20434d, Mat.Crystal, 15);
            s.hoop([0, 0.065, 0], 0.059, 0.012, iris, Mat.Light, 14);
            s.oval([0.011, 0.068, -0.024], [0.021, 0.009, 0.021], pearl, Mat.Light, 7, 5);
          });
        } else {
          oval(s, [d * 0.092, -0.036, 0.123], [0.137, 0.134, 0.098], light, Mat.Fur);
          eye(s, [d * 0.121, 0.018, 0.203], iris, d, 0.056, 1.176);
        }
        for (let i = 0; i < 2 + age; i++) {
          const f = i * 0.025;
          strand(
            s,
            [
              [0.031 * d, 0.098 - f, 0.172],
              [0.157 * d, 0.155 - i * 0.072, 0.183],
              [0.284 * d, 0.267 - 0.1 * i, 0.023 - 0.026 * i],
            ],
            0.056,
            i % 2 ? dark : main,
            [0, 0, 1],
            0.286,
            mat,
          );
        }
      }
      if (!owl)
        for (let i = -1; i <= 1; i++) {
          strand(
            s,
            [
              [0.051 * i, 0.172, 0.037],
              [i * 0.075, 0.288, 0.019],
              [i * 0.089, 0.354 - 0.061 * abs(i), -0.127],
            ],
            0.059,
            phoenix ? accent : light,
            [0, 0, 1],
            0.437,
            phoenix ? Mat.Light : Mat.Fur,
          );
        }
      flute(
        s,
        [
          [0, -0.033, 0.173],
          [0, -0.047, 0.243],
          [0, -0.08, 0.284],
          [0, -0.116, 0.291],
        ],
        (t) => 0.067 * (1 - 0.971 * t),
        gold,
        Mat.Brass,
        0.69,
        [0, 1, 0],
        8,
        2,
      );
      if (owl) s.crystal([0, 0.102, 0.211], 0.032, 0.094, accent, Mat.Light, 4);
      accessory(s, acc, p, 0, 0);
    }),
  );
  wings(s, p);
}
function golem(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, accent, age } = p;
  const rock = (a: V, size: V, c: number) =>
    s.group(T(...a, 0, 0, 0, ...size), () => {
      s.box(O, [2, 2, 2], c, Mat.Stone, 0.46);
    });
  rock([0, 0.286, 0], [0.151, 0.079, 0.153], dark);
  rock([0, 0.419, 0], [0.22, 0.131, 0.17], main);
  s.crystal([0, 0.421, 0.183], 0.076, 0.224, dark, Mat.Stone, 4);
  s.crystal([0, 0.42, 0.247], 0.049, 0.14, accent, Mat.Light, 4);
  for (const d of sides) {
    s.bind(d === 1 ? B.rightArm : B.leftArm, () => {
      rock([d * 0.276, 0.479, 0.03], [0.116, 0.099, 0.149], main);
      rock([d * 0.281, 0.556, 0.039], [0.1, 0.033, 0.116], light);
      rock([d * 0.326, 0.294, 0.094], [0.123, 0.133, 0.123], dark);
      rock([d * 0.326, 0.333, 0.092], [0.133, 0.02, 0.129], main);
      for (let j = 0; j < 3; j++)
        rock([d * 0.326 + (j - 1) * 0.067, 0.247, 0.199], [0.031, 0.076, 0.033], main);
      for (let j = 0; j <= age; j++)
        s.group(
          T(d * (0.211 + 0.058 * j), 0.572, 0.019 - 0.045 * j, 0, -0.12 * j, -d * 0.304 * (1 + j)),
          () => s.crystal(O, 0.028, 0.157, accent, Mat.Crystal),
        );
    });
    s.bind(d === 1 ? B.rightHip : B.leftHip, () => {
      rock([d * 0.109, 0.108, -0.018], [0.078, 0.093, 0.092], main);
      rock([d * 0.118, 0.056, 0.02], [0.097, 0.054, 0.127], dark);
    });
  }
  s.bind(B.head, () => {
    rock([0, 0.679, 0.035], [0.216, 0.144, 0.171], main);
    rock([0, 0.689, 0.192], [0.169, 0.059, 0.046], dark);
    rock([-0.027, 0.8, 0.037], [0.19, 0.052, 0.144], light);
    for (const d of sides) {
      oval(s, [d * 0.087, 0.685, 0.237], [0.026, 0.038, 0.013], accent, Mat.Light);
      s.rod([d * 0.139, 0.643, 0.23], [d * 0.167, 0.591, 0.194], 0.008, accent, Mat.Light);
      if (age > 0) s.crystal([0.228 * d, 0.718, 0.05], 0.06, 0.231, accent, Mat.Crystal, 5);
    }
    for (let j = -1; j <= 1; j++) {
      const a: V = [j * 0.052, 0.812, 0.029];
      strand(
        s,
        [a, sum(a, [j * 0.041, 0.117, -0.029]), sum(a, [j * 0.117, 0.143 - 0.036 * abs(j), -0.048])],
        0.057,
        tint(light, 0.816 + j * 0.132),
        [0, 0, 1],
        0.26,
        Mat.Leaf,
      );
    }
    accessory(s, acc, p, 0.682, 0.043);
  });
}
function slime(s: Sculpt, p: Coat, acc: number) {
  const { dark, main, light, accent, eye: iris, age } = p;
  const profile: [number, number, number, number][] = [
    [0, 0.152, 0.151, 0],
    [0.025, 0.254, 0.251, 0],
    [0.086, 0.303, 0.306, 0],
    [0.211, 0.328, 0.318, 0],
    [0.361, 0.298, 0.288, -0.023],
    [0.449, 0.246, 0.217, -0.033],
    [0.535, 0.156, 0.132, -0.058],
    [0.584, 0.084, 0.093, -0.061],
    [0.651, 0.034, 0.051, -0.021],
    [0.717, 0.004, 0.004, 0.056],
  ];
  shape(
    s,
    profile,
    (_u, v) => blend(dark, v > 0.783 ? light : main, sin(1.67 * v) ** 0.842),
    Mat.Crystal,
    24,
    (a, b, v) =>
      sum(a, [
        sin(4 * b) * 0.026 * (1 - v),
        0.022 * sin(v * PI) * sin(b + 0.7),
        cos(5 * b) * 0.022 * (1 - v),
      ]),
  );
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6;
    oval(s, [0.244 * sin(a), 0.079, 0.229 * cos(a)], [0.108, 0.079, 0.106], dark, Mat.Crystal, main);
  }
  for (const d of sides) {
    eye(s, [0.124 * d, 0.296, 0.278], iris, d, 0.054, 1.302);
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
  for (let j = 0; j < 5; j++) {
    const q = (j * 0.618033 + 0.214) * TAU;
    const r = 0.041 - 0.005 * j;
    oval(s, [0.222 * sin(q), 0.42 + 0.062 * sin(j), 0.222 * cos(q)], [r, r, r], light, Mat.Light);
  }
  for (let j = 0; j <= age; j++) {
    const d = j % 2 ? 1 : -1;
    s.bind(B.crest, () => {
      const a: V = [d * (0.166 + 0.078 * j), 0.639 - 0.069 * j, -0.066];
      const r = 0.066 - 0.007 * j;
      oval(s, a, [r, r, r], main, Mat.Crystal, accent);
      oval(s, sum(a, [0.019, 0.024, r * 0.87]), [0.011, 0.013, 0.008], light, Mat.Light);
    });
  }
  accessory(s, acc, p, 0.326, 0, 0.309);
}

function mimic(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, accent, eye: iris, age } = p;
  for (const d of sides)
    for (const q of sides) {
      s.bind(q < 0 ? (d === 1 ? B.rightHip : B.leftHip) : d === 1 ? B.rightArm : B.leftArm, () => {
        s.oval([d * 0.193, 0.049, 0.156 * q], [0.073, 0.046, 0.071], dark, Mat.Wood, 8, 5);
        s.cylinder([d * 0.193, 0.087, 0.156 * q], 0.058, 0.039, brass, Mat.Brass, 8, 0.072);
      });
    }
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
  s.box([0, 0.291, 0.239], [0.147, 0.117, 0.037], brass, Mat.Brass, 0.016);
  s.crystal([0, 0.289, 0.264], 0.027, 0.073, black, Mat.Metal, 4);
  for (const d of sides) {
    s.box([0.232 * d, 0.225, 0], [0.049, 0.239, 0.478], brass, Mat.Brass, 0.009);
    for (const yy of [0.143, 0.269]) oval(s, [0.231 * d, yy, 0.239], [0.018, 0.018, 0.011], dark, Mat.Metal);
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
    if (s.detail) flute(s, path, 0.007, 0x842342, Mat.Skin);
  });
  s.bind(B.head, () => {
    s.box([0, 0.526, 0], [0.582, 0.136, 0.452], main, Mat.Wood, 0.036);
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
      s.box([d * 0.227, 0.523, 0], [0.05, 0.16, 0.469], brass, Mat.Brass, 0.013);
      oval(s, [d * 0.116, 0.617, 0.158], [0.083, 0.091, 0.088], dark, Mat.Wood);
      eye(s, [d * 0.119, 0.623, 0.227], iris, d, 0.055, 1.09);
    }
    for (let i = -age; i <= age; i++) s.crystal([i * 0.086, 0.63, 0.039], 0.041, 0.126, accent, Mat.Crystal);
    accessory(s, acc, p, 0.516, 0.01, 0.284);
  });
}
function beetle(s: Sculpt, p: Coat, acc: number) {
  const { main, dark, light, eye: iris, accent, age } = p;
  oval(s, [0, 0.309, -0.018], [0.267, 0.161, 0.329], dark, Mat.Metal);
  oval(s, [0, 0.409, -0.044], [0.243, 0.125, 0.301], gold, Mat.Brass);
  for (const d of sides) {
    s.bind(d === 1 ? B.rightWing : B.leftWing, () => {
      oval(s, [d * 0.119, 0.43, -0.069], [0.169, 0.151, 0.303], dark, Mat.Metal, main);
      for (let j = 0; j < 3; j++) {
        const a: V = [d * (0.133 + j * 0.034), 0.575 - 0.017 * j, 0.012 - 0.068 * j];
        oval(s, a, [0.023, 0.014, 0.026], accent, Mat.Light);
      }
      s.group(T(0.262 * d, 0.48, -0.114, 0, 0, -d * 0.924), () => {
        cog(s, O, 0.091, light, 8);
        s.cylinder([0, 0.021, 0], 0.035, 0.021, brass, Mat.Brass, 7);
      });
    });
    for (let j = 0; j < 3; j++) {
      const shift = j - 1;
      s.bind(
        j === 1 ? B.crest : j ? (d === 1 ? B.rightArm : B.leftArm) : d === 1 ? B.rightHip : B.leftHip,
        () => {
          const k: V = [d * 0.373, 0.247, 0.251 * shift];
          s.rod([d * 0.172, 0.322, 0.137 * shift], k, 0.024, brass, Mat.Brass, 0.04);
          oval(s, k, [0.056, 0.054, 0.054], light, Mat.Brass);
          const foot: V = [d * (0.437 - 0.04 * abs(shift)), 0.021, 0.336 * shift];
          s.rod(k, foot, 0.049, main, Mat.Metal, 0.021);
          oval(s, foot, [0.037, 0.021, 0.054], dark, Mat.Metal);
        },
      );
    }
  }
  s.bind(B.head, () => {
    oval(s, [0, 0.333, 0.274], [0.202, 0.147, 0.179], main, Mat.Metal, light);
    s.hoop([0, 0.333, 0.271], 0.171, 0.017, brass);
    for (const d of sides) {
      eye(s, [d * 0.106, 0.35, 0.403], iris, d, 0.044);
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
    for (const d of sides) {
      const b = sum(last, [0.068 * d, 0.066, 0.032]);
      s.rod(last, b, 0.027, brass, Mat.Brass, 0.012);
      s.crystal(b, 0.027, 0.083, accent, Mat.Light);
    }
    accessory(s, acc, p, 0.328, 0.271, 0.194);
  });
}
function spirit(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  wings(s, p);
  if (id === 10) {
    oval(s, [0, 0.406, 0], [0.147, 0.196, 0.183], dark, Mat.Fur, main);
    for (let i = 0; i < 4; i++)
      oval(
        s,
        [0, 0.362 - i * 0.039, -0.118 - i * 0.061],
        [0.143 - 0.019 * i, 0.109 - 0.013 * i, 0.14],
        i % 2 ? main : dark,
        Mat.Crystal,
      );
    s.bind(B.head, () => {
      oval(s, H, [0.219, 0.178, 0.178], main, Mat.Fur, light);
      for (const d of sides) {
        eye(s, [d * 0.109, 0.621, 0.339], iris, d, 0.061, 1.182);
        const tip: V = [d * 0.172, 0.881 + 0.071 * age, 0.253];
        flute(s, [[d * 0.046, 0.758, 0.181], [d * 0.091, 0.867, 0.241], tip], 0.01, dark, Mat.Fur);
        oval(s, tip, [0.027, 0.041, 0.027], accent, Mat.Light);
        for (let i = 0; i < 2 + age; i++)
          strand(
            s,
            [
              [0.093 * d, 0.504, 0.122],
              [0.166 * d, 0.461, 0.104 - i * 0.083],
              [0.197 * d, 0.352, 0.066 - 0.113 * i],
            ],
            0.071,
            i % 2 ? accent : light,
          );
      }
      accessory(s, acc, p, 0.626, 0.213, 0.204);
    });
  } else {
    oval(s, [0, 0.441, 0.001], [0.268, 0.091, 0.384], light, Mat.Crystal, main);
    oval(s, [0, 0.482, 0.065], [0.217, 0.076, 0.294], dark, Mat.Crystal, main);
    for (const d of sides) {
      eye(s, [d * 0.153, 0.494, 0.304], iris, d, 0.043, 0.811);
      flute(
        s,
        [
          [0.129 * d, 0.433, 0.296],
          [0.181 * d, 0.456, 0.411],
          [0.231 * d, 0.514, 0.52],
        ],
        (t) => 0.068 * (1 - 0.97 * t),
        light,
        Mat.Crystal,
        0.393,
        [0, 1, 0],
      );
    }
    s.bind(B.tail, () => {
      const path: V[] = [
        [0, 0.432, -0.181],
        [0.076, 0.465, -0.51],
        [0, 0.382, -0.716],
        [-0.103, 0.476, -0.843],
        [0, 0.569, -1.106],
      ];
      flute(
        s,
        path,
        (t) => 0.108 * (1 - 0.912 * t ** 0.516),
        (_, v) => blend(main, accent, v),
        Mat.Crystal,
        0.63,
        [0, 1, 0],
        10,
        4,
      );
      s.crystal(path[4], 0.044, 0.143, accent, Mat.Light);
    });
    for (let i = 0; i <= age; i++)
      s.crystal([0, 0.568, 0.146 - 0.138 * i], 0.045, 0.123, accent, Mat.Light, 4);
    accessory(s, acc, p, 0.419, 0.101, 0.224);
  }
}
/** All fifteen species share a small set of moving attachment points.
 * Coordinates are in the bind pose, with the ground at y=0. */
export function petModel(s: Sculpt, spec: Companion) {
  const p = coat(spec),
    i = p.id,
    acc = spec.accessory ?? 0;
  if (i === 1 || i === 4 || i === 13) bird(s, p, acc);
  else if (i === 3) golem(s, p, acc);
  else if (i === 5) slime(s, p, acc);
  else if (i === 7) mimic(s, p, acc);
  else if (i === 9) beetle(s, p, acc);
  else if (i === 10 || i === 14) spirit(s, p, acc);
  else {
    body(s, p);
    face(s, p, acc);
    if (i === 0) wings(s, p);
  }
}
export interface PetPose {
  scale?: number;
  speed?: number;
  phase?: number;
  /** Signed response to a nearby hero, in a menu tableau only. */
  attention?: number;
  cast?: number;
  detail?: number;
  /** Fraction of life-size flight height. */
  hover?: number;
  floor?: V;
}
function wingJoints(p: M, bones: M[], id: number, d: number, t: number, activity: number, pulse: number) {
  const wing = d > 0 ? B.rightWing : B.leftWing;
  const beetle = id === 9,
    ray = id === 14;
  const base: V = [d * wingOrigin[0], wingOrigin[1], wingOrigin[2]];
  const flap = (sin(t * (ray ? 3.9 : id === 10 ? 11.2 : id === 4 ? 5.2 : 7.6)) * 0.351 + 0.061) * activity;
  const roll = beetle ? 0.17 + flap * 0.35 : ray ? flap * 0.69 - 0.064 : flap + 0.062 + pulse * 0.5;
  const yaw = id === 10 ? 0.413 - 0.4 * flap : beetle ? 0.012 : 0.242 + flap * 0.24;
  bones[wing] = multiply(p, pivot(base, yaw * d, flap * 0.333, d * roll));
}
export function drawPet(
  stage: Stage,
  lens: Director,
  e: Environment,
  point: V,
  yaw: number,
  spec: Companion,
  pose: PetPose = {},
) {
  const id = spec.kind,
    age = spec.stage ?? 0,
    rare = !!spec.rare;
  const t = e.time + (pose.phase ?? 0),
    speed = e.still ? 0 : clamp((pose.speed ?? 0) / 4.3);
  const air = flying(id),
    flight = pose.hover ?? 0.42;
  const f = e.still ? 0 : 1;
  const pulse = sin(PI * (pose.cast ?? 0)) ** 2;
  const size = (pose.scale ?? 1) * (0.909 + 0.061 * age);
  const walk = t * 11.37;
  const jump = id === 7 || id === 5;
  const bounce = (0.015 + speed * 0.097) * (jump ? abs(sin(t * (3 + speed * 3))) : abs(cos(walk)) * speed);
  const hover = air ? flight + 0.046 * f * sin(3.9 * t) + 0.024 * f * cos(2.2 * t) : bounce * f;
  const rise = (hover + 0.127 * pulse) * size;
  const pitch =
    (air ? 0.054 * f * sin(2.4 * t) + 0.089 * speed : jump ? 0.066 * f * cos(t * 3.1) : 0) - 0.071 * pulse;
  const width = jump ? size * (1 + 0.044 * f * cos(t * 5)) : size;
  const tall = jump ? size * (1 - 0.066 * f * cos(t * 5)) : size;
  const root = T(
    point[0],
    point[1] + rise,
    point[2],
    yaw,
    pitch,
    air ? 0.071 * f * sin(2.91 * t) : 0,
    width,
    tall,
    width,
  );
  const joints: M[] = [];
  const attention = (pose.attention ?? 0) * f;
  const headAngle = 0.23 * f * sin(t * 0.97) * cos(t * 0.65) + attention * 0.51;
  const neck: V = id === 3 ? [0, 0.546, 0] : id === 7 ? [0, 0.447, -0.212] : id === 9 ? [0, 0.372, 0.171] : H;
  joints[B.head] = multiply(
    root,
    pivot(
      neck,
      id === 7 ? 0 : headAngle,
      id === 7
        ? -0.247 - f * 0.109 * sin(t * 3.91) - pulse * 0.229
        : 0.044 * f * sin(t * 2.35) - 0.24 * pulse - 0.297 * Math.abs(attention),
      id === 7 ? 0 : 0.095 * f * cos(t * 1.83) - 0.158 * attention,
    ),
  );
  const tail = id === 7 ? 0.108 : 0.277;
  joints[B.tail] = multiply(
    root,
    pivot(
      id === 7 ? [0, 0.397, 0] : rump,
      tail * f * sin(t * 3.52),
      f * 0.108 * sin(t * 2.58) + 0.28 * pulse,
    ),
  );
  joints[B.crest] = multiply(
    root,
    pivot(
      [0, 0.234, 0],
      f * sin(2.734 * t) * 0.116,
      id === 9 ? speed * 0.48 * sin(walk + 0.41) : f * 0.176 * sin(2.329 * t),
      f * 0.121 * cos(2.6 * t),
    ),
  );
  for (const d of sides) {
    wingJoints(root, joints, id, d, t, f, pulse);
    const hip = d > 0 ? B.rightHip : B.leftHip;
    const arm = d > 0 ? B.rightArm : B.leftArm;
    const legMotion = air ? 0.173 * f * sin(t * 2.4) : 0.537 * speed * sin(walk);
    joints[hip] = multiply(root, pivot([0.117 * d, 0.294, -0.106], 0, d * legMotion - 0.12 * pulse));
    joints[arm] = multiply(
      root,
      pivot(
        [0.136 * d, 0.417, 0.108],
        0,
        -d * legMotion - (id === 3 || id === 0 || id === 11 ? pulse * 1.144 : 0),
        d * (id === 3 ? 0.175 * sin(t * 2.319) * f : 0),
      ),
    );
  }
  const detail = pose.detail ?? (e.low ? 0 : 1);
  const key = 'pet/' + id + '/' + age + '/' + Number(rare) + '/' + (spec.accessory ?? 0);
  stage.draw(key, (s) => petModel(s, spec), root, 0xffffff, 1, 'opaque', joints, detail);
  const shadow = pose.floor ?? point;
  contact(
    stage,
    [shadow[0], shadow[1] + 0.029, shadow[2]],
    size * (air ? 0.529 : 0.429),
    air ? 0.267 : 0.619,
    size * 0.434,
  );
  const focus = at(root, [0, 0.422, 0.063]);
  if (rare || id === 2 || id === 4 || id === 14 || pulse > 0.01) {
    const c = coat(spec).accent;
    halo(stage, lens, focus, size * (0.542 + pulse * 0.5), c, 0.136 + 0.472 * pulse);
    for (let i = 0; i < (e.low ? 3 : 8); i++) {
      const a = t * 1.264 + i * 3.648;
      const q = (i * 0.842 + t * 0.746) % 1;
      mote(
        stage,
        at(root, [cos(a) * (0.34 + pulse * 0.236), 0.232 + q * 0.695, sin(a) * 0.484]),
        size * 0.022,
        c,
        sin(q * PI) * 0.741,
        1.49,
      );
    }
    if (pulse > 0.09) {
      band(
        stage,
        [shadow[0], shadow[1] + 0.079, shadow[2]],
        size * (0.517 + 0.38 * pulse),
        c,
        pulse,
        true,
        true,
      );
      stage.light(focus, c, 3, pulse);
      if (id === 0 || id === 6 || id === 13) {
        const from = at(joints[B.head], [0, 0.555, 0.437]),
          dist = 3 + pulse * 5;
        const target = at(root, [0, 0.94, dist]);
        line(stage, from, target, size * 0.042, c, 0.733 * pulse);
        for (let i = 0; i < 11; i++) {
          const v = i / 11;
          const a = lerp(from, target, v);
          mote(
            stage,
            sum(a, [sin(i * 4.3 + t * 14) * v * 0.421, 0.347 * v * cos(i * 2.4 + t * 19), 0]),
            size * (0.097 + v * 0.338),
            c,
            0.675 * pulse,
            1.55,
            i,
            t * 8,
          );
        }
      }
    }
  }
}
