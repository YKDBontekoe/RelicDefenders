import { AccessoryId } from '../../../../packages/progression/catalog';
import { CompanionId } from '../../../../packages/content/ids';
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
import { flute, strand, curve } from '../actors/tailor';
import { brass } from '../actors/weapons';

import { type Coat, B, H, rump, black, peach, pearl, quadruped, oval, eye, accessory } from './companion-kit';

function ear(s: Sculpt, d: number, recipe: () => void) {
  s.bind(d > 0 ? B.rightEar : B.leftEar, recipe);
}

/** Petal rosettes sit on top of the moss or fur, with a bright center visible in profile. */
function rosette(s: Sculpt, p: V, r: number, c: number) {
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    s.oval(sum(p, [sin(a) * r, cos(a) * r, 0]), [r * 0.733, r * 0.677, r * 0.455], c, Mat.Leaf, 6, 3);
  }
  s.oval(sum(p, [0, 0, r * 0.312]), [r * 0.828, r * 0.828, r * 0.729], 0xffb630, Mat.Paint, 7, 4);
}

function crown(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  const dragon = id === CompanionId.BabyDragon,
    stag = id === CompanionId.MossStag,
    fox = id === CompanionId.SpiritFox,
    wolf = id === CompanionId.ThunderWolf,
    lynx = id === CompanionId.EmberLynx;
  if (dragon) {
    for (const d of sides) {
      for (let j = 0; j <= age; j++) {
        const a: V = [d * (0.134 + 0.042 * j), 0.137 - 0.069 * j, -0.076 + 0.037 * j];
        const b: V = sum(a, [d * (0.082 + 0.033 * j), 0.193 - 0.036 * j + 0.036 * age, -0.173]);
        flute(
          s,
          [a, sum(lerp(a, b, 0.42), [0.03 * d, -0.016, 0.008]), sum(b, [0.002 * d, -0.069, 0.029]), b],
          (t) => 0.064 * (1 - t * 0.961) * (s.detail ? 1 + 0.07 * sin(28 * t) : 1),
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
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      s.group(T(0, 0.215 - 0.032 * t * t, 0.086 - i * 0.087, 0, -0.37 - 0.37 * t), () => {
        s.crystal(O, 0.041, 0.166 - t * 0.049, accent, Mat.Crystal);
      });
    }
    for (const d of sides) {
      strand(
        s,
        [
          [d * 0.035, 0.074, 0.192],
          [d * 0.131, 0.117, 0.176],
          [d * 0.213, 0.101, 0.075],
        ],
        0.025,
        blend(main, light, 0.592),
        [0, 0, 1],
        0.49,
        Mat.Paint,
      );
      if (s.detail)
        for (let j = 0; j < 3; j++) {
          s.oval(
            [d * (0.208 + 0.021 * j), 0.032 - 0.023 * j, 0.125 - 0.036 * j],
            [0.021, 0.013, 0.012],
            j === 1 ? light : accent,
            Mat.Paint,
            7,
            4,
          );
        }
    }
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
          (t) => 0.046 * (1 - 0.938 * t),
          (_, v) => blend(0x8c4d2c, light, v),
          Mat.Wood,
          1,
          [0, 0, 1],
          7,
          2,
        );
        for (let i = 0; i < age + 2; i++) {
          const v = 0.204 + i * 0.191;
          const a = curve(stalk, v),
            sign = i % 2 ? -1 : 1;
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
        if (age) s.oval([0.274 * d, 0.473, -0.155], [0.024, 0.038, 0.026], accent, Mat.Light, 6, 4);
        for (let i = 0; i < 3; i++) {
          const a: V = [d * (0.085 + 0.023 * i), 0.168 + i * 0.008, 0.041 - 0.022 * i];
          strand(
            s,
            [
              a,
              sum(a, [d * 0.035, 0.065, 0.017]),
              sum(a, [d * (0.036 + i * 0.042), 0.103 - i * 0.032, 0.007]),
            ],
            0.048,
            i % 2 ? accent : tint(accent, 0.682),
            [0, 0, 1],
            0.37,
            Mat.Leaf,
          );
        }
        if (s.detail) rosette(s, [d * 0.135, 0.193, 0.059], 0.026, d === 1 ? pearl : peach);
      });
    }
  } else if (wolf || fox || lynx) {
    for (const d of sides) {
      ear(s, d, () => {
        const tip: V = [
          d * (fox ? 0.275 : lynx ? 0.229 : 0.19),
          (fox ? 0.372 : lynx ? 0.298 : 0.334) + age * 0.018,
          fox ? -0.073 : -0.064,
        ];
        const base: V = [0.145 * d, 0.114, -0.037],
          mid = lerp(base, tip, 0.538);
        flute(
          s,
          [base, mid, tip],
          (t) => (fox ? 0.127 : 0.113) * (1 - t ** 1.348 * 0.983),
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
          (_, t) => blend(lynx ? accent : peach, dark, t * 0.764),
          Mat.Skin,
          0.362,
          [0, 0, 1],
          8,
          3,
        );
        if (lynx) {
          for (let j = 0; j < 3; j++) {
            strand(
              s,
              [
                lerp(base, tip, 0.475),
                tip,
                sum(tip, [d * (0.019 + 0.048 * j), 0.16 - 0.039 * j, -0.099 - 0.011 * j]),
              ],
              j ? 0.024 : 0.031,
              j === 2 ? accent : dark,
            );
          }
        }
        if (s.detail)
          for (let i = -1; i < 2; i++) {
            const a = sum(base, [0.024 * i, 0.02, 0.055]);
            strand(
              s,
              [
                a,
                sum(a, [0.018 * d, 0.043, 0.007]),
                sum(a, [d * 0.041 + 0.021 * i, 0.083 - abs(i) * 0.024, 0.006]),
              ],
              0.021,
              light,
            );
          }
      });
      for (let i = 0; i < 3; i++) {
        const root: V = [0.152 * d, -i * 0.054 + 0.018, 0.062];
        strand(
          s,
          [
            root,
            sum(root, [0.082 * d, -0.005, 0]),
            sum(root, [(lynx ? 0.139 : 0.162 - i * 0.019) * d, (lynx ? -0.036 : 0.045) - i * 0.055, -0.047]),
          ],
          0.05,
          lynx ? (i === 2 ? dark : light) : fox ? (i ? light : main) : i === 1 ? dark : main,
        );
      }
    }
  } else if (id === CompanionId.TideOtter) {
    for (const d of sides) {
      ear(s, d, () => {
        oval(s, [0.213 * d, 0.054, -0.037], [0.066, 0.059, 0.053], dark);
        oval(s, [0.223 * d, 0.059, -0.011], [0.043, 0.039, 0.037], tint(main, 1.187), Mat.Skin);
      });
    }
  }
  if (stag)
    for (const d of sides)
      ear(s, d, () => {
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
      });
}
function muzzle(s: Sculpt, p: Coat) {
  const { id, dark, light } = p;
  const wolf = id === CompanionId.ThunderWolf,
    fox = id === CompanionId.SpiritFox,
    otter = id === CompanionId.TideOtter;
  const z = wolf ? 0.298 : id === CompanionId.MossStag ? 0.281 : fox ? 0.258 : 0.231;
  for (const d of sides) {
    oval(
      s,
      [0.043 * d, -0.089, z - 0.036],
      [otter ? 0.092 : 0.069, 0.052, wolf || id === CompanionId.MossStag ? 0.091 : 0.085],
      light,
    );
    if (otter || id === CompanionId.EmberLynx)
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
  oval(s, [0, -0.052, z + 0.047], [otter ? 0.054 : 0.043, 0.028, 0.028], dark, Mat.Paint, black);
  oval(s, [0.012, -0.042, z + 0.07], [0.009, 0.005, 0.006], pearl, Mat.Paint);
  oval(s, [0, -0.121, z - 0.017], [0.076, 0.038, 0.058], light);
  for (const d of sides) {
    flute(
      s,
      [
        [0, -0.112, z + 0.046],
        [d * 0.026, -0.128, z + 0.039],
        [d * 0.061, -0.117, z + 0.027],
      ],
      (t) => 0.0051 * (1.16 - 0.537 * t),
      black,
      Mat.Paint,
    );
    if ((otter || id === CompanionId.EmberLynx) && s.detail)
      for (let j = 0; j < 3; j++)
        s.oval(
          [d * (0.059 + 0.02 * j), -0.085 - 0.013 * (j % 2), z + 0.046 - 0.007 * j],
          [0.006, 0.006, 0.005],
          dark,
          Mat.Paint,
          5,
          3,
        );
  }
  if (otter || wolf) oval(s, [0, -0.139, z + 0.036], [0.025, 0.023, 0.017], peach, Mat.Skin);
}

export function face(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  s.bind(B.head, () =>
    s.group(
      T(
        ...H,
        0,
        0,
        0,
        id === CompanionId.MossStag
          ? 0.793
          : id === CompanionId.ThunderWolf
            ? 0.96
            : id === CompanionId.TideOtter
              ? 1.071
              : 1,
        id === CompanionId.MossStag ? 1.029 : id === CompanionId.TideOtter ? 0.845 : 1,
        id === CompanionId.MossStag ? 1.088 : 1,
      ),
      () => {
        const dragon = id === CompanionId.BabyDragon,
          wolf = id === CompanionId.ThunderWolf,
          otter = id === CompanionId.TideOtter,
          fox = id === CompanionId.SpiritFox;
        const r = dragon ? 0.26 : fox ? 0.239 : 0.248,
          fur = dragon ? Mat.Paint : Mat.Fur;
        oval(s, O, [r, 0.216, 0.224], tint(main, 0.71), fur, tint(main, 1.15));
        crown(s, p);
        for (const d of sides) {
          const cheek: V = [(dragon ? 0.129 : 0.101) * d, -0.103, 0.112];
          oval(s, cheek, [otter ? 0.135 : 0.109, 0.072, 0.092], dragon ? main : light, fur);
          if (!dragon && !otter) {
            strand(
              s,
              [
                [0.051 * d, wolf ? 0.066 : 0.094, 0.194],
                [0.119 * d, wolf || id === CompanionId.EmberLynx ? 0.099 : 0.116, 0.165],
                [(fox ? 0.189 : 0.226) * d, wolf ? 0.116 : 0.078, fox ? 0.123 : 0.077],
              ],
              id === CompanionId.MossStag ? 0.019 : 0.024,
              id === CompanionId.EmberLynx ? dark : light,
            );
          }
          eye(
            s,
            [(dragon ? 0.136 : 0.129) * d, 0.015, 0.19],
            iris,
            d,
            otter ? 0.048 : dragon ? 0.063 : 0.055,
            dragon || id === CompanionId.MossStag ? 1.12 : wolf ? 0.872 : 1.048,
            dragon || id === CompanionId.EmberLynx,
          );
          if (id === CompanionId.EmberLynx || wolf) {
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
            s.oval([0.154 * d, -0.077, 0.19], [0.023, 0.009, 0.006], dragon ? light : peach, Mat.Skin, 8, 4);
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
          muzzle(s, p);
          // Different crest silhouettes are visible while the pet looks directly forward.
          if (id === CompanionId.MossStag) {
            for (const d of sides) {
              for (let j = 0; j < 3; j++)
                s.oval(
                  [d * (0.038 + 0.017 * j), 0.081 + 0.034 * j, 0.204 - 0.019 * j],
                  [0.014, 0.015, 0.01],
                  light,
                  Mat.Fur,
                  6,
                  4,
                );
            }
          } else if (fox) {
            strand(
              s,
              [
                [0, 0.035, 0.218],
                [0, 0.121, 0.188],
                [0, 0.214, 0.06],
              ],
              0.039,
              light,
            );
            for (const d of sides) {
              strand(
                s,
                [
                  [0, 0.113, 0.194],
                  [0.038 * d, 0.141, 0.163],
                  [0.052 * d, 0.186, 0.096],
                ],
                0.018,
                light,
              );
              if (s.detail)
                strand(
                  s,
                  [
                    [0.181 * d, -0.032, 0.138],
                    [0.206 * d, 0.008, 0.124],
                    [0.219 * d, 0.054, 0.103],
                  ],
                  0.018,
                  dark,
                );
            }
          } else if (id === CompanionId.EmberLynx || wolf) {
            for (const d of sides) {
              const hue = wolf ? light : dark;
              strand(
                s,
                [
                  [0.019 * d, 0.106, 0.189],
                  [0.076 * d, 0.187, 0.101],
                  [0.083 * d, 0.221, -0.007],
                ],
                0.025,
                hue,
              );
              strand(
                s,
                [
                  [0.124 * d, 0.115, 0.153],
                  [0.166 * d, 0.131, 0.102],
                  [0.203 * d, 0.114, 0.043],
                ],
                0.019,
                hue,
              );
            }
          }
          if (!otter && age && acc !== AccessoryId.Circlet && acc !== AccessoryId.Goggles) {
            s.crystal([0, 0.119, 0.19], 0.027, 0.084, brass, Mat.Brass, 4);
            s.crystal([0, 0.119, 0.21], 0.017, 0.049, accent, Mat.Light, 4);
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
    stag = id === CompanionId.MossStag,
    dragon = id === CompanionId.BabyDragon;
  for (const d of sides)
    for (const j of [0, 1]) {
      const arm = j && !quad;
      const foot: V = arm
        ? dragon
          ? [d * 0.254, 0.302, 0.235]
          : [d * 0.153, 0.338, 0.289]
        : [0.13 * d, 0.061, j ? 0.188 : -0.157];
      const hip: V = arm ? [0.142 * d, 0.468, 0.033] : [0.125 * d, 0.375, j ? 0.129 : -0.131];
      const knee: V = arm ? [0.238 * d, 0.336, 0.081] : [0.138 * d, 0.214, j ? 0.097 : -0.221];
      s.bind(j ? (d === 1 ? B.rightArm : B.leftArm) : d === 1 ? B.rightHip : B.leftHip, () => {
        const r = arm ? 0.066 : stag ? 0.044 : id === CompanionId.SpiritFox ? 0.063 : 0.071;
        flute(
          s,
          [
            sum(hip, [-0.043 * d, 0.07, 0]),
            hip,
            sum(lerp(hip, knee, 0.55), [0, 0, j ? 0.008 : 0.048]),
            knee,
            lerp(knee, foot, 0.54),
            foot,
          ],
          (t) => r * (t < 0.223 ? 0.201 + 1.261 * sin(t * 7.042) : 1.739 - 1.09 * t + 0.121 * sin(t * TAU)),
          (_, v) =>
            v > 0.71 ? (id === CompanionId.SpiritFox || stag ? dark : light) : tint(main, 0.997 - 0.09 * v),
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
          if (s.detail)
            s.rod(sum(foot, [0, -0.049, 0.098]), sum(foot, [0, -0.005, 0.073]), 0.004, black, Mat.Wood);
        } else {
          oval(
            s,
            sum(foot, [0, 0.003, 0.026]),
            [r * 1.086, 0.062, r * 1.275],
            arm ? main : id === CompanionId.SpiritFox ? dark : light,
            dragon ? Mat.Paint : Mat.Fur,
          );
          if (s.detail)
            for (let k = -1; k <= 1; k++) {
              const z = 0.102 - 0.012 * abs(k);
              const a = sum(foot, [k * 0.037, 0.001, z]);
              if (dragon) s.rod(a, sum(a, [k * 0.012, -0.03, 0.057]), 0.021, light, Mat.Paint, 0.002, 5);
              else
                oval(
                  s,
                  sum(a, [0, -0.018, 0]),
                  [0.024, 0.033, 0.036],
                  id === CompanionId.SpiritFox ? blend(dark, main, 0.153) : light,
                );
            }
        }
        if ((age === 2 && j) || id === CompanionId.ThunderWolf || id === CompanionId.TideOtter)
          s.group(T(...lerp(knee, foot, 0.713), 0, arm ? PI / 2 : -0.216), () => {
            s.hoop(O, r * 0.88, 0.013, brass, Mat.Brass, 12, 4);
            if (age === 2) s.hoop([0, 0.017, 0], r * 0.931, 0.008, accent, Mat.Light, 12, 4);
          });
      });
    }
}
function otterShell(s: Sculpt, accent: number) {
  s.group(T(0, 0.276, 0.343, 0, -0.169, -0.092), () => {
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
    s.oval([0, 0.038, 0.036], [0.043, 0.041, 0.036], 0xa6ecff, Mat.Crystal);
    s.oval([0.008, 0.052, 0.069], [0.011, 0.011, 0.007], pearl, Mat.Light, 6, 3);
  });
  s.group(T(0, 0.453, 0.134, 0, 0.2), () => s.hoop(O, 0.187, 0.034, accent, Mat.Cloth));
}

export function body(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  const dragon = id === CompanionId.BabyDragon,
    otter = id === CompanionId.TideOtter;
  const material = dragon ? Mat.Paint : Mat.Fur;
  const width = dragon
    ? 0.249
    : otter
      ? 0.192
      : id === CompanionId.MossStag
        ? 0.173
        : id === CompanionId.SpiritFox
          ? 0.184
          : 0.208;
  const height = id === CompanionId.MossStag ? 0.177 : id === CompanionId.SpiritFox ? 0.193 : 0.218;
  oval(s, [0, 0.376, -0.054], [width, height, otter ? 0.242 : 0.309], dark, material, tint(main, 1.123));
  oval(
    s,
    [0, 0.349, 0.159],
    [id === CompanionId.MossStag ? 0.127 : 0.151, id === CompanionId.MossStag ? 0.144 : 0.182, 0.147],
    tint(light, 0.693),
    material,
    light,
  );
  if (dragon) {
    for (const d of sides)
      for (let i = 0; i < 4; i++) {
        const side: V = [d * (0.187 + 0.017 * sin(i * 1.12)), 0.409, -0.14 + 0.079 * i];
        strand(
          s,
          [side, sum(side, [0.037 * d, -0.041, -0.041]), sum(side, [0.016 * d, -0.106, -0.063])],
          0.057,
          i % 2 ? dark : main,
          [1, 0, 0],
          0.393,
          Mat.Paint,
        );
      }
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
    otterShell(s, accent);
  } else {
    for (const d of sides) {
      const front: V = [d * 0.034, 0.478, 0.218];
      for (let i = 0; i < 3; i++) {
        const a = sum(front, [d * i * 0.044, 0.019 * i, -0.023 * i]);
        strand(
          s,
          [
            a,
            sum(a, [d * 0.031, -0.079, 0.064]),
            sum(a, [d * (0.031 + 0.029 * i), -0.179 + 0.027 * i, 0.082]),
          ],
          0.057,
          i === 2 ? tint(light, 0.816) : light,
        );
      }
    }
    if (id === CompanionId.MossStag) {
      for (const d of sides)
        for (let j = 0; j < 4; j++) {
          const a: V = [d * 0.093, 0.497, 0.039 - 0.073 * j];
          strand(
            s,
            [a, sum(a, [d * 0.068, 0.047, -0.012]), sum(a, [d * 0.087, -0.027, -0.102])],
            0.061,
            j % 2 ? accent : tint(accent, 0.713),
            [0, 1, 0],
            0.364,
            Mat.Leaf,
          );
        }
      if (s.detail)
        for (const d of sides)
          s.group(T(d * 0.133, 0.512, -0.078, d * 0.992, -0.669), () => rosette(s, O, 0.022, pearl));
    }
    if (id === CompanionId.EmberLynx)
      for (const d of sides)
        for (let i = 0; i < 4; i++) {
          const a: V = [d * 0.031, 0.566, -0.214 + i * 0.066];
          strand(
            s,
            [a, sum(a, [d * 0.079, 0.012, 0.023]), sum(a, [d * 0.158, -0.091, 0.029])],
            0.031,
            i % 2 ? dark : tint(main, 0.594),
            [0, 1, 0],
            0.34,
          );
        }
    if (id === CompanionId.SpiritFox) {
      s.group(T(0, 0.447, 0.144, 0, 0.077), () => s.hoop(O, 0.194, 0.019, dark, Mat.Cloth, 16, 5));
      s.crystal([0, 0.376, 0.327], 0.037, 0.105, brass, Mat.Brass, 4);
      s.crystal([0, 0.374, 0.356], 0.021, 0.062, accent, Mat.Crystal, 4);
    }
    if (id === CompanionId.ThunderWolf)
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
    if (id === CompanionId.ThunderWolf) {
      for (const d of sides)
        for (let j = 0; j < 4; j++) {
          const root: V = [0.114 * d, 0.499, 0.033 - 0.064 * j];
          strand(
            s,
            [root, sum(root, [0.118 * d, 0.089, -0.04]), sum(root, [0.188 * d, 0.184 - j * 0.051, -0.156])],
            0.082,
            j % 2 ? dark : main,
          );
          if (s.detail)
            strand(
              s,
              [
                root,
                sum(root, [0.121 * d, 0.118, -0.057]),
                sum(root, [0.181 * d, 0.183 - j * 0.051, -0.148]),
              ],
              0.019,
              j % 2 ? light : accent,
              [0, 1, 0],
              0.42,
              Mat.Light,
            );
        }
    }
    if (id === CompanionId.MossStag || id === CompanionId.EmberLynx) {
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          oval(
            s,
            [
              d * ((id === CompanionId.MossStag ? 0.161 : 0.187) - i * 0.006),
              0.439 - (i % 2) * 0.027,
              -0.027 - i * 0.087,
            ],
            [0.008, 0.021, 0.018],
            id === CompanionId.MossStag ? light : dark,
          );
    }
  }
  legs(s, p);
  s.bind(B.tail, () => tail(s, p));
}

/** The silhouette from behind matters most during missions. Keep the stag's
 * brush, the otter's paddle and the lynx's bobtail distinct from long coats. */
function tail(s: Sculpt, p: Coat) {
  const { main, dark, light, accent, age, id } = p;
  const dragon = id === CompanionId.BabyDragon,
    fox = id === CompanionId.SpiritFox,
    wolf = id === CompanionId.ThunderWolf,
    stag = id === CompanionId.MossStag,
    otter = id === CompanionId.TideOtter;
  const count = fox ? 1 + age * 2 : 1;
  for (let j = 0; j < count; j++) {
    const d = j - (count - 1) * 0.5;
    const spread = count === 5 ? 0.197 : 0.217;
    let path: V[];
    if (stag) path = [rump, [0, 0.392, -0.324], [0, 0.461, -0.418], [0.035, 0.551, -0.425]];
    else if (otter)
      path = [
        rump,
        [0, 0.273, -0.291],
        [0.063, 0.124, -0.496],
        [0.194, 0.121, -0.692],
        [0.29, 0.167, -0.796],
      ];
    else if (dragon)
      path = [
        rump,
        [-0.016, 0.342, -0.429],
        [0.093, 0.296, -0.587],
        [0.238, 0.339, -0.714],
        [0.311, 0.43, -0.719],
      ];
    else if (fox)
      path = [
        rump,
        [d * 0.06, 0.356, -0.36],
        [d * 0.117 + (age ? 0 : 0.097), 0.371, -0.549],
        [d * spread + (age ? 0 : 0.246), 0.64 - 0.063 * abs(d), -0.643],
        [d * spread + (age ? 0.028 : 0.264), 0.879 - 0.097 * abs(d), -0.573],
      ];
    else if (wolf)
      path = [
        rump,
        [0, 0.413, -0.357],
        [-0.027, 0.513, -0.539],
        [-0.156, 0.61, -0.729],
        [-0.294, 0.596, -0.82],
      ];
    else path = [rump, [0.024, 0.413, -0.384], [0.041, 0.52, -0.46], [0.024, 0.645, -0.419]];
    const last = path.at(-1)!;
    const radius =
      dragon || otter ? 0.109 : stag ? 0.063 : fox ? (age ? 0.107 : 0.134) : wolf ? 0.093 : 0.077;
    const width = (t: number) =>
      radius * (dragon || otter ? 1 - t * 0.968 : 0.019 + sin(PI * (0.109 + t * 0.89)) ** 0.764);
    flute(
      s,
      path,
      width,
      (_, t) => {
        if (otter) return blend(main, dark, t);
        if (stag) return t > 0.38 ? light : main;
        if (dragon) return t > 0.819 ? dark : main;
        if (fox) return t > 0.655 ? light : main;
        if (wolf) return t > 0.84 ? accent : t > 0.57 ? light : main;
        return t > 0.716 ? dark : t > 0.54 ? light : main;
      },
      dragon ? Mat.Paint : Mat.Fur,
      otter ? 0.58 : 0.949,
      [0, 1, 0],
      s.detail === 2 ? 14 : 10,
      s.detail === 2 ? 4 : 3,
      s.detail === 2 && !dragon ? 0.038 : 0,
    );
    if (dragon || wolf || id === CompanionId.EmberLynx) {
      const size = dragon ? 0.068 : 0.047;
      for (const d of sides)
        strand(
          s,
          [
            lerp(path.at(-2)!, last, 0.634),
            sum(last, [d * 0.033, 0.039, 0]),
            sum(last, [0.054 + d * 0.038, 0.142 - d * 0.017, -0.073]),
          ],
          size,
          d === 1 ? accent : light,
          [0, 0, 1],
          0.41,
          Mat.Light,
        );
      if (dragon)
        for (let k = 0; k < 4; k++) {
          const f = 0.225 + 0.135 * k;
          s.crystal(
            sum(curve(path, f), [0, width(f) * 0.85, 0]),
            0.031 - 0.004 * k,
            0.084 - 0.012 * k,
            accent,
            Mat.Crystal,
          );
        }
    } else if (fox && age) oval(s, last, [0.017, 0.025, 0.017], accent, Mat.Light);
    if ((wolf || fox) && s.detail) {
      const t = fox ? 0.59 : 0.52;
      for (const side of sides) {
        const root = curve(path, t);
        strand(
          s,
          [
            root,
            sum(curve(path, t + 0.07), [side * radius, 0, 0]),
            sum(curve(path, t + 0.188), [side * radius * 1.281, 0, -0.037]),
          ],
          radius * 0.318,
          light,
        );
      }
    }
  }
}
