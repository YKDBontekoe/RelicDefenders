import { Mat, type Sculpt, type V, PI, TAU, sin, cos, O, sides, T } from '../core/sculpt';
import { banner } from './landscape';
import type { Module } from './castleWalls';

const gold = 0xf2bc5c,
  brass = 0xce8034,
  ivory = 0xffe6aa,
  blue = 0x6fdcff,
  iron = 0x373c56,
  marble = 0xe0d4c3;

function standard(s: Sculpt, dye: number) {
  s.cylinder([0, 0.076, 0], 0.292, 0.152, iron, Mat.Stone, 8, 0.245);
  s.cylinder([0, 0.217, 0], 0.206, 0.149, gold, Mat.Brass, 8, 0.148);
  s.cylinder([0, 1.53, 0], 0.059, 2.658, 0x793f2c, Mat.Wood);
  s.crystal([0, 2.843, 0], 0.142, 0.307, gold, Mat.Brass, 6);
  banner(s, [0, 2.715, 0.045], 0, dye, 2.249, 1.12, gold, false);
  for (const dir of sides) {
    const x = dir * 0.68;
    s.rod([x, 2.723, 0.056], [x, 1.782, 0.056], 0.017, gold, Mat.Brass);
    s.cylinder([x, 1.702, 0.056], 0.065, 0.18, dye, Mat.Cloth, 7, 0.031);
    s.crystal([x, 1.81, 0.056], 0.062, 0.146, gold, Mat.Brass, 7);
    s.rod([x * 0.81, 0.942, 0.144], [0, 0.492, 0.144], 0.024, gold, Mat.Brass);
  }
  // Alternate rays and braided cords distinguish the tournament flag from the keep pennant.
  s.group(T(0, 1.878, 0.169), () => {
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16,
        len = i % 2 ? 0.349 : 0.476;
      s.rod(
        [sin(a) * 0.141, cos(a) * 0.141, 0],
        [sin(a) * len, cos(a) * len, 0],
        0.062,
        i % 2 ? ivory : gold,
        Mat.Brass,
        0.004,
        4,
      );
    }
    s.rod([0, 0, -0.052], [0, 0, 0.054], 0.207, brass, Mat.Brass, 0.198, 16);
    s.rod([0, 0, 0.047], [0, 0, 0.095], 0.168, ivory, Mat.Gilt, 0.123, 12);
    if (s.detail)
      for (const dy of [-1, 1])
        for (let j = 0; j < 3; j++)
          s.crystal([0, dy * (0.555 + 0.116 * j), 0], 0.046 - j * 0.01, 0.117 - j * 0.018, gold, Mat.Brass);
  });
}

function podium(s: Sculpt, dye: number) {
  s.cylinder([0, 0.081, 0], 0.992, 0.162, iron, Mat.Stone, 10, 0.901);
  s.cylinder([0, 0.175, 0], 0.89, 0.072, brass, Mat.Brass, 10);
  s.cylinder([0, 0.328, 0], 0.806, 0.269, marble, Mat.Masonry, 10, 0.713);
  s.cylinder([0, 0.479, 0], 0.776, 0.122, dye, Mat.Tile, 10);
  s.cylinder([0, 0.556, 0], 0.812, 0.081, gold, Mat.Brass, 10, 0.784);
  if (s.detail)
    for (let j = 0; j < 10; j++) {
      s.group(T(0, 0, 0, (TAU * (j + 0.5)) / 10), () => {
        s.crystal([0, 0.343, 0.716], 0.084, 0.218, brass, Mat.Brass, 4);
      });
    }
}

function laurels(s: Sculpt, dye: number) {
  podium(s, dye);
  s.cylinder([0, 0.838, 0], 0.483, 0.509, marble, Mat.Stone, 8, 0.385);
  s.cylinder([0, 1.128, 0], 0.523, 0.156, gold, Mat.Brass, 8, 0.443);
  for (const dir of sides) {
    s.group(T(dir * 0.407, 1.128, dir * 0.121, 0, 0, dir * 0.61), () => {
      s.cylinder([0, 0.153, 0], 0.061, 0.331, iron, Mat.Metal, 8);
      s.box([0, 0.319, 0], [0.498, 0.094, 0.117], gold, Mat.Brass, 0.027);
      s.crystal([0, 0.326, dir * 0.058], 0.082, 0.189, dye, Mat.Crystal);
      s.rod([0, 0.358, 0], [0, 1.58, 0], 0.128, ivory, Mat.Metal, 0.099, 4);
      s.rod([0, 1.58, 0], [0, 1.867, 0], 0.099, ivory, Mat.Metal, 0.001, 4);
      if (s.detail) s.rod([0, 0.492, 0.121], [0, 1.546, 0.098], 0.019, brass, Mat.Brass, 0.011);
    });
    let last: V = [0, 1.137, 0.337];
    for (let i = 1; i <= 9; i++) {
      const a = (2.411 * i) / 9;
      const p: V = [dir * 0.766 * sin(a), 1.893 - 0.766 * cos(a), 0.337];
      s.rod(last, p, 0.027, brass, Mat.Brass);
      for (const sign of sides) {
        const angle = a - 0.14 + sign * 0.532;
        const u: V = [last[0] + dir * 0.225 * cos(angle), last[1] + 0.225 * sin(angle), 0.373];
        s.rod(last, u, 0.059, sign > 0 ? gold : brass, Mat.Brass, 0.003, 5);
      }
      last = p;
    }
  }
  s.rod([0, 1.494, 0.211], [0, 1.494, 0.422], 0.299, gold, Mat.Brass, 0.251, 10);
  s.crystal([0, 1.508, 0.448], 0.123, 0.38, dye, Mat.Crystal);
  s.crystal([0, 2.477, 0.045], 0.157, 0.511, gold, Mat.Gilt, 6);
}

function lion(s: Sculpt, dye: number) {
  podium(s, dye);
  for (const dir of sides) {
    s.oval([dir * 0.428, 0.896, -0.295], [0.269, 0.371, 0.35], brass, Mat.Brass);
    s.oval([dir * 0.27, 1.023, 0.278], [0.164, 0.478, 0.217], gold, Mat.Brass);
    s.oval([dir * 0.271, 0.676, 0.443], [0.201, 0.129, 0.279], gold, Mat.Brass);
    if (s.detail)
      for (let toe = -1; toe < 2; toe++)
        s.oval([dir * 0.271 + toe * 0.09, 0.661, 0.688], [0.048, 0.064, 0.097], ivory, Mat.Brass, 6, 4);
  }
  s.oval([0, 1.154, -0.155], [0.483, 0.702, 0.501], gold, Mat.Brass);
  s.oval([0, 1.821, 0.159], [0.629, 0.655, 0.519], brass, Mat.Brass, 12, 8);
  for (let i = 0; i < 16; i++) {
    const a = (TAU * i) / 16;
    s.rod(
      [0.334 * sin(a), 1.817 + 0.342 * cos(a), 0.526],
      [0.699 * sin(a - 0.09), 1.757 + 0.739 * cos(a), 0.235],
      0.163,
      i % 2 ? 0xa35b29 : 0xc57929,
      Mat.Brass,
      0.03,
      5,
    );
  }
  s.oval([0, 1.924, 0.476], [0.418, 0.407, 0.353], gold, Mat.Brass, 10, 7);
  for (const dir of sides) {
    s.oval([dir * 0.343, 2.218, 0.413], [0.148, 0.166, 0.131], gold, Mat.Brass);
    s.oval([dir * 0.155, 1.976, 0.784], [0.049, 0.052, 0.044], dye, Mat.Crystal);
    s.rod([dir * 0.07, 2.016, 0.802], [dir * 0.283, 2.12, 0.737], 0.052, brass, Mat.Brass, 0.042);
    s.oval([dir * 0.097, 1.77, 0.795], [0.15, 0.121, 0.145], ivory, Mat.Brass);
  }
  s.oval([0, 1.857, 0.898], [0.103, 0.069, 0.06], iron, Mat.Metal);
  s.crystal([0, 1.264, 0.568], 0.159, 0.388, gold, Mat.Brass);
  s.crystal([0, 1.268, 0.664], 0.097, 0.262, dye, Mat.Crystal);
  s.cylinder([0, 2.348, 0.332], 0.269, 0.131, gold, Mat.Brass, 10, 0.309);
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    s.crystal([0.233 * sin(a), 2.443, 0.332 + 0.233 * cos(a)], 0.082, 0.289, gold, Mat.Brass, 5);
  }
}

function spire(s: Sculpt, dye: number) {
  s.cylinder([0, 0.133, 0], 1.487, 0.266, iron, Mat.Masonry, 8, 1.356);
  s.cylinder([0, 0.274, 0], 1.365, 0.093, gold, Mat.Brass, 8);
  s.cylinder([0, 0.519, 0], 1.258, 0.45, marble, Mat.Masonry, 8, 0.962);
  s.cylinder([0, 0.82, 0], 1.032, 0.232, dye, Mat.Tile, 8);
  s.cylinder([0, 0.962, 0], 1.095, 0.146, gold, Mat.Brass, 8, 0.972);
  s.crystal([0, 3.737, 0], 0.851, 6.41, blue, Mat.Crystal, 6);
  for (let j = 0; j < 6; j++) {
    s.group(T(0, 0, 0, (j * TAU) / 6), () => {
      s.rod([0, 0.957, 0.737], [0, 2.775, 1.243], 0.211, brass, Mat.Brass, 0.016, 6);
      s.rod([0, 1, 0.647], [0, 3.341, 0.874], 0.181, ivory, Mat.Masonry, 0.011, 5);
      s.crystal([0, 1.645, 0.984], 0.171, 0.986, dye, Mat.Crystal);
      if (s.detail) s.rod([0, 1.16, 0.846], [0, 1.833, 0.501], 0.153, iron, Mat.Metal, 0.095, 5);
    });
  }
  for (const dir of sides) {
    s.group(T(0, 3.591, 0, 0, dir * 0.681), () => {
      s.hoop(O, 1.104, 0.051, gold, Mat.Brass, 20);
    });
  }
  s.bind(1, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5;
      s.group(T(1.11 * sin(a), 4.746 + 0.428 * cos(a * 2), 1.11 * cos(a), a), () => {
        s.crystal(O, 0.147, 0.766, gold, Mat.Brass, 5);
        s.crystal([0, 0, 0.096], 0.133, 0.477, blue, Mat.Crystal, 5);
      });
    }
  });
}

export function monument(s: Sculpt, kind: Module, dye: number) {
  switch (kind) {
    case 'royal':
      return standard(s, dye);
    case 'victory':
      return laurels(s, dye);
    case 'lion':
      return lion(s, dye);
    case 'spire':
      return spire(s, dye);
  }
}

/** Relief on both faces lets a builder carry the house colours around a curtain wall. */
export function crownRelief(s: Sculpt, dye: number) {
  for (const dir of sides) {
    s.group(T(0, 0, 0, dir > 0 ? 0 : PI), () => {
      s.box([0, 0.266, 0.307], [3.985, 0.216, 0.044], dye, Mat.Tile, 0.014);
      for (const x of [-1.5, -0.5, 0.5, 1.5]) {
        s.box([x, 0.681, 0.306], [0.436, 0.411, 0.051], gold, Mat.Brass, 0.031);
        s.box([x, 0.681, 0.321], [0.363, 0.351, 0.047], dye, Mat.Tile, 0.018);
        s.crystal([x, 0.674, 0.358], 0.089, 0.235, ivory, Mat.Gilt, 4);
        if (!s.detail) continue;
        for (const m of sides) {
          s.rod([x, 0.453, 0.356], [x + m * 0.266, 0.227, 0.356], 0.026, gold, Mat.Brass);
          s.rod([x + m * 0.266, 0.227, 0.356], [x + m * 0.494, 0.411, 0.356], 0.026, gold, Mat.Brass);
        }
      }
    });
  }
}

export function moonRelief(s: Sculpt, dye: number) {
  for (const dir of sides) {
    s.group(T(0, 0, 0, dir > 0 ? 0 : PI), () => {
      s.box([0, 2.794, 0.518], [3.97, 0.343, 0.058], dye, Mat.Tile, 0.016);
      for (const side of sides) {
        const x = side * 1.728;
        s.box([x, 1.316, 0.513], [0.344, 2.244, 0.074], dye, Mat.Tile, 0.025);
        s.crystal([x, 1.214, 0.573], 0.112, 0.788, blue, Mat.Crystal);
        if (s.detail) {
          for (const j of [1, 2, 3, 4]) {
            s.crystal(
              [side * (0.254 + 0.275 * j), 2.804, 0.553],
              0.049,
              0.237 - j * 0.027,
              ivory,
              Mat.Gilt,
              5,
            );
          }
          for (const k of sides)
            s.rod([x, 0.444, 0.562], [x + 0.14 * k, 1.88, 0.562], 0.021, gold, Mat.Brass);
        }
      }
      // A waxing crescent cut from a disc, with slender horns and a full base.
      let last: V = [-0.321, 2.97, 0.565];
      for (let j = 1; j <= 14; j++) {
        const a = -PI * 0.62 + (j * PI * 1.24) / 14;
        const p: V = [0.343 * sin(a), 2.874 - 0.243 * cos(a), 0.567];
        const radius = (i: number) => 0.009 + 0.068 * sin((PI * i) / 14);
        s.rod(last, p, radius(j - 1), gold, Mat.Brass, radius(j), 6);
        last = p;
      }
    });
  }
}
