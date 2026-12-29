import type { GearFinish } from '../../../../packages/progression/types';
import { weapons } from '../../../../packages/content/weapons';
import { WeaponId } from '../../../../packages/content/ids';
import { SlotId } from '../../../../packages/progression/catalog';
import { type V, type Sculpt, Mat, O, PI, T, TAU, sin, cos, sides, blend, tint } from '../core/sculpt';
import { brass, edge, elements, ink, iron, steel, weaponModel, shield } from './weapons';
import { alloy, enamel, fillet, jewel } from './metalwork';

const hide = 0x7e3d2c,
  silk = 0xb51d43,
  sapphire = 0x308fff;

interface Livery {
  finish: GearFinish;
  plate: number;
  trim: number;
}

function plume(s: Sculpt) {
  // Raised comb sweeps back and falls into a tapered horsehair tail.
  s.group(T(0, 0, 0, 0, -PI / 2), () => {
    s.lathe(
      O,
      [
        [-0.136, 0.026, 0.035, 0, 0.192],
        [-0.077, 0.061, 0.087, 0, 0.257],
        [0.065, 0.076, 0.087, 0, 0.276],
        [0.204, 0.059, 0.084, 0, 0.226],
        [0.306, 0.04, 0.085, 0, 0.114],
        [0.359, 0.008, 0.02, 0, 0.028],
      ],
      0xe92f40,
      Mat.Cloth,
      10,
      true,
      true,
      0x70123e,
    );
  });
  if (s.detail)
    for (const d of sides)
      s.line(
        [
          [d * 0.052, 0.277, 0.08],
          [d * 0.065, 0.329, -0.059],
          [d * 0.048, 0.27, -0.206],
          [d * 0.023, 0.141, -0.328],
        ],
        0.008,
        0xff7150,
        Mat.Cloth,
      );
}
function cheekGuard(s: Sculpt, d: number, trim: number, finish: GearFinish) {
  s.group(T(d * 0.209, -0.03, 0.006, (d * PI) / 2), () => {
    s.lathe(
      O,
      [
        [-0.184, 0.091, 0.038],
        [-0.092, 0.117, 0.033],
        [0.088, 0.065, 0.036],
      ],
      iron,
      Mat.Metal,
      8,
    );
    jewel(s, [0, 0.034, 0.038], 0.059, sapphire, trim, finish);
    for (let j = 0; j < (finish ? 3 : 2); j++) {
      fillet(
        s,
        [
          [0, 0.049, 0.005],
          [d * 0.113, 0.116 - j * 0.051, 0.038],
          [d * 0.209, 0.223 - j * 0.082, 0.089],
        ],
        0.044,
        trim,
        finish === 3,
      );
    }
  });
}

function helm(s: Sculpt, { plate, trim, finish }: Livery) {
  // Visor slit sits between the rounded skull and a ridged, slotted bevor.
  s.lathe(
    O,
    [
      [-0.177, 0.194, 0.187],
      [-0.014, 0.225, 0.208],
      [0.124, 0.206, 0.195],
      [0.196, 0.149, 0.15],
      [0.237, 0.073, 0.081],
      [0.242, 0.017],
    ],
    plate,
    Mat.Metal,
    16,
    true,
    true,
    blend(plate, edge, 0.29),
  );
  s.lathe(
    O,
    [
      [-0.102, 0.226, 0.212],
      [0.056, 0.232, 0.234],
    ],
    0x111326,
    Mat.Metal,
    16,
  );
  s.lathe(
    O,
    [
      [-0.228, 0.153, 0.221],
      [-0.15, 0.198, 0.266],
      [-0.046, 0.232, 0.249],
    ],
    tint(plate, 0.43),
    Mat.Metal,
    12,
    false,
    true,
    plate,
  );
  s.lathe(
    O,
    [
      [0.019, 0.243, 0.252],
      [0.061, 0.228, 0.234],
      [0.085, 0.218, 0.22],
    ],
    trim,
    Mat.Brass,
    16,
    false,
    true,
    edge,
  );
  for (const d of sides) {
    fillet(
      s,
      [
        [d * 0.203, 0.028, 0.15],
        [d * 0.114, 0.016, 0.223],
        [0, -0.032, 0.264],
      ],
      0.018,
      trim,
    );
    s.rod([0.032 * d, -0.019, 0.232], [0.167 * d, -0.004, 0.156], 0.007, 0x52e0fa, Mat.Light, 0.003);
    for (let i = 1; i <= 3; i++) {
      const x = 0.041 * i;
      s.rod(
        [d * x, -0.074, 0.263 - x * 0.37],
        [d * x * 0.76, -0.181, 0.252 - x * 0.29],
        0.009,
        ink,
        Mat.Metal,
        0.006,
        5,
      );
    }
    cheekGuard(s, d, trim, finish);
  }
  fillet(
    s,
    [
      [0, 0.068, 0.23],
      [0, -0.098, 0.273],
      [0, -0.242, 0.226],
    ],
    0.024,
    trim,
  );
  jewel(s, [0, 0.077, 0.225], 0.061, sapphire, trim, finish);
  plume(s);
}

function pauldrons(s: Sculpt, { plate, trim, finish }: Livery) {
  for (const d of sides) {
    s.group(T(d * 0.284, 0.136, 0, 0, 0, -d * 0.267), () => {
      for (let j = 0; j < 2; j++) {
        const y = -j * 0.067;
        s.lathe(
          [0, y, 0],
          [
            [-0.041, 0.157, 0.216],
            [-0.009, 0.151, 0.214],
            [0.083, 0.103, 0.129],
            [0.109, 0.043, 0.061],
          ],
          j ? ink : plate,
          Mat.Metal,
          12,
          false,
          true,
          plate,
        );
        s.lathe(
          [0, y, 0],
          [
            [-0.058, 0.162, 0.22],
            [-0.028, 0.157, 0.221],
          ],
          trim,
          Mat.Brass,
          12,
          false,
          false,
        );
      }
      if (finish)
        fillet(
          s,
          [
            [0, 0.034, 0.163],
            [d * 0.091, 0.099, 0.092],
            [d * 0.184, 0.206, 0],
          ],
          0.056,
          trim,
          finish === 3,
        );
    });
    for (let j = 0; j < 2; j++)
      fillet(
        s,
        [
          [0, -0.059 - j * 0.05, 0.211],
          [d * 0.14, 0.011 - j * 0.053, 0.186],
          [d * 0.251, 0.122 - j * 0.077, 0.129],
        ],
        0.027 - j * 0.012,
        trim,
      );
    fillet(
      s,
      [
        [0, 0.092, 0.229],
        [d * 0.113, 0.164, 0.172],
        [d * 0.201, 0.23, 0.11],
      ],
      0.031,
      trim,
    );
  }
}

function chestplate(s: Sculpt, { plate, trim, finish }: Livery) {
  s.lathe(
    O,
    [
      [-0.29, 0.223, 0.142],
      [-0.21, 0.184, 0.121],
      [0.086, 0.278, 0.18],
      [0.219, 0.202, 0.153],
      [0.241, 0.118, 0.113],
    ],
    ink,
    Mat.Leather,
    14,
  );
  s.lathe(
    O,
    [
      [-0.121, 0.222, 0.161],
      [0.057, 0.305, 0.229],
      [0.181, 0.276, 0.187],
      [0.225, 0.139, 0.153],
    ],
    iron,
    Mat.Metal,
    14,
    false,
    true,
    plate,
  );
  s.cylinder([0, 0.241, 0], 0.149, 0.064, trim, Mat.Brass, 14, 0.16);
  s.cylinder([0, 0.274, 0], 0.132, 0.005, ink, Mat.Leather, 14);
  for (let i = 0; i < 3; i++) {
    const y = -0.242 + i * 0.059;
    s.lathe(
      [0, y, 0],
      [
        [-0.032, 0.249, 0.174],
        [-0.023, 0.254, 0.177],
        [0.049, 0.213, 0.154],
      ],
      plate,
      Mat.Metal,
      12,
      false,
      true,
      iron,
    );
    s.lathe(
      [0, y, 0],
      [
        [-0.042, 0.248, 0.173],
        [-0.024, 0.255, 0.179],
      ],
      trim,
      Mat.Brass,
      12,
      false,
      false,
    );
  }
  pauldrons(s, { plate, trim, finish });
  jewel(s, [0, 0.066, 0.232], 0.097, sapphire, trim, finish);
  fillet(
    s,
    [
      [0, -0.067, 0.213],
      [0, -0.143, 0.196],
      [0, -0.311, 0.169],
    ],
    0.029,
    trim,
  );
}

// A raised brass cuff with a wing on the outside of each paired plate.
function cuff(s: Sculpt, d: number, trim: number, finish: GearFinish) {
  for (const side of sides)
    fillet(
      s,
      [
        [0, 0.078, 0.123],
        [side * 0.071, 0.152, 0.11],
        [side * 0.115, 0.217, 0.083],
      ],
      0.025,
      trim,
    );
  fillet(
    s,
    [
      [d * 0.061, 0.141, 0.102],
      [d * 0.142, 0.181, 0.059],
      [d * 0.192, 0.296, 0.028],
    ],
    0.032,
    trim,
    finish === 3,
  );
}

function glove(s: Sculpt, d: number, { plate, trim, finish }: Livery) {
  s.box([0, 0, 0], [0.185, 0.227, 0.132], hide, Mat.Leather, 0.038);
  s.lathe(
    O,
    [
      [0.049, 0.093, 0.076],
      [0.203, 0.134, 0.095],
      [0.237, 0.128, 0.089],
    ],
    iron,
    Mat.Metal,
    10,
    false,
    true,
    plate,
  );
  for (const y of [0.083, 0.219]) s.cylinder([0, y, 0], y > 0.1 ? 0.138 : 0.11, 0.029, trim, Mat.Brass, 10);
  s.box([0, -0.013, 0.036], [0.199, 0.167, 0.107], plate, Mat.Metal, 0.03);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.048 * d;
    const length = [0.107, 0.134, 0.117, 0.091][i];
    s.rod([x, -0.06, 0.04], [x, -0.102 - length, -0.008], 0.025, ink, Mat.Leather, 0.018, 7);
    for (let j = 0; j < 3; j++)
      s.box(
        [x, -0.092 - (j * length) / 2, 0.039 - j * 0.023],
        [0.044, length * 0.45, 0.074],
        j === 0 ? trim : plate,
        Mat.Metal,
        0.009,
      );
  }
  s.rod([-0.065 * d, 0.034, 0], [-0.132 * d, -0.072, 0.007], 0.045, plate, Mat.Metal, 0.034);
  s.rod([-0.132 * d, -0.072, 0.007], [-0.126 * d, -0.122, -0.013], 0.034, trim, Mat.Brass, 0.025);
  jewel(s, [0, 0.006, 0.091], 0.052, sapphire, trim, finish);
  if (finish) cuff(s, d, trim, finish);
}

function boot(s: Sculpt, d: number, { plate, trim, finish }: Livery) {
  s.lathe(
    O,
    [
      [-0.211, 0.101, 0.111],
      [-0.094, 0.082, 0.091],
      [0.079, 0.119, 0.112],
      [0.217, 0.13, 0.129],
    ],
    tint(hide, 0.48),
    Mat.Leather,
    12,
    true,
    true,
    hide,
  );
  s.cylinder([0, 0.183, 0], 0.139, 0.096, plate, Mat.Metal, 12, 0.161);
  for (const [y, r] of [
    [0.217, 0.161],
    [0.146, 0.147],
    [-0.093, 0.102],
  ])
    s.cylinder([0, y, 0], r, 0.026, trim, Mat.Brass, 12);
  for (const d of sides)
    fillet(
      s,
      [
        [d * 0.106, 0.139, 0.088],
        [d * 0.033, 0.031, 0.123],
        [0, -0.096, 0.094],
      ],
      0.031,
      plate,
    );
  jewel(s, [0, 0.132, 0.142], 0.058, sapphire, trim, finish);
  if (finish) s.group(T(0, 0.006, 0.028), () => cuff(s, d, trim, finish));
  s.box([0, -0.244, 0.083], [0.234, 0.141, 0.408], hide, Mat.Leather, 0.048);
  s.box([0, -0.303, 0.089], [0.251, 0.051, 0.434], ink, Mat.Leather, 0.017);
  s.box([0, -0.268, 0.208], [0.248, 0.039, 0.187], trim, Mat.Brass, 0.017);
  s.box([0, -0.218, 0.207], [0.236, 0.103, 0.189], plate, Mat.Metal, 0.042);
  for (let i = 0; i < 3; i++)
    s.box(
      [0, -0.113 - i * 0.032, 0.062 + i * 0.036],
      [0.188, 0.044, 0.093],
      i === 0 ? trim : iron,
      Mat.Metal,
      0.012,
    );
}

function greave(s: Sculpt, d: number, { plate, trim, finish }: Livery) {
  s.lathe(
    O,
    [
      [-0.263, 0.089],
      [-0.061, 0.113],
      [0.186, 0.147],
    ],
    ink,
    Mat.Cloth,
    12,
    true,
    true,
    0x543663,
  );
  s.lathe(
    O,
    [
      [-0.259, 0.097],
      [-0.121, 0.109],
      [-0.049, 0.13],
    ],
    iron,
    Mat.Metal,
    10,
    false,
    true,
    plate,
  );
  s.cylinder([0, -0.26, 0], 0.105, 0.029, trim, Mat.Brass, 10);
  // A pair of fluted ridges carries the knee guard into the sabaton.
  for (const side of sides) {
    fillet(
      s,
      [
        [side * 0.096, -0.069, 0.077],
        [side * 0.058, -0.146, 0.104],
        [side * 0.022, -0.244, 0.11],
      ],
      0.016,
      trim,
    );
    s.rod([0.081 * side, 0.041, 0.114], [0.07 * side, 0.179, 0.123], 0.01, hide, Mat.Leather, 0.017);
  }
  s.oval([0, -0.066, 0.104], [0.101, 0.129, 0.062], plate, Mat.Metal, 9, 6, false);
  jewel(s, [0, -0.052, 0.164], 0.062, sapphire, trim, finish);
  if (finish) s.group(T(0, -0.097, 0.064), () => cuff(s, d, trim, finish));
  s.group(T(d * 0.043, 0.138, 0, 0, 0, -d * 0.238), () => {
    for (let i = 0; i < 2; i++) {
      s.lathe(
        [0, i * 0.072, 0],
        [
          [-0.085, 0.137, 0.163],
          [0.023, 0.119, 0.142],
        ],
        plate,
        Mat.Metal,
        10,
        false,
        true,
        iron,
      );
      s.lathe(
        [0, i * 0.072, 0],
        [
          [-0.092, 0.143, 0.169],
          [-0.067, 0.135, 0.162],
        ],
        trim,
        Mat.Brass,
        10,
        false,
        false,
      );
    }
  });
}

function pair(s: Sculpt, slot: number, livery: Livery) {
  const legs = slot === SlotId.Legs,
    boots = slot === SlotId.Boots;
  if (legs) {
    s.lathe(
      [0, 0.237, 0],
      [
        [-0.06, 0.272, 0.222],
        [0.064, 0.246, 0.218],
      ],
      tint(hide, 0.7),
      Mat.Leather,
      16,
      false,
      true,
      hide,
    );
    for (const d of sides) {
      s.box([d * 0.122, 0.238, 0.192], [0.035, 0.132, 0.05], livery.trim, Mat.Brass, 0.009);
      s.rod([0.071 * d, 0.199, 0.214], [0.116 * d, 0.089, 0.149], 0.013, hide, Mat.Leather, 0.018);
    }
    s.box([0, 0.236, 0.238], [0.143, 0.102, 0.038], livery.trim, Mat.Brass, 0.019);
    s.box([0, 0.236, 0.26], [0.09, 0.056, 0.017], ink, Mat.Leather);
  }
  for (const d of sides)
    s.group(
      T(
        d * (legs ? 0.137 : 0.162),
        boots ? 0.048 : 0,
        d * (boots ? 0.054 : 0.017),
        boots ? -0.65 + d * 0.14 : d * 0.18,
        boots ? 0.09 : 0,
        -d * (legs ? 0.014 : 0.115),
      ),
      () => {
        if (legs) greave(s, d, livery);
        else if (boots) boot(s, d, livery);
        else glove(s, d, livery);
      },
    );
}
function mantle(s: Sculpt, { trim, finish }: Livery) {
  // Two overlapping panels, flaring below the clasp. Model the pleats and
  // folded hem so the cloak still reads from the back during a merchant reveal.
  const cloth = [silk, 0x52299c, 0xcf1145, 0x236cb9, 0xf5dfaa][finish];
  for (const d of sides) {
    const at = (u: number, v: number): V => {
      const a = d * (0.14 + u * 3.085);
      const fold = 1 + 0.125 * sin(5 * a + v * 1.6);
      return [
        (0.131 + v * 0.184) * sin(a) * fold,
        0.207 - v * (0.568 + 0.023 * cos(4 * a) - 0.073 * cos(a)),
        (0.115 + 0.084 * v) * cos(a) * fold - 0.108 * v,
      ];
    };
    s.patch(
      s.detail ? 40 : 19,
      9,
      at,
      (u, v) => tint(cloth, 0.8 + 0.22 * sin(u * PI * 5 + v) - v * 0.18),
      Mat.Cloth,
    );
    for (const seam of [0, 1]) {
      const row = Array.from({ length: 14 }, (_, j) => (seam ? at(j / 13, 0.983) : at(0.019, j / 13)));
      s.line(row, 0.009, trim, Mat.Brass, 4);
    }
    if (finish) {
      const onFold = (u: number, v: number): V => {
        const [x, y, z] = at(u, v);
        return [x, y, z + 0.009];
      };
      // A chevron border is sewn onto the folds, including the back panel.
      s.line(
        Array.from({ length: 13 }, (_, j) => at(j / 12, 0.874 - 0.058 * (j % 2))),
        0.009,
        trim,
        Mat.Brass,
        4,
      );
      s.line(
        Array.from({ length: 9 }, (_, j) => onFold(0.092, j / 10)),
        0.007,
        trim,
        Mat.Brass,
        4,
      );
      fillet(s, [onFold(0.09, 0.307), onFold(0.169, 0.554), onFold(0.087, 0.787)], 0.014, trim, finish === 3);
      if (finish > 1) jewel(s, onFold(0.124, 0.553), 0.027, sapphire, trim, 0);
    }
    s.rod([0, 0.173, 0.14], [0.144 * d, 0.213, 0.049], 0.017, trim, Mat.Brass, 0.012, 8);
  }
  s.lathe(
    O,
    [
      [0.17, 0.159, 0.13],
      [0.241, 0.179, 0.142],
      [0.329, 0.121, 0.113],
      [0.348, 0.088, 0.087],
    ],
    tint(cloth, 0.53),
    Mat.Cloth,
    16,
    true,
    false,
    cloth,
  );
  s.oval([0, 0.254, 0.087], [0.119, 0.086, 0.06], 0x281531, Mat.Cloth);
  s.group(T(0, 0.256, 0.119, 0, PI / 2, 0, 1, 1, 0.766), () =>
    s.hoop(O, 0.124, 0.019, cloth, Mat.Cloth, 16, 6),
  );
  jewel(s, [0, 0.163, 0.157], 0.067, sapphire, trim, finish);
}

function girdle(s: Sculpt, { trim, finish }: Livery) {
  s.lathe(
    O,
    [
      [-0.097, 0.31],
      [-0.083, 0.333],
      [0.078, 0.333],
      [0.097, 0.311],
      [0.097, 0.286],
      [-0.097, 0.286],
      [-0.097, 0.31],
    ],
    tint(hide, 0.61),
    Mat.Leather,
    24,
    false,
    false,
    hide,
  );
  for (const d of sides) {
    s.hoop([0, d * 0.079, 0], 0.329, 0.009, trim, Mat.Brass, 24, 4);
    for (let i = 1; i <= 5; i++)
      s.group(T(0, 0, 0, d * i * 0.519), () => {
        if (i === 1 || i === 4) {
          s.box([0, 0, 0.329], [0.071, 0.206, 0.048], trim, Mat.Brass, 0.016);
          s.box([0, 0, 0.353], [0.047, 0.137, 0.012], iron, Mat.Metal, 0.005);
        } else {
          s.group(T(0, 0, 0.333, 0, PI / 2), () => {
            s.cylinder(O, 0.023, 0.018, trim, Mat.Brass, 8);
            s.cylinder([0, 0.012, 0], 0.013, 0.008, ink, Mat.Leather, 8);
          });
        }
      });
  }
  s.box([0, 0, 0.323], [0.271, 0.241, 0.071], trim, Mat.Brass, 0.035);
  s.box([0, 0, 0.357], [0.221, 0.183, 0.029], iron, Mat.Metal, 0.013);
  jewel(s, [0, 0, 0.379], 0.094, finish ? sapphire : 0xe94e33, trim, finish, 1.043);
}

function pendant(s: Sculpt, { trim, finish }: Livery) {
  const links = s.detail ? 30 : 18;
  for (let i = 0; i < links; i++) {
    const a = (TAU * i) / links;
    const p: V = [0.229 * sin(a), 0.097 + 0.197 * cos(a), -0.098 * cos(a)];
    s.group(T(...p, 0, 0.463, -a, 1.32, 1, 1), () => {
      s.group(T(0, 0, 0, 0, i % 2 ? 0.41 : 1.381), () =>
        s.hoop(O, (0.029 * 30) / links, 0.011, trim, Mat.Brass, s.detail ? 10 : 6, 4),
      );
    });
  }
  s.group(T(0, -0.109, 0.1, 0, PI / 2), () => s.hoop(O, 0.047, 0.016, trim, Mat.Brass, 12, 5));
  jewel(s, [0, -0.218, 0.127], 0.121, 0xff2649, trim, finish, 1.25);
  for (const d of sides) {
    fillet(
      s,
      [
        [0, -0.361, 0.129],
        [d * 0.139, -0.213, 0.128],
        [d * 0.064, -0.078, 0.13],
      ],
      0.024,
      trim,
    );
    if (finish) {
      // Continue the setting up the chain as a matched pair of feather caps.
      fillet(
        s,
        [
          [d * 0.072, -0.118, 0.107],
          [d * 0.173, -0.071, 0.103],
          [d * 0.212, 0.046, 0.056],
        ],
        0.035,
        trim,
        finish === 3,
      );
      jewel(s, [d * 0.171, -0.055, 0.13], 0.039, 0xff4332, trim, 0);
    }
  }
}

function ring(s: Sculpt, { trim, finish }: Livery) {
  s.group(T(0, -0.051, 0, 0, PI / 2), () => {
    s.hoop(O, 0.183, 0.038, trim, Mat.Brass, 24, 8);
    for (const d of sides) s.hoop([0, 0.029 * d, 0], 0.18, 0.011, edge, Mat.Brass, 20, 4);
  });
  for (const d of sides) {
    s.rod([d * 0.197, -0.02, 0], [d * 0.106, 0.156, 0], 0.033, trim, Mat.Brass, 0.059);
    jewel(s, [d * 0.171, 0.073, 0.051], 0.04, sapphire, trim, finish, 1.08);
  }
  s.lathe(
    O,
    [
      [0.098, 0.096],
      [0.134, 0.151],
      [0.163, 0.161],
      [0.176, 0.133],
    ],
    tint(trim, 0.64),
    Mat.Brass,
    10,
    false,
    true,
    edge,
  );
  // Octagonal table with alternating warm and cool facets.
  const stone = [0x2082ee, 0xf58a18, 0xed2356, 0x10c5dc, 0x88beff][finish];
  for (let i = 0; i < 8; i++) {
    const facet = (index: number, radius: number, height: number): V => [
      radius * sin((index * PI) / 4),
      height,
      radius * cos((index * PI) / 4),
    ];
    const a = facet(i, 0.132, 0.202),
      b = facet(i + 1, 0.132, 0.202);
    const u = facet(i, 0.071, 0.267),
      v = facet(i + 1, 0.071, 0.267);
    const crown = facet(i + 0.5, 0.076, 0.241);
    s.quad(
      facet(i, 0.121, 0.167),
      facet(i + 1, 0.121, 0.167),
      b,
      a,
      tint(stone, 0.39),
      Mat.Crystal,
      undefined,
      stone,
    );
    s.tri(a, b, crown, tint(stone, i % 2 ? 0.48 : 0.86), Mat.Crystal, undefined, stone);
    s.tri(a, crown, u, stone, Mat.Crystal, undefined, blend(stone, edge, 0.45));
    s.tri(b, v, crown, tint(stone, 0.74), Mat.Crystal, undefined, stone);
    s.tri(u, crown, v, blend(stone, 0xffffff, 0.41), Mat.Crystal);
    s.tri(u, v, [0, 0.267, 0], stone, Mat.Crystal, undefined, blend(stone, 0xffffff, 0.31));
  }
  if (finish)
    for (const d of sides) {
      fillet(
        s,
        [
          [d * 0.168, 0.02, 0.032],
          [d * 0.182, 0.121, 0.044],
          [d * 0.124, 0.213, 0.018],
        ],
        0.034,
        trim,
        finish === 3,
      );
      s.rod([d * 0.17, 0.084, 0], [d * 0.219, 0.177, 0], 0.026, trim, Mat.Brass, 0.003, 6);
    }
  for (let i = 0; i < 6; i++)
    s.group(T(0, 0, 0, (i * TAU) / 6), () => {
      s.rod([0, 0.142, 0.143], [0, 0.217, 0.121], 0.021, trim, Mat.Brass, 0.012, 6);
    });
}

function relic(s: Sculpt, { trim, finish }: Livery) {
  s.lathe(
    O,
    [
      [-0.318, 0.001],
      [-0.071, 0.143],
      [0.016, 0.172],
      [0.318, 0.001],
    ],
    0x1450cd,
    Mat.Crystal,
    6,
    false,
    false,
    0x5cfaff,
  );
  for (const d of sides) {
    s.group(T(0, 0, 0, 0, 0.5, d * 0.384), () => s.hoop(O, 0.252, 0.013, trim, Mat.Brass, 24, 5));
    s.group(T(0, d * 0.256, 0, 0, 0, d > 0 ? 0 : PI), () => {
      s.cylinder(O, 0.067, 0.13, trim, Mat.Brass, 6, 0.001);
      for (const q of sides)
        fillet(
          s,
          [
            [0, 0.053, 0],
            [q * 0.069, -0.041, 0.05],
            [q * 0.062, -0.113, 0.078],
          ],
          0.017,
          trim,
        );
    });
    jewel(s, [d * 0.241, 0, 0.029], 0.054, 0x81f9ff, trim, finish);
  }
  if (finish) {
    s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, 0.234, 0.011, trim, Mat.Brass, 8, 4));
    for (const d of sides)
      for (const q of sides) {
        fillet(
          s,
          [
            [d * 0.176, 0, 0.057],
            [d * 0.111, q * 0.142, 0.063],
            [0, q * 0.296, 0.027],
          ],
          0.018,
          trim,
          finish === 3,
        );
      }
  }
}

function armor(s: Sculpt, slot: number, finish: GearFinish) {
  const livery = { finish, plate: enamel(finish, steel), trim: alloy(finish, brass) };
  switch (slot) {
    case SlotId.Helm:
      return s.group(T(0, -0.042, 0, -0.462, 0.136), () => helm(s, livery));
    case SlotId.Chest:
      return s.group(T(0, 0, 0, -0.103, 0.18, 0, 0.904), () => chestplate(s, livery));
    case SlotId.Legs:
    case SlotId.Gloves:
    case SlotId.Boots:
      return pair(s, slot, livery);
    case SlotId.Belt:
      return s.group(T(0, 0, 0, -0.178, 0.47), () => girdle(s, livery));
    case SlotId.Cape:
      return s.group(T(0, 0, 0, -0.216, 0.041, 0, 0.934), () => mantle(s, livery));
    case SlotId.Necklace:
      return pendant(s, livery);
    case SlotId.LeftRing:
    case SlotId.RightRing:
      return s.group(T(0, 0, 0, -0.518, 0.385, -0.348), () => ring(s, livery));
    default:
      return s.group(T(0, 0, 0, 0.307, 0.129, -0.169), () => relic(s, livery));
  }
}
function rangedDisplay(s: Sculpt, id: number, draw: () => void) {
  const sniper = id === WeaponId.SniperRifle;
  const crossbow = id === WeaponId.Crossbow;
  const yaw = id === WeaponId.Minigun ? 0.715 : id === WeaponId.Shotgun ? 0.913 : crossbow ? 1.38 : 1.18;
  const pitch = crossbow ? 0 : 0.18;
  const z = sniper ? 0.401 : id === WeaponId.GrenadeLauncher ? 0.152 : 0.268;
  s.group(T(0, 0, 0, 0, 0, crossbow ? 0.72 : 0.726, sniper ? 0.61 : 0.69), () => {
    s.group(T(0, 0, 0, yaw, pitch, crossbow ? 1.18 : 0), () =>
      s.group(T(0, -0.106, -z, 0, 0, 0, crossbow ? 1 : 1.13, 1.14, 1), draw),
    );
  });
}

// Held gear pivots at the hand. A display pivots about the silhouette instead.
// Turn the edge-on tools first, then cant the complete set in the picture plane.
function weapon(s: Sculpt, id: number, finish: GearFinish, element: number, skin: number) {
  // Give the thinner handles and limbs enough weight to stay readable
  // at pickup distance, retaining the proportions along their long axis.
  const draw = () => weaponModel(s, id, element, skin, finish);
  const ranged = id < WeaponId.Bow || id === WeaponId.GrenadeLauncher;
  if (ranged || id === WeaponId.Crossbow) return rangedDisplay(s, id, draw);
  if (id === WeaponId.SwordAndShield) {
    s.group(T(0.135, -0.206, 0, 0.12, 0.2, -0.29, 0.59), draw);
    s.group(T(-0.109, -0.015, 0.128, -0.178, 0.1, 0.129, 0.63), () =>
      shield(s, 0x245495, brass, elements[element] ?? elements[0], 1, false, finish),
    );
    return;
  }
  if (id === WeaponId.DualDaggers) {
    for (const d of sides)
      s.group(T(d * 0.112, -0.127, d * 0.031, 0.19, 0.13, -0.65 + d * 0.075, 0.77), draw);
    return;
  }
  const bow = id === WeaponId.Bow,
    scythe = id === WeaponId.Scythe,
    hammer = id === WeaponId.Hammer;
  const scale = bow
    ? 0.486
    : scythe
      ? 0.352
      : hammer
        ? 0.564
        : id === WeaponId.Wand
          ? 0.927
          : id === WeaponId.Greatsword
            ? 0.507
            : 0.381;
  const center = bow ? 0 : hammer ? 0.29 : id === WeaponId.Greatsword ? 0.55 : 0.163;
  const turn = bow || scythe ? 1.38 : hammer ? 1.04 : 0.204;
  s.group(T(0, 0, 0, 0, 0, bow ? 0.57 : scythe ? -0.25 : -0.731, scale), () => {
    const width = bow ? 1.13 : hammer || id === WeaponId.Wand ? 1.06 : 1.23;
    s.group(T(0, 0, 0, turn, 0.115, 0, width, 1, width), () =>
      s.group(T(0, -center, scythe ? -0.293 : bow ? -0.068 : 0), draw),
    );
  });
}

/** Shared by the floor, merchant reveal and offline icon exporter. */
export function equipment(s: Sculpt, slot: number, id = -1, finish: GearFinish = 0, element = 0, skin = 0) {
  if (slot <= SlotId.OffHand && id >= 0) weapon(s, id, finish, element || weapons[id]?.element || 0, skin);
  else armor(s, slot, finish);
}
