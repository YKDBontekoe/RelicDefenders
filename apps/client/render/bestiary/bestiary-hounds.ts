import { plume, setting } from '../core/relief';
import { EnemyId, BossId } from '../../../../packages/content/ids';
import { type Sculpt, type V, T, O, PI, TAU, Mat, sides, sin, cos, abs, lerp, tint } from '../core/sculpt';
import {
  Joint as J,
  black,
  leather,
  bronze,
  gold,
  steel,
  edge,
  iron,
  bone,
  ochre,
  ember,
  fire,
  sweep,
  form,
  fang,
  fieryEye,
  stud,
  belt,
} from './bestiary-sculpt';

export const onFourLegs = (kind: number, boss: number) =>
  kind === EnemyId.SiegeBeast || kind === EnemyId.AshRunner || boss === BossId.QuartzMaw;
type Breed = 'runner' | 'siege' | 'maw';
const frost = 0x5bcde9,
  glow = 0xeb70ff,
  purple = 0x833ab5;
const hide: Record<Breed, number> = { runner: 0x492135, siege: 0x704536, maw: 0x432955 };
export function beastLeg(small: boolean, d: number, hind: boolean) {
  const x = d * (small ? 0.22 : 0.357),
    z = hind ? -0.491 : 0.389;
  const hip: V = [x, 1.016, z],
    knee: V = [x * 1.082, 0.514, z + (hind ? 0.156 : -0.177)],
    ankle: V = [x * 1.181, 0.119, z + (hind ? -0.077 : 0.072)];
  return { hip, knee, ankle };
}
function legs(s: Sculpt, breed: Breed) {
  const small = breed === 'runner',
    stone = breed === 'maw',
    c = hide[breed],
    skin = stone ? Mat.Stone : Mat.Fur;
  for (const [i, d] of sides.entries())
    for (const hind of [false, true]) {
      const { hip, knee, ankle } = beastLeg(small, d, hind);
      const p = lerp(hip, knee, 0.45),
        q = lerp(knee, ankle, 0.5);
      const r = (small ? 0.106 : 0.157) * (hind ? 0.91 : 1);
      const [ax, ay, az] = ankle;
      s.bind((hind ? J.hind : J.leg) + i, () => {
        sweep(
          s,
          [
            [hip[0], 1.266, hip[2] - 0.064, 0.046],
            [...hip, r * 1.47, r * 1.579],
            [...p, r * 1.36, r * 1.381],
            [...knee, r * 0.931],
            [knee[0], 0.436, knee[2], r * 0.627],
          ],
          tint(c, 1.261),
          skin,
          11,
          c,
        );
        if (s.detail)
          for (let k = 0; k < 4; k++) {
            const n = k / 4;
            const a = lerp(hip, knee, n * 0.641);
            sweep(
              s,
              [
                [a[0] + d * r, a[1] + 0.021, a[2], r * 0.531],
                [a[0] + d * r * 1.35, a[1], a[2] - 0.081, r * 0.418],
                [a[0] + d * r * 1.522, a[1] - 0.12, a[2] - 0.218, 0],
              ],
              tint(c, 0.87),
              skin,
              6,
              stone ? purple : tint(c, 1.424),
            );
          }
        if (!hind && breed === 'siege') {
          s.group(T(hip[0] * 1.18, hip[1] + 0.033, hip[2], 0, 0, -0.279 * d), () => {
            form(
              s,
              [
                [-0.072, 0.246, 0.231],
                [-0.039, 0.247, 0.257],
                [0.124, 0.197, 0.235],
                [0.184, 0.114, 0.161],
                [0.206, 0, 0],
              ],
              iron,
              Mat.Metal,
              11,
              steel,
            );
            belt(s, [0, -0.032, 0], 0.252, 0.264, 0.039, bronze, Mat.Brass);
            if (s.detail)
              for (let k = 0; k < 6; k++) {
                const a = (k * TAU) / 6;
                stud(s, [0.244 * sin(a), 0.019, 0.253 * cos(a)], 0.019);
              }
          });
        }
      });
      s.bind((hind ? J.elbow : J.knee) + i, () => {
        sweep(
          s,
          [
            [...knee, r * 0.891],
            [q[0], q[1] + 0.068, q[2] - (hind ? 0.123 : 0.018), r * 1.017],
            [q[0], q[1] - 0.018, q[2] - (hind ? 0.115 : 0.026), r * 0.731],
            [ax, ay + 0.06, az - 0.051, r * 0.753],
            [...ankle, r * 0.842],
          ],
          c,
          skin,
          10,
          tint(c, 0.59),
        );
        if (s.detail) {
          const glowColor = stone ? glow : small ? ember : bronze;
          belt(
            s,
            [q[0], q[1] - 0.018, q[2] - (hind ? 0.115 : 0.026)],
            r * 0.932,
            r * 1.101,
            0.065,
            glowColor,
            small ? Mat.Hot : Mat.Brass,
          );
        }
      });
      s.bind((hind ? J.palm : J.ankle) + i, () => {
        s.oval(
          [ax, ay, az + 0.037],
          [r * 1.073, 0.115, 0.184],
          tint(c, 0.52),
          skin,
          10,
          6,
          true,
          tint(c, 1.115),
        );
        for (let n = -1; n <= 1; n++) {
          const x = ax + r * 0.681 * n,
            z = az + 0.171 - 0.023 * abs(n);
          if (s.detail) s.oval([x, 0.091, z], [r * 0.466, 0.083, 0.101], tint(c, 0.43), skin, 8, 5, true, c);
          fang(
            s,
            [x, 0.098, z + 0.033],
            [x + 0.013 * n, 0.081, z + 0.117],
            [x + 0.024 * n, 0.012, z + 0.171],
            0.041,
            stone ? frost : bone,
            stone ? purple : ochre,
          );
        }
      });
    }
}
function siegeArtillery(s: Sculpt) {
  s.bind(J.chest, () => {
    for (const z of [-0.511, 0.067]) {
      s.group(T(0, 0.969, z, 0, PI / 2), () => {
        s.cylinder(O, 0.483, 0.114, leather, Mat.Cloth, 14, 0.489, true);
        if (s.detail)
          for (const d of sides)
            s.cylinder([0, 0.045 * d, 0], 0.495, 0.021, bronze, Mat.Brass, 14, 0.493, true);
      });
    }
  });
  s.bind(J.orbit, () => {
    s.box([0, 1.382, -0.186], [0.947, 0.176, 0.781], leather, Mat.Wood, 0.047);
    for (const d of sides) {
      s.group(T(d * 0.254, 1.473, -0.471, 0, 1.09), () => {
        s.lathe(
          O,
          [
            [-0.174, 0.132],
            [-0.098, 0.213],
            [0.053, 0.223],
            [0.539, 0.158],
            [0.686, 0.163],
            [0.767, 0.194],
            [0.843, 0.195],
          ],
          iron,
          Mat.Metal,
          14,
          true,
          true,
          steel,
        );
        s.cylinder([0, 0.851, 0], 0.146, 0.017, black, Mat.Paint, 12);
        s.cylinder([0, 0.862, 0], 0.084, 0.014, ember, Mat.Hot, 11);
        s.cylinder([0, 0.873, 0], 0.044, 0.009, fire, Mat.Light, 9);
        if (s.detail) {
          for (const [y, r] of [
            [-0.037, 0.234],
            [0.216, 0.223],
            [0.625, 0.182],
            [0.786, 0.212],
          ]) {
            s.cylinder([0, y, 0], r, 0.059, bronze, Mat.Brass, 14, r, true);
            for (let j = 0; j < 7; j++) {
              const a = (j * TAU) / 7;
              stud(s, [r * sin(a), y, r * cos(a)], 0.018, gold);
            }
          }
          s.hoop([0, 0.822, 0], 0.195, 0.017, bronze, Mat.Brass, 12, 4);
        }
      });
      s.group(T(d * 0.493, 1.381, -0.243, 0, 0, (-d * PI) / 2), () => {
        s.cylinder(O, 0.22, 0.21, iron, Mat.Metal, 12, 0.184, true);
        s.cylinder([0, 0.125, 0], 0.162, 0.045, bronze, Mat.Brass, 12);
        if (s.detail) {
          s.cylinder([0, 0.151, 0], 0.106, 0.037, steel, Mat.Metal, 8);
          for (let i = 0; i < 8; i++)
            s.group(T(0, 0, 0, (i * PI) / 4), () =>
              s.box([0, 0.123, 0.179], [0.042, 0.039, 0.079], bronze, Mat.Brass),
            );
        }
      });
    }
  });
}
function body(s: Sculpt, breed: Breed) {
  const c = hide[breed],
    small = breed === 'runner',
    rock = breed === 'maw',
    k = small ? 0.662 : 1;
  s.bind(J.chest, () => {
    sweep(
      s,
      [
        [0, 0.991, -0.898, 0.072, 0.089],
        [0, 0.983, -0.673, k * 0.318, 0.322],
        [0, 1.012, -0.447, k * 0.431, 0.364],
        [0, 1.018, -0.179, k * 0.39, 0.329],
        [0, 0.992, 0.123, k * 0.437, 0.411],
        [0, 1.062, 0.389, k * 0.52, 0.488],
        [0, 1.127, 0.613, k * 0.43, 0.388],
        [0, 1.135, 0.866, k * 0.222, 0.245],
      ],
      tint(c, 0.679),
      rock ? Mat.Stone : Mat.Fur,
      14,
      tint(c, 1.311),
      [0, 1, 0],
    );
    if (rock) {
      const n = s.detail ? 15 : 8;
      for (let j = 0; j < n; j++) {
        const a = (j * TAU) / n;
        const r = 0.391 + 0.043 * sin(j * 3);
        s.group(T(r * sin(a), 1.287, 0.55 * cos(a) - 0.07, a, 0.507 + 0.221 * sin(j * 3)), () => {
          const h = 0.68 + 0.219 * cos(j * 4);
          s.crystal([0, h * 0.296, 0], 0.138, h, j % 3 ? purple : frost, Mat.Crystal);
          if (s.detail) {
            s.crystal([0.127, 0.041, 0.09], 0.077, 0.541, glow, Mat.Crystal, 5);
            s.crystal([-0.121, 0.078, 0.131], 0.052, 0.356, steel, Mat.Metal, 5);
          }
        });
      }
      s.crystal([0, 1.563, -0.036], 0.211, 1.192, glow, Mat.Crystal);
    }
    if (small) {
      for (let j = 0; j < (s.detail ? 12 : 5); j++) {
        const t = j / (s.detail ? 12 : 5),
          x = 0.048 * cos(j * 2.7),
          z = 0.539 - 0.993 * t,
          y = 1.461 - 0.173 * t;
        sweep(
          s,
          [
            [x, y - 0.171, z, 0.137],
            [x * 0.5, y, z - 0.063, 0.119],
            [x * 0.5 - 0.026, y + 0.149, z - 0.121, 0.058],
            [x * 1.437, y + 0.267 - 0.142 * t + 0.047 * sin(j * 3), z - 0.332, 0],
          ],
          ember,
          Mat.Fire,
          7,
          fire,
        );
      }
      for (const d of sides)
        for (let j = 0; j < (s.detail ? 5 : 2); j++) {
          const x = 0.282 - 0.019 * j,
            y = 1.163 + 0.043 * sin(j * 3),
            z = 0.272 - j * 0.148;
          sweep(
            s,
            [
              [d * x, y, z, 0.077],
              [d * (x + 0.054), y + 0.061, z - 0.037, 0.057],
              [d * (x + 0.063), y + 0.073, z - 0.211, 0],
            ],
            0xa42226,
            Mat.Skin,
            7,
            ember,
          );
        }
    }
  });
  if (breed === 'siege') siegeArtillery(s);
  s.bind(J.tail, () => {
    if (small) {
      sweep(
        s,
        [
          [0, 1.006, -0.658, 0.124],
          [0.07, 0.846, -1.167, 0.137],
          [0.196, 1.091, -1.414, 0.153],
          [0.189, 1.416, -1.591, 0.186],
          [0.193, 1.54, -1.816, 0.066],
          [0.215, 1.816, -1.846, 0],
        ],
        0x481d2e,
        Mat.Fur,
        12,
        ember,
      );
      for (const d of sides)
        sweep(
          s,
          [
            [0.184, 1.313, -1.548, 0.14],
            [0.189 + d * 0.075, 1.509, -1.757, 0.107],
            [0.187 + d * 0.127, 1.739, -1.838, 0.059],
            [0.131 + d * 0.089, 1.922, -2.015, 0],
          ],
          ember,
          Mat.Fire,
          8,
          fire,
        );
    } else if (rock) {
      sweep(
        s,
        [
          [0, 1.026, -0.713, 0.241],
          [0.078, 0.878, -1.092, 0.195],
          [0.419, 0.709, -1.411, 0.149],
          [0.736, 0.867, -1.273, 0.126],
          [0.82, 1.114, -1.112, 0.061],
        ],
        c,
        Mat.Stone,
        11,
        purple,
      );
      s.crystal([0.831, 1.223, -1.101], 0.217, 0.678, frost, Mat.Crystal);
    } else {
      sweep(
        s,
        [
          [0, 1.08, -0.667, 0.093],
          [0.022, 0.952, -1.043, 0.061],
          [0.022, 0.612, -1.216, 0.049],
          [0.153, 0.392, -1.062, 0.024],
        ],
        c,
        Mat.Fur,
        9,
        leather,
      );
      sweep(
        s,
        [
          [0.092, 0.471, -1.107, 0.046],
          [0.164, 0.387, -1.062, 0.088],
          [0.223, 0.342, -0.914, 0],
        ],
        black,
        Mat.Fur,
        8,
        c,
      );
    }
  });
}
function facets(s: Sculpt) {
  // A quartz plate grows along the brow and splits into stepped facets at
  // the snout. Leave a channel between the crystal seams and all six eyes.
  for (const d of sides) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5,
        y = 1.126 + 0.09 * t;
      plume(
        s,
        [d * (0.153 + 0.021 * t), y, 1.309],
        [d * (0.199 + 0.157 * t), y + 0.041, 1.304 - 0.109 * t],
        [d * (0.359 + 0.134 * t), y + 0.032, 1.195 - 0.332 * t],
        0.061,
        [d * 0.359, 0.623, 1],
        hide.maw,
        i % 2 ? purple : 0x9d6ccd,
        Mat.Scale,
      );
    }
    for (let j = 0; j < 4; j++) {
      const k = j / 3;
      plume(
        s,
        [d * 0.298, 1.203 - 0.099 * k, 1.004],
        [d * 0.448, 1.238 - 0.106 * k, 0.872],
        [d * (0.597 + 0.036 * k), 1.144 - 0.216 * k, 0.602],
        0.083,
        [d, 0, 0.56],
        hide.maw,
        j === 2 ? frost : purple,
        Mat.Scale,
      );
    }
    sweep(
      s,
      [
        [d * 0.051, 1.256, 1.331, 0.008],
        [d * 0.088, 1.283, 1.322, 0.019],
        [d * 0.131, 1.305, 1.281, 0.007],
      ],
      black,
      Mat.Stone,
      8,
      purple,
    );
    for (let j = 0; j < 3; j++)
      s.group(T(d * (0.047 + 0.033 * j), 1.331 + 0.055 * j, 1.243 - 0.064 * j, 0, 0.49, -d * 0.67), () =>
        s.crystal([0, 0.056, 0], 0.043, 0.197, j === 0 ? glow : purple, Mat.Crystal, 5),
      );
  }
}

function maw(s: Sculpt) {
  s.bind(J.head, () => {
    sweep(
      s,
      [
        [0, 1.178, 0.522, 0.29, 0.315],
        [0, 1.235, 0.76, 0.477, 0.373],
        [0, 1.224, 1.05, 0.447, 0.287],
        [0, 1.189, 1.27, 0.334, 0.169],
        [0, 1.168, 1.378, 0.169, 0.086],
        [0, 1.165, 1.398, 0],
      ],
      hide.maw,
      Mat.Stone,
      12,
      0x765390,
      [0, 1, 0],
    );
    if (s.detail) facets(s);
    for (const d of sides) {
      for (const i of [0, 1, 2]) {
        const p: V = [d * (0.235 + 0.069 * i), 1.354 - 0.031 * i, 1.257 - 0.069 * i];
        fieryEye(s, p, 0.057 - i * 0.004, 0.029, d, glow, 0.326, 0.473, 0x9457a2);
        s.group(
          T(d * (0.284 + 0.049 * i), 1.429 - 0.095 * i, 0.89, 0.349 * d, -0.673, -d * (0.513 + 0.356 * i)),
          () => s.crystal([0, 0.129, 0], 0.088, 0.632 - 0.041 * i, i === 0 ? glow : frost, Mat.Crystal),
        );
      }
      sweep(
        s,
        [
          [d * 0.14, 1.377, 1.269, 0.014],
          [d * 0.231, 1.427, 1.154, 0.061],
          [d * 0.386, 1.413, 0.947, 0.093],
          [d * 0.55, 1.496, 0.68, 0],
        ],
        0x392745,
        Mat.Stone,
        8,
        purple,
      );
      for (let j = 0; j < 6; j++) {
        const a = (1.487 * j) / 6;
        const x = d * 0.41 * sin(a + 0.089),
          z = 0.913 + 0.433 * cos(a + 0.089);
        fang(
          s,
          [x, 1.106, z],
          [x * 0.981, 0.988, z + 0.019],
          [x * 0.898, 0.909 - 0.063 * cos(j * 3), z - 0.036],
          0.046,
          j % 2 ? edge : bone,
          0x965695,
        );
      }
    }
    s.oval([0, 0.998, 0.938], [0.357, 0.193, 0.265], black, Mat.Paint, 11, 7);
    s.oval([0, 0.993, 1.182], [0.126, 0.122, 0.098], glow, Mat.Light, 10, 6);
    s.crystal([0, 1.441, 1.228], 0.087, 0.39, purple, Mat.Crystal);
  });
  s.bind(J.jaw, () => {
    sweep(
      s,
      [
        [0, 1.063, 0.754, 0.311, 0.174],
        [0, 0.918, 0.94, 0.363, 0.159],
        [0, 0.825, 1.189, 0.346, 0.134],
        [0, 0.839, 1.354, 0.192, 0.086],
        [0, 0.891, 1.398, 0],
      ],
      0x271e43,
      Mat.Stone,
      11,
      0x90699c,
      [0, 1, 0],
    );
    for (const d of sides)
      for (let i = 0; i < 5; i++) {
        const a = 0.219 + i * 0.291,
          x = d * 0.347 * sin(a),
          z = 0.884 + 0.436 * cos(a);
        fang(
          s,
          [x, 0.874, z],
          [x * 0.972, 0.929, z + 0.041],
          [x * 0.966, 1.09 - 0.106 * cos(i * 2), z - 0.012],
          0.046,
          edge,
          purple,
        );
      }
  });
}
function ruff(s: Sculpt, small: boolean, m: number, c: number) {
  const tips = small ? 0xdf4a31 : 0xb97846;
  for (const d of sides) {
    for (let j = 0; j < 6; j++) {
      const t = j / 5;
      const y = 1.226 - 0.187 * t;
      plume(
        s,
        [d * m * (0.197 + 0.058 * t), y, 1.129 - 0.085 * t],
        [d * m * (0.357 + 0.028 * t), y + 0.013, 1.08 - 0.148 * t],
        [d * m * (0.489 + 0.028 * sin(j * 4)), y + 0.048 - 0.182 * t, 0.889 - 0.25 * t],
        0.06,
        [d * 0.717, 0.187, 0.931],
        tint(c, 1.093),
        j % 3 === 0 ? tips : tint(c, 1.753),
        Mat.Fur,
      );
    }
    for (let j = 0; j < 4; j++) {
      const y = 1.265 + 0.057 * j;
      const x = 0.095 + 0.051 * j;
      plume(
        s,
        [d * m * x, y, 1.196 - 0.081 * j],
        [d * m * (x + 0.061), y + 0.088, 1.122 - 0.06 * j],
        [d * m * (x + 0.016), y + 0.171, 0.961 - 0.1 * j],
        0.042,
        [d * 0.467, 0.529, 1],
        c,
        tips,
        Mat.Fur,
      );
    }
    // Muzzle pads define the corners of the mouth below the nose.
    s.oval(
      [d * 0.081 * m, 1.087, 1.283],
      [0.116 * m, 0.083, 0.119],
      tint(c, 0.741),
      Mat.Fur,
      10,
      6,
      true,
      tint(c, 1.784),
    );
    for (let j = 0; j < 3; j++) {
      const x = d * (0.107 + 0.034 * j) * m;
      s.oval([x, 1.087 + 0.011 * cos(j * 3), 1.395 - 0.021 * j], [0.011, 0.008, 0.01], black, Mat.Fur, 5, 3);
    }
  }
  if (!small) setting(s, [0, 1.491, 0.993], 0.066, bronze, fire, 4);
}

function muzzle(s: Sculpt, small: boolean) {
  const c = small ? hide.runner : hide.siege;
  const m = small ? 0.694 : 1;
  s.bind(J.head, () => {
    sweep(
      s,
      [
        [0, 1.125, 0.511, m * 0.264, 0.208],
        [0, 1.232, 0.721, m * 0.418, 0.367],
        [0, 1.223, 0.893, m * 0.403, 0.319],
        [0, 1.146, 1.078, m * 0.283, 0.243],
        [0, 1.109, 1.189, m * 0.233, 0.186],
        [0, 1.136, 1.351, m * 0.178, 0.127],
        [0, 1.166, 1.367, 0, 0],
      ],
      c,
      Mat.Fur,
      14,
      tint(c, 1.34),
      [0, 1, 0],
    );
    cheeks(s, small, m, c);
    if (!small) {
      sweep(
        s,
        [
          [0, 1.251, 1.167, 0.103],
          [0, 1.384, 1.211, 0.092],
          [0, 1.53, 1.293, 0.043],
          [0, 1.602, 1.46, 0],
        ],
        ochre,
        Mat.Stone,
        9,
        bone,
      );
      form(
        s,
        [
          [1.27, 0.346, 0.281, 0, 0.761],
          [1.389, 0.41, 0.327, 0, 0.73],
          [1.503, 0.274, 0.273, 0, 0.721],
          [1.574, 0.086, 0.084, 0, 0.701],
        ],
        iron,
        Mat.Metal,
        12,
        steel,
      );
      belt(s, [0, 1.383, 0.734], 0.412, 0.328, 0.04, bronze, Mat.Brass);
    }
    if (s.detail) ruff(s, small, m, c);
    const n = small ? 0.119 : 0.163;
    s.oval([0, 1.159, 1.367], [n, 0.089, 0.092], black, Mat.Skin, 11, 7, true, 0x4c3434);
    for (const d of sides)
      s.oval([d * n * 0.561, 1.168, 1.432], [0.032, 0.024, 0.021], black, Mat.Paint, 7, 5);
    s.oval([0, 0.981, 1.064], [0.193 * m, 0.101, 0.261], black, Mat.Paint, 9, 6);
  });
  s.bind(J.jaw, () => {
    sweep(
      s,
      [
        [0, 1.028, 0.831, 0.204 * m, 0.081],
        [0, 0.923, 1.014, 0.221 * m, 0.107],
        [0, 0.909, 1.221, 0.177 * m, 0.07],
        [0, 0.957, 1.319, 0],
      ],
      tint(c, 0.663),
      Mat.Fur,
      10,
      c,
      [0, 1, 0],
    );
    if (s.detail)
      for (const d of sides)
        for (let i = 0; i < 4; i++) {
          const z = 1.238 - 0.059 * i;
          s.rod(
            [d * m * 0.131, 0.937, z],
            [d * m * 0.126, 0.997, z - 0.027],
            0.014,
            bone,
            Mat.Stone,
            0.001,
            5,
          );
        }
  });
}
export function hound(s: Sculpt, breed: Breed) {
  legs(s, breed);
  body(s, breed);
  if (breed === 'maw') maw(s);
  else muzzle(s, breed === 'runner');
}

function cheeks(s: Sculpt, small: boolean, m: number, c: number) {
  for (const d of sides) {
    fieryEye(s, [d * m * 0.239, 1.293, 1.103], m * 0.089, 0.036, d, small ? ember : fire, 0.298, 0.524, c);
    sweep(
      s,
      [
        [d * m * 0.061, 1.317, 1.181, 0.021],
        [d * m * 0.217, 1.361, 1.103, 0.061],
        [d * m * 0.319, 1.406, 0.994, 0.069],
        [d * m * 0.404, 1.485, 0.788, 0],
      ],
      tint(c, 0.62),
      Mat.Fur,
      8,
      tint(c, 1.279),
    );
    if (s.detail) {
      for (let j = 0; j < 5; j++) {
        const x = m * (0.269 + 0.026 * sin(j * 3)),
          y = 1.337 - 0.081 * j;
        sweep(
          s,
          [
            [d * x, y, 0.917, 0.091],
            [d * (x + m * 0.143), y + 0.021, 0.802, 0.089],
            [d * (x + m * 0.219), y - 0.037, 0.661, 0.068],
            [d * (x + m * 0.247), y - 0.137, 0.468, 0],
          ],
          tint(c, 0.65),
          Mat.Fur,
          7,
          small ? 0xcf402b : 0xa3613b,
        );
      }
    }
    if (small) {
      sweep(
        s,
        [
          [d * 0.143, 1.37, 0.759, 0.093, 0.078],
          [d * 0.199, 1.503, 0.736, 0.117, 0.081],
          [d * 0.285, 1.641, 0.658, 0.083, 0.056],
          [d * 0.311, 1.868, 0.583, 0],
        ],
        c,
        Mat.Fur,
        9,
        0x2a1325,
      );
      sweep(
        s,
        [
          [d * 0.169, 1.432, 0.828, 0.061, 0.041],
          [d * 0.232, 1.543, 0.793, 0.048, 0.033],
          [d * 0.307, 1.751, 0.66, 0],
        ],
        0xa52929,
        Mat.Skin,
        7,
        ember,
      );
    } else {
      sweep(
        s,
        [
          [d * 0.298, 1.34, 0.619, 0.099],
          [d * 0.448, 1.444, 0.519, 0.092],
          [d * 0.529, 1.561, 0.452, 0],
        ],
        c,
        Mat.Fur,
        9,
        tint(c, 1.468),
      );
      sweep(
        s,
        [
          [d * 0.178, 1.025, 1.071, 0.11],
          [d * 0.321, 1.071, 1.254, 0.099],
          [d * 0.472, 1.143, 1.308, 0.086],
          [d * 0.53, 1.284, 1.283, 0.061],
          [d * 0.478, 1.442, 1.177, 0],
        ],
        0x895639,
        Mat.Stone,
        11,
        bone,
      );
      if (s.detail)
        s.rod([d * 0.289, 1.063, 1.2], [d * 0.347, 1.081, 1.251], 0.114, bronze, Mat.Brass, 0.111, 10, true);
    }
    fang(
      s,
      [d * m * 0.151, 1.038, 1.267],
      [d * m * 0.174, 0.966, 1.278],
      [d * m * 0.173, 0.912, 1.246],
      0.037,
      bone,
      ochre,
    );
  }
}
