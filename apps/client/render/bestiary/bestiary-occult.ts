import { type Sculpt, type V, T, O, PI, TAU, Mat, sides, sin, cos, abs, lerp, tint } from '../core/sculpt';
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
  ember,
  fire,
  sweep,
  form,
  rag,
  fang,
  fieryEye,
  stud,
  belt,
  loop,
  ironBuckle,
} from './bestiary-sculpt';
import { plume, setting } from '../core/relief';
import { limb, marchLegs } from './bestiary-raiders';

type Order = 'shade' | 'shaman' | 'necromancer' | 'rift' | 'queen' | 'astronomer';
const colors: Record<Order, [number, number, number, number]> = {
  shade: [0x25203c, 0x76233b, 0xbb7449, 0xff4125],
  shaman: [0x1e493b, 0x648f46, 0xca9e53, 0x77ff66],
  necromancer: [0x3e273f, 0x793263, 0xd1ae74, 0xc164ff],
  rift: [0x25284b, 0x514389, 0xdeb974, 0xff80ea],
  queen: [0x224b76, 0x488dc1, 0xc5e5ee, 0x79f6ff],
  astronomer: [0x201c43, 0x624995, 0xd3a549, 0xd2a1ff],
};
function drape(s: Sculpt, order: Order) {
  const [c, cloth, trim, glow] = colors[order];
  const shade = order === 'shade';
  s.bind(J.chest, () => {
    form(
      s,
      [
        shade ? [0.632, 0.196, 0.146, 0, -0.093] : [0.802, 0.151, 0.117, 0, -0.032],
        shade ? [0.793, 0.216, 0.158, 0, -0.046] : [0.861, 0.169, 0.134, 0, -0.028],
        [0.961, 0.163, 0.124, 0, -0.021],
        [1.13, 0.221, 0.162],
        [1.248, 0.266, 0.203],
        [1.349, 0.297, 0.159],
        [1.407, 0.16, 0.124],
        [1.512, 0.122, 0.11, 0, 0.029],
      ],
      tint(c, 0.653),
      Mat.Cloth,
      14,
      tint(c, 1.36),
      ([x, y, z], a) => [x, y, z + 0.014 * cos(7 * a)],
    );
    for (const d of sides) {
      sweep(
        s,
        [
          [d * 0.023, 0.928, 0.13, 0.024, 0.021],
          [d * 0.091, 1.137, 0.162, 0.04, 0.021],
          [d * 0.207, 1.318, 0.134, 0.061, 0.031],
          [d * 0.292, 1.422, -0.046, 0.043, 0.039],
        ],
        cloth,
        Mat.Cloth,
        9,
        trim,
      );
      if (s.detail) {
        sweep(
          s,
          [
            [d * 0.034, 0.861, 0.162, 0.009],
            [d * 0.106, 1.154, 0.18, 0.011],
            [d * 0.228, 1.294, 0.134, 0.012],
            [d * 0.309, 1.407, -0.008, 0.014],
          ],
          trim,
          Mat.Brass,
          6,
          gold,
        );
        for (let i = 0; i < 5; i++) {
          const t = i * 0.25;
          const p: V = [d * (0.008 + 0.223 * t), 1.142 + 0.188 * t * t, 0.224 - 0.116 * t * t];
          stud(s, p, 0.018, i === 0 ? glow : trim);
        }
      }
    }
    if (s.detail) {
      belt(s, [0, 0.9, -0.033], 0.206, 0.189, 0.094, cloth, Mat.Cloth, -0.093);
      for (const d of sides)
        belt(s, [0, 0.9 + d * 0.044, -0.033], 0.212, 0.191, 0.014, trim, Mat.Brass, -0.093);
      ironBuckle(s, [-0.008, 0.897, 0.163], 0.064);
    }
    if (s.detail) collar(s, order);
    if (!shade) s.crystal([0, 1.114, 0.226], 0.033, 0.142, glow, Mat.Light);
  });
  if (shade) {
    marchLegs(s, 0, c, cloth, true);
    return;
  }
  s.bind(J.robe, () => train(s, order));
}

// Anchor the robe to the belt. The long panels, their piping and the inset
// bands share the same rings so they cannot shear apart as the train swings.
function train(s: Sculpt, order: Order) {
  const [base, cloth, trim] = colors[order];
  const royal = order === 'queen' || order === 'astronomer';
  const leaves = order === 'shaman';
  const folds = royal ? 12 : 8;
  const n = s.detail ? folds * 6 : 14;
  const rings = s.detail
    ? [0, 0.026, 0.037, 0.073, 0.094, 0.137, 0.237, 0.39, 0.56, 0.716, 0.824, 0.919, 1]
    : [0, 0.124, 0.34, 0.64, 0.82, 1];
  const shape = (u: number, t: number): V => {
    const a = TAU * u;
    const wave = folds * a + sin(a * 3 + 0.44) * 0.261 + t * 0.674;
    const k = 1 - t;
    const ridge = 0.066 * cos(wave) + 0.026 * cos(wave * 2);
    const radius = 0.193 + 0.268 * (0.39 * k + 0.61 * k * k) + (royal ? 0.043 * k * k : 0);
    const f = radius * (1 + ridge * (1 - 0.64 * t));
    const scallop = 0.5 - 0.5 * cos(folds * a);
    const hem = 0.048 + 0.032 * cos(a) ** 6 + (royal ? 0.021 : 0.083) * scallop ** (leaves ? 0.46 : 1.55);
    return [sin(a) * f, 0.904 * t + hem * k ** 4, cos(a) * f * 0.891 - 0.035 - 0.091 * k * k];
  };
  const last = rings.length - 1;
  for (let j = 0; j < last; j++) {
    const gilt = s.detail && (j === 1 || j === 3);
    s.patch(
      n,
      1,
      (u, v) => shape(u, rings[j + v]),
      (u, v) => {
        const a = u * TAU;
        const t = rings[j + v];
        const rib = cos(a * folds + t * 0.651);
        const panel = cos(a * folds * 0.5);
        const outside = Math.abs(sin(a) * folds);
        const dye = outside < 3.12 || (leaves && panel > 0.67) ? cloth : base;
        if (gilt) return tint(trim, 0.81 + 0.193 * rib + 0.127 * v);
        return tint(j < 4 && s.detail ? base : dye, 0.764 + 0.241 * t + 0.132 * rib + 0.048 * panel);
      },
      gilt ? Mat.Gilt : Mat.Cloth,
      true,
      (_i, y) => (rings[j + y] >= 0.89 ? J.chest : J.robe),
    );
  }
  if (!s.detail) return;
  for (const d of sides) {
    const seam = (v: number, offset: number) => {
      const t = 0.093 + 0.818 * v;
      const u = d * (0.069 - 0.012 * t + offset);
      const q = shape(u, t);
      q[2] += 0.009;
      return q;
    };
    s.patch(
      1,
      12,
      (u, v) => seam(v, u * 0.007),
      (_u, v) => tint(trim, 0.83 + 0.32 * v),
      Mat.Gilt,
      false,
      (_i, j) => (j === 12 ? J.chest : J.robe),
    );
  }
  const p = shape(0, 0.651);
  p[2] += 0.024;
  setting(s, p, 0.059, trim, colors[order][3], 4);
}

function collar(s: Sculpt, order: Order) {
  const [c, cloth, trim, glow] = colors[order];
  const royal = order === 'queen' || order === 'astronomer';
  const shaman = order === 'shaman';
  const shade = order === 'shade';
  if (!shade) setting(s, [0, 1.161, 0.222], royal ? 0.083 : 0.066, trim, glow, 4);
  const count = royal ? 7 : 4;
  for (const d of sides) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const axis: V = [d * 0.364, 0.287, 1];
      const root: V = [d * (0.067 + 0.185 * t), 1.364 - 0.031 * t, 0.172 - 0.092 * t];
      const tip: V = [d * (0.192 + 0.267 * t), 1.073 + 0.152 * t + 0.04 * sin(PI * t), 0.237 - 0.133 * t];
      const bend: V = [d * (0.083 + 0.277 * t), 1.297 + 0.074 * t, 0.294 - 0.142 * t];
      plume(
        s,
        root,
        bend,
        tip,
        royal ? 0.053 : 0.063,
        axis,
        tint(c, 1.24),
        i % 2 === 0 ? cloth : trim,
        shaman ? Mat.Leaf : shade ? Mat.Cloth : Mat.Feather,
      );
    }
    if (!royal) continue;
    for (let j = 0; j < 6; j++) {
      const x = d * (0.076 + j * 0.041);
      const z = 0.178 - 0.023 * j;
      const y = 1.293 + 0.086 * sin(j * 0.37);
      plume(
        s,
        [x, y, z],
        [x * 1.14, y + 0.086, z - 0.087],
        [x * 1.37, y + 0.12 + 0.032 * j, z - 0.243],
        0.066,
        [0, 0.36, 1],
        cloth,
        trim,
        Mat.Scale,
      );
    }
  }
}

function sleeve(s: Sculpt, order: Order) {
  const [c, cloth, trim, glow] = colors[order];
  const shade = order === 'shade',
    queen = order === 'queen',
    shaman = order === 'shaman';
  for (const [i, d] of sides.entries()) {
    const { shoulder, elbow, hand } = limb(0, d),
      mid = lerp(shoulder, elbow, 0.67);
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [d * 0.177, 1.362, 0.037, 0.089],
          [...shoulder, 0.132],
          [...mid, 0.119],
          [...elbow, 0.084],
          [d * 0.489, 0.933, -0.002, 0.058],
        ],
        cloth,
        Mat.Cloth,
        10,
        c,
      );
      form(
        s,
        [
          [1.196, 0.139, 0.153, d * 0.397, 0.04],
          [1.273, 0.176, 0.162, d * 0.363, 0.034],
          [1.397, 0.144, 0.139, d * 0.285, 0.021],
          [1.431, 0.09, 0.062, d * 0.235, 0],
        ],
        tint(c, 0.73),
        Mat.Cloth,
        10,
        cloth,
      );
      if (!shade) {
        for (let j = 0; j < (s.detail ? 7 : 3); j++) {
          const a = j * (s.detail ? 0.49 : 1.076);
          const x = 0.33 + 0.098 * sin(a),
            h = 1.341 + 0.045 * sin(a);
          const plumes = queen ? edge : shaman ? 0x487652 : order === 'necromancer' ? bone : trim;
          sweep(
            s,
            [
              [d * x, h, 0.114 * cos(a), 0.046],
              [d * (x + 0.042), h - 0.058, 0.157 * cos(a), 0.06],
              [d * (x + 0.123), h - 0.142, 0.176 * cos(a), 0.044],
              [d * (x + 0.14), h - 0.234, 0.212 * cos(a), 0],
            ],
            tint(plumes, 0.61),
            queen ? Mat.Fur : Mat.Cloth,
            6,
            plumes,
          );
        }
      } else {
        belt(s, [d * 0.358, 1.303, 0.032], 0.185, 0.173, 0.041, trim, Mat.Brass, -0.327 * d);
        if (s.detail)
          for (const j of [0, 1])
            fang(
              s,
              [d * (0.311 + 0.096 * j), 1.339, 0.009],
              [d * (0.348 + 0.133 * j), 1.426, 0.016],
              [d * (0.422 + 0.133 * j), 1.496, -0.054],
              0.042,
              edge,
              iron,
            );
      }
    });
    s.bind(J.elbow + i, () => {
      const a = lerp(elbow, hand, 0.32),
        b = lerp(elbow, hand, 0.716);
      const r = shade ? 0.089 : 0.146;
      sweep(
        s,
        [
          [...elbow, 0.083],
          [...a, 0.103],
          [...b, r],
          [...hand, r * 0.593],
        ],
        c,
        Mat.Cloth,
        10,
        cloth,
      );
      s.rod(b, lerp(b, hand, 0.312), r * 1.082, trim, Mat.Brass, r * 1.072, 9, true);
      if (s.detail && !shade)
        rag(s, [b[0] + d * 0.031, b[1], b[2] - 0.047], 0.131, 0.341, cloth, -0.053, 0.218, d * 0.798);
    });
    s.bind(J.palm + i, () =>
      s.group(T(...hand), () => {
        const flesh = queen ? 0xb7e6ff : order === 'necromancer' ? bone : shaman ? 0x95745a : 0x35263f;
        s.oval(O, [0.088, 0.094, 0.097], tint(flesh, 0.56), Mat.Skin, 8, 5, true, flesh);
        if (s.detail)
          for (let k = 0; k < 4; k++) {
            const x = (k - 1.42) * 0.039;
            if (d < 0 && !shade) {
              sweep(
                s,
                [
                  [x, -0.021, 0.029, 0.021],
                  [x * 1.18, -0.043, 0.114, 0.021],
                  [x * 1.43, 0.017, 0.155, 0.018],
                  [x * 1.212, 0.094, 0.159, 0],
                ],
                tint(flesh, 0.74),
                Mat.Skin,
                6,
                flesh,
              );
            } else {
              sweep(
                s,
                [
                  [d * 0.051, x, -0.016, 0.023],
                  [d * 0.076, x, 0.041, 0.023],
                  [d * 0.003, x, 0.085, 0.024],
                  [-d * 0.045, x, 0.048, 0.015],
                ],
                tint(flesh, 0.69),
                Mat.Skin,
                6,
                flesh,
              );
            }
          }
        if (d < 0 && !shade) {
          s.crystal([0, 0.164, 0.099], 0.086, 0.199, glow, Mat.Crystal);
          if (s.detail) s.hoop([0, 0.128, 0.09], 0.103, 0.011, trim, Mat.Brass, 12, 4);
        }
      }),
    );
  }
}
function hood(s: Sculpt, order: Order) {
  const [c, cloth, trim, glow] = colors[order];
  const shade = order === 'shade';
  form(
    s,
    [
      [1.324, 0.264, 0.216, 0, -0.032],
      [1.409, 0.281, 0.228, 0, -0.028],
      [1.559, 0.239, 0.237, 0, 0.015],
      [1.703, 0.234, 0.224, 0, 0.027],
      [1.814, 0.183, 0.194, 0, -0.004],
      [1.891, 0.105, 0.144, 0, -0.093],
      [1.936, 0.054, 0.096, 0, -0.195],
      [1.916, 0.001, 0.001, 0, -0.29],
    ],
    tint(c, 0.693),
    Mat.Cloth,
    14,
    cloth,
    ([x, y, z], a, t) => [x * (1 + 0.043 * sin(a * 7)), y - 0.045 * cos(a) * sin(PI * t), z],
  );
  s.oval([0, 1.614, 0.144], [0.208, 0.206, 0.161], black, Mat.Paint, 12, 8);
  if (s.detail) {
    setting(s, [0, 1.808, 0.294], 0.052, trim, glow, 4);
    for (const d of sides) {
      sweep(
        s,
        [
          [0, 1.796, 0.297, 0.008],
          [d * 0.098, 1.779, 0.269, 0.008],
          [d * 0.17, 1.716, 0.226, 0.007],
          [d * 0.205, 1.613, 0.238, 0.005],
        ],
        trim,
        Mat.Gilt,
        6,
        cloth,
      );
      if (shade) {
        plume(
          s,
          [d * 0.183, 1.457, 0.092],
          [d * 0.394, 1.356, -0.303],
          [d * 0.406, 0.826, -0.617],
          0.117,
          [d * 0.47, 0, -1],
          cloth,
          c,
          Mat.Cloth,
        );
        plume(
          s,
          [d * 0.104, 1.373, -0.128],
          [d * 0.252, 1.299, -0.386],
          [d * 0.175, 0.652, -0.512],
          0.142,
          [0, 0, -1],
          cloth,
          c,
          Mat.Cloth,
        );
      }
    }
  }
  for (const d of sides) {
    sweep(
      s,
      [
        [d * 0.219, 1.412, 0.107, 0.068],
        [d * 0.207, 1.564, 0.198, 0.064],
        [d * 0.193, 1.697, 0.192, 0.043],
        [d * 0.119, 1.768, 0.215, 0.044],
        [0, 1.793, 0.238, 0.069],
      ],
      tint(c, 0.644),
      Mat.Cloth,
      9,
      cloth,
    );
    if (s.detail)
      sweep(
        s,
        [
          [d * 0.181, 1.444, 0.19, 0.012],
          [d * 0.167, 1.558, 0.242, 0.011],
          [d * 0.166, 1.685, 0.23, 0.012],
          [d * 0.112, 1.749, 0.264, 0.011],
          [0, 1.766, 0.301, 0.014],
        ],
        trim,
        Mat.Brass,
        6,
        trim,
      );
    if (shade)
      fang(
        s,
        [d * 0.142, 1.737, 0.015],
        [d * 0.238, 1.811, -0.071],
        [d * 0.296, 1.997, -0.183],
        0.067,
        0xb63b2c,
        iron,
      );
  }
  mask(s, order);
}
function medicine(s: Sculpt) {
  // The shaman's mask is an antlered skull with an asymmetric charm cord.
  form(
    s,
    [
      [1.384, 0.089, 0.073, 0, 0.19],
      [1.468, 0.121, 0.113, 0, 0.139],
      [1.607, 0.193, 0.165, 0, 0.079],
      [1.724, 0.191, 0.164, 0, 0.052],
      [1.809, 0.128, 0.112, 0, 0.021],
      [1.839, 0.024, 0.051, 0, -0.038],
    ],
    0x624336,
    Mat.Fur,
    14,
    0xb79361,
  );
  form(
    s,
    [
      [1.422, 0.038, 0.034, 0, 0.32],
      [1.465, 0.074, 0.071, 0, 0.293],
      [1.561, 0.101, 0.091, 0, 0.245],
      [1.69, 0.176, 0.071, 0, 0.202],
      [1.761, 0.078, 0.046, 0, 0.187],
    ],
    0xb38a5c,
    Mat.Stone,
    11,
    bone,
  );
  for (const d of sides) {
    s.oval([d * 0.1, 1.625, 0.255], [0.067, 0.059, 0.044], black, Mat.Paint, 9, 5);
    fieryEye(s, [d * 0.101, 1.63, 0.297], 0.044, 0.02, d, colors.shaman[3], 0.237, 0.416);
    s.oval([d * 0.029, 1.468, 0.361], [0.016, 0.029, 0.013], black, Mat.Paint, 7, 5);
    sweep(
      s,
      [
        [d * 0.108, 1.706, 0.031, 0.072],
        [d * 0.241, 1.753, 0.051, 0.056],
        [d * 0.336, 1.805, 0.009, 0.043],
        [d * 0.427, 1.938, -0.029, 0.026],
        [d * 0.414, 2.127, 0.059, 0],
      ],
      0x542a21,
      Mat.Wood,
      9,
      ochre,
    );
    fang(
      s,
      [d * 0.258, 1.766, 0.054],
      [d * 0.289, 1.88, 0.113],
      [d * 0.227, 2.012, 0.191],
      0.041,
      bone,
      ochre,
    );
    fang(
      s,
      [d * 0.371, 1.865, -0.021],
      [d * 0.492, 1.91, -0.037],
      [d * 0.573, 2.004, -0.115],
      0.039,
      bone,
      ochre,
    );
    if (s.detail) {
      for (let i = 0; i < 5; i++) {
        const x = 0.164 + 0.01 * cos(i * 2),
          y = 1.687 - i * 0.062;
        sweep(
          s,
          [
            [d * x, y, 0.073, 0.039],
            [d * (x + 0.067), y - 0.016, 0.077, 0.049],
            [d * (x + 0.146), y - 0.218, 0.027, 0],
          ],
          0x715034,
          Mat.Fur,
          7,
          0xf5c587,
        );
      }
      if (d < 0) {
        loop(s, [d * 0.393, 1.803, 0.013], 0.054, bronze);
        s.crystal([d * 0.393, 1.709, 0.017], 0.023, 0.085, colors.shaman[3], Mat.Light);
      }
    }
  }
}
function iceLocks(s: Sculpt, d: number) {
  // Frosted temple waves taper in front of the mantle.
  for (let i = 0; i < 6; i++) {
    const t = i / 5,
      k = sin(i * 2.39);
    const r = 0.032 + 0.012 * cos(i * 2.1);
    sweep(
      s,
      [
        [d * (0.034 + 0.028 * t), 1.757, 0.068 - t * 0.078, 0.027],
        [d * (0.097 + 0.047 * t), 1.742 + 0.024 * k, 0.155 - 0.068 * t, r],
        [d * (0.157 + 0.077 * t), 1.641 + 0.019 * k, 0.122 - 0.049 * t, 0.037],
        [d * (0.151 + 0.091 * t), 1.511, 0.137 - 0.062 * t, 0.036],
        [d * (0.197 + 0.071 * t), 1.424, 0.198 - 0.032 * t, 0.028],
        [d * (0.226 + 0.094 * t), 1.321 + 0.037 * k, 0.238 - 0.038 * t, 0.022],
        [d * (0.188 + 0.116 * t), 1.158 + 0.09 * t + 0.048 * k, 0.263 - 0.04 * t, 0],
      ],
      tint(0x97c6eb, 0.853 + 0.121 * k),
      Mat.Hair,
      9,
      i % 2 ? edge : 0xe9fdff,
    );
  }
  sweep(
    s,
    [
      [d * 0.014, 1.638, 0.198, 0.006],
      [d * 0.073, 1.669, 0.199, 0.012],
      [d * 0.136, 1.698, 0.129, 0.006],
    ],
    0x5577a2,
    Mat.Gilt,
    7,
    edge,
  );
}
function iceQueen(s: Sculpt) {
  const ice = 0xb3e7ea;
  form(
    s,
    [
      [1.444, 0.043, 0.054, 0, 0.128],
      [1.476, 0.094, 0.089, 0, 0.117],
      [1.535, 0.135, 0.117, 0, 0.101],
      [1.599, 0.157, 0.141, 0, 0.081],
      [1.66, 0.157, 0.139, 0, 0.061],
      [1.764, 0.124, 0.129, 0, 0.027],
      [1.798, 0.046, 0.09, 0, 0.008],
    ],
    0x497e9e,
    Mat.Skin,
    18,
    ice,
  );
  for (const d of sides) {
    if (s.detail) iceLocks(s, d);
    fieryEye(s, [d * 0.071, 1.59, 0.208], 0.042, 0.016, d, 0x88eaff, 0.17, 0.296, 0x92d0ea);
    sweep(
      s,
      [
        [d * 0.027, 1.626, 0.216, 0.006],
        [d * 0.088, 1.644, 0.192, 0.013],
        [d * 0.143, 1.639, 0.147, 0],
      ],
      0x224461,
      Mat.Hair,
      6,
      0x43688a,
    );
    sweep(
      s,
      [
        [d * 0.103, 1.701, 0.063, 0.071],
        [d * 0.196, 1.594, 0.078, 0.083],
        [d * 0.163, 1.423, 0.171, 0.061],
        [d * 0.229, 1.286, 0.219, 0.044],
        [d * 0.21, 1.139, 0.274, 0],
      ],
      edge,
      Mat.Hair,
      11,
      0xe3f6fe,
    );
    for (let j = 0; j < (s.detail ? 7 : 3); j++) {
      const h = 0.811 + 0.122 * sin(2.319 * j),
        x = 0.018 * j;
      sweep(
        s,
        [
          [d * x, 1.736, -0.009, 0.061],
          [d * (x + 0.044), 1.471, -0.151, 0.079],
          [d * (x + 0.086), 1.126, -0.326, 0.054],
          [d * (x + 0.169), h, -0.412, 0.038],
          [d * (x + 0.11), h - 0.137, -0.376, 0],
        ],
        edge,
        Mat.Hair,
        8,
        0x74c9e6,
      );
    }
  }
  sweep(
    s,
    [
      [0, 1.594, 0.214, 0.014],
      [0, 1.554, 0.237, 0.018],
      [0, 1.543, 0.224, 0.01],
    ],
    0x6da9c9,
    Mat.Skin,
    9,
    ice,
  );
  sweep(
    s,
    [
      [-0.042, 1.515, 0.211, 0],
      [0, 1.509, 0.213, 0.009],
      [0.042, 1.515, 0.211, 0],
    ],
    0x263e69,
    Mat.Skin,
    6,
    0x265077,
  );
  if (s.detail) setting(s, [0, 1.671, 0.203], 0.031, edge, 0x52d5fa, 4);
  for (let j = -3; j <= 3; j++)
    s.group(T(0.051 * j, 1.753, 0.085 + 0.091 * cos(j * 0.64), 0, -0.174, -0.239 * j), () => {
      s.crystal(
        O,
        0.044,
        0.341 - 0.032 * abs(j),
        j % 2 ? edge : 0x79f6ff,
        j % 2 ? Mat.Metal : Mat.Crystal,
        5,
      );
    });
}
function blades(s: Sculpt) {
  for (const [i, d] of sides.entries())
    s.bind(J.palm + i, () =>
      s.group(T(...limb(0, d).hand, d * 0.548, 0.758, -d * 0.77), () => {
        s.rod([0, -0.176, 0], [0, 0.167, 0], 0.029, iron, Mat.Metal);
        s.rod([-0.122, 0.102, 0], [0.122, 0.132, 0], 0.023, bronze, Mat.Brass);
        s.lathe(
          O,
          [
            [0.139, 0.062, 0.025],
            [0.354, 0.082, 0.039, d * 0.038],
            [0.564, 0.053, 0.026, d * 0.108],
            [0.761, 0.001, 0.001, d * 0.088],
          ],
          steel,
          Mat.Metal,
          4,
          false,
          true,
          edge,
        );
        sweep(
          s,
          [
            [0, 0.163, 0.026, 0.008],
            [d * 0.049, 0.364, 0.038, 0.012],
            [d * 0.103, 0.575, 0.024, 0],
          ],
          ember,
          Mat.Light,
          4,
          fire,
        );
      }),
    );
}
export function occult(s: Sculpt, order: Order) {
  drape(s, order);
  sleeve(s, order);
  s.bind(J.head, () => {
    if (order === 'shaman') medicine(s);
    else if (order === 'queen') iceQueen(s);
    else if (order !== 'astronomer') hood(s, order);
  });
  if (order === 'shade') blades(s);
  if (order === 'rift')
    s.bind(J.orbit, () => {
      for (let k = 0; k < 3; k++) {
        const a = (TAU * k) / 3;
        s.group(T(0.558 * sin(a), 1.077, 0.558 * cos(a), a, -0.146), () => {
          s.crystal(O, 0.063, 0.286, 0xbf4aff, Mat.Crystal);
          if (s.detail)
            s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, 0.144, 0.012, bronze, Mat.Brass, 12, 4));
        });
      }
    });
}

function mask(s: Sculpt, order: Order) {
  const [, cloth, trim, glow] = colors[order];
  const shade = order === 'shade',
    skull = order === 'necromancer';
  if (skull) {
    form(
      s,
      [
        [1.421, 0.068, 0.051, 0, 0.259],
        [1.479, 0.083, 0.061, 0, 0.249],
        [1.557, 0.119, 0.078, 0, 0.236],
        [1.625, 0.154, 0.068, 0, 0.241],
        [1.703, 0.123, 0.064, 0, 0.232],
        [1.762, 0.078, 0.073, 0, 0.21],
      ],
      0x947553,
      Mat.Stone,
      14,
      bone,
    );
    for (const d of sides) {
      s.oval([d * 0.066, 1.618, 0.298], [0.051, 0.045, 0.02], black, Mat.Paint, 8, 5);
      fieryEye(s, [d * 0.067, 1.619, 0.313], 0.031, 0.016, d, glow, 0.317, 0.113);
      sweep(
        s,
        [
          [d * 0.024, 1.644, 0.297, 0.017],
          [d * 0.067, 1.664, 0.29, 0.028],
          [d * 0.131, 1.686, 0.248, 0.01],
        ],
        ochre,
        Mat.Stone,
        8,
        bone,
      );
      sweep(
        s,
        [
          [d * 0.11, 1.593, 0.286, 0.023],
          [d * 0.116, 1.552, 0.277, 0.034],
          [d * 0.074, 1.515, 0.292, 0.021],
        ],
        bone,
        Mat.Stone,
        7,
        ochre,
      );
    }
    s.tri([-0.024, 1.542, 0.316], [0, 1.602, 0.318], [0.024, 1.542, 0.318], black);
    if (s.detail)
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.021;
        s.rod(
          [x, 1.496, 0.31 - 0.003 * abs(i)],
          [x * 0.932, 1.43 - 0.014 * sin(i * 3), 0.313 - 0.005 * abs(i)],
          0.011,
          bone,
          Mat.Stone,
          0.006,
          5,
          true,
        );
      }
  } else if (shade) {
    for (const d of sides) fieryEye(s, [d * 0.077, 1.649, 0.284], 0.054, 0.021, d, glow, 0.357, 0.276);
    for (let k = 0; k < 3; k++) {
      form(
        s,
        [
          [1.382 + 0.063 * k, 0.227, 0.161, 0, 0.071],
          [1.447 + 0.066 * k, 0.224, 0.214, 0, 0.11],
          [1.48 + 0.064 * k, 0.219, 0.201, 0, 0.095],
        ],
        tint(cloth, 0.56),
        Mat.Cloth,
        12,
        tint(cloth, 1.34),
        ([x, y, z], a) => [x, y + 0.048 * sin(a + k), z],
      );
    }
  } else {
    s.oval([0, 1.616, 0.269], [0.139, 0.166, 0.064], 0x161225, Mat.Paint, 10, 7);
    fieryEye(s, [0, 1.631, 0.343], 0.083, 0.041, 0, glow);
    for (const d of sides) {
      sweep(
        s,
        [
          [d * 0.022, 1.54, 0.339, 0.002],
          [d * 0.101, 1.563, 0.303, 0.019],
          [d * 0.142, 1.642, 0.28, 0.014],
          [d * 0.087, 1.72, 0.298, 0.012],
          [0, 1.731, 0.325, 0],
        ],
        trim,
        Mat.Brass,
        6,
        gold,
      );
      if (s.detail)
        for (let j = 0; j < 3; j++)
          s.crystal(
            [d * (0.034 + 0.03 * j), 1.501 + 0.023 * j, 0.317 - 0.016 * j],
            0.012,
            0.112 - 0.023 * j,
            trim,
            Mat.Brass,
            4,
          );
    }
  }
}
