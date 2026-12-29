import { plume } from '../core/relief';
import {
  type Sculpt,
  type V,
  T,
  O,
  PI,
  TAU,
  Mat,
  sides,
  sin,
  cos,
  abs,
  tint,
  blend,
  lerp,
  clamp,
} from '../core/sculpt';
import {
  Joint as J,
  black,
  bone,
  gold,
  edge,
  iron,
  ochre,
  ember,
  sweep,
  fang,
  fieryEye,
} from './bestiary-sculpt';

const ash = 0x5d1a31,
  flame = 0xc63823,
  flameTip = 0xff8135,
  emberEye = 0xffbd3d,
  ashGrey = 0x4e2d38;
const sky = 0x3371a2,
  night = 0x142444,
  white = 0xeef2ec,
  frost = 0x62e6ff,
  tawny = 0xbb7022;
function feather(s: Sculpt, a: V, b: V, w: number, base: number, end: number, face: V = [0, 1, 0]) {
  const p = lerp(a, b, 0.367),
    q = lerp(a, b, 0.753);
  p[1] += 0.31 * w;
  q[1] += 0.19 * w;
  sweep(
    s,
    [
      [...a, w * 0.274, w * 0.159],
      [...p, w, w * 0.329],
      [...q, w * 0.721, w * 0.199],
      [...b, 0, 0],
    ],
    base,
    Mat.Feather,
    6,
    end,
    face,
  );
}
function talons(s: Sculpt, bird: boolean, d: number) {
  const c = bird ? tawny : ashGrey;
  sweep(
    s,
    [
      [d * 0.179, 0.906, 0.041, 0.13],
      [d * 0.292, 0.713, 0.097, 0.152],
      [d * 0.312, 0.528, -0.086, 0.1],
      [d * 0.302, 0.387, -0.173, 0.058],
    ],
    bird ? night : ash,
    bird ? Mat.Feather : Mat.Skin,
    11,
    bird ? sky : flame,
  );
  sweep(
    s,
    [
      [d * 0.301, 0.448, -0.127, 0.074],
      [d * 0.311, 0.375, -0.168, 0.068],
      [d * 0.331, 0.226, -0.025, 0.057],
      [d * 0.338, 0.194, 0.019, 0.082],
    ],
    c,
    Mat.Skin,
    9,
    bird ? gold : tint(c, 1.31),
  );
  const talon = bird ? iron : bone;
  for (const n of [-1, 0, 1]) {
    const x = d * 0.341 + n * 0.069;
    const z = 0.143 - 0.029 * abs(n);
    sweep(
      s,
      [
        [d * 0.334 + n * 0.036, 0.216, 0.005, 0.046],
        [x, 0.191, z - 0.051, 0.041],
        [x + 0.017 * n, 0.157, z, 0.038],
      ],
      c,
      Mat.Skin,
      6,
      bird ? gold : ochre,
    );
    fang(
      s,
      [x + 0.008 * n, 0.169, z - 0.011],
      [x + 0.043 * n, 0.127, z + 0.079],
      [x + 0.045 * n, 0.019, z + 0.029],
      0.038,
      talon,
      bird ? black : ochre,
    );
  }
  fang(
    s,
    [d * 0.326, 0.218, -0.044],
    [d * 0.332, 0.143, -0.115],
    [d * 0.324, 0.083, -0.064],
    0.056,
    talon,
    c,
  );
  if (s.detail)
    for (let k = 0; k < 4; k++) {
      const h = 0.106 * k;
      const a: V = [d * (0.326 - h * 0.05), 0.221 + h * 0.246, -0.022 - h * 0.262];
      s.rod(a, [a[0], a[1] + 0.014, a[2] - 0.012], 0.066, c, Mat.Skin, 0.064, 8, true);
    }
}
function rocWing(s: Sculpt, d: number) {
  // Overlapping leading-edge coverts face forward in a level glide.
  if (s.detail)
    for (let j = 0; j < 12; j++) {
      const t = j / 11;
      const x = d * (0.288 + 0.669 * t),
        y = 1.233 + 0.183 * t;
      const z = 0.251 + 0.088 * sin(PI * t);
      plume(
        s,
        [x, y + 0.043, z - 0.082],
        [x + d * 0.072, y + 0.023, z + 0.061],
        [x + d * 0.261, y - 0.221 + 0.103 * t, z - 0.07],
        0.071,
        [0, -0.133, 1],
        night,
        j % 4 === 0 ? 0x9bd5de : sky,
      );
    }
  sweep(
    s,
    [
      [d * 0.18, 1.171, 0.121, 0.156],
      [d * 0.511, 1.238, 0.149, 0.208],
      [d * 0.812, 1.443, 0.273, 0.137],
      [d * 1.029, 1.441, 0.127, 0.11],
      [d * 1.341, 1.541, -0.244, 0.023],
    ],
    night,
    Mat.Feather,
    12,
    sky,
  );
  for (let row = 0; row < (s.detail ? 3 : 2); row++) {
    const n = s.detail ? 15 - row * 3 : 9 - row * 3;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        k = 1 - row * 0.251;
      const a: V = [
        d * (0.268 + 0.848 * t),
        1.179 + 0.326 * t + 0.016 * row,
        0.134 - 0.101 * t + 0.104 * sin(t * PI),
      ];
      const b: V = [
        a[0] + d * (0.193 + 0.67 * t) * k,
        a[1] + (-0.365 + 0.551 * t) * k + 0.044 * row,
        a[2] - k * (0.841 + 0.209 * sin(t * PI) - 0.209 * t),
      ];
      const base = row === 0 ? night : row === 1 ? sky : 0x658abb;
      const end = row === 0 ? (i % 2 ? edge : 0x8bc1d7) : row === 1 ? 0x49b8dd : white;
      feather(s, a, b, s.detail ? 0.117 : 0.177, base, end);
      if (row === 0 && s.detail) {
        const c = lerp(a, b, 0.33),
          e = lerp(a, b, 0.926);
        c[1] += 0.068;
        e[1] += 0.031;
        sweep(
          s,
          [
            [...c, 0.019],
            [...e, 0.002],
          ],
          sky,
          Mat.Feather,
          4,
          white,
        );
      }
    }
  }
  if (s.detail)
    for (let k = 0; k < 11; k++) {
      const t = k / 10;
      const x = 0.29 + t * 0.782,
        y = 1.169 + 0.291 * t,
        z = 0.243 + 0.074 * sin(t * PI);
      feather(
        s,
        [d * x, y + 0.039, z],
        [d * (x + 0.236), y + 0.187, z + 0.025],
        0.075,
        night,
        k % 3 ? sky : edge,
        [0, 0, 1],
      );
    }
  for (const k of [0, 1, 2, 3, 4]) {
    const h = 0.074 * k;
    feather(
      s,
      [d * (0.432 + h), 1.192 + h * 0.8, 0.203],
      [d * (0.939 + h * 1.71), 1.417 + h * 1.04, 0.012 - h * 0.62],
      0.099,
      tawny,
      k % 2 ? gold : white,
      [0, 0, 1],
    );
  }
}
/** A bat wing is a continuous membrane with five supporting fingers.
 * Every web has its own curve, scalloped trailing edge and lighter centre. */
function wyvernWing(s: Sculpt, d: number) {
  const shoulder: V = [d * 0.181, 1.164, 0.106],
    elbow: V = [d * 0.532, 1.223, -0.103],
    wrist: V = [d * 0.894, 1.633, 0.271];
  sweep(
    s,
    [
      [...shoulder, 0.123],
      [...elbow, 0.104],
      [d * 0.693, 1.46, 0.125, 0.082],
      [...wrist, 0.081],
    ],
    ash,
    Mat.Skin,
    10,
    flame,
  );
  const tips: V[] = [
    [d * 0.212, 0.934, -0.598],
    [d * 0.78, 0.761, -0.897],
    [d * 1.346, 0.879, -0.937],
    [d * 1.781, 1.143, -0.682],
    [d * 1.974, 1.493, -0.322],
  ];
  const point = (i: number, t: number): V => {
    const p = lerp(wrist, tips[i], t);
    p[1] += sin(t * PI) * (0.119 + i * 0.017);
    p[0] += sin(t * PI) * d * (0.108 + 0.047 * i);
    p[2] += sin(t * PI) * 0.072;
    return p;
  };
  for (let i = 0; i < tips.length; i++) {
    const tip = tips[i];
    const mid = point(i, 0.491);
    if (i === tips.length - 1 || s.detail) {
      sweep(
        s,
        [
          [...wrist, i === 4 ? 0.059 : 0.026],
          [...point(i, 0.254), i === 4 ? 0.052 : 0.024],
          [...mid, i === 4 ? 0.041 : 0.022],
          [...point(i, 0.744), 0.024],
          [...tip, 0.011],
        ],
        flame,
        Mat.Skin,
        7,
        ash,
      );
      fang(
        s,
        tip,
        [tip[0] + 0.043 * d, tip[1] - 0.064, tip[2] - 0.03],
        [tip[0] + 0.041 * d, tip[1] - 0.123, tip[2] - 0.09],
        0.023,
        ochre,
        ash,
      );
    }
    if (i === 0) continue;
    s.patch(
      s.detail ? 9 : 4,
      s.detail ? 10 : 4,
      (u, t) => {
        const p = lerp(point(i - 1, t), point(i, t), u);
        const l = sin(PI * u);
        const scallop = l * t ** 4;
        p[1] += scallop * 0.149 + 0.116 * l * sin(t * PI);
        p[2] += scallop * 0.118;
        p[0] -= scallop * d * 0.068;
        return p;
      },
      (u, t) =>
        blend(
          ash,
          flameTip,
          clamp(0.213 + 0.43 * sin(u * PI) * sin(t * PI * 0.857) + 0.064 * cos(u * PI * 8) - 0.081 * t),
        ),
      Mat.Skin,
    );
  }
  s.patch(
    s.detail ? 7 : 3,
    s.detail ? 7 : 3,
    (u, t) => {
      const p = lerp(
        u < 0.5 ? lerp(wrist, elbow, 2 * u) : lerp(elbow, shoulder, 2 * u - 1),
        point(0, 1 - u),
        t,
      );
      p[1] += 0.056 * sin(PI * t);
      return p;
    },
    (_u, t) => blend(ash, flame, 0.199 + 0.652 * sin(PI * t)),
    Mat.Skin,
  );
  fang(s, wrist, [d * 0.907, 1.789, 0.299], [d * 0.973, 1.916, 0.194], 0.063, bone, ashGrey);
  if (s.detail) {
    for (let j = 0; j < 4; j++) {
      const p = lerp(elbow, wrist, (j + 0.51) / 5);
      fang(
        s,
        p,
        [p[0] - 0.028 * d, p[1] + 0.09, p[2]],
        [p[0] - 0.066 * d, p[1] + 0.134, p[2] - 0.101],
        0.032,
        ochre,
        flame,
      );
    }
  }
}
function crown(s: Sculpt, bird: boolean) {
  for (const d of sides) {
    const base = bird ? 0x917349 : ash;
    const glow = bird ? white : flame;
    const trim = bird ? sky : flameTip;
    const material = bird ? Mat.Feather : Mat.Scale;
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      const x = (0.026 + t * 0.157) * d;
      const y = 1.559 - 0.031 * t;
      plume(
        s,
        [x, y, 0.896],
        [x * 1.396, y + 0.117, 0.792],
        [x * 1.744, y + 0.121 + 0.053 * cos(j * 1.07), 0.527],
        0.048,
        [0, 1, 0.525],
        base,
        j % 2 === 0 ? glow : trim,
        material,
      );
    }
    for (let j = 0; j < 5; j++) {
      const t = j / 4,
        y = 1.411 - 0.146 * t;
      plume(
        s,
        [d * 0.137, y, 0.979 - 0.137 * t],
        [d * 0.263, y - 0.016, 0.933 - 0.122 * t],
        [d * (0.359 - 0.068 * t), y + 0.027 - 0.067 * t, 0.724 - 0.209 * t],
        0.045,
        [d * 0.71, 0.177, 0.637],
        base,
        j === 1 ? trim : glow,
        material,
      );
    }
  }
}

function rocHead(s: Sculpt) {
  if (s.detail) crown(s, true);
  s.oval([0, 1.386, 0.744], [0.266, 0.261, 0.332], 0xac955f, Mat.Feather, 14, 9, true, white);
  for (const d of sides) {
    fieryEye(s, [d * 0.162, 1.451, 0.992], 0.071, 0.032, d, frost, 0.314, 0.589, 0xb9c4cb);
    sweep(
      s,
      [
        [d * 0.056, 1.482, 1.01, 0.026],
        [d * 0.151, 1.51, 0.976, 0.049],
        [d * 0.219, 1.543, 0.899, 0.058],
        [d * 0.29, 1.608, 0.694, 0],
      ],
      ochre,
      Mat.Feather,
      8,
      white,
    );
    for (let j = 0; j < 8; j++) {
      const u = j / 7;
      feather(
        s,
        [d * 0.151, 1.543 - 0.221 * u, 0.821],
        [d * (0.264 + 0.129 * u), 1.887 - u * 0.652, 0.409 - 0.143 * u],
        0.098,
        j % 2 ? sky : night,
        j % 2 ? white : frost,
        [0, 0, 1],
      );
      if (s.detail)
        feather(
          s,
          [d * 0.125, 1.479 - 0.218 * u, 0.901],
          [d * (0.237 + 0.111 * u), 1.583 - u * 0.472, 0.535 - 0.027 * u],
          0.087,
          ochre,
          white,
          [0, 0, 1],
        );
    }
  }
  // Keratin beak hooks below the lower mandible.
  sweep(
    s,
    [
      [0, 1.401, 0.892, 0.085, 0.072],
      [0, 1.382, 1.028, 0.138, 0.119],
      [0, 1.386, 1.184, 0.114, 0.092],
      [0, 1.334, 1.295, 0.073, 0.064],
      [0, 1.216, 1.326, 0.039, 0.037],
      [0, 1.126, 1.261, 0],
    ],
    gold,
    Mat.Skin,
    12,
    0x704126,
    [0, 1, 0],
  );
  for (const d of sides) s.oval([d * 0.096, 1.413, 1.199], [0.023, 0.014, 0.028], tawny, Mat.Skin, 7, 5);
  s.bind(J.jaw, () => {
    sweep(
      s,
      [
        [0, 1.278, 0.917, 0.123, 0.064],
        [0, 1.254, 1.112, 0.104, 0.057],
        [0, 1.248, 1.249, 0],
      ],
      tawny,
      Mat.Skin,
      11,
      gold,
      [0, 1, 0],
    );
  });
}
function dragonHead(s: Sculpt) {
  if (s.detail) crown(s, false);
  sweep(
    s,
    [
      [0, 1.299, 0.541, 0.226, 0.194],
      [0, 1.405, 0.723, 0.264, 0.245],
      [0, 1.423, 0.864, 0.231, 0.197],
      [0, 1.398, 1.01, 0.168, 0.104],
      [0, 1.383, 1.172, 0.153, 0.089],
      [0, 1.391, 1.289, 0.164, 0.094],
      [0, 1.383, 1.359, 0.096, 0.061],
      [0, 1.364, 1.383, 0],
    ],
    ash,
    Mat.Scale,
    14,
    0xbf3929,
    [0, 1, 0],
  );
  for (const d of sides) {
    fieryEye(s, [d * 0.177, 1.469, 0.978], 0.073, 0.029, d, emberEye, 0.304, 0.569, flame);
    sweep(
      s,
      [
        [d * 0.054, 1.461, 1.077, 0.018],
        [d * 0.162, 1.516, 0.991, 0.043],
        [d * 0.218, 1.568, 0.914, 0.054],
        [d * 0.297, 1.63, 0.694, 0],
      ],
      ash,
      Mat.Scale,
      9,
      flame,
    );
    sweep(
      s,
      [
        [d * 0.121, 1.532, 0.727, 0.092],
        [d * 0.19, 1.631, 0.659, 0.076],
        [d * 0.248, 1.711, 0.513, 0.064],
        [d * 0.281, 1.852, 0.449, 0.037],
        [d * 0.259, 1.984, 0.536, 0],
      ],
      ashGrey,
      Mat.Stone,
      11,
      bone,
    );
    sweep(
      s,
      [
        [d * 0.129, 1.36, 1.083, 0.022],
        [d * 0.204, 1.376, 0.937, 0.047],
        [d * 0.278, 1.417, 0.79, 0.058],
        [d * 0.347, 1.54, 0.548, 0],
      ],
      ash,
      Mat.Scale,
      8,
      flame,
    );
    s.oval([d * 0.087, 1.452, 1.292], [0.049, 0.03, 0.044], ash, Mat.Scale, 8, 5, true, flame);
    s.oval([d * 0.092, 1.467, 1.318], [0.03, 0.014, 0.022], black, Mat.Paint, 7, 4);
    if (s.detail) {
      s.oval([d * 0.087, 1.468, 1.331], [0.015, 0.009, 0.012], ember, Mat.Light, 5, 4);
      for (let i = 0; i < 4; i++) {
        const y = 1.44 - i * 0.065;
        fang(
          s,
          [d * 0.209, y, 0.758],
          [d * (0.317 + 0.014 * i), y + 0.009, 0.618],
          [d * (0.379 + 0.015 * i), y + 0.074, 0.475],
          0.065,
          ochre,
          ashGrey,
        );
      }
    }
    fang(
      s,
      [d * 0.122, 1.337, 1.271],
      [d * 0.133, 1.242, 1.292],
      [d * 0.116, 1.174, 1.254],
      0.039,
      bone,
      ochre,
    );
    if (s.detail)
      for (let i = 0; i < 5; i++) {
        const z = 1.198 - i * 0.057;
        s.rod(
          [d * 0.129, 1.329, z],
          [d * 0.14, 1.267 + 0.013 * sin(i * 3), z - 0.029],
          0.022,
          bone,
          Mat.Stone,
          0.001,
          5,
        );
      }
  }
  dragonJaw(s);
}
export function flyingBeast(s: Sculpt, bird: boolean) {
  const hide = bird ? sky : flame;
  s.bind(J.chest, () => {
    sweep(
      s,
      [
        [0, 0.991, -0.771, 0.126, 0.118],
        [0, 0.952, -0.458, 0.27, 0.249],
        [0, 0.96, -0.092, 0.361, 0.388],
        [0, 1.028, 0.173, 0.389, 0.464],
        [0, 1.036, 0.368, 0.343, 0.412],
        [0, 1.181, 0.528, 0.283, 0.239],
        [0, 1.341, 0.651, 0.214, 0.219],
      ],
      bird ? night : ash,
      bird ? Mat.Feather : Mat.Scale,
      14,
      hide,
      [0, 1, 0],
    );
    if (bird) {
      s.oval([0, 1.103, 0.513], [0.327, 0.398, 0.271], 0x8b5728, Mat.Feather, 12, 8, true, white);
      for (let j = 0; j < (s.detail ? 3 : 2); j++) {
        const n = s.detail ? 14 : 7;
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n;
          feather(
            s,
            [0.216 * sin(a), 1.328 - 0.152 * j, 0.412 + 0.218 * cos(a)],
            [0.428 * sin(a), 1.061 - 0.173 * j + 0.036 * cos(i * 3), 0.368 + 0.466 * cos(a)],
            0.143,
            j === 0 ? ochre : tawny,
            j === 0 ? white : bone,
            [sin(a), 0, cos(a)],
          );
        }
      }
      s.crystal([0, 0.956, 0.762], 0.095, 0.329, frost, Mat.Crystal);
    } else {
      const n = s.detail ? 8 : 4;
      for (let i = 0; i < n; i++) {
        const a = i / (n - 1);
        const z = 0.499 + 0.262 * cos(a * PI * 0.944);
        const y = 1.217 - 0.683 * sin(a * PI * 0.514);
        s.group(T(0, y, z, 0, -1.51 + 1.452 * a), () => {
          s.oval(O, [0.183 + 0.061 * sin(a * PI), 0.078, 0.142], 0x773731, Mat.Scale, 10, 5, true, flameTip);
        });
        if (s.detail)
          for (const d of sides) {
            const x = d * (0.196 + 0.108 * sin(a * PI));
            sweep(
              s,
              [
                [x, y + 0.093, z - 0.053, 0.051],
                [x + d * 0.041, y + 0.023, z - 0.021, 0.063],
                [x + d * 0.011, y - 0.083, z, 0],
              ],
              ash,
              Mat.Scale,
              7,
              0xb83424,
            );
          }
      }
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const z = 0.35 - 0.931 * u,
          y = 1.368 - 0.265 * u;
        fang(
          s,
          [0, y, z],
          [0, y + 0.142, z - 0.091],
          [0, y + 0.278 - 0.12 * u, z - 0.256],
          0.081,
          i % 2 ? flameTip : ochre,
          ash,
        );
      }
    }
  });
  flightTail(s, bird);
  s.bind(J.head, () => (bird ? rocHead(s) : dragonHead(s)));
  for (const [i, d] of sides.entries()) {
    s.bind(J.leg + i, () => talons(s, bird, d));
    s.bind(J.wing + i, () =>
      s.hinge(
        J.wrist + i,
        (x) => d * x > (bird ? 0.958 : 0.942),
        () => (bird ? rocWing(s, d) : wyvernWing(s, d)),
      ),
    );
  }
}

function dragonJaw(s: Sculpt) {
  s.bind(J.jaw, () => {
    sweep(
      s,
      [
        [0, 1.276, 0.862, 0.147, 0.089],
        [0, 1.207, 1.083, 0.139, 0.076],
        [0, 1.196, 1.236, 0.115, 0.062],
        [0, 1.227, 1.334, 0],
      ],
      ash,
      Mat.Scale,
      12,
      flame,
      [0, 1, 0],
    );
    sweep(
      s,
      [
        [0, 1.293, 0.886, 0.116, 0.037],
        [0, 1.261, 1.052, 0.137, 0.037],
        [0, 1.238, 1.228, 0.091, 0.031],
        [0, 1.244, 1.291, 0],
      ],
      0x60132b,
      Mat.Scale,
      8,
      ember,
      [0, 1, 0],
    );
    if (s.detail)
      for (const d of sides)
        for (let i = 0; i < 4; i++) {
          const z = 1.198 - i * 0.063;
          s.rod([d * 0.099, 1.231, z], [d * 0.109, 1.292, z - 0.027], 0.018, bone, Mat.Stone, 0, 5);
        }
  });
}

function flightTail(s: Sculpt, bird: boolean) {
  s.bind(J.tail, () => {
    if (bird) {
      for (let i = -5; i <= 5; i++) {
        const x = 0.122 * i;
        feather(
          s,
          [x * 0.26, 0.973, -0.355],
          [x, 1.19 - 0.11 * abs(x), -1.837 + 0.743 * abs(x)],
          0.172,
          sky,
          i % 2 ? white : frost,
        );
      }
    } else {
      sweep(
        s,
        [
          [0, 0.974, -0.517, 0.194],
          [0, 0.891, -0.942, 0.118],
          [0.167, 0.847, -1.286, 0.096],
          [0.285, 0.997, -1.53, 0.071],
          [0.294, 1.341, -1.681, 0.057],
          [0.143, 1.579, -1.782, 0.036],
          [0.008, 1.631, -1.802, 0],
        ],
        ash,
        Mat.Scale,
        10,
        flame,
      );
      s.group(T(0.138, 1.609, -1.779, 0, 0.219, 0.819), () => s.crystal(O, 0.059, 0.275, flameTip, Mat.Fire));
    }
  });
}
