import { plume, setting } from '../core/relief';
import { type Sculpt, T, PI, TAU, Mat, sides, sin, cos, abs, tint } from '../core/sculpt';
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
  fire,
  sweep,
  form,
  fang,
  fieryEye,
} from './bestiary-sculpt';

const chitin = 0x66383a,
  carapace = 0xa44932;
export function burrower(s: Sculpt) {
  form(
    s,
    [
      [0.048, 0.394, 0.596, 0, -0.116],
      [0.224, 0.551, 0.649, 0, -0.163],
      [0.554, 0.524, 0.574, 0, -0.102],
      [1.028, 0.393, 0.354, 0, -0.052],
      [1.431, 0.223, 0.275, 0, 0.053],
    ],
    black,
    Mat.Skin,
    11,
    chitin,
  );
  // Back plates sweep down toward the sternum, leaving a warmer, flexible
  // belly between the digging claws. The shoulder flares break up the profile.
  const plates = s.detail ? 5 : 4;
  for (let j = 0; j < plates; j++) {
    const t = j / (plates - 1);
    const y = 0.175 + 0.951 * t;
    const w = 0.605 - 0.213 * t + 0.079 * sin(t * PI);
    const z = -0.15 + 0.198 * t;
    const length = w + 0.103 - 0.147 * t;
    const hue = j === plates - 1 ? 0xb55532 : 0x91332c;
    form(
      s,
      [
        [y - 0.115, w * 0.77, length * 0.852, 0, z],
        [y - 0.083, w, length, 0, z],
        [y - 0.039, w * 1.048, length * 1.011, 0, z],
        [y + 0.077, w * 0.967, length * 0.936, 0, z],
        [y + 0.173, w * 0.738, length * 0.835, 0, z],
      ],
      (u, v) => {
        const throat = cos(u * TAU) > 0.91;
        const shade = v === 0.25 ? (throat ? bone : 0xf08046) : throat ? ochre : hue;
        return tint(shade, 0.451 + 0.583 * sin(v * PI) + 0.093 * cos(u * TAU * 8));
      },
      Mat.Stone,
      24,
      undefined,
      ([x, h, z], a) => [x, h + (0.098 + 0.109 * t) * abs(sin(a)) - (0.054 + 0.118 * t) * cos(a), z],
    );
    for (const d of sides) {
      sweep(
        s,
        [
          [d * w * 0.786, y + 0.099, z, 0.123],
          [d * w * 1.057, y + 0.136, z - 0.173, 0.107],
          [d * (w + 0.112), y + 0.134 + 0.061 * t, z - 0.309, 0.063],
          [d * (w + 0.135), y + 0.084 + 0.185 * t, z - 0.459, 0],
        ],
        hue,
        Mat.Stone,
        7,
        ochre,
      );
      if (s.detail)
        s.group(T(d * w * 0.779, y + 0.034 - 0.015 * t, z + length * 0.669, d * 0.855, 0, d * 0.485), () => {
          s.oval([0, 0, 0], [0.062, 0.036, 0.029], black, Mat.Stone, 8, 4);
          s.oval([0, 0, 0.019], [0.046, 0.017, 0.014], fire, Mat.Light, 6, 3);
        });
    }
  }
  burrowerHead(s);
  for (const [i, d] of sides.entries())
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [d * 0.228, 1.13, 0.027, 0.161],
          [d * 0.497, 1.026, 0.117, 0.123],
          [d * 0.691, 0.808, 0.158, 0.107],
          [d * 0.796, 0.912, 0.324, 0.173],
          [d * 0.773, 0.928, 0.578, 0.087],
        ],
        chitin,
        Mat.Skin,
        9,
        carapace,
      );
      sweep(
        s,
        [
          [d * 0.677, 0.893, 0.134, 0.082],
          [d * 0.792, 0.965, 0.283, 0.162],
          [d * 0.797, 0.981, 0.487, 0.128],
          [d * 0.814, 0.912, 0.651, 0.038],
        ],
        carapace,
        Mat.Stone,
        8,
        ochre,
      );
      for (const k of sides) {
        sweep(
          s,
          [
            [d * 0.726, 0.917, 0.413, 0.12],
            [d * (0.786 + 0.087 * k), 0.878, 0.671, 0.113],
            [d * (0.697 + 0.113 * k), 0.691, 0.759, 0.078],
            [d * (0.645 + 0.059 * k), 0.392, 0.826, 0],
          ],
          iron,
          Mat.Stone,
          9,
          edge,
        );
      }
    });
}
export function marquetry(s: Sculpt, base: number, gem: number) {
  for (const d of sides) {
    for (const k of sides) {
      // The corner inlay follows the lid and the painted plank seams.
      const y = base + (k === 1 ? 0.596 : 0.105);
      sweep(
        s,
        [
          [d * 0.413, y, 0.487, 0.024],
          [d * 0.271, y - k * 0.017, 0.491, 0.019],
          [d * 0.153, base + 0.339 + k * 0.051, 0.497, 0.013],
          [d * 0.053, base + 0.316, 0.513, 0],
        ],
        bronze,
        Mat.Gilt,
        7,
        gold,
      );
    }
    setting(s, [d * 0.338, base + 0.34, 0.483], 0.069, bronze, gem, 4);
    s.group(T(d * 0.642, base + 0.336, 0, (d * PI) / 2), () => {
      setting(s, [0, 0, 0], 0.181, bronze, iron, 6);
      s.group(T(0, -0.077, 0.113, 0, PI / 2), () => s.hoop([0, 0, 0], 0.126, 0.021, gold, Mat.Gilt, 14, 5));
    });
  }
}
export function falseChest(s: Sculpt, base: number) {
  for (const [i, d] of sides.entries()) {
    s.bind(J.leg + i, () => {
      sweep(
        s,
        [
          [d * 0.354, 0.466, -0.021, 0.141],
          [d * 0.427, 0.346, 0.044, 0.138],
          [d * 0.454, 0.181, -0.024, 0.103],
          [d * 0.424, 0.128, 0.077, 0.143],
        ],
        chitin,
        Mat.Skin,
        10,
        0x572038,
      );
      for (let j = -1; j <= 1; j++) {
        const x = d * 0.424 + 0.088 * j;
        sweep(
          s,
          [
            [x, 0.164, 0.063, 0.071],
            [x, 0.083, 0.176, 0.083],
            [x + j * 0.029, 0.063, 0.264, 0.04],
          ],
          chitin,
          Mat.Skin,
          7,
          carapace,
        );
        fang(s, [x, 0.077, 0.236], [x, 0.063, 0.301], [x, 0.013, 0.373], 0.043, bone);
      }
    });
    for (let j = 0; j < 4; j++) {
      const x = d * (0.151 + j * 0.114);
      fang(
        s,
        [x, base + 0.682, 0.413],
        [x * 1.088, base + 0.802, 0.471],
        [x * 0.97, base + 0.899 + 0.083 * sin(j * 3), 0.503],
        0.061,
        bone,
        chitin,
      );
    }
    if (s.detail)
      s.bind(J.chest, () => {
        for (const z of [-0.18, 0.19]) {
          const x = d * 0.543;
          fang(s, [x, 1.006, z], [x * 1.13, 1.115, z], [x * 0.882, 1.211, z], 0.071, bone, chitin);
        }
      });
  }
  s.bind(J.chest, () => {
    s.oval([0, 1.113, -0.038], [0.552, 0.137, 0.401], 0x592239, Mat.Skin, 14, 8, true, 0x9c2c48);
    if (s.detail) s.oval([0, 1.212, -0.124], [0.364, 0.086, 0.284], black, Mat.Skin, 12, 6);
  });
  s.bind(J.jaw, () => {
    sweep(
      s,
      [
        [0, 1.183, -0.146, 0.121, 0.046],
        [0.027, 1.201, 0.186, 0.154, 0.082],
        [0.021, 1.163, 0.438, 0.139, 0.076],
        [-0.021, 1.052, 0.604, 0.131, 0.071],
        [-0.098, 0.848, 0.621, 0.119, 0.071],
        [-0.132, 0.716, 0.724, 0.101, 0.061],
        [-0.109, 0.673, 0.864, 0.091, 0.052],
        [0.012, 0.749, 0.951, 0],
      ],
      0x65182c,
      Mat.Skin,
      12,
      0xff6582,
      [0, 1, 0],
    );
    if (s.detail)
      sweep(
        s,
        [
          [0.016, 1.232, 0.451, 0.014],
          [-0.034, 1.108, 0.651, 0.014],
          [-0.088, 0.854, 0.69, 0.011],
          [-0.106, 0.738, 0.727, 0],
        ],
        0xcf3356,
        Mat.Skin,
        5,
        0xf17886,
      );
  });
}
export function leech(s: Sculpt) {
  const purple = 0x441d45,
    warm = 0x9d2956;
  s.bind(J.chest, () => {
    form(
      s,
      [
        [0.237, 0.009, 0.014, 0, -0.316],
        [0.451, 0.145, 0.131, 0, -0.188],
        [0.731, 0.215, 0.226, 0, -0.103],
        [1.012, 0.341, 0.311],
        [1.328, 0.409, 0.391],
        [1.557, 0.368, 0.339, 0, -0.013],
        [1.769, 0.24, 0.286, 0, -0.15],
        [1.912, 0.054, 0.091, 0, -0.304],
        [1.913, 0, 0, 0, -0.329],
      ],
      purple,
      Mat.Skin,
      16,
      warm,
      ([x, y, z], a, t) => [x * (1 + 0.051 * sin(a * 8 + t)), y, z],
    );
    for (const d of sides) {
      if (s.detail) {
        for (let j = 0; j < 7; j++) {
          const t = j / 6;
          const y = 1.432 - 0.589 * t;
          const x = d * (0.32 - 0.076 * t);
          plume(
            s,
            [x, y, 0.131],
            [x * 1.63, y + 0.021, 0.113],
            [x * 1.97, y + 0.279 - 0.31 * t, -0.151],
            0.083,
            [d * 0.27, 0.171, 1],
            purple,
            j % 2 ? 0xd33c78 : warm,
            Mat.Gel,
          );
        }
        for (let k = 0; k < 6; k++) {
          const t = k / 5;
          s.oval(
            [d * (0.242 - 0.118 * t), 1.675 + 0.151 * t, 0.176 - 0.175 * t],
            [0.021, 0.013, 0.022],
            k % 2 ? warm : 0xf35778,
            Mat.Gel,
            6,
            4,
          );
        }
      }
      for (let j = 0; j < 3; j++) {
        const x = d * (0.112 + j * 0.091),
          y = 1.587 - 0.039 * j,
          z = 0.326 - 0.045 * j;
        fieryEye(s, [x, y, z], 0.082 - 0.017 * j, 0.054 - 0.012 * j, d, 0xff284f, 0.258, 0.551, 0x913965);
      }
      sweep(
        s,
        [
          [d * 0.011, 1.607, 0.344, 0.024],
          [d * 0.166, 1.664, 0.284, 0.066],
          [d * 0.303, 1.617, 0.183, 0.043],
          [d * 0.431, 1.769, -0.048, 0],
        ],
        purple,
        Mat.Skin,
        9,
        warm,
      );
      if (s.detail)
        for (let k = 0; k < 5; k++) {
          const y = 1.493 - 0.134 * k;
          sweep(
            s,
            [
              [d * 0.318, y, 0.041, 0.093],
              [d * 0.467, y + 0.016, 0.031, 0.072],
              [d * 0.532, y + 0.071, -0.116, 0.069],
              [d * 0.648, y + 0.233, -0.317, 0],
            ],
            purple,
            Mat.Skin,
            7,
            0xe3496e,
          );
        }
    }
    s.group(T(0, 1.205, 0.323, 0, PI / 2), () => {
      s.oval([0, 0.034, 0], [0.294, 0.099, 0.321], black, Mat.Paint, 12, 7);
      s.hoop([0, 0.049, 0], 0.272, 0.063, warm, Mat.Skin, 16, 5);
      const n = s.detail ? 18 : 9;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n,
          x = sin(a),
          z = cos(a);
        fang(
          s,
          [x * 0.244, 0.073, z * 0.242],
          [x * 0.216, 0.176, z * 0.212],
          [x * 0.136, 0.208 + 0.05 * cos(3 * i), z * 0.13],
          0.038,
          bone,
          0x943243,
        );
        if (s.detail)
          fang(
            s,
            [x * 0.15, 0.118, z * 0.146],
            [x * 0.117, 0.146, z * 0.119],
            [x * 0.083, 0.16, z * 0.081],
            0.026,
            ochre,
            warm,
          );
      }
    });
  });
  tendrils(s, purple, warm);
}
export function wispHeart(s: Sculpt) {
  s.bind(J.chest, () => {
    s.oval([0, 1.074, 0], [0.391, 0.441, 0.387], 0x201343, Mat.Metal, 13, 9, true, 0x60437d);
    if (s.detail) {
      for (const d of sides) {
        for (let i = 0; i < 5; i++) {
          const t = i / 4;
          plume(
            s,
            [d * 0.281, 0.892 + 0.21 * t, 0.216],
            [d * 0.453, 0.961 + 0.337 * t, 0.204],
            [d * (0.672 - 0.132 * t), 0.953 + 0.667 * t, 0.121],
            0.085,
            [d * 0.171, 0.044, 1],
            0x53266b,
            i % 2 ? 0xcc79f2 : gold,
            Mat.Scale,
          );
        }
        sweep(
          s,
          [
            [0, 1.316, 0.324, 0.012],
            [d * 0.153, 1.289, 0.346, 0.018],
            [d * 0.274, 1.179, 0.339, 0.018],
            [d * 0.306, 1.004, 0.271, 0],
          ],
          bronze,
          Mat.Gilt,
          7,
          gold,
        );
      }
      setting(s, [0, 1.335, 0.344], 0.072, gold, 0xff6fcf, 4);
      setting(s, [0, 0.841, 0.378], 0.052, gold, 0xae94ff, 4);
    }
    fieryEye(s, [0, 1.117, 0.414], 0.203, 0.107, 0, 0xff68da);
    for (const d of sides) {
      sweep(
        s,
        [
          [0, 0.478, 0.144, 0.011],
          [d * 0.102, 0.768, 0.362, 0.039],
          [d * 0.273, 0.956, 0.324, 0.062],
          [d * 0.314, 1.158, 0.261, 0.046],
          [d * 0.194, 1.359, 0.321, 0.052],
          [d * 0.012, 1.492, 0.143, 0.019],
        ],
        bronze,
        Mat.Brass,
        8,
        gold,
      );
      sweep(
        s,
        [
          [0, 0.518, 0.039, 0.037],
          [d * 0.218, 0.784, 0.129, 0.079],
          [d * 0.387, 1.051, 0.111, 0.065],
          [d * 0.481, 1.436, 0.034, 0.049],
          [d * 0.348, 1.74, 0.184, 0],
        ],
        iron,
        Mat.Metal,
        10,
        edge,
      );
      if (s.detail)
        for (let i = 0; i < 5; i++) {
          const t = i * 0.21;
          sweep(
            s,
            [
              [d * 0.319, 0.937 + 0.143 * t, 0.096, 0.065],
              [d * (0.391 + 0.023 * i), 1.004 + 0.278 * t, 0.011, 0.071],
              [d * (0.511 + 0.026 * i), 1.084 + 0.329 * t, -0.116, 0.043],
              [d * (0.671 + 0.028 * i), 1.316 + 0.183 * t, -0.126, 0],
            ],
            steel,
            Mat.Metal,
            8,
            edge,
          );
        }
    }
    s.crystal([0, 1.597, 0.146], 0.076, 0.496, 0xb6edff, Mat.Crystal);
    s.crystal([0, 0.409, 0.097], 0.103, 0.694, 0xbc6ee9, Mat.Crystal);
  });
}

function tendrils(s: Sculpt, purple: number, warm: number) {
  for (const [i, d] of sides.entries()) {
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [d * 0.266, 1.126, 0.067, 0.105],
          [d * 0.507, 0.979, 0.189, 0.089],
          [d * 0.631, 0.691, 0.254, 0.071],
          [d * 0.609, 0.451, 0.461, 0.057],
          [d * 0.422, 0.431, 0.699, 0.045],
          [d * 0.279, 0.593, 0.763, 0.038],
          [d * 0.303, 0.778, 0.816, 0.026],
          [d * 0.439, 0.829, 0.906, 0],
        ],
        purple,
        Mat.Skin,
        9,
        0xfc6389,
      );
      if (s.detail)
        for (let j = 0; j < 6; j++) {
          const t = j / 6;
          s.oval(
            [d * (0.537 - 0.158 * t), 0.481 - 0.019 * sin(t * PI), 0.481 + 0.254 * t],
            [0.026, 0.031, 0.028],
            0xc74e6e,
            Mat.Skin,
            6,
            4,
          );
        }
    });
    s.bind(J.tail, () => {
      for (let k = 0; k < (s.detail ? 4 : 2); k++) {
        const z = -0.145 - 0.091 * k;
        sweep(
          s,
          [
            [d * 0.115, 0.732, 0.054, 0.076],
            [d * 0.218, 0.482, z, 0.066],
            [d * (0.226 + 0.056 * k), 0.123 + 0.052 * k, z - 0.071, 0.049],
            [d * (0.349 + 0.077 * k), 0.09 + 0.052 * k, z - 0.29, 0.028],
            [d * (0.51 + 0.067 * k), 0.241 + 0.059 * k, z - 0.181, 0],
          ],
          purple,
          Mat.Skin,
          8,
          warm,
        );
      }
    });
  }
}

function burrowerScales(s: Sculpt, d: number) {
  for (let k = 0; k < 6; k++) {
    const t = k / 5;
    const x = d * (0.053 + 0.221 * t);
    plume(
      s,
      [x, 1.566 + 0.064 * t, 0.596 - 0.189 * t],
      [1.27 * x, 1.759, 0.442 - 0.139 * t],
      [1.41 * x, 1.842 - 0.102 * t, 0.081 - 0.074 * t],
      0.047,
      [d * 0.461, 0.5, 1],
      chitin,
      k % 2 ? ochre : carapace,
      Mat.Scale,
    );
    plume(
      s,
      [d * 0.225, 1.292 - 0.022 * k, 0.523],
      [d * (0.361 + 0.022 * t), 1.359 - 0.049 * k, 0.412],
      [d * (0.514 + 0.061 * t), 1.476 - 0.056 * k, 0.211],
      0.058,
      [d * 0.78, 0, 1],
      chitin,
      carapace,
      Mat.Scale,
    );
  }
}

function burrowerHead(s: Sculpt) {
  s.bind(J.head, () => {
    form(
      s,
      [
        [1.138, 0.274, 0.32, 0, 0.146],
        [1.344, 0.434, 0.477, 0, 0.156],
        [1.582, 0.404, 0.456, 0, 0.147],
        [1.734, 0.267, 0.343, 0, 0.091],
        [1.824, 0.103, 0.119],
        [1.836, 0, 0],
      ],
      chitin,
      Mat.Skin,
      16,
      carapace,
    );
    for (const d of sides) {
      if (s.detail) burrowerScales(s, d);
      for (let i = 0; i < 3; i++) {
        const x = 0.102 + 0.113 * i,
          y = 1.438 + 0.038 * i,
          z = 0.614 - 0.018 * i - 0.032 * i * i;
        fieryEye(
          s,
          [d * x, y, z],
          0.062 - 0.011 * i,
          0.045 - 0.009 * i,
          d,
          fire,
          0.271,
          0.247 + i * 0.322,
          chitin,
        );
      }
      sweep(
        s,
        [
          [d * 0.023, 1.467, 0.644, 0.036],
          [d * 0.167, 1.549, 0.586, 0.064],
          [d * 0.321, 1.655, 0.392, 0.086],
          [d * 0.418, 1.813, 0.147, 0],
        ],
        carapace,
        Mat.Stone,
        10,
        ochre,
      );
      sweep(
        s,
        [
          [d * 0.311, 1.235, 0.397, 0.121],
          [d * 0.406, 1.191, 0.611, 0.124],
          [d * 0.373, 1.22, 0.796, 0.086],
          [d * 0.241, 1.381, 0.858, 0.052],
          [d * 0.197, 1.553, 0.833, 0],
        ],
        chitin,
        Mat.Stone,
        10,
        bone,
      );
      if (s.detail) {
        sweep(
          s,
          [
            [d * 0.197, 1.688, 0.103, 0.037],
            [d * 0.369, 1.921, -0.033, 0.026],
            [d * 0.583, 2.053, 0.038, 0.019],
            [d * 0.703, 2.016, 0.246, 0],
          ],
          chitin,
          Mat.Skin,
          7,
          ochre,
        );
        for (let k = 0; k < 4; k++) {
          const x = d * (0.041 + 0.069 * k);
          fang(s, [x, 1.321, 0.624], [x, 1.261, 0.694], [x * 0.807, 1.208, 0.674], 0.031, bone, ochre);
        }
      }
    }
    sweep(
      s,
      [
        [0, 1.536, 0.368, 0.121],
        [0, 1.736, 0.413, 0.094],
        [0, 1.911, 0.569, 0.041],
        [0, 2.021, 0.76, 0],
      ],
      chitin,
      Mat.Stone,
      10,
      ochre,
    );
  });
}
