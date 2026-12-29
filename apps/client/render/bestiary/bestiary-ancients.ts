import { plume, setting } from '../core/relief';
import { type Sculpt, type V, T, O, PI, TAU, Mat, sides, sin, cos, abs, tint } from '../core/sculpt';
import {
  Joint as J,
  black,
  bone,
  bronze,
  gold,
  steel,
  edge,
  iron,
  ochre,
  sweep,
  form,
  fang,
  fieryEye,
} from './bestiary-sculpt';

const bark = 0x5e3428,
  twig = 0xae6741,
  moss = 0x37704a,
  leaf = 0x9eca56,
  sap = 0x8bee72;
function sprig(s: Sculpt, p: V, k: number, a: number, c: number) {
  s.group(T(...p, a, 0.221 + 0.088 * sin(a)), () => {
    sweep(
      s,
      [
        [0, 0, 0, 0.007],
        [0.011, k * 0.427, 0.027, 0.221 * k, 0.053 * k],
        [0, k * 0.73, 0.029, 0.153 * k, 0.041 * k],
        [-0.024, k, 0.106, 0],
      ],
      moss,
      Mat.Leaf,
      7,
      c,
    );
    if (s.detail)
      sweep(
        s,
        [
          [0, 0.003, 0, 0.006],
          [0.013, k * 0.426, 0.048, 0.009],
          [0, k * 0.696, 0.038, 0.006],
          [-0.021, k * 0.957, 0.097, 0],
        ],
        leaf,
        Mat.Leaf,
        4,
        c,
      );
  });
}
function garland(s: Sculpt, d: number) {
  for (let j = 0; j < 7; j++) {
    const k = j / 6;
    const x = d * (0.076 + 0.242 * k);
    const y = 1.381 - 0.107 * k;
    plume(
      s,
      [x, y, 0.212 - 0.048 * k],
      [x * 1.41, y - 0.133, 0.323 - 0.064 * k],
      [x * 1.247 + 0.082 * d, y - 0.197 - 0.124 * k, 0.332 - 0.135 * k],
      0.051,
      [d * 0.34, 0.132, 1],
      moss,
      j === 2 ? 0xead35b : leaf,
      Mat.Leaf,
    );
    const h = 0.936 - 0.067 * j;
    plume(
      s,
      [d * 0.131, h, 0.226],
      [d * 0.296, h - 0.096, 0.236],
      [d * 0.339, h - 0.338, 0.263],
      0.071,
      [d * 0.48, 0.1, 1],
      bark,
      j % 3 ? moss : twig,
      Mat.Leaf,
    );
  }
  for (const [x, y, z] of [
    [0.263, 1.301, 0.251],
    [0.376, 1.353, 0.108],
    [0.179, 1.286, 0.278],
  ]) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      plume(
        s,
        [d * x, y, z],
        [d * x + 0.049 * sin(a), y + 0.049 * cos(a), z + 0.05],
        [d * x + 0.078 * sin(a), y + 0.078 * cos(a), z + 0.033],
        0.03,
        [0, 0, 1],
        0xcb533a,
        0xffc284,
        Mat.Leaf,
      );
    }
    s.oval([d * x, y, z + 0.041], [0.022, 0.022, 0.018], 0xffca4c, Mat.Gilt, 7, 5);
  }
}

export function thornRegent(s: Sculpt) {
  form(
    s,
    [
      [0.064, 0.359, 0.37],
      [0.19, 0.347, 0.315],
      [0.412, 0.256, 0.256],
      [0.729, 0.227, 0.221],
      [0.941, 0.287, 0.269],
      [1.139, 0.39, 0.306],
      [1.331, 0.407, 0.28],
      [1.461, 0.143, 0.128],
    ],
    (u, t) => tint(bark, 0.683 + 0.437 * t + 0.107 * cos(TAU * 8 * u)),
    Mat.Wood,
    17,
    undefined,
    ([x, y, z], a, t) => [
      x + 0.036 * sin(2 * a + t * 7),
      y + 0.034 * sin(3 * a),
      z + 0.025 * sin(8 * a + t * 3),
    ],
  );
  const count = s.detail ? 15 : 7;
  for (let j = 0; j < count; j++) {
    const a = (TAU * j) / count;
    s.group(T(0, 0, 0, a), () => {
      const p = 0.039 * sin(a * 7);
      sweep(
        s,
        [
          [0.129, 1.311, 0.226, 0.103],
          [0.038, 1.041, 0.249, 0.096],
          [-0.122, 0.748, 0.193, 0.074],
          [-0.071, 0.514, 0.237, 0.081],
          [0.06, 0.213, 0.325, 0.098],
          [0.104, 0.111, 0.466, 0.079],
          [0, 0.068, 0.627 + p, 0.046],
          [-0.174, 0.022, 0.754 + p, 0],
        ],
        twig,
        Mat.Wood,
        9,
        bark,
      );
      if (s.detail) {
        sweep(
          s,
          [
            [-0.081, 0.787, 0.269, 0.021],
            [0.003, 0.518, 0.319, 0.023],
            [0.081, 0.428, 0.228, 0.018],
            [0.089, 0.363, 0.284, 0.008],
            [0.136, 0.206, 0.375, 0],
          ],
          moss,
          Mat.Wood,
          7,
          leaf,
        );
        if (j % 2) sprig(s, [0.057, 0.118, 0.487], 0.262, 0.873, moss);
      }
    });
  }
  s.bind(J.chest, () => {
    if (s.detail) for (const d of sides) garland(s, d);
    const n = s.detail ? 21 : 8;
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      s.group(T(0.319 * sin(a), 1.267, 0.237 * cos(a), a, 0.677 + 0.642 * cos(i * 2.761)), () => {
        sprig(s, O, 0.333 + 0.19 * sin(i * 3), 0, i % 3 ? leaf : 0xdf9942);
        if (s.detail) sprig(s, [0.045, 0.019, 0.019], 0.28 + 0.12 * cos(i * 2), 1.2, moss);
      });
    }
  });
  s.bind(J.guard, () => {
    for (const d of sides) {
      sweep(
        s,
        [
          [0, 0.739, 0.281, 0.036],
          [d * 0.167, 0.899, 0.341, 0.041],
          [d * 0.191, 1.112, 0.324, 0.039],
          [d * 0.087, 1.252, 0.293, 0.026],
          [0, 1.268, 0.252, 0],
        ],
        bark,
        Mat.Wood,
        8,
        leaf,
      );
      for (let i = 0; i < 3; i++)
        fang(
          s,
          [d * 0.159, 1.021 + 0.042 * i, 0.341],
          [d * 0.209, 1.109 + 0.04 * i, 0.417],
          [d * (0.192 + 0.037 * i), 1.213 + 0.063 * i, 0.416],
          0.034,
          leaf,
          moss,
        );
    }
    s.crystal([0, 1.048, 0.362], 0.113, 0.344, sap, Mat.Crystal);
    s.crystal([0, 1.053, 0.439], 0.056, 0.232, sap, Mat.Light);
  });
  regentMask(s);
  branchArms(s);
}
export function gildedVeil(s: Sculpt) {
  // The Architect's two-sided eclipse. Segmented filigree casts a moving
  // pattern on the robe, separate from the independent orbital satellites.
  const violet = 0x7233a6,
    pink = 0xff4ad3;
  eclipse(s, violet, pink);
  s.bind(J.chest, () => {
    const n = s.detail ? 14 : 7;
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n;
      s.group(T(0, 0, 0, a), () => {
        sweep(
          s,
          [
            [0, 1.34, 0.182, 0.047],
            [0.057, 1.174, 0.278, 0.043],
            [0.095, 0.978, 0.263, 0.034],
            [0.026, 0.733, 0.289, 0.039],
            [-0.102, 0.484, 0.237, 0.041],
            [-0.172, 0.219, 0.212, 0],
          ],
          iron,
          Mat.Metal,
          7,
          j % 2 ? bronze : violet,
        );
        if (j % 2 && s.detail) s.crystal([0.072, 0.903, 0.307], 0.022, 0.123, 0xd990ff, Mat.Light);
      });
    }
    for (const d of sides) {
      for (let k = 0; k < 5; k++) {
        const x = 0.245 + 0.047 * k,
          y = 1.324 - 0.043 * k;
        sweep(
          s,
          [
            [d * x, y, 0.097, 0.049],
            [d * (x + 0.105), y + 0.047, 0.058, 0.068],
            [d * (x + 0.173), y + 0.134, -0.027, 0.049],
            [d * (x + 0.227), y + 0.317, -0.11, 0],
          ],
          iron,
          Mat.Metal,
          8,
          k % 2 ? edge : bronze,
        );
      }
    }
  });
  s.bind(J.wheel, () =>
    s.group(T(0, 1.18, -0.286, 0, PI / 2), () => {
      for (let i = 0; i < 10; i++) {
        s.group(T(0, 0, 0, (TAU * i) / 10), () => {
          for (const d of sides) {
            sweep(
              s,
              [
                [0, 0.033, 0.829, 0.021],
                [d * 0.122, 0.069, 0.873, 0.018],
                [d * 0.173, 0.087, 0.943, 0.014],
                [d * 0.048, 0.109, 1.02, 0],
              ],
              steel,
              Mat.Metal,
              7,
              gold,
            );
            if (s.detail)
              fang(
                s,
                [d * 0.056, 0.056, 0.754],
                [d * 0.148, 0.069, 0.668],
                [d * 0.141, 0.071, 0.549],
                0.034,
                i % 2 ? pink : bronze,
                iron,
              );
          }
        });
      }
    }),
  );
}

function eclipse(s: Sculpt, violet: number, pink: number) {
  s.bind(J.head, () => {
    for (const d of sides) {
      sweep(
        s,
        [
          [0, 1.414, 0.234, 0.016],
          [d * 0.091, 1.527, 0.259, 0.021],
          [d * 0.103, 1.681, 0.253, 0.023],
          [d * 0.041, 1.768, 0.167, 0.029],
          [0, 1.844, 0.057, 0],
        ],
        steel,
        Mat.Metal,
        9,
        gold,
      );
      for (let k = 0; k < 4; k++) {
        const x = d * (0.217 + 0.028 * k),
          z = 0.031 - 0.076 * k;
        sweep(
          s,
          [
            [x, 1.563, z, 0.073],
            [x * 1.23, 1.689, z - 0.023, 0.058],
            [x * 1.36, 1.876, z - 0.081, 0.032],
            [x * 1.014, 2.032 - 0.062 * k, z - 0.117, 0],
          ],
          iron,
          Mat.Metal,
          9,
          k % 2 ? pink : edge,
        );
      }
    }
    s.oval([0, 1.612, 0.263], [0.041, 0.094, 0.028], black, Mat.Metal, 9, 5);
    if (s.detail) {
      fieryEye(s, [0, 1.618, 0.287], 0.069, 0.04, 0, pink);
      for (const d of sides)
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          const x = d * (0.032 + t * 0.128);
          plume(
            s,
            [x, 1.724 - 0.044 * t, 0.227],
            [x * 1.419, 1.793 - 0.036 * t, 0.198],
            [x * 1.668, 1.955 - 0.111 * t, 0.069],
            0.044,
            [d * 0.19, 0.228, 1],
            violet,
            i % 2 ? gold : 0xe283fe,
            Mat.Scale,
          );
        }
    } else s.crystal([0, 1.619, 0.298], 0.026, 0.144, pink, Mat.Light);
  });
}

function branchArms(s: Sculpt) {
  for (const [i, d] of sides.entries())
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [d * 0.191, 1.338, 0.019, 0.147],
          [d * 0.472, 1.21, 0.059, 0.158],
          [d * 0.687, 1.016, -0.026, 0.108],
          [d * 0.759, 0.793, 0.02, 0.133],
          [d * 0.654, 0.519, 0.272, 0.114],
        ],
        bark,
        Mat.Wood,
        11,
        twig,
      );
      for (let k = 0; k < (s.detail ? 6 : 3); k++) {
        const a = (TAU * k) / 6;
        sweep(
          s,
          [
            [d * (0.477 + 0.127 * sin(a)), 1.24, 0.148 * cos(a), 0.048],
            [d * (0.688 + 0.127 * sin(a + 0.4)), 1.004, 0.112 * cos(a + 0.4), 0.036],
            [d * (0.738 + 0.119 * sin(a + 1)), 0.829, 0.067 + 0.101 * cos(a + 1), 0.044],
            [d * (0.683 + 0.112 * sin(a)), 0.566, 0.269 + 0.071 * cos(a), 0.024],
            [d * 0.612, 0.449, 0.324, 0],
          ],
          k % 2 ? twig : moss,
          Mat.Wood,
          7,
          bark,
        );
        if (s.detail)
          sprig(
            s,
            [d * (0.592 + 0.088 * cos(a)), 1.197 - 0.186 * abs(sin(a)), 0.136 * sin(a)],
            0.331,
            a,
            leaf,
          );
      }
      for (let k = -1; k <= 2; k++) {
        const t = k - 0.5;
        sweep(
          s,
          [
            [d * (0.657 + 0.071 * t), 0.546, 0.231, 0.054],
            [d * (0.677 + 0.089 * t), 0.406, 0.347, 0.047],
            [d * (0.628 + 0.091 * t), 0.383, 0.519, 0.034],
            [d * (0.569 + 0.088 * t), 0.512, 0.614, 0],
          ],
          bark,
          Mat.Wood,
          8,
          twig,
        );
      }
    });
}

function antler(s: Sculpt, d: number) {
  sweep(
    s,
    [
      [d * 0.126, 1.702, 0.027, 0.081],
      [d * 0.291, 1.714, 0.053, 0.069],
      [d * 0.408, 1.852, 0.037, 0.054],
      [d * 0.62, 1.922, -0.03, 0.041],
      [d * 0.712, 2.127, -0.088, 0],
    ],
    bark,
    Mat.Wood,
    9,
    twig,
  );
  sweep(
    s,
    [
      [d * 0.257, 1.703, 0.049, 0.051],
      [d * 0.331, 1.889, 0.12, 0.038],
      [d * 0.29, 2.011, 0.092, 0.024],
      [d * 0.17, 2.136, 0.167, 0],
    ],
    bark,
    Mat.Wood,
    7,
    leaf,
  );
  for (let j = 0; j < (s.detail ? 7 : 3); j++) {
    const a = j * 2.931;
    sprig(
      s,
      [d * (0.457 + 0.109 * sin(a)), 1.853 + 0.031 * sin(j * 4), -0.021 + 0.038 * cos(a)],
      0.137 + 0.123 * abs(sin(a)),
      a,
      j % 3 ? leaf : 0xf18238,
    );
  }
  if (s.detail)
    for (let k = 0; k < 4; k++) {
      const x = d * (0.441 + 0.046 * k),
        y = 1.863 + 0.021 * k;
      sweep(
        s,
        [
          [x, y, 0.039, 0.011],
          [x, y - 0.144, 0.059, 0.009],
          [x + 0.038, y - 0.241 + 0.067 * sin(k * 2), 0.034, 0.004],
        ],
        moss,
        Mat.Leaf,
        5,
        leaf,
      );
      s.oval([x + 0.038, y - 0.241 + 0.067 * sin(k * 2), 0.034], [0.018, 0.027, 0.019], sap, Mat.Light, 6, 4);
    }
}

function regentMask(s: Sculpt) {
  s.bind(J.head, () => {
    form(
      s,
      [
        [1.287, 0.008, 0.018, 0, 0.266],
        [1.348, 0.107, 0.079, 0, 0.197],
        [1.481, 0.166, 0.134, 0, 0.141],
        [1.617, 0.18, 0.141, 0, 0.091],
        [1.777, 0.159, 0.119, 0, 0.047],
        [1.867, 0.043, 0.039, 0, 0.021],
        [1.884, 0, 0, 0, 0.017],
      ],
      ochre,
      Mat.Stone,
      16,
      bone,
    );
    for (const d of sides) {
      fieryEye(s, [d * 0.078, 1.564, 0.249], 0.067, 0.026, d, sap, 0.252, 0.324, 0xa57b48);
      sweep(
        s,
        [
          [d * 0.018, 1.579, 0.273, 0.014],
          [d * 0.099, 1.622, 0.241, 0.039],
          [d * 0.194, 1.697, 0.147, 0.043],
          [d * 0.237, 1.814, 0.071, 0],
        ],
        bark,
        Mat.Wood,
        8,
        moss,
      );
      for (let j = 0; j < 4; j++) {
        const x = 0.037 + j * 0.039,
          y = 1.49 + 0.041 * j;
        sweep(
          s,
          [
            [d * x, y, 0.253 - 0.024 * j, 0.028],
            [d * (x + 0.021), y - 0.064, 0.259 - 0.023 * j, 0.039],
            [d * (x + 0.015), y - 0.118, 0.291 - 0.041 * j, 0.026],
            [d * (x - 0.033), y - 0.249, 0.413 - 0.041 * j, 0],
          ],
          twig,
          Mat.Wood,
          8,
          leaf,
        );
      }
      antler(s, d);
    }
    if (s.detail) {
      setting(s, [0, 1.711, 0.199], 0.062, twig, sap, 5);
      for (const d of sides) {
        for (let i = 0; i < 4; i++) {
          const x = d * (0.097 + i * 0.032);
          plume(
            s,
            [x * 0.8, 1.667, 0.103],
            [x * 1.077, 1.826, 0.161],
            [x * 1.184, 1.944 - 0.027 * i, 0.099],
            0.041,
            [d * 0.611, 0.144, 1],
            bark,
            i % 2 ? leaf : moss,
            Mat.Leaf,
          );
        }
      }
    } else s.crystal([0, 1.694, 0.219], 0.051, 0.142, sap, Mat.Light);
  });
}
