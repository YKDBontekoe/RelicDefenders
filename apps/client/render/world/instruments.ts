import { FacilityId } from '../../../../packages/content/facilities';
import { type Sculpt, type V, Mat, O, T, sin, cos, sides, tint, blend, PI, TAU } from '../core/sculpt';
import { flute, piping, strand } from '../actors/tailor';
import { cream, iron, steel, arc, cog, bolt, shield } from '../actors/weapons';

/** Props share a skin with their owner, even when they leave their hand. */
export const handwork = { main: 22, moving: 23, fixed: 24, lens: 25 };
const vellum = 0xf8dba4;
const cherry = 0x9b4832;
const walnut = 0x49252b;
const silver = 0xbfced8;

function dispatch(s: Sculpt, trim: number) {
  s.lathe(
    O,
    [
      [-0.189, 0.028],
      [-0.146, 0.031],
      [-0.074, 0.029],
      [0.067, 0.03],
      [0.146, 0.035],
      [0.191, 0.032],
    ],
    vellum,
    Mat.Cloth,
    14,
    true,
  );
  for (const d of sides) {
    s.cylinder([0, 0.197 * d, 0], 0.024, 0.018, walnut, Mat.Wood, 10, 0.026);
    s.cylinder([0, 0.208 * d, 0], 0.027, 0.009, trim, Mat.Brass, 10);
    s.cylinder([0, 0.171 * d, 0], 0.034, 0.009, trim, Mat.Brass, 14);
  }
  s.cylinder([0, 0.093, 0], 0.034, 0.03, 0xb12b28, Mat.Cloth, 12);
  s.group(T(0, 0.091, 0.031, 0, PI / 2), () => {
    s.cylinder(O, 0.021, 0.017, 0x972126, Mat.Paint, 10, 0.018);
    s.crystal([0, 0.008, 0], 0.009, 0.008, trim, Mat.Brass);
  });
  for (const d of sides)
    strand(
      s,
      [
        [0.011 * d, 0.089, 0.03],
        [0.022 * d, 0.065, 0.044],
        [0.021 * d, 0.039, 0.037],
      ],
      0.009,
      0xb12b28,
      [0, 0, 1],
      0.337,
      Mat.Cloth,
    );
}
function anvil(s: Sculpt, trim: number) {
  s.group(T(0.234, 0, 0.567), () => {
    s.lathe(
      O,
      [
        [0, 0.221],
        [0.068, 0.238],
        [0.154, 0.218],
        [0.474, 0.197],
        [0.621, 0.223],
      ],
      walnut,
      Mat.Wood,
      12,
      false,
      true,
      cherry,
    );
    for (const y of [0.071, 0.477, 0.561])
      s.hoop([0, y, 0], y > 0.4 ? 0.212 : 0.233, 0.018, iron, Mat.Metal, 12, 5);
    for (let i = 0; i < 8; i++) {
      const k = (i * TAU) / 8;
      bolt(s, [0.222 * sin(k), 0.561, 0.222 * cos(k)], 0.012, trim);
    }
    s.box([0, 0.642, 0], [0.399, 0.082, 0.256], iron, Mat.Metal, 0.024);
    s.box([0, 0.743, 0], [0.208, 0.166, 0.187], steel, Mat.Metal, 0.034);
    for (const d of sides) {
      s.rod([d * 0.138, 0.681, 0], [d * 0.081, 0.759, 0], 0.052, steel, Mat.Metal, 0.052, 6);
      s.rod([d * 0.081, 0.759, 0], [d * 0.183, 0.837, 0], 0.049, steel, Mat.Metal, 0.045, 6);
    }
    s.box([0, 0.856, 0], [0.483, 0.112, 0.256], iron, Mat.Metal, 0.019);
    s.box([0, 0.914, 0], [0.476, 0.023, 0.249], steel, Mat.Metal, 0.007);
    s.rod([0.229, 0.863, 0], [0.454, 0.905, 0], 0.065, steel, Mat.Metal, 0.013, 10);
    s.box([-0.218, 0.859, 0], [0.136, 0.064, 0.186], iron, Mat.Metal, 0.012);
    s.box([0.009, 0.939, 0], [0.379, 0.026, 0.057], 0xff4728, Mat.Hot, 0.006);
    s.box([0.055, 0.954, 0], [0.142, 0.006, 0.029], 0xffba57, Mat.Light, 0.002);
  });
  for (const d of sides) {
    const k = 0.029 * d;
    const path: V[] = [
      [-0.288, 1.023 + k, 0.368],
      [-0.029, 0.964, 0.516],
      [0.019, 0.961 + k, 0.548],
      [0.078, 0.936 + k * 0.668, 0.569],
    ];
    flute(s, path, 0.008, iron, Mat.Metal, 0.862, [0, 1, 0]);
    s.rod(path[0], [-0.12, 0.991 + k * 0.69, 0.47], 0.011, walnut, Mat.Wood);
  }
  bolt(s, [-0.029, 0.964, 0.518], 0.012, trim);
}
function hammer(s: Sculpt, trim: number) {
  s.lathe(
    O,
    [
      [-0.122, 0.023],
      [-0.096, 0.026],
      [0.014, 0.021],
      [0.214, 0.016],
      [0.274, 0.021],
      [0.392, 0.023],
    ],
    walnut,
    Mat.Wood,
    10,
    true,
    true,
    cherry,
  );
  for (const y of [-0.093, 0.079, 0.164, 0.228, 0.384])
    s.cylinder([0, y, 0], y < 0 ? 0.028 : 0.022, 0.016, trim, Mat.Brass, 9);
  const p: V = [0, 0.314, 0];
  s.box(p, [0.103, 0.116, 0.193], iron, Mat.Metal, 0.01);
  s.box(p, [0.114, 0.124, 0.088], trim, Mat.Brass, 0.01);
  for (const d of sides) {
    s.box([0, 0.314, d * 0.095], [0.119, 0.129, 0.033], steel, Mat.Metal, 0.008);
    bolt(s, [d * 0.055, 0.314, 0], 0.016, iron);
  }
}
function book(s: Sculpt, dye: number, trim: number) {
  for (const d of sides)
    s.group(T(0, 0, 0, 0, 0, d * 0.222), () => {
      s.box([d * 0.118, 0, 0], [0.238, 0.026, 0.31], dye, Mat.Wood, 0.007);
      s.box([d * 0.118, -0.013, 0], [0.202, 0.005, 0.268], trim, Mat.Brass, 0.002);
      s.box([d * 0.118, -0.016, 0], [0.184, 0.005, 0.245], walnut, Mat.Wood, 0.002);
      s.box([d * 0.111, 0.026, 0], [0.218, 0.041, 0.289], vellum, Mat.Cloth, 0.007);
      for (const k of sides)
        s.box([d * 0.214, 0.006, k * 0.133], [0.049, 0.041, 0.051], trim, Mat.Brass, 0.005);
      if (s.detail) {
        for (let i = 0; i < 9; i++) {
          const w = 0.126 + 0.026 * sin(i * 3.611 + d);
          s.box(
            [d * (0.036 + w * 0.5), 0.048, (i - 4) * 0.021],
            [w, 0.003, 0.006],
            i === 0 ? 0xc75138 : 0x654130,
            Mat.Paint,
          );
        }
        for (let j = 0; j < 4; j++)
          s.rod(
            [d * 0.026, 0.008 + 0.01 * j, 0.144],
            [d * 0.19, 0.008 + 0.01 * j, 0.144],
            0.0013,
            0xb98463,
            Mat.Paint,
          );
      }
    });
  s.rod([0, 0.003, -0.16], [0, 0.003, 0.16], 0.021, walnut, Mat.Wood, 0.021, 10);
  for (const k of [-0.143, -0.11, 0.11, 0.143])
    s.rod([0, 0.003, k], [0, 0.003, k + 0.013], 0.023, trim, Mat.Brass, 0.023, 10);
  strand(
    s,
    [
      [0, 0.046, 0.078],
      [0.018, 0.046, 0.178],
      [0.036, -0.018, 0.193],
      [0.09, -0.116, 0.201],
    ],
    0.015,
    0xc22346,
    [0, 0, 1],
    0.326,
    Mat.Cloth,
  );
}
function leaf(s: Sculpt) {
  const page = (u: number, v: number): V => [
    0.208 * u,
    0.044 + 0.021 * u + 0.022 * sin(PI * u + 0.26 * v),
    (v - 0.5) * 0.286,
  ];
  s.patch(12, 6, page, (_u, v) => tint(vellum, 0.923 + 0.129 * sin(PI * v)), Mat.Cloth);
  if (s.detail)
    for (let i = 0; i < 9; i++) {
      const w = 0.61 + 0.106 * sin(i * 2.997);
      piping(s, 9, (t) => page(0.146 + w * t, 0.137 + 0.086 * i), 0.0027, i ? 0x704237 : 0xbc3624, Mat.Paint);
    }
}
function sword(s: Sculpt, trim: number) {
  s.lathe(
    O,
    [
      [-0.161, 0.031],
      [-0.112, 0.022],
      [0.111, 0.022],
      [0.158, 0.032],
      [0.894, 0.023],
      [0.969, 0.007],
    ],
    walnut,
    Mat.Wood,
    9,
    true,
    true,
    cherry,
  );
  s.box([0, 0.124, 0], [0.304, 0.039, 0.044], cherry, Mat.Wood, 0.012);
  for (const d of sides) {
    s.rod([0.137 * d, 0.111, 0], [0.137 * d, 0.136, 0], 0.028, trim, Mat.Brass, 0.029);
    s.rod([0.028 * d, 0.173, 0], [0.018 * d, 0.922, 0], 0.013, 0xd78e50, Mat.Wood, 0.006);
  }
  for (let i = 0; i < 8; i++)
    s.cylinder([0, -0.116 + i * 0.027, 0], 0.024, 0.019, i % 2 ? 0xb33e2d : 0x6a2725, Mat.Cloth, 9);
}
function clutch(s: Sculpt, dye: number, trim: number) {
  s.lathe(
    O,
    [
      [-0.112, 0.017],
      [-0.097, 0.058],
      [-0.063, 0.092],
      [-0.016, 0.103],
      [0.049, 0.089],
      [0.104, 0.056],
      [0.133, 0.012],
    ],
    0x77ae85,
    Mat.Paint,
    17,
    true,
    true,
    cream,
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    s.group(T(0.095 * sin(a), 0.02 * cos(i * 11), 0.095 * cos(a), a), () =>
      s.oval(O, [0.02, 0.024, 0.008], dye, Mat.Paint, 9, 5),
    );
  }
  s.lathe(
    [0, -0.123, 0],
    [
      [-0.021, 0.096],
      [0.016, 0.122],
      [0.068, 0.128],
    ],
    walnut,
    Mat.Wood,
    12,
    true,
    false,
  );
  for (let i = 0; i < 6; i++) {
    s.hoop(
      [0, -0.144 + i * 0.017, 0],
      0.112 + 0.015 * sin(i * 0.36),
      0.009,
      i === 4 ? trim : cherry,
      Mat.Wood,
      12,
      4,
    );
  }
  if (s.detail)
    for (let i = 0; i < 14; i++) {
      const a = i * 2.397;
      s.group(T(0.121 * sin(a), -0.069, 0.121 * cos(a), a), () =>
        strand(
          s,
          [
            [0, 0, 0],
            [0.029, 0.026, 0.017],
            [0.036, 0.068, 0.025],
          ],
          0.018,
          0xa3bd61,
          [0, 0, 1],
          0.284,
          Mat.Leaf,
        ),
      );
    }
}
function chalice(s: Sculpt, trim: number) {
  s.lathe(
    O,
    [
      [-0.167, 0.091],
      [-0.144, 0.087],
      [-0.123, 0.042],
      [-0.069, 0.023],
      [0.049, 0.023],
      [0.078, 0.041],
      [0.103, 0.089],
      [0.179, 0.122],
      [0.236, 0.118],
      [0.244, 0.125],
    ],
    trim,
    Mat.Brass,
    17,
    true,
    false,
  );
  s.lathe(
    O,
    [
      [0.246, 0.112],
      [0.168, 0.111],
      [0.113, 0.079],
      [0.096, 0.036],
    ],
    0x794025,
    Mat.Brass,
    17,
    true,
  );
  for (const d of sides) {
    const path: V[] = [
      [d * 0.113, 0.187, 0],
      [d * 0.173, 0.196, 0],
      [d * 0.192, 0.164, 0],
      [d * 0.155, 0.104, 0],
      [d * 0.066, 0.104, 0],
    ];
    flute(s, path, 0.013, trim, Mat.Brass, 0.79, [0, 0, 1], 8, 3);
    s.crystal([d * 0.191, 0.204, 0], 0.018, 0.044, 0xf55c36);
  }
  s.hoop([0, 0.242, 0], 0.121, 0.009, trim, Mat.Brass, 19);
  s.hoop([0, 0.126, 0], 0.103, 0.007, cream, Mat.Brass, 19);
  s.hoop([0, -0.142, 0], 0.09, 0.009, cream, Mat.Brass, 17);
  s.crystal([0, 0.168, 0.113], 0.029, 0.061, 0xff653a);
}
function coin(s: Sculpt, trim: number) {
  s.cylinder(O, 0.033, 0.007, trim, Mat.Brass, 17);
  for (const d of sides) {
    s.hoop([0, 0.004 * d, 0], 0.027, 0.002, cream, Mat.Brass, 19, 4);
    s.crystal([0, 0.004 * d, 0], 0.018, 0.006, 0xfcd05a, Mat.Brass, 6);
  }
}
function keys(s: Sculpt, trim: number) {
  s.group(T(0, -0.08, 0, 0, PI * 0.5), () => s.hoop(O, 0.083, 0.009, trim, Mat.Brass, 21));
  for (let i = -1; i <= 1; i++)
    s.group(T(0.052 * i, -0.133, 0.016 * i, 0, 0, i * 0.214), () => {
      s.group(T(0, 0, 0, 0, PI * 0.5), () => s.hoop(O, 0.026, 0.008, i ? silver : trim, Mat.Brass, 12));
      s.rod([0, -0.024, 0], [0, -0.126 + i * 0.014, 0], 0.009, i ? silver : trim, Mat.Brass);
      for (let j = 0; j < 3; j++)
        s.box(
          [0.014, -0.122 + i * 0.014 + j * 0.016, 0],
          [0.027 + 0.009 * sin(j * 9), 0.012, 0.014],
          i ? silver : trim,
          Mat.Brass,
          0.002,
        );
    });
}
function wrench(s: Sculpt, trim: number) {
  s.box([0, 0.018, 0], [0.042, 0.403, 0.031], steel, Mat.Metal, 0.009);
  s.box([0, -0.025, 0], [0.049, 0.253, 0.046], walnut, Mat.Wood, 0.01);
  s.group(T(0, -0.187, 0, 0, PI / 2), () => s.hoop(O, 0.03, 0.012, silver, Mat.Metal, 9));
  for (const y of [-0.141, 0.089, 0.159]) s.cylinder([0, y, 0], 0.031, 0.019, trim, Mat.Brass, 7);
  for (const d of sides) {
    s.rod([0, 0.182, 0], [d * 0.061, 0.222, 0], 0.028, steel, Mat.Metal, 0.034, 8);
    s.rod([d * 0.061, 0.222, 0], [d * 0.061, 0.264, 0], 0.034, steel, Mat.Metal, 0.029, 8);
    s.rod([d * 0.061, 0.264, 0], [d * 0.044, 0.297, 0], 0.029, silver, Mat.Metal, 0.014, 7);
  }
}
export function props(s: Sculpt, id: number, dye: number, trim: number) {
  s.bind(handwork.main, () => {
    switch (id) {
      case FacilityId.Outskirts:
        s.cylinder([0, 0.041, 0], 0.085, 0.032, trim, Mat.Brass, 16);
        s.cylinder([0, 0.061, 0], 0.074, 0.014, dye, Mat.Paint, 16);
        s.hoop([0, 0.073, 0], 0.078, 0.006, trim, Mat.Brass, 16);
        for (let i = 0; i < 8; i++)
          s.group(T(0, 0.07, 0, (i * PI) / 4), () => s.box([0, 0, 0.061], [0.005, 0.005, 0.015], vellum));
        break;
      case FacilityId.GreatHall:
        dispatch(s, trim);
        break;
      case FacilityId.Blacksmith:
        hammer(s, trim);
        break;
      case FacilityId.ArcaneLibrary:
        book(s, dye, trim);
        break;
      case FacilityId.RuneLaboratory: {
        s.crystal(O, 0.074, 0.249, arc);
        for (const d of sides)
          s.group(T(0, 0.139 * d, 0), () => {
            s.hoop(O, 0.039, 0.008, trim, Mat.Brass, 8);
            s.crystal([0, 0.021 * d, 0], 0.024, 0.056, trim, Mat.Brass);
          });
        break;
      }
      case FacilityId.TrainingGrounds:
        sword(s, trim);
        break;
      case FacilityId.PetSanctuary:
        clutch(s, dye, trim);
        break;
      case FacilityId.TrophyHall:
        chalice(s, trim);
        break;
      case FacilityId.Armory:
        shield(s, blend(dye, steel), trim, 0x71d7ff, 0.734);
        break;
      case FacilityId.PortalChamber: {
        for (let i = 0; i < 2; i++)
          s.group(T(0, 0, 0, 0.436 * i, PI * 0.5 - 0.76 * i), () =>
            s.hoop(O, 0.169 - 0.027 * i, 0.009, trim, Mat.Brass, 26),
          );
        s.crystal(O, 0.048, 0.128, 0x75edff);
        for (const d of sides) s.rod([0, 0.062 * d, 0], [0, 0.18 * d, 0], 0.005, trim, Mat.Brass);
        break;
      }
      case FacilityId.Marketplace: {
        s.lathe(
          O,
          [
            [-0.077, 0.026],
            [-0.061, 0.064],
            [-0.013, 0.071],
            [0.03, 0.053],
            [0.068, 0.034],
            [0.077, 0.049],
          ],
          walnut,
          Mat.Wood,
          12,
          true,
          true,
          cherry,
        );
        s.hoop([0, 0.041, 0], 0.047, 0.005, trim, Mat.Brass, 13);
        for (let i = -1; i <= 1; i++)
          s.group(T(i * 0.013, 0.076, 0.008 * i, 0, 0, 0.32 * i), () => coin(s, trim));
        break;
      }
      case FacilityId.Vault:
        keys(s, trim);
        break;
      case FacilityId.DefenseWorkshop:
        wrench(s, trim);
        break;
    }
  });
  movingProps(s, id, trim);
}
function movingProps(s: Sculpt, id: number, trim: number) {
  s.bind(handwork.moving, () => {
    switch (id) {
      case FacilityId.Outskirts:
        s.rod([0, 0.065, 0], [0, 0.065, 0.068], 0.013, 0xf76231, Mat.Light, 0.001);
        s.rod([0, 0.065, 0], [0, 0.065, -0.062], 0.013, cream, Mat.Paint, 0.001);
        s.cylinder([0, 0.072, 0], 0.011, 0.012, trim, Mat.Brass);
        break;
      case FacilityId.ArcaneLibrary:
        leaf(s);
        break;
      case FacilityId.RuneLaboratory: {
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4;
          s.crystal(
            [0.138 * sin(a), 0.042 * cos(a * 3), 0.138 * cos(a)],
            0.023,
            0.081,
            i % 2 ? arc : 0xcc7dff,
          );
        }
        s.hoop(O, 0.156, 0.004, trim, Mat.Brass, 26);
        break;
      }
      case FacilityId.PortalChamber: {
        s.hoop(O, 0.126, 0.008, trim, Mat.Brass, 19);
        for (let i = 0; i < 9; i++) {
          const a = (TAU * i) / 9;
          s.oval(
            [0.125 * sin(a), 0, 0.125 * cos(a)],
            [0.017, 0.017, 0.017],
            i % 2 ? arc : trim,
            i % 2 ? Mat.Crystal : Mat.Brass,
            7,
            5,
          );
        }
        break;
      }
      case FacilityId.Marketplace:
        coin(s, trim);
        break;
      case FacilityId.DefenseWorkshop:
        cog(s, O, 0.084, trim, 11);
        break;
    }
  });
  if (id === FacilityId.Blacksmith) s.bind(handwork.fixed, () => anvil(s, trim));
}
