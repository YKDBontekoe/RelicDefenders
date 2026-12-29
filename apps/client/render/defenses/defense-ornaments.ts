import { Mat, O, PI, T, TAU, sin, cos, sides, type Sculpt, type V } from '../core/sculpt';
import { arc, brass, cream, edge, ink, iron, steel, wood } from '../actors/weapons';
const navy = 0x203755,
  wine = 0x9a2639,
  velvet = 0x512547,
  verdant = 0x317563,
  copper = 0xb06a36;
const aether = 0xad55ff;

export function rampart(s: Sculpt, tier: number, d: number) {
  // Overlapping painted kite shield with a raised ridge on both faces.
  s.group(T(0, 0.801, d * 0.233, d < 0 ? PI : 0), () => {
    // Guide pins slide through the timber while the armored faces separate.
    for (const n of sides)
      s.rod([n * 0.213, 0.08, -0.28], [n * 0.213, 0.08, 0.096], 0.046, steel, Mat.Metal, 0.046, 6);
    for (const n of sides) {
      const high: V = [n * 0.422, 0.263, 0.013],
        corner: V = [n * 0.367, -0.133, 0.033],
        point: V = [0, -0.469, 0.087];
      s.quad([0, 0.343, 0.066], high, corner, [0, 0, 0.137], navy, Mat.Metal, undefined, iron);
      s.quad([0, 0, 0.137], corner, point, [0, -0.132, 0.134], iron, Mat.Metal, undefined, navy);
      s.line([[0, 0.343, 0.066], high, corner, point], 0.025, brass, Mat.Brass, 4);
      if (!s.detail) continue;
      s.rod([n * 0.414, 0.192, 0.019], [n * 0.611, 0.207, 0], 0.057, ink, Mat.Metal, 0.068, 5);
      s.rod([n * 0.611, 0.207, 0], [n * 0.638, -0.347, 0.039], 0.064, steel, Mat.Metal, 0.044, 5);
      s.rod([n * 0.616, -0.287, 0.039], [n * 0.373, -0.389, 0.293], 0.076, iron, Mat.Metal, 0.048, 5);
      s.cylinder([n * 0.614, 0.148, 0], 0.074, 0.042, brass, Mat.Brass, 6);
      if (tier < 3)
        for (let i = 0; i < 3; i++) {
          const y = 0.136 - i * 0.062;
          s.tri(
            [n * 0.094, y - 0.076, 0.136],
            [n * (0.376 - i * 0.029), y + 0.067, 0.084],
            [n * 0.246, y - 0.032, 0.126],
            edge,
            Mat.Brass,
          );
        }
    }
  });
}

export function pennants(s: Sculpt) {
  for (const d of sides) {
    const x = 0.56 * d;
    s.rod([x, 1.773, 0], [x, 1.592, 0.014], 0.046, copper, Mat.Brass, 0.031, 5);
    s.rod([x, 1.599, 0.015], [d * 0.598, 1.414, 0.042], 0.043, wine, Mat.Banner, 0.059, 5);
    s.cylinder([x, 1.559, 0.019], 0.057, 0.042, edge, Mat.Brass, 6);
    if (!s.detail) continue;
    s.group(T(x, 1.723, 0, 0, 0, PI / 2), () => s.hoop(O, 0.081, 0.017, brass, Mat.Brass, 9, 4));
    for (let i = 0; i < 4; i++)
      s.rod(
        [x, 1.517, 0.024],
        [d * (0.509 + 0.038 * i), 1.292 - 0.031 * (i % 2), 0.052 + i * 0.037],
        0.018,
        i % 2 ? edge : wine,
        Mat.Banner,
        0.003,
        4,
      );
    s.line(
      [
        [0.025 * d, 2.035, 0],
        [0.117 * d, 1.944, 0.004],
        [0.183 * d, 1.836, 0],
        [0.425 * d, 1.778, 0],
      ],
      0.019,
      brass,
      Mat.Brass,
      5,
    );
  }
  if (s.detail)
    for (const d of sides)
      s.group(T(0, 0, 0, d < 0 ? PI : 0), () => {
        for (const n of sides) {
          s.line(
            [
              [0, 0.725, 0.248],
              [n * 0.433, 0.969, 0.182],
              [n * 0.408, 1.653, 0.108],
              [0, 1.661, 0.115],
            ],
            0.009,
            edge,
            Mat.Brass,
            4,
          );
          for (let j = 0; j < 5; j++) {
            s.group(T(n * (0.389 + 0.006 * j), 1.578 - 0.138 * j, 0.135 + 0.017 * j, 0, 0, PI / 4), () =>
              s.box(O, [0.029, 0.029, 0.012], brass, Mat.Brass),
            );
          }
        }
        s.tri([-0.082, 1.508, 0.19], [0, 1.63, 0.151], [0.082, 1.508, 0.19], edge, Mat.Brass);
        s.rod([0, 0.759, 0.249], [0, 0.952, 0.235], 0.004, edge, Mat.Brass, 0.029, 4);
      });
}

export function windlass(s: Sculpt) {
  // Laminated bow arms and rear ratchet tensioner.
  for (const d of sides) {
    const x = 0.204 * d;
    s.rod([x, 0.945, -0.28], [x, 1.202, -0.558], 0.041, iron, Mat.Metal, 0.073, 5);
    s.rod([x, 1.169, -0.52], [x * 1.613, 1.169, -0.52], 0.093, brass, Mat.Brass, 0.083, 8);
    if (!s.detail) continue;
    s.rod([x * 1.363, 1.163, -0.527], [x * 1.578, 1.033, -0.623], 0.034, steel, Mat.Metal, 0.029, 5);
    s.rod([x * 1.578, 1.033, -0.623], [x * 2.091, 1.033, -0.623], 0.037, wood, Mat.Wood, 0.041, 5);
    s.rod([x * 0.576, 1.112, -0.392], [x * 0.576, 1.113, 0.678], 0.016, steel, Mat.Metal, 0.021, 5);
    s.rod([x, 0.942, 0.441], [x * 0.841, 0.758, 0.013], 0.039, brass, Mat.Brass, 0.024, 5);
    s.tri([x, 1.043, 0.479], [x * 2.712, 0.856, 0.346], [x * 2.849, 1.046, 0.347], verdant, Mat.Banner);
  }
}
export function limbTrim(s: Sculpt, p: V[], d: number) {
  const elbow = p[3],
    tip = p[4];
  s.rod(elbow, [tip[0] + d * 0.041, tip[1] + 0.164, tip[2] - 0.107], 0.052, brass, Mat.Brass, 0.008, 5);
  if (!s.detail) return;
  for (let i = 0; i < 3; i++) {
    const a = p[i],
      b = p[i + 1];
    s.rod(
      [a[0], a[1] + 0.029, a[2] + 0.066],
      [b[0] + d * 0.018, b[1] + 0.032, b[2] + 0.061],
      0.029,
      edge,
      Mat.Brass,
      0.021,
      4,
    );
  }
  s.group(T(tip[0], tip[1], tip[2], 0, PI / 2), () => {
    s.cylinder(O, 0.103, 0.071, iron, Mat.Metal, 10);
    s.cylinder([0, 0.047, 0], 0.054, 0.031, edge, Mat.Brass, 8);
  });
}

export function harvest(s: Sculpt) {
  for (const d of sides) {
    s.rod([d * 0.437, 1.169, 0], [d * 0.492, 1.164, 0], 0.121, verdant, Mat.Cloth, 0.136, 7);
    s.rod([d * 0.169, 0.835, 0], [d * 0.29, 0.634, 0.078], 0.029, verdant, Mat.Cloth, 0.012, 5);
    s.tri([d * 0.157, 0.767, 0.117], [d * 0.319, 0.567, 0.17], [d * 0.233, 0.796, 0.092], wine, Mat.Banner);
    if (!s.detail) continue;
    for (let i = 0; i < 4; i++)
      s.rod(
        [d * 0.061, 0.711, 0.016],
        [d * (0.089 + 0.053 * i), 0.434 + (i % 2) * 0.054, 0.117 - 0.042 * i],
        0.026,
        0xd19332,
        Mat.Wood,
        0.007,
        4,
      );
    for (let i = 0; i < 3; i++)
      s.box([d * 0.224, 1.052 + 0.04 * i, 0.126], [0.076, 0.016, 0.024], cream, Mat.Cloth);
  }
  // Crooked hat pin, tail scarf and a little corvid that has called the bluff.
  s.quad(
    [-0.157, 1.334, -0.057],
    [-0.186, 1.201, -0.129],
    [-0.451, 1.041, -0.292],
    [-0.497, 1.181, -0.279],
    wine,
    Mat.Banner,
  );
  s.rod([0.199, 1.739, 0], [0.33, 1.962, -0.03], 0.031, copper, Mat.Brass, 0.016, 4);
  s.tri([0.222, 1.79, -0.025], [0.391, 2.019, -0.046], [0.339, 1.808, -0.02], verdant, Mat.Cloth);
  s.group(T(-0.183, 1.792, 0.006, -1.34), () => {
    s.oval(O, [0.093, 0.103, 0.185], ink, Mat.Cloth, 7, 5, false, navy);
    s.oval([0, 0.094, 0.123], [0.087, 0.094, 0.091], ink, Mat.Cloth, 6, 4);
    s.rod([0, 0.087, 0.191], [0, 0.063, 0.323], 0.046, edge, Mat.Brass, 0, 4);
    if (!s.detail) return;
    for (const d of sides) {
      s.rod([d * 0.064, -0.008, 0.06], [d * 0.077, 0.057, -0.271], 0.059, navy, Mat.Cloth, 0.002, 5);
      s.oval([d * 0.069, 0.123, 0.16], [0.014, 0.016, 0.016], cream, Mat.Light, 5, 3);
    }
  });
}

export function graveKnight(s: Sculpt) {
  s.lathe(
    [0, 1.63, 0.024],
    [
      [0.067, 0.261, 0.223],
      [0.131, 0.257, 0.219],
      [0.229, 0.191, 0.167],
      [0.277, 0.081, 0.091],
    ],
    ink,
    Mat.Metal,
    10,
    false,
    true,
    steel,
  );
  s.cylinder([0, 1.723, 0.026], 0.261, 0.052, brass, Mat.Brass, 10, 0.254);
  for (const d of sides) {
    s.quad(
      [d * 0.162, 1.354, -0.061],
      [0, 1.336, -0.147],
      [0, 0.643, -0.341],
      [d * 0.412, 0.509, -0.266],
      velvet,
      Mat.Cloth,
      undefined,
      0x382043,
    );
    s.rod([d * 0.231, 1.717, 0.101], [d * 0.204, 1.509, 0.079], 0.054, iron, Mat.Metal, 0.057, 5);
    if (!s.detail) continue;
    s.rod([d * 0.148, 1.329, -0.058], [d * 0.412, 0.51, -0.27], 0.021, brass, Mat.Brass, 0.008, 4);
    s.rod([d * 0.191, 1.776, 0.194], [d * 0.042, 1.705, 0.248], 0.022, edge, Mat.Brass, 0.016, 5);
    s.tri([d * 0.135, 1.306, -0.143], [0, 1.018, -0.255], [0, 0.681, -0.348], aether, Mat.Rune);
    s.rod([d * 0.236, 1.377, 0.042], [d * 0.318, 1.241, 0.121], 0.042, iron, Mat.Metal, 0.067, 6);
  }
  s.rod([0, 1.739, 0.24], [0, 1.957, -0.036], 0.049, brass, Mat.Brass, 0.033, 6);
  if (s.detail)
    for (let i = 0; i < 6; i++)
      s.rod(
        [0, 1.858, -0.011],
        [0, 2.084 - 0.011 * i, -0.063 - 0.047 * i],
        0.051,
        velvet,
        Mat.Cloth,
        0.028,
        5,
      );
}

export function soulGlass(s: Sculpt) {
  for (const d of sides) {
    s.rod([d * 0.174, 0.216, 0], [d * 0.337, 0.366, 0.022], 0.048, ink, Mat.Metal, 0.036, 5);
    s.rod([d * 0.331, 0.36, 0.024], [d * 0.365, 0.546, 0.069], 0.038, steel, Mat.Metal, 0.005, 5);
    if (!s.detail) continue;
    s.line(
      [
        [d * 0.215, 0.215, -0.112],
        [d * 0.302, 0.104, -0.041],
        [d * 0.304, -0.181, 0.037],
        [d * 0.124, -0.328, 0.088],
      ],
      0.021,
      brass,
      Mat.Brass,
      5,
    );
    s.crystal([d * 0.317, -0.159, 0.052], 0.048, 0.173, arc);
    s.rod([d * 0.181, -0.216, 0.127], [d * 0.232, -0.436, 0.102], 0.028, edge, Mat.Brass, 0.011, 4);
  }
  if (s.detail) {
    s.cylinder([0, 0.362, 0], 0.152, 0.061, copper, Mat.Brass, 8);
    s.group(T(0, 0.437, 0, 0, PI / 2), () => s.hoop(O, 0.078, 0.016, brass, Mat.Brass, 9, 4));
    s.ring([0, -0.285, 0], 0.258, 0.032, arc, Mat.Light, 16);
  }
}

export function gateWings(s: Sculpt) {
  for (const d of sides) {
    s.rod([d * 0.667, 1.263, 0.092], [d * 0.967, 1.019, 0.126], 0.072, iron, Mat.Metal, 0.034, 5);
    s.rod([d * 0.967, 1.019, 0.126], [d * 0.701, 0.611, 0.126], 0.032, brass, Mat.Brass, 0.066, 5);
    s.rod([d * 0.562, 1.469, 0.109], [d * 0.423, 1.284, 0.138], 0.073, 0xe6cc9d, Mat.Stone, 0.015, 5);
    if (!s.detail) continue;
    s.line(
      [
        [0, 1.851, 0.146],
        [d * 0.306, 1.794, 0.167],
        [d * 0.683, 1.346, 0.163],
      ],
      0.037,
      brass,
      Mat.Brass,
      6,
    );
    for (let j = 0; j < 3; j++) {
      const x = d * (0.264 + 0.102 * j);
      s.rod(
        [x, 1.671 - 0.077 * j, 0.152],
        [x + d * 0.026, 1.977 - 0.119 * j, 0.061],
        0.044,
        iron,
        Mat.Metal,
        0.007,
        4,
      );
      s.box([d * 0.671, 0.485 + 0.378 * j, -0.193], [0.066, 0.252, 0.028], aether, Mat.Rune);
    }
    s.box([d * 0.675, 0.407, 0.24], [0.081, 0.429, 0.073], ink, Mat.Metal, 0.019);
    s.crystal([d * 0.676, 0.53, 0.27], 0.044, 0.172, arc);
    s.rod([d * 0.631, 0.263, 0.076], [d * 0.863, 0.241, 0.383], 0.077, steel, Mat.Metal, 0.034, 6);
  }
}

export function reliquary(s: Sculpt, icy: boolean) {
  const color = icy ? 0x75edff : aether;
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5,
      x = sin(a),
      z = cos(a);
    const y = 0.678 + 0.054 * (i % 2);
    s.rod(
      [x * 0.224, 0.311, z * 0.224],
      [x * 0.378, 0.479, z * 0.378],
      0.064,
      icy ? steel : ink,
      Mat.Metal,
      0.049,
      5,
    );
    s.rod(
      [x * 0.378, 0.466, z * 0.378],
      [x * 0.443, y, z * 0.443],
      0.05,
      icy ? edge : brass,
      Mat.Brass,
      0.012,
      5,
    );
    if (!s.detail) continue;
    s.crystal([x * 0.441, y, z * 0.441], 0.039, 0.111, color, Mat.Light);
    if (icy) {
      s.rod(
        [x * 0.192, 0.348, z * 0.192],
        [x * 0.315, 0.883 + (i % 3) * 0.131, z * 0.322],
        0.094,
        0x448edf,
        Mat.Crystal,
        0.004,
        5,
      );
      s.rod(
        [x * 0.185, 0.362, z * 0.186],
        [x * 0.316, 0.91 + (i % 3) * 0.131, z * 0.323],
        0.033,
        0x94ebff,
        Mat.Crystal,
        0.004,
        5,
      );
    }
  }
  if (!icy || s.detail) {
    s.hoop([0, 0.47, 0], 0.331, 0.027, brass, Mat.Brass, 16, 4);
    if (s.detail) s.hoop([0, 0.507, 0], 0.352, 0.011, color, Mat.Light, 18, 4);
  }
}
