import { plume, setting } from '../core/relief';
import { EnemyId } from '../../../../packages/content/ids';
/** The ash clan. A narrow, forward-set head and mobile jaw leave room for
 * a charge. An asymmetric harness carries each raider's scavenged equipment. */
import { type Sculpt, type V, T, O, PI, TAU, Mat, sides, sin, cos, abs, tint, blend } from '../core/sculpt';
import {
  Joint as J,
  black,
  leather,
  tan,
  bronze,
  gold,
  steel,
  edge,
  iron,
  bone,
  ochre,
  red,
  scarlet,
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
  sliver,
  ironBuckle,
} from './bestiary-sculpt';

export const ashClan = (id: number) =>
  id === EnemyId.Grunt ||
  id === EnemyId.Brute ||
  id === EnemyId.Saboteur ||
  id === EnemyId.Sapper ||
  id === EnemyId.StormDrummer;
const soot = 0x211d29,
  bruise = 0x69312e,
  moss = 0x607a42,
  ash = 0xa04732;

function ear(s: Sculpt, d: number, big: boolean, c: number) {
  const f = big ? 0.82 : 1;
  const points: V[] = [
    [0.151, 0.04, 0.034],
    [0.196, 0.094, 0.02],
    [0.259, 0.094, 0.002],
    [0.448, 0.167, -0.122],
    [0.345, 0.044, -0.056],
    [0.278, -0.023, -0.01],
    [0.254, -0.046, 0.029],
    [0.201, -0.066, 0.054],
  ];
  const local = ([x, y, z]: V): V => [d * (0.155 + f * (x - 0.155)), y, z];
  const center = local([0.233, 0.034, 0.011]);
  const inner = points.map(([x, y, z]): V =>
    local([x * 0.714 + 0.067, y * 0.714 + 0.011, z * 0.714 + 0.028]),
  );
  const outer = points.map(local);
  const back = local([0.234, 0.024, -0.062]);
  for (const [i, p] of outer.entries()) {
    const j = (i + 1) % outer.length;
    s.tri(back, outer[j], p, tint(c, 0.73), Mat.Skin);
    if (s.detail) {
      s.quad(p, outer[j], inner[j], inner[i], tint(c, i <= 2 ? 1.19 : 1), Mat.Skin);
      s.tri(inner[i], inner[j], center, blend(c, 0x9a4938, 0.76), Mat.Skin);
    } else s.tri(p, outer[j], center, c, Mat.Skin);
  }
  if (!s.detail) return;
  sweep(
    s,
    [
      [d * 0.177, 0.019, 0.042, 0.022],
      [d * 0.231, 0.067, 0.041, 0.016],
      [d * (0.186 + 0.123 * f), 0.097, -0.014, 0.011],
      [d * (0.161 + 0.28 * f), 0.163, -0.112, 0],
    ],
    tint(c, 0.84),
    Mat.Skin,
    5,
    tint(c, 1.3),
  );
  if (d > 0 || big) {
    loop(s, local([0.227, -0.066, 0.045]), big ? 0.043 : 0.034, gold, d * 0.64);
    if (big) loop(s, local([0.273, -0.018, 0.001]), 0.029, bronze, d * 0.64);
  } else stud(s, local([0.229, -0.023, 0.047]), 0.02);
}

function crest(s: Sculpt, id: number, style: number) {
  const big = id === EnemyId.Brute;
  const light =
    style === 2
      ? 0xd4bf88
      : style === 1
        ? 0x927168
        : id === EnemyId.StormDrummer
          ? 0xc287fb
          : id === EnemyId.Grunt
            ? scarlet
            : id === EnemyId.Sapper
              ? 0xf9bd68
              : 0x69403b;
  const main =
    style === 2
      ? 0x915e37
      : style === 1
        ? 0x312337
        : id === EnemyId.StormDrummer
          ? 0x48306b
          : id === EnemyId.Grunt
            ? red
            : id === EnemyId.Sapper
              ? 0x973616
              : soot;
  const dark = tint(main, 0.54);
  if (big || style === 2) {
    // Tangled mane with horn growths curving clear of the ear.
    for (const d of sides) {
      sweep(
        s,
        [
          [d * 0.139, 0.124, -0.032, 0.073],
          [d * 0.215, 0.142, -0.105, 0.056],
          [d * 0.271, 0.223, -0.086, 0.034],
          [d * 0.274, 0.284, 0.001, 0],
        ],
        0x693e31,
        Mat.Stone,
        8,
        bone,
      );
      if (s.detail)
        for (let k = 0; k < 8; k++) {
          const u = k / 7;
          const x = 0.037 + 0.149 * u;
          sweep(
            s,
            [
              [d * x, 0.145 - u * 0.13, -0.028, 0.051],
              [d * x * 1.168, 0.178 - u * 0.18, -0.096, 0.051],
              [d * x * 1.2, 0.132 - u * 0.186, -0.197, 0.039],
              [d * x * 1.41, 0.092 - u * 0.249, -0.264 - 0.095 * cos(k * 4), 0],
            ],
            dark,
            Mat.Hair,
            6,
            light,
          );
        }
    }
  }
  if (style === 1 && s.detail) {
    for (const d of sides) {
      const x = d * 0.126;
      for (let i = 0; i < 3; i++) {
        sweep(
          s,
          [
            [x, 0.164 - i * 0.027, -0.058, 0.031],
            [x * 1.1, 0.113 - i * 0.023, -0.15, 0.048],
            [x * 1.14, 0.043 - i * 0.116, -0.184, 0.038],
            [x, 0.026 - i * 0.114, -0.224, 0],
          ],
          dark,
          Mat.Hair,
          6,
          light,
        );
      }
    }
    sweep(
      s,
      [
        [0, 0.127, -0.021, 0.067],
        [0, 0.227, -0.101, 0.062],
        [0, 0.285, -0.177, 0.038],
        [0, 0.293, -0.27, 0.064],
        [0, 0.21, -0.415, 0.057],
        [0, 0.126, -0.44, 0],
      ],
      main,
      Mat.Hair,
      8,
      light,
    );
    belt(s, [0, 0.233, -0.108], 0.065, 0.079, 0.049, bronze, Mat.Brass);
    return;
  }
  const count = s.detail ? 7 : 4;
  for (let j = 0; j < count; j++) {
    const t = j / count;
    const z = 0.101 - 0.333 * t;
    const h = 0.116 + 0.069 * sin(4.21 * t + 0.43) - t * t * 0.085;
    const lift = big ? 0.046 : 0.091;
    sweep(
      s,
      [
        [0, h - 0.038, z, 0.066, 0.059],
        [-0.016 * sin(j), h + 0.043, z - 0.024, 0.068, 0.036],
        [0.021 * sin(j * 2.7), h + 0.043 + lift, z - 0.085, 0.045, 0.021],
        [0.022 * sin(j * 1.5), h + 0.036 + lift + 0.034 * cos(j * 2), z - 0.123 - 0.054 * t, 0],
      ],
      dark,
      Mat.Hair,
      7,
      light,
    );
    if (s.detail)
      for (const d of sides) {
        sweep(
          s,
          [
            [d * 0.041, h - 0.021, z, 0.031],
            [d * 0.067, h + 0.037, z - 0.014, 0.029],
            [d * 0.081, h + lift * 0.77, z - 0.063, 0.022],
            [d * (0.042 + 0.043 * sin(j)), h + lift + 0.067 * sin(1.43 * j), z - 0.13, 0],
          ],
          main,
          Mat.Hair,
          5,
          light,
        );
      }
  }
}
function jaw(s: Sculpt, big: boolean, c: number) {
  const pale = blend(c, ochre, 0.54);
  form(
    s,
    [
      [-0.234, 0.046, 0.048, 0, 0.139],
      [-0.224, 0.106, 0.08, 0, 0.142],
      [-0.198, 0.138, 0.101, 0, 0.141],
      [-0.156, 0.159, 0.119, 0, 0.141],
      [-0.131, 0.155, 0.118, 0, 0.141],
      [-0.114, 0.143, 0.091, 0, 0.121],
    ],
    tint(c, 0.51),
    Mat.Skin,
    14,
    pale,
    ([x, y, z]) => [x, y + abs(x) * 0.241, z],
  );
  s.oval([0, -0.116, 0.161], [0.147, 0.04, 0.096], 0x361b21, Mat.Paint, 12, 5);
  for (const d of sides) {
    const w = big ? 0.124 : 0.119;
    fang(
      s,
      [d * w, -0.16, 0.205],
      [d * (w + 0.029), -0.118, 0.232],
      [d * (w + (big ? 0.057 : 0.022)), big ? 0.028 : -0.043, big ? 0.282 : 0.257],
      big ? 0.043 : 0.032,
    );
    if (s.detail) {
      for (let j = 0; j < 3; j++) {
        const x = 0.017 + j * 0.03;
        const h = -0.141 + x * 0.25;
        s.rod(
          [d * x, h, 0.251 - x * 0.14],
          [d * (x + 0.004), h + 0.025 + 0.012 * sin(6.7 * d + j * 3), 0.253 - x * 0.155],
          0.0145,
          tint(bone, 0.77),
          Mat.Stone,
          0.009,
          5,
        );
      }
      sweep(
        s,
        [
          [0.001 * d, -0.153, 0.257, 0.012],
          [d * 0.067, -0.145, 0.25, 0.012],
          [d * 0.118, -0.129, 0.226, 0.007],
          [d * 0.155, -0.074, 0.159, 0],
        ],
        tint(c, 0.66),
        Mat.Skin,
        5,
        bruise,
      );
    }
  }
  if (big) {
    loop(s, [0, -0.212, 0.237], 0.044, bronze);
    if (s.detail)
      for (let i = -3; i <= 3; i++) {
        const x = 0.027 * i,
          len = 0.103 - 0.016 * abs(i);
        sweep(
          s,
          [
            [x, -0.203, 0.206, 0.023],
            [x * 1.22, -0.23, 0.216, 0.019],
            [x * 0.86, -0.224 - len, 0.191, 0],
          ],
          soot,
          Mat.Hair,
          6,
          0x62382f,
        );
      }
  }
}
export function faceSpace(id: number) {
  const big = id === EnemyId.Brute;
  return T(
    0,
    big ? 1.602 : 1.619,
    big ? 0.302 : 0.246,
    0,
    0,
    0,
    big ? 1.13 : 1,
    big ? 1.04 : 1,
    big ? 1.035 : 1,
  );
}
function cheek(s: Sculpt, id: number, c: number, style: number, d: number, deep: number, pale: number) {
  const big = id === EnemyId.Brute;
  // Heavy supraorbital ridges and high zygomatic arches separate the
  // eye sockets. Paint follows the face around the corner of each cheek.
  sweep(
    s,
    [
      [d * 0.009, 0.046, 0.174, 0.028],
      [d * 0.047, 0.053, 0.186, 0.039, 0.037],
      [d * 0.124, 0.077, 0.156, 0.042, 0.034],
      [d * 0.162, 0.082, 0.117, 0.034],
      [d * 0.185, 0.116, 0.044, 0],
    ],
    deep,
    Mat.Skin,
    9,
    tint(c, 1.21),
  );
  sweep(
    s,
    [
      [d * 0.006, 0.047, 0.189, 0.007],
      [d * 0.069, 0.059, 0.219, 0.009],
      [d * 0.134, 0.079, 0.18, 0.011],
      [d * 0.161, 0.085, 0.131, 0],
    ],
    c,
    Mat.Skin,
    6,
    pale,
  );
  sweep(
    s,
    [
      [d * 0.04, -0.033, 0.169, 0.02],
      [d * 0.103, -0.046, 0.164, 0.03],
      [d * 0.163, -0.025, 0.136, 0.04],
      [d * 0.197, -0.017, 0.086, 0.029],
      [d * 0.184, 0.017, 0.041, 0],
    ],
    deep,
    Mat.Skin,
    7,
    tint(c, 1.32),
  );
  const paint =
    style === 1
      ? bone
      : style === 2
        ? 0x2d233b
        : big
          ? 0x362231
          : id === EnemyId.StormDrummer
            ? 0x594076
            : 0xa52b22;
  s.quad(
    [d * 0.088, -0.032, 0.197],
    [d * 0.138, -0.019, 0.194],
    [d * 0.151, -0.049, 0.183],
    [d * 0.119, -0.078, 0.195],
    paint,
    Mat.Paint,
  );
  s.tri([d * 0.144, -0.016, 0.185], [d * 0.17, -0.004, 0.166], [d * 0.169, -0.072, 0.154], paint);
  if (d === 1) {
    s.quad(
      [0.106, 0.139, 0.129],
      [0.122, 0.132, 0.114],
      [0.117, 0.067, 0.197],
      [0.101, 0.062, 0.197],
      bronze,
      Mat.Skin,
    );
    sliver(s, [0.105, 0.061, 0.202], [0.099, 0.028, 0.199], 0.012, bruise, Mat.Skin);
  }
}

function clanMarks(s: Sculpt, id: number, c: number) {
  const big = id === EnemyId.Brute;
  const drummer = id === EnemyId.StormDrummer;
  const trim = drummer ? 0xc7a3ff : big ? 0xd5a069 : ochre;
  const color = id === EnemyId.Sapper ? fire : drummer ? 0xcf9aff : ember;
  for (const d of sides) {
    // Worn edge of the ear, thorn-like locks swept back along the temple.
    sweep(
      s,
      [
        [d * 0.151, 0.037, 0.068, 0.019],
        [d * 0.204, 0.068, 0.084, 0.012],
        [d * 0.272, 0.083, 0.041, 0.008],
        [d * 0.336, 0.116, 0.021, 0],
      ],
      tint(c, 0.77),
      Mat.Skin,
      7,
      tint(c, 1.35),
    );
    for (let i = 0; i < 3; i++) {
      const y = 0.096 - i * 0.042;
      plume(
        s,
        [d * 0.119, y, 0.016],
        [d * (0.187 + i * 0.013), y + 0.044, -0.128],
        [d * (0.192 + i * 0.027), y - 0.034 - i * 0.043, -0.224],
        0.044,
        [d, 0.76, 0.41],
        tint(c, 0.31),
        big ? 0x804533 : tint(c, 0.881),
        Mat.Hair,
      );
    }
    if (id !== EnemyId.Saboteur) {
      sweep(
        s,
        [
          [d * 0.024, 0.032, 0.183, 0.005],
          [d * 0.086, 0.049, 0.209, 0.012],
          [d * 0.139, 0.076, 0.169, 0.009],
          [d * 0.173, 0.072, 0.11, 0],
        ],
        tint(c, 0.23),
        Mat.Hair,
        7,
        tint(c, 0.49),
      );
    }
    if (d > 0 || big) setting(s, [d * 0.219, -0.009, 0.072], 0.026, trim, color, 4);
  }
  if (drummer || big) setting(s, [0, 0.118, 0.159], 0.035, trim, color, 5);
}

function face(s: Sculpt, id: number, c: number, style: number) {
  const big = id === EnemyId.Brute;
  const deep = tint(c, 0.47),
    pale = blend(c, 0xe6cc83, 0.3);
  s.bind(J.head, () =>
    s.group(faceSpace(id), () => {
      form(
        s,
        [
          [-0.173, 0.103, 0.119, 0, 0.034],
          [-0.121, 0.164, 0.161, 0, 0.027],
          [-0.054, 0.191, 0.19, 0, 0.015],
          [0.014, 0.203, 0.174],
          [0.102, 0.191, 0.164],
          [0.158, 0.156, 0.122, 0, -0.024],
          [0.189, 0.109, 0.106, 0, -0.031],
          [0.198, 0.026, 0.067, 0, -0.05],
        ],
        (u, t) => tint(c, 0.56 + 0.52 * t + 0.11 * cos(u * TAU)),
        Mat.Skin,
        16,
        undefined,
        ([x, y, z], a) => [x, y, z + (z > 0 ? 0.02 * sin(a * 3) ** 2 : 0)],
      );
      for (const d of sides) {
        ear(s, d, big, c);
        if (id !== EnemyId.Saboteur)
          fieryEye(s, [d * 0.091, 0.002, 0.171], 0.054, 0.021, d, big ? ember : fire, 0.312, 0.369, c);
        if (s.detail) {
          cheek(s, id, c, style, d, deep, pale);
        }
        // The upper lip is a paired muscle, with a central crease.
        sweep(
          s,
          [
            [d * 0.001, -0.08, 0.214, 0.037, 0.039],
            [d * 0.047, -0.077, 0.205, 0.038, 0.049],
            [d * 0.104, -0.068, 0.183, 0.034, 0.049],
            [d * 0.148, -0.079, 0.148, 0.018, 0.028],
          ],
          pale,
          Mat.Skin,
          8,
          c,
        );
      }
      form(
        s,
        [
          [-0.096, 0.022, 0.025, 0, 0.253],
          [-0.086, 0.041, 0.039, 0, 0.249],
          [-0.078, 0.046, 0.035, 0, 0.259],
          [-0.057, 0.069, 0.048, 0, 0.235],
          [-0.043, 0.061, 0.049, 0, 0.229],
          [-0.031, 0.055, 0.048, 0, 0.219],
          [0.033, 0.032, 0.046, 0, 0.187],
          [0.081, 0.046, 0.029, 0, 0.164],
        ],
        deep,
        Mat.Skin,
        12,
        pale,
      );
      if (s.detail) {
        for (const d of sides) {
          s.oval([d * 0.052, -0.057, 0.24], [0.031, 0.023, 0.027], c, Mat.Skin, 7, 4, true, pale);
          s.oval([d * 0.046, -0.071, 0.263], [0.017, 0.009, 0.008], soot, Mat.Paint, 6, 3);
        }
        if (big) loop(s, [0, -0.102, 0.288], 0.031, gold);
      }
      if (id === EnemyId.Saboteur) {
        belt(s, [0, 0.022, 0], 0.213, 0.19, 0.061, leather);
        for (const d of sides) {
          s.group(T(d * 0.096, 0.017, 0.175, 0.332 * d, PI / 2), () => {
            s.cylinder(O, 0.103, 0.082, iron, Mat.Metal, 12, 0.091, true);
            s.cylinder([0, 0.045, 0], 0.096, 0.021, bronze, Mat.Brass, 12, 0.089, true);
            s.oval([0, 0.057, 0], [0.072, 0.026, 0.072], s.detail ? 0x521925 : ember, Mat.Crystal, 12, 6);
            if (s.detail) {
              s.hoop([0, 0.062, 0], 0.072, 0.012, iron, Mat.Metal, 12, 4);
              s.hoop([0, 0.081, 0], 0.039, 0.006, ember, Mat.Light, 12, 4);
              s.bind(J.gaze, () => s.oval([0, 0.079, 0], [0.015, 0.009, 0.029], fire, Mat.Light, 9, 4));
              s.oval([-0.036, 0.085, -0.021], [0.011, 0.007, 0.011], bone, Mat.Light, 5, 4);
            }
          });
        }
      }
      crest(s, id, style);
      if (s.detail) clanMarks(s, id, c);
    }),
  );
  s.bind(J.jaw, () => s.group(faceSpace(id), () => jaw(s, big, c)));
}

/** A staggered stance in bind space. Knee, ankle and wrist pivots are
 * shared by the march and the attack controller. */
export function limb(id: number, d: number) {
  const h = id === EnemyId.Brute;
  const hip: V = [d * (h ? 0.172 : 0.126), 0.73, -0.091];
  const knee: V = [d * (h ? 0.269 : 0.211), 0.404, 0.127 - d * 0.046];
  const ankle: V = [d * (h ? 0.331 : 0.239), 0.117, -0.038 - d * 0.094];
  const shoulder: V = [d * (h ? 0.43 : 0.317), 1.321, 0.04];
  const elbow: V = [d * (h ? 0.621 : 0.49), 0.985, -0.012];
  const hand: V = [d * (h ? 0.64 : 0.455), h ? 0.714 : 0.797, h ? 0.332 : 0.288];
  return { hip, knee, ankle, shoulder, elbow, hand };
}
export function marchLegs(s: Sculpt, id: number, pants: number, cloth: number, plate = false) {
  const big = id === EnemyId.Brute;
  for (const [i, d] of sides.entries()) {
    const { hip, knee, ankle } = limb(id, d);
    const [x, y, z] = knee,
      [ax, ay, az] = ankle;
    const r = big ? 0.139 : 0.103;
    s.bind(J.leg + i, () => {
      sweep(
        s,
        [
          [...hip, r * 1.14],
          [x * 0.813, 0.655, 0.003 - d * 0.018, r * 1.302, r * 1.4],
          [x * 0.92, 0.528, z * 0.78, r * 1.23, r * 1.19],
          [...knee, r * 0.904],
          [x, y - 0.051, z, r * 0.77],
        ],
        tint(pants, 0.667),
        Mat.Cloth,
        11,
        tint(pants, 1.14),
      );
      if (s.detail)
        for (let k = 0; k < 2; k++)
          belt(
            s,
            [x * (0.96 - 0.034 * k), 0.465 + 0.048 * k, z * (0.921 - 0.17 * k)],
            r * (1.186 + 0.155 * k),
            r * (1.224 + 0.154 * k),
            0.034,
            k ? leather : cloth,
            Mat.Cloth,
            d * (0.152 - 0.21 * k),
          );
    });
    s.bind(J.knee + i, () => {
      sweep(
        s,
        [
          [...knee, r * 0.98],
          [x * 1.06, 0.321, z * 0.716 + az * 0.284, r * 1.133, r * 1.146],
          [ax * 0.96, 0.211, z * 0.284 + az * 0.716, r * 0.89],
          [...ankle, r * 0.759],
        ],
        tint(leather, 1.28),
        Mat.Cloth,
        10,
        tint(pants, 0.81),
      );
      if (plate || d < 0 || big) {
        s.group(T(x, y, z + r * 0.677, -0.101 * d, 0.29), () => {
          form(
            s,
            [
              [-0.223, r * 0.454, r * 0.16, 0, -0.139],
              [-0.059, r * 1.074, r * 0.569, 0, 0.017],
              [0.028, r * 1.04, r * 0.705, 0, 0.022],
              [0.102, r * 0.404, r * 0.196],
            ],
            iron,
            Mat.Metal,
            8,
            steel,
          );
          if (s.detail) {
            sliver(s, [-r * 0.241, 0.068, r * 0.837], [r * 0.11, -0.18, -0.046], r * 0.473, edge);
            stud(s, [d * r * 0.417, -0.017, r * 0.839]);
          }
        });
      } else s.oval([x, y, z], [r * 0.959, r * 1.08, r * 1.012], leather, Mat.Cloth, 9, 5);
      if (s.detail) {
        const q = 0.31;
        for (const t of [q, 0.806])
          belt(
            s,
            [ax * (1 - t) + x * t, ay * (1 - t) + y * t, az * (1 - t) + z * t],
            r * (0.94 + 0.224 * t),
            r * (1.02 + 0.278 * t),
            0.04,
            t === q ? tan : leather,
            Mat.Cloth,
            0.104 * d,
          );
      }
    });
    s.bind(J.ankle + i, () => {
      s.group(T(ax, 0, az, d * 0.232, 0, 0, big ? 1.27 : 1, 1, big ? 1.13 : 1), () => {
        form(
          s,
          [
            [0.012, 0.108, 0.174, 0, 0.074],
            [0.046, 0.117, 0.192, 0, 0.076],
            [0.092, 0.12, 0.184, 0, 0.079],
            [0.143, 0.102, 0.127, 0, 0.03],
            [0.197, 0.084, 0.093, 0, -0.012],
          ],
          soot,
          Mat.Cloth,
          12,
          tint(leather, 1.183),
        );
        if (s.detail) {
          belt(s, [0, 0.029, 0.076], 0.119, 0.193, 0.055, black, Mat.Metal);
          form(
            s,
            [
              [0.041, 0.098, 0.104, 0, 0.17],
              [0.082, 0.107, 0.116, 0, 0.164],
              [0.12, 0.093, 0.076, 0, 0.162],
              [0.137, 0.034, 0.018, 0, 0.142],
            ],
            iron,
            Mat.Metal,
            10,
            steel,
          );
          belt(s, [0, 0.154, -0.011], 0.1, 0.099, 0.034, tan, Mat.Cloth, 0.094 * d);
          stud(s, [d * 0.063, 0.122, 0.184], 0.014);
        }
      });
    });
  }
}
function pectorals(s: Sculpt, c: number) {
  for (const d of sides) {
    // Separate pectoral planes and a sloping trapezius, with a value change
    // along the bottom to ground them on the rib cage.
    sweep(
      s,
      [
        [0.011 * d, 1.266, 0.201, 0.094, 0.035],
        [0.099 * d, 1.271, 0.212, 0.12, 0.083],
        [0.224 * d, 1.279, 0.178, 0.113, 0.073],
        [0.298 * d, 1.348, 0.09, 0.024, 0.021],
      ],
      tint(c, 0.877),
      Mat.Skin,
      10,
      tint(c, 1.17),
    );
    sweep(
      s,
      [
        [d * 0.068, 1.456, 0.09, 0.084],
        [d * 0.167, 1.42, 0.054, 0.091],
        [d * 0.312, 1.333, 0.019, 0.071],
      ],
      tint(c, 0.846),
      Mat.Skin,
      8,
      c,
    );
    if (s.detail)
      for (let j = 0; j < 3; j++) {
        const y = 1.094 - 0.083 * j;
        const z = 0.157 - 0.027 * j;
        s.oval([d * 0.058, y, z], [0.064, 0.061, 0.041], tint(c, 0.647), Mat.Skin, 7, 5, true, c);
      }
  }
}

function torso(s: Sculpt, id: number, c: number, cloth: number) {
  const big = id === EnemyId.Brute,
    scale = big ? 1.298 : 1;
  const pants = big ? 0x362033 : 0x493033;
  marchLegs(s, id, pants, cloth);
  s.bind(J.chest, () =>
    s.group(T(0, 0, 0, 0, 0, 0, scale, 1, big ? 1.24 : 1), () => {
      const large = big ? 0.306 : 0.256;
      // The chest leans over the hips, and the neck emerges ahead of it.
      form(
        s,
        [
          [0.592, 0.161, 0.127, 0, -0.081],
          [0.656, 0.239, 0.167, 0, -0.08],
          [0.837, 0.192, 0.153, 0, -0.061],
          [0.993, 0.214, 0.171, 0, -0.037],
          [1.113, large, 0.19, 0, -0.019],
          [1.205, large * 1.17, 0.23, 0, 0.017],
          [1.328, 0.329, 0.218, 0, 0.014],
          [1.41, 0.258, 0.177, 0, 0.014],
          [1.493, 0.158, 0.147, 0, 0.031],
          [1.581, 0.089, 0.073, 0, 0.112],
        ],
        (u, t) => tint(t < 0.266 ? pants : c, 0.59 + 0.311 * sin(PI * t) + 0.124 * cos(u * TAU)),
        Mat.Skin,
        16,
        undefined,
        ([x, y, z], a) => [x, y - 0.018 * sin(a * 2) ** 2, z + (z > 0 ? 0.024 * sin(a * 3) ** 2 : 0)],
      );
      pectorals(s, c);
      form(
        s,
        [
          [0.627, 0.232, 0.172, 0, -0.075],
          [0.696, 0.249, 0.192, 0, -0.065],
          [0.811, 0.237, 0.179, 0, -0.048],
          [0.891, 0.219, 0.182, 0, -0.056],
        ],
        soot,
        Mat.Cloth,
        12,
        tint(cloth, 1.28),
        ([x, y, z], a) => [x, y - 0.044 * sin(a + 0.37), z],
      );
      rag(s, [0, 0.812, 0.134], 0.169, big ? 0.526 : 0.438, cloth, 0.178, big ? -0.197 : 0.12);
      if (s.detail) {
        for (const d of sides) {
          rag(
            s,
            [0.185 * d, 0.768, 0.041],
            0.114,
            0.302 + (d > 0 ? 0.068 : 0),
            tint(leather, 1.26),
            0.113,
            d * 0.24,
            d * 0.911,
          );
          rag(s, [0.104 * d, 0.74, -0.225], 0.149, 0.419, tint(cloth, 0.72), 0.16, -d * 0.25, d * 2.85);
        }
        belt(s, [0, 0.762, -0.06], 0.282, 0.229, 0.114, leather, Mat.Cloth, -0.121);
        for (const d of sides) {
          belt(s, [0, 0.762 + 0.048 * d, -0.06], 0.285, 0.232, 0.021, tan, Mat.Cloth, -0.121);
          for (let j = 1; j <= 3; j++)
            stud(
              s,
              [
                d * 0.282 * sin(j * 0.428),
                0.764 - 0.036 * d * sin(j * 0.428),
                -0.059 + 0.232 * cos(j * 0.428),
              ],
              0.014,
            );
        }
        ironBuckle(s, [-0.009, 0.75, 0.191], 0.093);
        // Double stitched bandolier, fitted over the chest rather than a
        // straight chord running through it.
        for (const d of sides) {
          const path: V[] = [
            [0.201, 0.761, -0.028],
            [0.219, 0.848, 0.028],
            [0.129, 0.969, 0.154],
            [-0.028, 1.098, 0.214],
            [-0.096, 1.176, 0.298],
            [-0.21, 1.312, 0.276],
            [-0.259, 1.414, 0.138],
            [-0.277, 1.442, -0.023],
            [-0.227, 1.39, -0.138],
            [-0.084, 1.142, -0.246],
            [0.128, 0.933, -0.218],
            [0.214, 0.758, -0.064],
          ];
          if (!big && d > 0) continue;
          s.patch(
            5,
            path.length - 1,
            (u, _v, _i, j) => {
              const [x, y, z] = path[j];
              const l = u * 2 - 1;
              return [
                d * (x + l * 0.049),
                y + l * 0.035 * (j < 6 ? 1 : j < 8 ? 0.07 : -1),
                z + (j < 7 ? 0.009 : -0.01) * cos((l * PI) / 2),
              ];
            },
            (u) => (u === 0 || u === 1 ? tan : leather),
            Mat.Cloth,
          );
          for (const i of [2, 4, 5]) {
            const [x, y, z] = path[i];
            stud(s, [d * x, y, z + 0.011], 0.016, big ? gold : bronze);
          }
        }
        if (id === EnemyId.StormDrummer) {
          for (let j = -4; j <= 4; j++) {
            const u = j / 4;
            const x = u * 0.218,
              y = 1.261 + u * u * 0.089,
              z = 0.308 - 0.063 * u * u;
            stud(s, [x, y, z], 0.034, j % 2 ? bronze : 0x9a60ac);
            if (j % 2 === 0)
              fang(
                s,
                [x, y, z],
                [x * 0.96, y - 0.068, z + 0.051],
                [x * 0.924, y - 0.136 + Math.abs(u) * 0.041, z + 0.024],
                0.024,
              );
          }
        } else if (id === EnemyId.Grunt) {
          for (let j = 0; j < 3; j++)
            s.tri(
              [-0.211 + j * 0.044, 1.321, 0.264 + 0.017 * j],
              [-0.198 + j * 0.044, 1.337, 0.267 + 0.018 * j],
              [-0.094 + 0.027 * j, 1.21, 0.294],
              red,
              Mat.Paint,
            );
        }
      }
    }),
  );
}
function shoulderGuard(s: Sculpt, p: V, d: number, big: boolean, c: number) {
  s.group(T(...p, 0, 0, -d * 0.27, big ? 1.34 : 1), () => {
    const rim = (a: number) => 0.029 * cos(a * 3) - 0.033 * sin(a * d) - 0.031;
    form(
      s,
      [
        [-0.032, 0.179, 0.185],
        [0.02, 0.216, 0.224],
        [0.077, 0.206, 0.219],
        [0.148, 0.15, 0.167],
        [0.169, 0.046, 0.047],
        [0.166, 0.001, 0.001],
      ],
      (u, t) => tint(c, 0.61 + 0.66 * t + 0.189 * sin(u * TAU * 7)),
      Mat.Metal,
      14,
      undefined,
      ([x, y, z], a, t) => [x, y + rim(a) * (1 - t), z],
    );
    if (s.detail) {
      form(
        s,
        [
          [-0.039, 0.176, 0.181],
          [-0.014, 0.217, 0.22],
          [0.024, 0.218, 0.224],
        ],
        iron,
        Mat.Metal,
        14,
        edge,
        ([x, y, z], a) => [x, y + rim(a), z],
      );
      for (const d of sides)
        for (let i = 0; i < 2; i++) {
          const x = d * (0.052 + 0.058 * i);
          plume(
            s,
            [x * 0.67, 0.14, 0.115],
            [x * 1.17, 0.098, 0.208 - 0.029 * i],
            [x * 1.32, 0.018, 0.225 - 0.057 * i],
            0.034,
            [d * 0.19, 0.29, 1],
            iron,
            i === 0 ? steel : edge,
            Mat.Metal,
          );
        }
      for (const a of [-0.923, -0.284, 0.396, 1.095, 2.1, 3.246, 4.23]) {
        const p: V = [0.212 * sin(a), 0.048 + rim(a) * 0.67, 0.224 * cos(a)];
        stud(s, p, 0.018);
        if (a > 0 && a < 1)
          sliver(
            s,
            [p[0] - 0.06, p[1] + 0.045, p[2] + 0.004],
            [p[0] - 0.096, p[1] + 0.07, p[2] - 0.01],
            0.017,
            edge,
          );
      }
    }
    const count = big ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const x = (j - 0.65) * 0.105 * d;
      const h = 0.163 + 0.086 * sin(2 + j * 4);
      fang(
        s,
        [x, 0.122, 0.027],
        [x + d * 0.039, 0.187, 0.035],
        [x + d * (0.107 + 0.018 * j), h + 0.12, -0.037],
        0.057,
        j === 0 ? bone : edge,
        j === 0 ? ochre : steel,
      );
    }
  });
}
function arms(s: Sculpt, id: number, c: number) {
  const big = id === EnemyId.Brute;
  for (const [i, d] of sides.entries()) {
    const { shoulder, elbow, hand } = limb(id, d);
    const [sx, sy, sz] = shoulder,
      [ex, ey, ez] = elbow,
      [hx, hy, hz] = hand;
    const r = big ? 0.161 : 0.101;
    s.bind(J.arm + i, () => {
      sweep(
        s,
        [
          [sx * 0.79, 1.341, 0.021, r * 0.71],
          [sx, sy, sz, r * 1.278],
          [ex * 0.856, 1.217, 0.026, r * 1.244],
          [ex * 0.961, 1.132, 0.021, r * 1.118, r * 1.243],
          [ex * 0.981, 1.049, 0.003, r * 0.918],
          [ex, ey, ez, r * 0.824],
          [ex, ey - 0.061, ez, r * 0.57],
        ],
        tint(c, 0.55),
        Mat.Skin,
        14,
        tint(c, 0.88),
      );
      if (d < 0 || big) shoulderGuard(s, shoulder, d, big, d < 0 ? iron : tint(steel, 0.83));
      else {
        s.oval(shoulder, [0.125, 0.114, 0.117], c, Mat.Skin, 12, 6, true, tint(c, 1.223));
        if (s.detail)
          for (let j = 0; j < 3; j++)
            s.rod(
              [sx + 0.056, 1.275 - 0.038 * j, 0.034],
              [sx + 0.072, 1.247 - 0.038 * j, 0.031],
              0.133 - j * 0.004,
              j === 1 ? red : leather,
              Mat.Cloth,
              0.144 - j * 0.004,
              12,
              true,
            );
      }
      if (s.detail)
        s.rod(
          [ex * 0.955, 1.085, 0.009],
          [ex * 0.997, 1.012, -0.003],
          r * 1.199,
          leather,
          Mat.Cloth,
          r * 1.037,
          11,
          true,
        );
    });
    s.bind(J.elbow + i, () => {
      const pointAt = (t: number): V => [ex + (hx - ex) * t, ey + (hy - ey) * t, ez + (hz - ez) * t];
      sweep(
        s,
        [
          [ex, ey, ez - 0.044, r * 0.52],
          [ex, ey, ez, r * 0.87],
          [...pointAt(0.35), r * 1.051],
          [...pointAt(0.711), r * 0.81],
          [hx, hy, hz, r * 0.731],
        ],
        tint(c, 0.735),
        Mat.Skin,
        10,
        c,
      );
      s.rod(
        pointAt(0.223),
        pointAt(0.891),
        r * 1.285,
        big ? iron : leather,
        big ? Mat.Metal : Mat.Cloth,
        r * 1.052,
        12,
        true,
      );
      if (s.detail) {
        for (const j of [0, 1, 2, 3]) {
          const t = 0.256 + 0.161 * j;
          const rad = r * (1.354 - 0.059 * j);
          s.rod(
            pointAt(t),
            pointAt(t + 0.083),
            rad,
            j === 0 || j === 3 ? bronze : big ? steel : tan,
            Mat.Metal,
            rad * 0.986,
            12,
            true,
          );
        }
      }
    });
    s.bind(J.palm + i, () =>
      s.group(T(...hand, 0, 0, -0.229 * d, big ? 1.481 : 1), () => {
        s.oval(
          O,
          [0.103, 0.114, 0.102],
          big ? iron : leather,
          big ? Mat.Metal : Mat.Cloth,
          9,
          6,
          true,
          big ? steel : tan,
        );
        if (!s.detail) return;
        // Fingers curl around the palm side of the haft. The thumb overlaps
        // the first knuckle, its nail following the grip.
        for (let j = 0; j < 4; j++) {
          const y = 0.061 - j * 0.041;
          sweep(
            s,
            [
              [d * 0.075, y, 0, 0.028],
              [0.055 * d, y, 0.072, 0.027],
              [0.013 * d, y - 0.005, 0.089, 0.026],
              [-d * 0.038, y - 0.009, 0.061, 0.019],
            ],
            big ? iron : tint(c, 0.56),
            big ? Mat.Metal : Mat.Skin,
            6,
            big ? edge : c,
          );
          if (big && j !== 3)
            fang(
              s,
              [d * 0.055, y, 0.071],
              [d * 0.061, y, 0.132],
              [d * 0.078, y - 0.013, 0.203],
              0.031,
              edge,
              steel,
            );
        }
        sweep(
          s,
          [
            [-0.061 * d, 0.015, -0.039, 0.041],
            [-0.083 * d, 0.057, 0.032, 0.037],
            [-0.047 * d, 0.042, 0.087, 0.028],
            [-0.007 * d, 0.026, 0.089, 0.015],
          ],
          big ? iron : deepSkin(c),
          big ? Mat.Metal : Mat.Skin,
          7,
          big ? steel : c,
        );
      }),
    );
  }
}
function deepSkin(c: number) {
  return blend(c, bruise, 0.43);
}
function jaggedBlade(s: Sculpt) {
  s.group(T(0, 0, 0, 0.119, 0.413, -0.612), () => {
    s.rod([0, -0.189, 0], [0, 0.186, 0], 0.042, leather, Mat.Cloth, 0.036, 8, true);
    if (s.detail) {
      s.oval([0, -0.191, 0], [0.055, 0.052, 0.043], iron, Mat.Metal, 8, 5, true, bronze);
      s.rod([-0.128, 0.12, 0], [0.151, 0.14, 0], 0.034, steel, Mat.Metal);
      s.cylinder([0, 0.146, 0], 0.074, 0.039, bronze, Mat.Brass, 8);
    }
    const shape: V[] = [
      [-0.049, 0.139, 0],
      [0.051, 0.139, 0],
      [0.115, 0.347, 0],
      [0.088, 0.398, 0],
      [0.132, 0.397, 0],
      [0.187, 0.633, 0],
      [0.142, 0.741, 0],
      [0.035, 0.651, 0],
      [-0.104, 0.629, 0],
      [-0.031, 0.561, 0],
      [-0.059, 0.519, 0],
    ];
    for (const d of sides) {
      const inner: V[] = shape.map(([x, y]) => [x * 0.802 - 0.009, y * 0.936 + 0.024, d * 0.022]);
      for (const [i, p] of shape.entries()) {
        const j = (i + 1) % shape.length;
        s.quad(p, shape[j], inner[j], inner[i], i < 6 ? edge : steel, Mat.Metal);
        s.tri(inner[i], inner[j], [0.031, 0.462, d * 0.052], i < 6 ? steel : iron, Mat.Metal);
      }
      if (s.detail) {
        for (let j = 0; j < 4; j++)
          stud(s, [-0.006, 0.195 + 0.098 * j, d * (0.029 + 0.006 * j)], 0.012, j === 0 ? gold : iron);
        sliver(s, [0.123, 0.628, d * 0.031], [0.008, 0.535, d * 0.052], -0.017, edge);
      }
    }
  });
}
function buckler(s: Sculpt) {
  s.group(T(0, 0, 0.117, -0.405, PI / 2, 0.016), () => {
    s.cylinder(O, 0.265, 0.072, 0x542a22, Mat.Wood, 14, 0.241, true);
    s.cylinder([0, 0.041, 0], 0.223, 0.031, 0x873828, Mat.Wood, 14, 0.206, true);
    s.cylinder([0, 0.087, 0], 0.084, 0.076, steel, Mat.Metal, 9, 0.044, true);
    if (s.detail) {
      s.hoop([0, 0.048, 0], 0.244, 0.024, steel, Mat.Metal, 14, 4);
      s.hoop([0, 0.071, 0], 0.096, 0.017, bronze, Mat.Brass, 12, 4);
      for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8;
        stud(s, [0.235 * cos(a), 0.07, 0.235 * sin(a)], 0.014);
        if (i % 2)
          s.tri(
            [0.177 * sin(a), 0.062, 0.177 * cos(a)],
            [0.081 * sin(a + 0.28), 0.062, 0.081 * cos(a + 0.28)],
            [0.081 * sin(a - 0.28), 0.062, 0.081 * cos(a - 0.28)],
            ochre,
          );
      }
      s.rod([0, 0.097, 0], [0, 0.186, 0], 0.048, edge, Mat.Metal, 0.004, 6);
    }
  });
}
export function raider(s: Sculpt, id: number, style: number) {
  const c =
    id === EnemyId.Brute
      ? [ash, 0x8e3932, 0x794635][style]
      : style === 1
        ? 0x55775d
        : style === 2
          ? 0x717c45
          : id === EnemyId.Saboteur
            ? 0x788754
            : id === EnemyId.Sapper
              ? 0x9cad57
              : id === EnemyId.StormDrummer
                ? 0x64978d
                : moss;
  const cloth =
    id === EnemyId.StormDrummer
      ? 0x674487
      : id === EnemyId.Saboteur
        ? 0xb16224
        : [red, 0x77353d, 0x8e441f][style];
  torso(s, id, c, cloth);
  arms(s, id, c);
  face(s, id, c, style);
  if (id === EnemyId.Grunt) {
    s.bind(J.palm + 1, () => s.group(T(...limb(id, 1).hand), () => jaggedBlade(s)));
    s.bind(J.palm, () => s.group(T(...limb(id, -1).hand), () => buckler(s)));
  }
}
