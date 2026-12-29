import { plume, setting } from '../core/relief';
import { type Sculpt, type V, T, O, PI, TAU, Mat, sides, sin, cos, abs, tint, lerp } from '../core/sculpt';
import {
  Joint as J,
  black,
  bronze,
  bone,
  gold,
  steel,
  edge,
  iron,
  ember,
  fire,
  sweep,
  form,
  fang,
  fieryEye,
  stud,
  belt,
} from './bestiary-sculpt';
import { limb } from './bestiary-raiders';
import { cog } from '../actors/weapons';
const blue = 0x5ef2f2,
  stone = 0x494060,
  basalt = 0x362638;
/** Broken stone facets over a living core. Each band has a different shear
 * and cleavage angle so ledges catch highlights independently. */
function rock(s: Sculpt, p: V, r: V, c: number, seed: number) {
  s.group(T(...p, seed * 0.243, 0.113 * sin(seed * 3.13), 0.139 * cos(seed * 8.46), ...r), () => {
    const n = s.detail ? 9 : 5;
    const rings = [
      [-1, 0.414],
      [-0.726, 0.897],
      [0.447, 1],
      [0.887, 0.673],
      [1, 0.176],
    ];
    s.loft(
      rings.map(([y, w], j) =>
        Array.from({ length: n }, (_, i): V => {
          const angle = (i * TAU) / n + 0.102 * sin(seed + j);
          const width = w * (1 + 0.188 * sin(i * 8.873 + seed + 0.412 * j));
          return [width * sin(angle), y + 0.147 * sin(angle * 4 + seed) * w, width * cos(angle)];
        }),
      ),
      tint(c, 0.576),
      Mat.Stone,
      false,
      true,
      tint(c, 1.42),
    );
  });
}
function stoneFeet(s: Sculpt, lava: boolean, mill = false) {
  const shell = mill ? iron : lava ? basalt : stone;
  for (const [i, d] of sides.entries()) {
    const { hip, knee, ankle } = limb(1, d);
    s.bind(J.leg + i, () => {
      sweep(
        s,
        [
          [...hip, 0.147],
          [...lerp(hip, knee, 0.47), 0.154],
          [...knee, 0.111],
        ],
        shell,
        mill ? Mat.Metal : Mat.Stone,
        9,
        shell,
      );
      rock(s, lerp(hip, knee, 0.428), [0.158, 0.187, 0.178], shell, i + 1);
    });
    s.bind(J.knee + i, () => {
      s.oval(
        knee,
        [0.111, 0.131, 0.157],
        mill ? steel : lava ? ember : blue,
        mill ? Mat.Metal : Mat.Light,
        8,
        5,
      );
      rock(s, lerp(knee, ankle, 0.496), [0.167, 0.188, 0.181], shell, i + 2.831);
      if (lava || mill) belt(s, lerp(knee, ankle, 0.476), 0.191, 0.191, 0.064, bronze, Mat.Brass);
    });
    s.bind(J.ankle + i, () => {
      const [x, , z] = ankle;
      form(
        s,
        [
          [0.008, 0.167, 0.218, x, z + 0.061],
          [0.046, 0.183, 0.251, x, z + 0.071],
          [0.137, 0.171, 0.22, x, z + 0.037],
          [0.19, 0.125, 0.139, x, z - 0.013],
          [0.201, 0, 0, x, z],
        ],
        tint(shell, 0.51),
        mill ? Mat.Metal : Mat.Stone,
        10,
        tint(shell, 1.353),
      );
      if (s.detail)
        for (let k = -1; k <= 1; k++) {
          const n: V = [x + 0.091 * k, 0.097, z + 0.227 - 0.029 * abs(k)];
          rock(s, n, [0.066, 0.077, 0.092], shell, i * 3 + k);
          if (!mill)
            s.rod(
              [n[0], 0.089, n[2] + 0.086],
              [n[0], 0.136, n[2] + 0.063],
              0.012,
              lava ? ember : blue,
              Mat.Light,
              0.008,
              4,
            );
        }
    });
  }
}
function fracture(s: Sculpt, d: number, lava: boolean) {
  const edgeColor = lava ? bronze : edge,
    surface = lava ? basalt : stone;
  const core = lava ? fire : blue;
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const x = d * (0.362 + 0.258 * t);
    const y = 1.392 + 0.067 * sin(PI * t);
    plume(
      s,
      [x, y, 0.153],
      [x + d * 0.109, y - 0.032, 0.323],
      [x + d * 0.182, 1.229 - 0.048 * t, 0.176],
      0.081,
      [d * 0.242, 0.267, 1],
      surface,
      i % 2 ? edgeColor : tint(surface, 1.48),
      Mat.Stone,
    );
    const angle = (i - 2) * 0.49;
    const v = d * sin(angle),
      z = cos(angle);
    const px = 0.697 * d;
    sweep(
      s,
      [
        [px + 0.199 * v, 0.721, 0.229 + 0.246 * z, 0.016],
        [px + 0.239 * v, 0.767, 0.229 + 0.264 * z, 0.011],
        [px + 0.24 * v + 0.024, 0.811, 0.221 + 0.265 * z, 0.014],
        [px + 0.192 * v, 0.88, 0.221 + 0.23 * z, 0],
      ],
      tint(core, 0.61),
      Mat.Light,
      5,
      core,
    );
  }
  setting(s, [d * 0.681, 0.799, 0.481], 0.078, edgeColor, core, 5);
}

export function colossus(s: Sculpt, lava: boolean) {
  const c = lava ? basalt : stone,
    glow = lava ? ember : blue;
  stoneFeet(s, lava);
  s.bind(J.chest, () => {
    form(
      s,
      [
        [0.656, 0.166, 0.152],
        [0.841, 0.253, 0.189],
        [1.042, 0.212, 0.193],
        [1.296, 0.417, 0.212],
        [1.459, 0.296, 0.189],
      ],
      tint(glow, 0.577),
      Mat.Hot,
      11,
      glow,
    );
    for (const d of sides) {
      rock(s, [d * 0.141, 0.739, -0.035], [0.191, 0.16, 0.217], c, 2 + d);
      rock(s, [d * 0.266, 1.246, 0.017], [0.237, 0.219, 0.268], c, 5.438 + d);
      const count = s.detail ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const t = i / count;
        rock(
          s,
          [d * (0.162 + 0.069 * t), 0.83 + 0.341 * t, 0.086],
          [0.147, 0.17 / count + 0.012, 0.154],
          c,
          7 + d + i,
        );
      }
      sweep(
        s,
        [
          [d * 0.047, 1.236, 0.258, 0.019],
          [d * 0.219, 1.324, 0.247, 0.014],
          [d * 0.243, 1.283, 0.304, 0.013],
          [d * 0.39, 1.389, 0.217, 0],
        ],
        glow,
        Mat.Light,
        5,
        glow,
      );
      if (lava)
        s.group(T(0.308 * d, 1.397, -0.146, 0, -0.139, -0.381 * d), () => {
          s.lathe(
            O,
            [
              [-0.093, 0.138],
              [0.046, 0.197],
              [0.269, 0.127],
              [0.412, 0.153],
            ],
            iron,
            Mat.Metal,
            12,
            true,
            true,
            steel,
          );
          for (const y of [0.054, 0.327, 0.402])
            s.cylinder([0, y, 0], y === 0.054 ? 0.212 : 0.163, 0.049, bronze, Mat.Brass, 12);
          if (s.detail)
            for (let i = 0; i < 8; i++) {
              const a = (i * TAU) / 8;
              stud(s, [0.156 * sin(a), 0.391, 0.158 * cos(a)], 0.019, gold);
              sweep(
                s,
                [
                  [0.09 * sin(a), 0.412, 0.117 * cos(a), 0.066],
                  [0.102 * sin(a), 0.49, 0.088 * cos(a), 0.046],
                  [0.129 * sin(a), 0.633 + 0.072 * cos(i * 2), -0.134, 0],
                ],
                ember,
                Mat.Fire,
                7,
                fire,
              );
            }
        });
    }
    s.group(T(0, 1.117, 0.215, 0, PI / 2), () => {
      s.oval(O, [0.222, 0.181, 0.223], glow, lava ? Mat.Hot : Mat.Crystal, 12, 8);
      s.hoop([0, 0.076, 0], 0.223, 0.041, lava ? bronze : steel, Mat.Metal, 14, 5);
      if (s.detail) s.hoop([0, 0.111, 0], 0.198, 0.011, glow, Mat.Light, 14, 4);
    });
  });
  s.bind(J.guard, () => {
    if (lava)
      for (let k = -3; k <= 3; k++) {
        const x = 0.053 * k,
          h = 0.197 - 0.012 * k * k;
        sweep(
          s,
          [
            [x, 1.117 - h, 0.322, 0.016],
            [x, 1.117, 0.421 - 0.011 * k * k, 0.028],
            [x, 1.117 + h, 0.322, 0.016],
          ],
          iron,
          Mat.Metal,
          6,
          steel,
        );
      }
    else s.crystal([0, 1.117, 0.38], 0.115, 0.389, 0x71aff8, Mat.Crystal);
  });
  stoneLimbs(s, lava, c, glow);
}
function millLens(s: Sculpt) {
  s.group(T(0, 1.559, 0.331, 0, PI / 2), () => {
    s.cylinder(O, 0.133, 0.114, bronze, Mat.Brass, 12, 0.157);
    s.hoop([0, 0.069, 0], 0.111, 0.024, iron, Mat.Metal, 12, 5);
    const lens = () => {
      s.oval([0, 0.085, 0], [0.098, 0.041, 0.096], ember, Mat.Crystal, 12, 7, true, fire);
      s.oval([0, 0.131, 0], [0.029, 0.012, 0.071], black, Mat.Cornea, 7, 4);
      if (s.detail) s.oval([-0.029, 0.132, -0.032], [0.012, 0.008, 0.012], bone, Mat.Light, 6, 4);
    };
    if (s.detail) {
      // A pair of bronze shutters behind the glass closes over the pilot light.
      for (const d of sides)
        s.patch(
          12,
          2,
          (u, v) => {
            const a = PI * u;
            return [0.103 * cos(a), 0.065 + 0.006 * sin(a) * sin(v * PI), d * 0.103 * sin(a) * v];
          },
          (_u, v) => (v ? steel : black),
          Mat.Metal,
        );
      s.bind(J.gaze, lens);
    } else lens();
  });
}

export function millEngine(s: Sculpt) {
  stoneFeet(s, false, true);
  s.bind(J.chest, () => {
    form(
      s,
      [
        [0.582, 0.149, 0.143],
        [0.72, 0.318, 0.227],
        [0.818, 0.383, 0.333],
        [1.156, 0.454, 0.373],
        [1.341, 0.372, 0.313],
        [1.394, 0.221, 0.208],
      ],
      0x7d4228,
      Mat.Brass,
      16,
      bronze,
    );
    for (const [y, r] of [
      [0.713, 0.341],
      [0.817, 0.391],
      [1.177, 0.456],
      [1.308, 0.415],
    ])
      belt(s, [0, y, 0], r, r * 0.881, 0.064, iron, Mat.Metal);
    for (const d of sides) {
      s.cylinder([d * 0.391, 1.187, -0.061], 0.127, 0.661, 0x35b9bb, Mat.Crystal, 10, 0.126, true);
      for (const y of [0.896, 1.471]) belt(s, [d * 0.391, y, -0.061], 0.147, 0.154, 0.069, bronze, Mat.Brass);
      if (s.detail)
        for (let j = 0; j < 3; j++) {
          const x = d * (0.229 + j * 0.045),
            h = 1.071 - 0.049 * j;
          sweep(
            s,
            [
              [x, 0.823, 0.21, 0.019],
              [x, h, 0.314, 0.021],
              [d * 0.397, h + 0.082, 0.203, 0.022],
              [d * 0.471, 1.264, 0.082, 0.022],
            ],
            iron,
            Mat.Metal,
            8,
            steel,
          );
        }
    }
  });
  s.bind(J.head, () => {
    form(
      s,
      [
        [1.32, 0.148, 0.11, 0, 0.048],
        [1.423, 0.185, 0.17, 0, 0.111],
        [1.563, 0.246, 0.21, 0, 0.11],
        [1.688, 0.222, 0.196, 0, 0.092],
        [1.746, 0.164, 0.125, 0, 0.046],
        [1.789, 0.058, 0.052, 0, 0.029],
        [1.793, 0, 0],
      ],
      iron,
      Mat.Metal,
      14,
      steel,
    );
    if (s.detail) {
      for (let j = 0; j < 12; j++) {
        const a = (j * TAU) / 12;
        stud(s, [0.132 * sin(a), 1.559 + 0.132 * cos(a), 0.398], 0.014, gold);
      }
      for (const d of sides) {
        sweep(
          s,
          [
            [d * 0.021, 1.693, 0.298, 0.022],
            [d * 0.113, 1.693, 0.294, 0.039],
            [d * 0.226, 1.641, 0.212, 0.029],
            [d * 0.238, 1.553, 0.077, 0.011],
          ],
          steel,
          Mat.Metal,
          9,
          gold,
        );
      }
      s.hoop([0, 1.741, 0.046], 0.149, 0.017, bronze, Mat.Brass, 16, 5);
    }
    belt(s, [0, 1.639, 0.102], 0.244, 0.228, 0.076, bronze, Mat.Brass);
    millLens(s);
    for (const d of sides) {
      sweep(
        s,
        [
          [d * 0.111, 1.438, 0.214, 0.042],
          [d * 0.17, 1.419, 0.274, 0.032],
          [d * 0.237, 1.511, 0.279, 0.026],
          [d * 0.236, 1.594, 0.236, 0.024],
        ],
        steel,
        Mat.Metal,
        8,
        bronze,
      );
      s.group(T(d * 0.219, 1.578, 0.066, 0, 0, (-d * PI) / 2), () => cog(s, O, 0.109, bronze, 7, 0.044));
    }
  });
}

function stoneLimbs(s: Sculpt, lava: boolean, c: number, glow: number) {
  for (const [i, d] of sides.entries()) {
    s.bind(J.arm + i, () => {
      if (s.detail) fracture(s, d, lava);
      rock(s, [d * 0.538, 1.349, 0.019], [0.268, 0.213, 0.269], c, 7.23 + d);
      rock(s, [d * 0.617, 1.083, 0.022], [0.178, 0.172, 0.177], c, 7.71 + d);
      s.oval([d * 0.596, 1.189, 0.042], [0.132, 0.119, 0.182], glow, Mat.Light, 8, 5);
      s.oval([d * 0.651, 0.954, 0.133], [0.116, 0.152, 0.147], glow, Mat.Light, 8, 5);
      rock(s, [d * 0.698, 0.789, 0.227], [0.267, 0.22, 0.249], c, 9.12 + d);
      rock(s, [d * 0.693, 0.594, 0.302], [0.221, 0.184, 0.198], c, 9.33 + d);
      if (s.detail)
        for (let j = 0; j < 4; j++) {
          const x = d * (0.548 + j * 0.097);
          rock(s, [x, 0.579, 0.45 + 0.042 * sin(j)], [0.073, 0.126, 0.112], tint(c, 1.228), 12 + d * j);
          fang(s, [x, 0.569, 0.508], [x, 0.476, 0.569], [x, 0.384, 0.528], 0.047, lava ? bronze : edge, c);
        }
      for (let j = 0; j < 3; j++) {
        const x = d * (0.452 + j * 0.126);
        if (!lava)
          s.group(T(x, 1.548, 0.026, 0, -0.168, -d * (0.221 + 0.391 * j)), () =>
            s.crystal(O, 0.113, 0.532 - 0.066 * j, glow, Mat.Crystal),
          );
        else
          fang(
            s,
            [x, 1.41, 0.016],
            [x + d * 0.095, 1.481, 0.071],
            [x + d * 0.249, 1.611 + 0.037 * j, 0.086],
            0.103,
            iron,
            c,
          );
      }
      if (lava)
        for (const y of [0.712, 0.893])
          belt(s, [d * 0.699, y, 0.21], 0.298, 0.287, 0.067, bronze, Mat.Brass, d * 0.084);
    });
  }
  s.bind(J.head, () => {
    rock(s, [0, 1.527, 0.119], [0.199, 0.204, 0.174], c, 9);
    rock(s, [0, 1.426, 0.251], [0.149, 0.093, 0.092], c, 4);
    for (const d of sides) {
      if (s.detail)
        for (let j = 0; j < 3; j++) {
          const x = d * (0.062 + 0.044 * j);
          plume(
            s,
            [x, 1.551, 0.269 - 0.022 * j],
            [x, 1.463, 0.36 - 0.041 * j],
            [x * 0.72, 1.381 + 0.026 * j, 0.3 - 0.031 * j],
            0.047,
            [d * 0.383, 0, 1],
            tint(c, 1.531),
            lava ? bronze : steel,
            Mat.Stone,
          );
        }
      fieryEye(s, [d * 0.072, 1.581, 0.294], 0.066, 0.021, d, glow, 0.232, 0.264);
      sweep(
        s,
        [
          [0, 1.619, 0.328, 0.017],
          [d * 0.107, 1.658, 0.277, 0.047],
          [d * 0.209, 1.686, 0.174, 0.059],
          [d * 0.264, 1.734, 0.041, 0],
        ],
        tint(c, 1.46),
        Mat.Stone,
        7,
        c,
      );
      fang(
        s,
        [d * 0.146, 1.628, 0.063],
        [d * 0.283, 1.744, 0.019],
        [d * 0.212, 1.967, 0.117],
        0.084,
        lava ? bronze : edge,
        c,
      );
    }
    if (lava)
      for (let j = -2; j <= 2; j++) {
        const x = 0.047 * j;
        s.rod(
          [x, 1.452, 0.34 - 0.008 * j * j],
          [x, 1.535, 0.33 - 0.007 * j * j],
          0.012,
          glow,
          Mat.Light,
          0.004,
          5,
        );
      }
  });
}
