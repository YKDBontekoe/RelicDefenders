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
  mix,
  lerp,
  tint,
  blend,
  sin,
  cos,
  abs,
} from '../core/sculpt';
import { flute, strand, piping } from '../actors/tailor';
import { arc, brass, cog } from '../actors/weapons';

import { type Coat, B, H, wingOrigin, rump, gold, pearl, oval, eye, accessory } from './companion-kit';
export function wings(s: Sculpt, p: Coat) {
  const { id, main, dark, light, accent, age } = p;
  for (const d of sides)
    s.bind(d === 1 ? B.rightWing : B.leftWing, () => {
      const length = 0.807 + age * 0.089;
      s.group(
        T(wingOrigin[0] * d, wingOrigin[1], wingOrigin[2], d * 0.098, 0, 0, d * length, length, length),
        () => {
          if (id === CompanionId.BabyDragon) {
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
                s.detail ? 8 : 4,
                s.detail ? 8 : 4,
                (u, v) => {
                  const x = lerp(elbows[i], elbows[i + 1], u),
                    y = lerp(tips[i], tips[i + 1], u);
                  return sum(lerp(x, y, v), [0, 0.052 * sin(PI * u) * v, -0.054 * sin(PI * u) * sin(PI * v)]);
                },
                (u, v) =>
                  tint(
                    v > 0.874 ? dark : blend(accent, light, 0.458 * v),
                    0.657 + 0.374 * sin(PI * u) - 0.228 * v,
                  ),
                Mat.Skin,
              );
            }
            for (let i = 1; i < 5; i++) {
              const a = elbows[i],
                b = tips[i];
              flute(s, [a, lerp(a, b, 0.352), b], (t) => 0.024 * (1 - t * 0.845), main, Mat.Paint);
              s.rod(b, sum(b, [0.021, -0.063, -0.004]), 0.013, light, Mat.Paint, 0.002);
              if (s.detail) oval(s, lerp(a, b, 0.126), [0.029, 0.018, 0.028], brass, Mat.Brass);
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
          } else if (id === CompanionId.GlassMoth) {
            for (const z of [-1, 1]) {
              const top = z === 1;
              const arc = (u: number, v: number): V => {
                const a = top ? 0.162 + u * 1.035 : -0.942 + 1.133 * u;
                const r = top
                  ? 0.47 + 0.256 * sin(1.38 * PI * u) - 0.122 * sin(2.64 * PI * u)
                  : 0.461 + 0.167 * sin(1.2 * PI * u);
                const k = (0.22 + 0.78 * sin(PI * u) ** 0.352) * r * (1 + 0.043 * sin(PI * 7 * u));
                const x = v * k * cos(a),
                  y = v * k * sin(a);
                return [x, y, -0.062 * v + 0.096 * sin(v * PI) - 0.172 * v * x];
              };
              s.patch(
                s.detail ? 28 : 12,
                s.detail ? 12 : 6,
                arc,
                (u, v) =>
                  v > 0.932 || u < 0.042 || u > 0.955
                    ? dark
                    : v > 0.842
                      ? accent
                      : v < 0.29
                        ? main
                        : blend(
                            top ? light : accent,
                            top ? accent : light,
                            0.494 + 0.341 * sin(15.7 * u + v * 3.13),
                          ),
                Mat.Crystal,
              );
              if (s.detail) {
                for (const u of [0.034, 0.186, 0.386, 0.585, 0.781, 0.966]) {
                  piping(s, 6, (t) => arc(u, t), 0.006, dark, Mat.Crystal);
                }
                for (const v of [0.326, 0.82])
                  piping(s, 14, (t) => arc(t, v), 0.006, v < 0.5 ? brass : light, Mat.Crystal);
              }
              for (const u of [0.286, 0.487, 0.676]) {
                if (!s.detail && u !== 0.487) continue;
                const a = sum(arc(u, 0.613), [0, 0, 0.008]);
                const k = (u === 0.487 ? 0.071 : 0.034) * (top ? 1 : 0.76);
                oval(s, a, [k, k, 0.017], dark, Mat.Paint);
                oval(s, a, [k * 0.762, k * 0.762, 0.026], light, Mat.Crystal);
                if (s.detail) oval(s, a, [k * 0.531, k * 0.531, 0.033], main, Mat.Crystal);
              }
              if (!top) {
                const end = arc(0.273, 0.92);
                const tip = sum(end, [0.103, -0.244, -0.079]);
                strand(
                  s,
                  [end, sum(end, [0.112, -0.102, 0.014]), tip],
                  0.046,
                  main,
                  [0, 0, 1],
                  0.262,
                  Mat.Crystal,
                );
                oval(s, tip, [0.026, 0.043, 0.016], accent, Mat.Crystal);
              }
            }
          } else if (id === CompanionId.RiftRay) {
            const sail = (u: number, v: number): V => {
              const x = 0.746 * v;
              return [
                x,
                0.024 - 0.173 * sin(v * PI) + 0.162 * v - 0.032 * sin(PI * u),
                mix(-0.461, 0.36, u) * (1 - v ** 1.218) - 0.355 * v,
              ];
            };
            s.patch(
              s.detail ? 12 : 6,
              s.detail ? 21 : 10,
              sail,
              (u, v) =>
                v > 0.926 || u > 0.922 ? light : blend(dark, main, 0.558 + 0.351 * sin(PI * (v * 2 + u))),
              Mat.Crystal,
            );
            for (const u of [0.096, 0.932])
              piping(s, s.detail ? 16 : 7, (t) => sail(u, t), 0.012, light, Mat.Crystal);
            if (s.detail)
              for (let j = 0; j < 3; j++) {
                piping(
                  s,
                  13,
                  (t) => sail(0.21 + 0.203 * j + 0.169 * sin(t * 5.31), 0.13 + 0.734 * t),
                  0.005,
                  j === 1 ? light : accent,
                  Mat.Crystal,
                );
              }
            for (let i = 0; i < 7 + age * 3; i++) {
              const a = sum(sail(0.48 + 0.23 * sin(i * 8), 0.13 + i * 0.057), [0, 0.007, 0]);
              const r = i % 2 ? 0.014 : 0.023;
              oval(s, a, [r, r * 0.64, r], i % 2 ? accent : light, Mat.Light);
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
            const owl = id === CompanionId.MechanicalOwl,
              bird = id === CompanionId.Phoenix;
            const n = (owl ? 5 : bird ? 7 : 6) + age;
            for (let i = 0; i < n; i++) {
              const u = i / (n - 1);
              const z = -0.08 + 0.149 * u;
              const base: V = [0.037 + 0.23 * u, 0.057 + 0.051 * u, z - 0.043];
              const tip: V = [
                0.178 + (bird ? 0.702 : owl ? 0.577 : 0.543) * u,
                -0.26 + 0.186 * u + (bird ? 0.467 : owl ? 0.328 : 0.291) * u * u,
                z - (bird ? 0.144 : 0.046),
              ];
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
                if (s.detail)
                  flute(
                    s,
                    path.map((x) => sum(x, [0, 0, 0.023])),
                    0.006,
                    accent,
                    Mat.Crystal,
                    0.46,
                  );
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
                if (s.detail) {
                  flute(
                    s,
                    path.map((x) => sum(x, [0, 0, 0.022])),
                    (t) => 0.009 * (1 - 0.912 * t),
                    light,
                    Mat.Crystal,
                    0.62,
                    [0, 0, 1],
                    5,
                    2,
                  );
                  if (bird && i % 2 === 0) {
                    const a = lerp(path[1], tip, 0.64);
                    strand(
                      s,
                      [a, tip, sum(tip, [0.053, 0.044 + 0.043 * u, -0.073])],
                      0.031,
                      light,
                      [0, 0, 1],
                      0.392,
                      Mat.Light,
                    );
                  }
                }
              }
            }
            for (let i = 0; i < 4; i++) {
              const root: V = [0.129 * i, 0.071 + 0.031 * i, 0.077];
              const tip: V = [0.168 + 0.104 * i, -0.038 + 0.032 * i, 0.099];
              strand(
                s,
                [root, sum(lerp(root, tip, 0.553), [0.011, 0.023, 0.036]), tip],
                0.072,
                i % 2 ? main : owl ? dark : light,
                [0, 0, 1],
                0.247,
                owl ? Mat.Brass : Mat.Fur,
              );
            }
            if (owl)
              s.group(T(0.127, 0.092, 0.146, 0, PI / 2), () => {
                if (s.detail) cog(s, O, 0.095, brass, 8);
                else s.cylinder(O, 0.081, 0.025, brass, Mat.Brass, 8);
                s.cylinder([0, 0.017, 0], 0.028, 0.027, arc, Mat.Light, 8);
              });
          }
        },
      );
    });
}
export function bird(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  const owl = id === CompanionId.MechanicalOwl,
    phoenix = id === CompanionId.Phoenix;
  const mat = owl ? Mat.Brass : Mat.Fur;
  const finch = !owl && !phoenix;
  oval(s, [0, 0.396, -0.025], [phoenix ? 0.192 : 0.226, 0.226, phoenix ? 0.301 : 0.256], dark, mat, main);
  oval(s, [0, 0.356, 0.119], [phoenix ? 0.149 : 0.169, 0.177, 0.143], main, mat, light);
  if (owl) {
    for (const d of sides) {
      for (let j = 0; j < 3; j++) {
        const a: V = [d * (0.092 + j * 0.027), 0.317 + j * 0.056, 0.158];
        const b = sum(a, [d * 0.057, -0.004, -0.059]);
        const tip = sum(b, [d * 0.051, -0.085, -0.161]);
        strand(s, [a, b, tip], 0.058, j % 2 ? dark : main, [1, 0, 0], 0.328, Mat.Brass);
      }
    }
    s.group(T(0, 0.327, 0.241, 0, PI / 2), () => {
      s.cylinder(O, 0.107, 0.057, dark, Mat.Metal, 12);
      s.hoop([0, 0.024, 0], 0.102, 0.012, brass, Mat.Brass, 14, 4);
      s.cylinder([0, 0.029, 0], 0.075, 0.012, 0x263344, Mat.Metal, 12);
      s.crystal([0, 0.047, 0], 0.028, 0.043, accent, Mat.Crystal);
      if (s.detail) {
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4;
          s.rod(
            [0.068 * sin(a), 0.039, 0.068 * cos(a)],
            [0.085 * sin(a), 0.038, 0.085 * cos(a)],
            0.005,
            light,
            Mat.Brass,
            0.006,
            4,
          );
        }
        for (const tip of [
          [0.037, 0.047, -0.023],
          [-0.025, 0.047, -0.057],
        ] as V[])
          s.rod([0, 0.047, 0], tip, 0.008, brass, Mat.Brass, 0.004, 5);
      }
    });
    s.group(T(0, 0.42, -0.277, 0, -PI / 2), () => {
      if (s.detail) cog(s, O, 0.113, brass, 8);
      else s.cylinder(O, 0.104, 0.026, brass, Mat.Brass, 9);
      s.cylinder([0, 0.029, 0], 0.074, 0.041, dark, Mat.Metal, 9);
      s.cylinder([0, 0.053, 0], 0.042, 0.026, iris, Mat.Crystal, 8);
    });
  } else {
    for (let i = -2; i <= 2; i++) {
      const n = abs(i);
      const k: V = [i * 0.068, 0.403 + 0.009 * n, 0.245 - 0.032 * n];
      const tip: V = [i * 0.072, 0.196 + 0.046 * n, 0.179 + 0.013 * n];
      strand(
        s,
        [k, sum(lerp(k, tip, 0.387), [0, 0, 0.023]), tip],
        0.051,
        n % 2 ? light : phoenix ? accent : main,
        [0, 0, 1],
        0.39,
        Mat.Fur,
      );
      if (s.detail)
        strand(
          s,
          [sum(k, [0, 0, 0.009]), sum(lerp(k, tip, 0.289), [0, 0, 0.044]), sum(tip, [0, 0.021, 0.023])],
          0.014,
          light,
          [0, 0, 1],
          0.27,
          Mat.Crystal,
        );
    }
    for (const d of sides)
      for (let j = 0; j < 3; j++) {
        const a: V = [d * 0.059, 0.588 - j * 0.037, -0.124 - j * 0.044];
        strand(
          s,
          [a, sum(a, [d * 0.066, 0.006, -0.059]), sum(a, [d * 0.083, -0.039, -0.134])],
          0.053,
          j % 2 ? dark : main,
          [0, 1, 0],
          0.271,
        );
      }
    if (finch) {
      s.group(T(0, 0.432, 0.129, 0, 0.184), () => s.hoop(O, 0.172, 0.026, dark, Mat.Fur));
      s.crystal([0, 0.368, 0.279], 0.041, 0.103, accent, Mat.Crystal, 4);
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
          // A darkened lens remains visible while the shutter crosses the luminous iris.
          s.group(T(0.118 * d, 0.009, 0.186, d * 0.329, PI / 2), () => {
            const n = s.detail === 2 ? 24 : 14;
            s.cylinder(O, 0.128, 0.062, dark, Mat.Metal, n);
            s.hoop([0, 0.038, 0], 0.113, 0.016, brass, Mat.Brass, n, 4);
            s.hoop([0, 0.039, 0], 0.091, 0.007, light, Mat.Brass, n, 4);
            s.cylinder([0, 0.046, 0], 0.081, 0.017, 0x0d2937, Mat.Crystal, n);
            if (s.detail)
              for (let k = 0; k < 8; k++) {
                const a = (k * PI) / 4;
                s.oval([0.113 * sin(a), 0.054, 0.113 * cos(a)], [0.008, 0.006, 0.008], dark, Mat.Metal, 5, 3);
              }
            s.bind(B.iris, () => {
              s.oval([0, 0.055, 0], [0.073, 0.013, 0.073], accent, Mat.Crystal, n, 6);
              s.oval([d * 0.009, 0.065, 0], [0.049, 0.014, 0.049], 0x102436, Mat.Metal, n, 6);
              s.hoop([0, 0.065, 0], 0.057, 0.007, iris, Mat.Light, n, 4);
              s.oval([0.012, 0.079, -0.022], [0.016, 0.008, 0.016], pearl, Mat.Light, 7, 5);
              if (s.detail) s.oval([-0.019, 0.077, 0.02], [0.008, 0.005, 0.008], light, Mat.Light, 6, 3);
            });
          });
          s.group(T(0.228 * d, -0.015, -0.003, 0, 0, (-PI / 2) * d), () => {
            s.cylinder(O, 0.086, 0.044, dark, Mat.Metal, 10);
            s.cylinder([0, 0.028, 0], 0.072, 0.015, brass, Mat.Brass, 8);
            s.cylinder([0, 0.039, 0], 0.046, 0.014, main, Mat.Brass, 8);
            s.cylinder([0, 0.049, 0], 0.016, 0.008, accent, Mat.Light, 6);
          });
        } else {
          oval(s, [d * 0.096, -0.048, 0.124], [0.122, 0.118, 0.097], light, Mat.Fur);
          if (finch)
            strand(
              s,
              [
                [d * 0.069, -0.027, 0.208],
                [d * 0.133, 0.013, 0.194],
                [d * 0.239, 0.017, 0.115],
              ],
              0.069,
              dark,
            );
          eye(s, [d * 0.122, 0.018, 0.227], iris, d, finch ? 0.056 : 0.049, finch ? 1.071 : 0.963);
          for (let j = 0; j < (phoenix ? 3 : 2); j++) {
            const root: V = [d * 0.157, -0.026 - 0.04 * j, 0.147];
            strand(
              s,
              [root, sum(root, [d * 0.061, -0.011, -0.026]), sum(root, [d * 0.132, -0.019 * j, -0.126])],
              0.041,
              j === 0 ? dark : light,
              [0, 0, 1],
              0.282,
            );
          }
        }
        for (let i = 0; i < 2 + age; i++) {
          const f = i * 0.013;
          strand(
            s,
            [
              [0.041 * d, 0.11 - f, 0.161],
              [0.14 * d, 0.154 - i * 0.043, 0.169],
              [
                (finch ? 0.232 : 0.284) * d,
                (owl ? 0.292 : finch ? 0.137 : 0.201) - 0.07 * i,
                -0.027 - 0.036 * i,
              ],
            ],
            owl ? 0.048 : 0.039,
            i % 2 ? dark : phoenix ? light : main,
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
              [0.051 * i, 0.169, 0.047],
              [i * (phoenix ? 0.093 : 0.068), 0.249 + (phoenix ? 0.049 : 0), -0.025],
              [
                i * (phoenix ? 0.167 : 0.066),
                (phoenix ? 0.422 : 0.248) - 0.073 * abs(i),
                phoenix ? -0.237 : -0.227,
              ],
            ],
            phoenix ? 0.048 : 0.046,
            phoenix ? (i ? accent : light) : light,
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
          [0, -0.08, finch ? 0.269 : 0.284],
          [0, finch ? -0.084 : -0.116, finch ? 0.312 : 0.291],
        ],
        (t) => 0.067 * (1 - 0.971 * t),
        gold,
        Mat.Brass,
        0.69,
        [0, 1, 0],
        8,
        2,
      );
      if (owl) {
        s.crystal([0, 0.139, 0.179], 0.051, 0.134, brass, Mat.Brass, 4);
        s.crystal([0, 0.139, 0.209], 0.029, 0.081, accent, Mat.Light, 4);
        for (const d of sides) {
          flute(
            s,
            [
              [0, 0.139, 0.178],
              [d * 0.091, 0.178, 0.11],
              [d * 0.114, 0.179, -0.095],
              [d * 0.092, 0.013, -0.212],
              [0, -0.122, -0.19],
            ],
            0.009,
            brass,
            Mat.Brass,
          );
        }
      } else if (phoenix) {
        s.crystal([0, 0.117, 0.19], 0.035, 0.118, light, Mat.Light, 4);
      }
      accessory(s, acc, p, 0, 0);
    }),
  );
  wings(s, p);
}
export function spirit(s: Sculpt, p: Coat, acc: number) {
  const { id, main, dark, light, accent, eye: iris, age } = p;
  wings(s, p);
  if (id === CompanionId.GlassMoth) {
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
      for (let j = -2; j <= 2; j++) {
        const a: V = [j * 0.056, 0.507, 0.287 - abs(j) * 0.024];
        strand(
          s,
          [a, sum(a, [j * 0.021, -0.063, 0.044]), sum(a, [j * 0.024, -0.132 + 0.026 * abs(j), -0.032])],
          0.067,
          j % 2 ? light : pearl,
        );
      }
      s.crystal([0, 0.716, 0.363], 0.026, 0.077, accent, Mat.Crystal, 4);
      flute(
        s,
        [
          [-0.031, 0.561, 0.379],
          [0, 0.549, 0.379],
          [0.031, 0.561, 0.379],
        ],
        0.005,
        dark,
        Mat.Paint,
      );
      for (const d of sides) {
        eye(s, [d * 0.109, 0.621, 0.352], iris, d, 0.058, 1.108);
        strand(
          s,
          [
            [d * 0.043, 0.687, 0.368],
            [d * 0.106, 0.711, 0.337],
            [d * 0.177, 0.724, 0.254],
          ],
          0.018,
          light,
        );
        s.bind(d > 0 ? B.rightEar : B.leftEar, () => {
          const tip: V = [d * 0.189, 0.915 + 0.046 * age, 0.233];
          const root: V = [d * 0.046, 0.758, 0.181];
          const mid: V = [d * 0.088, 0.882, 0.216];
          flute(s, [root, mid, tip], (t) => 0.016 - 0.009 * t, dark, Mat.Fur);
          if (s.detail)
            for (let k = 0; k < 4; k++) {
              const start = lerp(mid, tip, 0.147 + k * 0.196);
              strand(
                s,
                [
                  start,
                  sum(start, [d * 0.023, 0.039, 0.009]),
                  sum(start, [d * 0.044, 0.076 - k * 0.012, 0.019]),
                ],
                0.013,
                main,
              );
            }
          oval(s, tip, [0.026, 0.033, 0.021], accent, Mat.Crystal);
        });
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
    // The mantle and cephalic fins wrap around a pale underside.
    oval(s, [0, 0.437, 0.036], [0.284, 0.118, 0.376], light, Mat.Crystal, main);
    oval(s, [0, 0.491, 0.061], [0.234, 0.095, 0.321], dark, Mat.Paint, main);
    flute(
      s,
      [
        [-0.088, 0.443, 0.393],
        [0, 0.426, 0.412],
        [0.088, 0.443, 0.393],
      ],
      0.008,
      dark,
      Mat.Paint,
    );
    for (const d of sides) {
      eye(s, [d * 0.153, 0.494, 0.341], iris, d, 0.046, 0.947);
      for (let j = 0; j < 3; j++) {
        const a: V = [0.031 * d, 0.567, 0.217 - j * 0.128];
        strand(
          s,
          [a, sum(a, [0.084 * d, -0.001, -0.023]), sum(a, [0.166 * d, -0.039, -0.109])],
          0.016,
          j === 1 ? accent : light,
          [0, 1, 0],
          0.351,
          Mat.Crystal,
        );
      }
      if (s.detail)
        for (let j = 0; j < 4; j++) {
          const a: V = [0.038 * d, 0.321, 0.092 - j * 0.039];
          flute(
            s,
            [a, sum(a, [d * 0.046, -0.002, 0.019]), sum(a, [0.094 * d, 0.014, -0.014])],
            0.007,
            main,
            Mat.Paint,
          );
        }
      flute(
        s,
        [
          [0.129 * d, 0.433, 0.296],
          [0.177 * d, 0.412, 0.431],
          [0.234 * d, 0.417, 0.524],
          [0.253 * d, 0.511, 0.583],
        ],
        (t) => 0.086 * (1 - 0.97 * t),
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
      for (const d of sides)
        strand(
          s,
          [path[2], sum(path[3], [d * 0.079, 0.014, 0]), sum(path[4], [d * 0.112, 0.057, -0.122])],
          0.043,
          light,
          [0, 1, 0],
          0.331,
          Mat.Crystal,
        );
    });
    for (let i = 0; i <= age; i++)
      s.crystal([0, 0.587, 0.146 - 0.138 * i], 0.045, 0.123, accent, Mat.Light, 4);
    accessory(s, acc, p, 0.419, 0.101, 0.224);
  }
}
