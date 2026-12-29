import { ClassId } from '../../../../packages/content/ids';
import { FacilityId } from '../../../../packages/content/facilities';
import { SpeciesId, ArmorSkinId, HairId, BodyId, MarkId } from '../../../../packages/progression/catalog';
import type { Appearance } from '../../../../packages/progression/types';
import {
  type V,
  type Sculpt,
  T,
  O,
  Mat,
  PI,
  sin,
  cos,
  sides,
  tint,
  blend,
  color,
  TAU,
  sum,
  scale,
  lerp,
  clamp,
  sqrt,
  max,
  abs,
  mix,
  random,
} from '../core/sculpt';
import { cream, ink, iron, steel, bolt, cog, arc } from './weapons';
import { type Cut, shape, flute, strand, curve, piping } from './tailor';

const gauss = (x: number) => Math.exp(-x * x);
export const irisJoint = 20;
// Hero portraits use a compact rig. This slot belongs to the jaw in the
// separate talking character rig, which has its own pupil channel.
export const pupilJoint = 21;
export const speakingJoint = 21;
/** Additional channels used only by the conversational cast. */
export const expressionKeys = { left: 26, right: 27, pupils: 28, jaw: 29, blink: 30, lip: 31 } as const;
interface Features {
  tone: number;
  lips: number;
  iris: number;
  hair: number;
  gold: number;
  dye: number;
  slim: boolean;
  wide: boolean;
  beard: boolean;
  elf: boolean;
  dwarf: boolean;
  beast: boolean;
  masked: boolean;
  jaw: number;
  bridge: number;
  eye: number;
  brow: number;
  expression: number;
  age: number;
}
function features(a: Appearance, id: number): Features {
  const f = a.face,
    slim = a.body === BodyId.Slender,
    wide = a.body === BodyId.Broad,
    beard = f === 9 || f === 14;
  const tone = color(a.skin);
  return {
    slim,
    wide,
    beard,
    elf: a.species === SpeciesId.Elf,
    dwarf: a.species === SpeciesId.Dwarf,
    beast: a.species === SpeciesId.Beastfolk,
    masked: id === ClassId.Reaper,
    tone,
    lips: blend(tone, 0xac383b, slim ? 0.56 : 0.33),
    iris: color(a.eyes),
    hair: color(a.hairColor),
    gold: color(a.trim),
    dye: color(a.dye),
    jaw: (f % 4) * 0.038 + (wide ? 0.13 : slim ? -0.066 : 0),
    bridge: 1 + 0.105 * ((f + 2) % 3) + (wide ? 0.18 : 0),
    eye: 0.032 + 0.001 * (f % 3),
    brow: Math.floor(f / 4) * 0.0017 + (wide ? 0.002 : 0),
    expression: ((f + 3) % 5) * 0.09 + (slim ? 0.16 : 0),
    age: Math.floor(f / 4),
  };
}
function cheekMark(
  s: Sculpt,
  a: Appearance,
  F: Features,
  side: number,
  faceZ: (x: number, y: number) => number,
) {
  const tone = F.tone;
  if (a.mark && (a.mark !== MarkId.Scar || side === 1)) {
    const mark =
      a.mark === MarkId.Pigment
        ? tint(tone, 0.36)
        : a.mark === MarkId.Scar
          ? 0x9c302a
          : a.mark === MarkId.GoldStreak
            ? F.gold
            : F.iris;
    const etched = a.mark === MarkId.Glowing ? Mat.Light : Mat.Skin;
    for (let j = 0; j < (a.mark === MarkId.Scar ? 1 : 2); j++) {
      const pts: V[] = [];
      for (let i = 0; i < 6; i++) {
        const x = side * (0.035 + 0.0065 * i),
          y = -0.015 - 0.009 * j - 0.004 * i;
        pts.push([x, y, faceZ(x, y) + 0.001]);
      }
      flute(s, pts, (t) => 0.0003 + 0.0026 * sin(PI * t), mark, etched, 0.45);
    }
  }
}

/** A single smooth facial surface, including eye sockets, nasolabial and cheek planes. */
function portrait(s: Sculpt, a: Appearance, F: Features, voice = false) {
  const { tone, slim, beard, jaw, dwarf, bridge, beast, expression } = F;
  const chin = 1 + jaw,
    round = dwarf ? 1.09 : 1;
  const profile: Cut[] = [
    [-0.116, 0.01, 0.009, 0.061],
    [-0.113, 0.024 * chin, 0.026, 0.047],
    [-0.107, 0.038 * chin, 0.037, 0.036],
    [-0.094, 0.045 * chin, 0.053, 0.019],
    [-0.084, 0.049 * chin, 0.064, 0.012],
    [-0.068, 0.057 * chin, 0.073, 0.006],
    [-0.055, 0.065 * chin, 0.078, 0.001],
    [-0.034, 0.077 * round, 0.082, 0],
    [-0.019, 0.084 * round, 0.086, -0.002],
    [0.003, 0.084 * round, 0.084, -0.004],
    [0.021, 0.085 * round, 0.092, -0.005],
    [0.042, 0.084 * round, 0.091, -0.006],
    [0.073, 0.081 * round, 0.088, -0.007],
    [0.095, 0.071 * round, 0.074, -0.008],
    [0.119, 0.046 * round, 0.05, -0.012],
    [0.128, 0.004, 0.004, -0.013],
  ];
  const profileAt = (y: number) => {
    let n = 1;
    for (; n < profile.length - 1; n++) if (y <= profile[n][0]) break;
    const p = profile[n - 1],
      q = profile[n],
      u = clamp((y - p[0]) / (q[0] - p[0]));
    return [mix(p[1], q[1], u), mix(p[2], q[2], u), mix(p[3]!, q[3]!, u)];
  };
  function faceZ(x: number, y: number) {
    const [radius, d, z] = profileAt(y);
    const sx = abs(x),
      nx = sx / radius;
    const front = sqrt(max(0, 1 - nx * nx));
    const orbit = gauss((sx - F.eye) / 0.023) * gauss((y - 0.002) / 0.016);
    const malar = gauss((sx - 0.048) / 0.029) * gauss((y + 0.022) / 0.02);
    const bunny = gauss(x / 0.026) * gauss((y + 0.057) / 0.034);
    const brow = gauss((sx - 0.035) / 0.032) * gauss((y - 0.018) / 0.011);
    const septum = gauss(x / 0.011) * gauss((y + 0.009) / 0.038);
    const tip = gauss(x / (dwarf ? 0.022 : 0.014)) * gauss((y + 0.034) / 0.013);
    const wings = gauss((sx - 0.013) / 0.007) * gauss((y + 0.041) / 0.008);
    const chin = gauss(x / 0.026) * gauss((y + 0.094) / 0.016);
    const temple = gauss((sx - 0.061) / 0.016) * gauss((y + 0.012) / 0.023);
    return (
      z +
      d * front +
      front *
        (bunny * 0.01 +
          malar * 0.009 -
          orbit * 0.005 +
          brow * 0.006 +
          (beast ? 0 : bridge * (septum * 0.012 + tip * 0.016 + wings * 0.009)) +
          chin * 0.006 +
          temple * 0.005 +
          nx * nx * 0.023)
    );
  }
  const half = F.masked || s.detail === 0;
  s.patch(
    half ? 32 : s.detail === 2 ? 112 : 64,
    half ? 21 : s.detail === 2 ? 61 : 31,
    (u, v) => {
      const angle = u * TAU,
        y = mix(-0.116, 0.128, v),
        [w, d, z] = profileAt(y);
      const x = sin(angle) * w;
      return [x, y, cos(angle) >= 0 ? faceZ(x, y) : z + cos(angle) * d];
    },
    (_u, _v, [x, y, z]) => {
      const front = smooth(z);
      const eye = gauss((abs(x) - F.eye) / 0.032) * gauss((y - 0.001) / 0.019);
      const cheek = gauss((abs(x) - 0.046) / 0.023) * gauss((y + 0.026) / 0.021);
      const stubble = beard ? clamp((-y - 0.064 + abs(x) * 0.327) * 19) : 0;
      const nose = gauss(x / 0.021) * gauss((y + 0.038) / 0.014);
      const recess = gauss(x / 0.02) * gauss((y + 0.049) / 0.0048);
      let c = blend(tone, 0xbb3e36, (slim ? 0.31 : 0.21) * cheek * front);
      c = blend(c, 0xd55947, nose * (dwarf ? 0.41 : 0.244) * front);
      c = blend(c, F.hair, stubble * (dwarf ? 0.62 : 0.736));
      const shade =
        0.799 + 0.231 * front - 0.107 * gauss((y - 0.069) / 0.045) - 0.122 * gauss((y + 0.083) / 0.016);
      return tint(c, shade * (1 - (0.224 * recess + 0.294 * eye) * front));
    },
    Mat.Skin,
    true,
  );
  function smooth(z: number) {
    return clamp(0.5 + z * 6);
  }
  const freckles = random(a.face * 13 + 3);
  for (const side of sides) {
    // Ear helix and the recessed plane below.
    const path: V[] = [
      [side * 0.072, -0.037, 0.006],
      [side * 0.091, -0.039, 0.006],
      [side * 0.104, -0.011, -0.01],
      [side * (F.elf ? 0.184 : 0.102), F.elf ? 0.055 : 0.018, F.elf ? -0.046 : -0.018],
      [side * 0.087, 0.018, -0.003],
      [side * 0.077, 0.004, 0.011],
    ];
    if (!beast) {
      const h: V = [side * 0.083, -0.012, 0.003];
      for (let i = 1; i < path.length; i++) {
        s.tri(h, path[i - 1], path[i], tint(tone, 0.76), Mat.Skin);
      }
      flute(s, path, (t) => 0.006 + 0.002 * sin(PI * t), tint(tone, 1.04), Mat.Skin, 0.86, [0, 0, 1], 7, 3);
      s.oval([side * 0.084, -0.032, 0.006], [0.011, 0.016, 0.01], tone, Mat.Skin);
      if (slim || F.elf || dwarf) {
        s.group(T(side * 0.091, -0.048, 0.006, 0, PI / 2), () =>
          s.hoop(O, 0.013, 0.0026, F.gold, Mat.Brass, 10, 5),
        );
        if (F.elf) s.crystal([side * 0.091, -0.074, 0.006], 0.006, 0.032, F.iris);
      }
    }
    // Eye surface follows the brow instead of protruding from the head.
    const e = F.eye;
    const eyeWidth = voice && dwarf ? 0.0168 : slim ? 0.0205 : 0.018;
    const rise = (t: number) => 0.001 + (slim ? 0.006 : 0.0038) * (t - 0.5);
    const upper = (t: number) =>
      rise(t) + (0.0094 - expression * 0.002) * sin(t * PI) ** (voice && dwarf ? 0.571 : 0.72);
    const lower = (t: number) => rise(t) - (0.0057 + expression * 0.002) * sin(t * PI) ** 0.91;
    const eyeAt = (t: number, v: number, pad = 0): V => {
      const x = side * (e + (t * 2 - 1) * eyeWidth);
      const y = mix(lower(t), upper(t), v);
      return [x, y, faceZ(x, y) + 0.0015 + 0.0033 * sin(t * PI) * sin(v * PI) + pad];
    };
    const lash = blend(0x291822, F.hair, 0.24);
    s.bind(irisJoint, () => {
      s.patch(
        16,
        6,
        (t, v) => eyeAt(t, v),
        (_t, v) => tint(0xffe7d2, 0.662 + 0.317 * sin(v * PI)),
        Mat.Skin,
      );
      const iris = F.masked ? F.iris : blend(F.iris, 0x151022, 0.25);
      const center = eyeAt(0.47, 0.55, 0.0006);
      const renderIris = () =>
        s.group(
          T(...center, side * 0.26, -0.04, 0.071 * side, voice ? (dwarf ? 1.248 : 1.161) : 1, 1, 1),
          () => {
            s.oval(O, [0.0077, 0.007, 0.0022], 0x221829, Mat.Fur, 12, 6);
            s.oval(
              [0, 0, 0.00115],
              [0.0069, 0.0063, 0.00163],
              iris,
              F.masked ? Mat.Hot : Mat.Skin,
              14,
              7,
              true,
              tint(iris, 0.37),
            );
            s.oval([0, 0.001, 0.00261], [0.0036, 0.0048, 0.00081], 0x191320, Mat.Fur, 9, 5);
            s.oval([0.002, 0.0028, 0.0032], [0.00169, 0.00161, 0.00051], 0xfff9f0, Mat.Light, 6, 4);
            if (s.detail > 1)
              s.oval([-0.0018, -0.0031, 0.0031], [0.00072, 0.00066, 0.00032], 0xefe7eb, Mat.Light, 6, 4);
          },
        );
      if (voice) s.bind(expressionKeys.pupils, renderIris);
      else if (s.detail > 1) s.bind(pupilJoint, renderIris);
      else renderIris();
      piping(s, 9, (t) => eyeAt(t, 1, 0.001), slim ? 0.00168 : 0.00136, lash, Mat.Fur);
      piping(s, 9, (t) => eyeAt(t, 0, 0.00063), 0.00083, tint(tone, 0.62), Mat.Skin);
      if (slim) {
        const tip = eyeAt(1, 1, 0.00072);
        s.tri(tip, sum(tip, [side * 0.007, 0.005, -0.001]), eyeAt(0.73, 0.97, 0.001), lash, Mat.Fur);
        for (let j = 0; j < 4; j++) {
          const p = eyeAt(0.65 + 0.09 * j, 1, 0.001);
          s.rod(p, sum(p, [side * 0.005, 0.0033, 0.001]), 0.00091, lash, Mat.Fur, 0.00008, 4);
        }
      }
    });
    if (s.detail > 0)
      flute(
        s,
        [eyeAt(0.19, 1), eyeAt(0.441, 1), eyeAt(0.741, 1), eyeAt(0.944, 1)].map((p) =>
          sum(p, [0, 0.004, -0.0013]),
        ),
        (t) => 0.00044 + 0.00059 * sin(PI * t),
        tint(tone, 0.621),
        Mat.Skin,
      );
    if (voice && s.detail > 0) {
      const age = F.age;
      const folds = dwarf ? 3 : age > 1 ? 2 : 1;
      for (let j = 0; j < folds; j++) {
        const crease = (t: number): V => {
          const x = side * (0.041 + 0.012 * t + 0.006 * j);
          const y = -0.009 - 0.009 * j + 0.003 * t - 0.002 * sin(PI * t);
          return [x, y, faceZ(x, y) + 0.00031];
        };
        flute(
          s,
          [crease(0), crease(0.31), crease(0.67), crease(1)],
          (t) => 0.00016 + 0.00046 * sin(PI * t),
          tint(tone, 0.734),
          Mat.Skin,
          0.64,
        );
      }
      if (dwarf) {
        for (let i = 0; i < 2; i++) {
          const crease = (t: number): V => {
            const x = side * 0.053 * t;
            const y = 0.051 + 0.01 * i + 0.003 * sin(PI * t);
            return [x, y, faceZ(x, y) + 0.00018];
          };
          flute(
            s,
            [crease(0), crease(0.32), crease(0.72), crease(1)],
            (t) => 0.00014 + 0.00039 * sin(PI * t),
            tint(tone, 0.824),
            Mat.Skin,
            0.64,
          );
        }
      }
    }
    const eyebrow = (t: number): V => {
      const x = side * (0.011 + 0.049 * t);
      const slope = voice ? (dwarf ? -0.0034 : slim ? 0.0041 : 0.005) : 0.007 + F.brow;
      const y =
        (voice && dwarf ? 0.0147 : 0.018) + slope * (t - 0.48) + sin(t * PI) * (0.005 + 0.008 * expression);
      return [x, y, faceZ(x, y) + 0.0027];
    };
    const hair = F.dwarf ? F.hair : blend(F.hair, 0x241624, F.elf ? 0.62 : 0.28);
    const brow = () => {
      flute(
        s,
        [eyebrow(0), eyebrow(0.4), eyebrow(0.73), eyebrow(1)],
        (t) => (slim ? 0.00321 : dwarf ? 0.0054 : 0.00425) * (0.16 + 0.96 * sin(0.8 + t * 2.31)),
        hair,
        Mat.Fur,
        0.687,
        [0, 0, 1],
        8,
        4,
      );
      if (s.detail > 1 && dwarf) {
        for (let i = 0; i < 6; i++) {
          const q = eyebrow(0.081 + i * 0.138);
          strand(
            s,
            [q, sum(q, [side * 0.004, 0.004, 0.001]), sum(q, [side * 0.012, 0.004, 0.002])],
            0.00177,
            tint(hair, 1.119),
          );
        }
      }
    };
    if (voice) s.bind(side < 0 ? expressionKeys.left : expressionKeys.right, brow);
    else brow();
    cheekMark(s, a, F, side, faceZ);
    if (s.detail && slim)
      for (let i = 0; i < 12; i++) {
        const x = side * (0.007 + 0.046 * freckles()),
          y = -0.025 + 0.016 * freckles();
        s.oval([x, y, faceZ(x, y) + 0.0001], [0.00092, 0.00083, 0.00057], tint(tone, 0.64), Mat.Skin, 5, 3);
      }
  }
  if (!beast) {
    const w = dwarf ? 1.7 : slim ? 0.89 : 1;
    const noseTone = blend(tone, 0xd35946, dwarf ? 0.32 : 0.12);
    if (dwarf)
      s.oval(
        [0, -0.038, 0.098],
        [0.024, 0.016, 0.017],
        tint(noseTone, 0.886),
        Mat.Skin,
        18,
        8,
        true,
        tint(noseTone, 1.119),
      );
    for (const side of sides) {
      const k = side * 0.01 * w,
        depth = faceZ(k, -0.0456);
      s.oval([k, -0.0456, depth + 0.00016], [0.0035 * w, 0.00127, 0.0019], tint(tone, 0.381), Mat.Skin, 8, 4);
    }
  } else {
    const muzzle = blend(tone, cream, 0.386);
    for (const d of sides) s.oval([d * 0.019, -0.051, 0.095], [0.036, 0.029, 0.047], muzzle, Mat.Fur, 16, 8);
    const chin = () => s.oval([0, -0.068, 0.091], [0.039, 0.026, 0.046], tint(muzzle, 0.799), Mat.Fur, 15, 7);
    if (voice) s.bind(expressionKeys.jaw, chin);
    else chin();
    for (const d of sides) {
      flute(
        s,
        [
          [0, -0.039, 0.138],
          [0, -0.062, 0.137],
          [d * 0.023, -0.071, 0.133],
          [d * 0.041, -0.066, 0.118],
        ],
        (t) => 0.0024 - 0.0016 * t,
        tint(tone, 0.364),
        Mat.Fur,
      );
    }
    s.oval([0, -0.033, 0.135], [0.024, 0.012, 0.014], 0x322330, Mat.Metal, 11, 6);
    for (const side of sides) {
      s.group(T(side * 0.091, 0.103, 0.004, 0, -0.19, -0.414 * side), () => {
        s.lathe(
          O,
          [
            [-0.014, 0.06, 0.044],
            [0.04, 0.044, 0.023],
            [0.147, 0.002, 0.001],
          ],
          tone,
          Mat.Fur,
          10,
          true,
          true,
          F.hair,
        );
        s.tri(
          [-0.038, 0.007, 0.041],
          [0.035, 0.007, 0.041],
          [0, 0.13, 0.017],
          blend(tone, 0xf48372, 0.5),
          Mat.Skin,
        );
        for (let i = 0; i < 3; i++)
          strand(
            s,
            [
              [0.02 * i, -0.028, 0.002],
              [0.02 * i + 0.005, 0.022, -0.005],
              [0.02 * i + 0.012, 0.081 - i * 0.015, 0],
            ],
            0.014,
            F.hair,
          );
      });
    }
  }
  if (!F.masked && !beast) {
    const width = slim ? 0.029 : 0.031;
    const line = (t: number, pad = 0): V => {
      const x = (t - 0.5) * width * 2;
      const smile = expression + (voice ? 0.18 : 0);
      const y = -0.067 + smile * 0.011 * (1 - sin(t * PI)) + smile * 0.005 * (t - 0.5);
      return [x, y, faceZ(x, y) + 0.0012 + pad];
    };
    const top = (t: number) => sin(PI * t) * (0.0046 + 0.0024 * (1 - gauss((t - 0.5) / 0.115)));
    const bottom = (t: number) => sin(PI * t) * (slim ? 0.0071 : 0.0053);
    s.patch(
      20,
      6,
      (t, v) => {
        const p = line(t);
        return [p[0], p[1] + mix(-bottom(t), top(t), v), p[2] + sin(t * PI) * sin(v * PI) * 0.002];
      },
      (_t, v) => tint(F.lips, 1.13 - v * 0.37),
      Mat.Skin,
    );
    piping(s, 16, (t) => line(t, 0.002), 0.0014, blend(F.lips, 0x24162a, 0.6), Mat.Fur);
    if (voice)
      s.bind(speakingJoint, () => {
        s.patch(
          18,
          6,
          (t, v) => {
            const p = line(t, 0.0042);
            return [p[0], p[1] + (0.004 - 0.014 * v) * sin(t * PI), p[2] + 0.001 - 0.0014 * abs(0.5 - v)];
          },
          (_t, v) => (v < 0.3 ? 0xffead3 : v > 0.864 ? F.lips : 0x41182a),
          Mat.Skin,
        );
      });
  }
}

/** A broad swept lock with a sharp silhouette, a softer raised centre and
 * pre-painted longitudinal strands. Uneven partings keep the fringe organic. */
function lock(s: Sculpt, path: V[], width: number, c: number, axis: V = [0, 0, 1], round = 0.47, seed = 1) {
  const n = s.detail === 2 ? 18 : s.detail ? 11 : 7;
  const k = sin(seed * 17.314);
  flute(
    s,
    path,
    (t) => width * (0.013 + sin(PI * (0.131 + t * 0.869)) ** 0.739),
    (u, v) => {
      const a = TAU * u + 0.118 * sin(v * 4.7 + seed);
      const variation = 0.078 * sin(a * 7) + 0.046 * sin(a * 11 + seed) + 0.057 * cos(2 * a + v * 1.3);
      return tint(c, 0.63 + (0.31 + 0.051 * k) * sin(v * PI * 1.086) + variation + 0.053 * sin(a + 1.1));
    },
    Mat.Hair,
    round,
    axis,
    n,
    s.detail === 2 ? 4 : 2,
    0.07,
  );
}
function beard(s: Sculpt, F: Features, steward = false) {
  const c = F.hair;
  const long = F.dwarf || (F.beard && F.age === 2);
  if (!long) {
    // Finer whiskers break up a painted five-o'clock shadow at the jaw.
    const r = random(71);
    for (const d of sides) {
      for (let i = 0; i < 20; i++) {
        const u = i / 19;
        const x = (0.004 + u * 0.068) * d;
        const a = sin(u * PI * 0.5);
        const y = -0.083 + 0.053 * u ** 2;
        const z = 0.082 - 0.056 * u ** 3;
        const path: V[] = [
          [x, y, z - 0.007],
          [x * 0.947, y - 0.014, z],
          [x * 0.89, -0.124 + 0.044 * u * u, z - 0.012],
        ];
        lock(s, path, 0.012 + r() * 0.005, tint(c, 0.866 + 0.421 * r()), [d * 0.52 * a, 0, 1], 0.713, i);
      }
      const path: V[] = [
        [d * 0.0006, -0.053, 0.091],
        [d * 0.013, -0.052, 0.092],
        [d * 0.031, -0.059, 0.083],
        [d * 0.043, -0.063, 0.075],
      ];
      lock(s, path, 0.0052, c, [0, 0, 1], 0.63);
      if (s.detail)
        for (let k = 0; k < 6; k++) {
          const a = curve(path, k / 7);
          s.rod(a, sum(a, [d * 0.004, -0.003, 0.002]), 0.00091, c, Mat.Fur, 0.0002, 4);
        }
    }
    return;
  }
  const r = random(11);
  const drape = steward ? 0.066 : 0;
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      const k = i / 7;
      const x = (0.008 + 0.072 * k) * side;
      const y = -0.071 + 0.049 * k * k;
      const z = 0.076 - 0.056 * k * k;
      lock(
        s,
        [
          [x, y, z],
          [x + 0.009 * side, -0.101 + 0.038 * k, z + 0.023],
          [x * 1.069, -0.143 + 0.043 * k, z + 0.012],
          [x * 0.872, -0.236 + 0.131 * k, z + 0.037 + drape * 0.711],
          [x * 0.706, -0.197 - 0.079 * (1 - k) + 0.083 * k, z + 0.048 + drape],
        ],
        0.023 + r() * 0.011,
        tint(c, 0.944 + r() * 0.183),
        [0, 0, 1],
        0.595,
        i,
      );
    }
    for (let j = 0; j < 3; j++) {
      const path: V[] = [];
      for (let i = 0; i < 9; i++) {
        const k = i / 8,
          a = (j * TAU) / 3 + i * 1.52;
        path.push([
          side * (0.064 - 0.031 * k) + 0.009 * sin(a),
          -0.09 - 0.204 * k,
          0.105 + (0.039 + drape) * k + 0.009 * cos(a),
        ]);
      }
      flute(s, path, (u) => 0.013 - 0.006 * u, tint(c, 1 - 0.084 * j), Mat.Fur, 1, [0, 0, 1], 8, 2, 0.084);
    }
    for (const k of [0.31, 0.76, 0.82])
      s.cylinder(
        [side * (0.064 - 0.031 * k), -0.09 - 0.204 * k, 0.105 + (0.039 + drape) * k],
        0.023,
        0.014,
        F.gold,
        Mat.Brass,
        12,
      );
    lock(
      s,
      [
        [side * 0.031, -0.26, 0.126 + drape * 0.83],
        [side * 0.034, -0.294, 0.144 + drape],
        [side * 0.043, -0.333, 0.147 + drape],
      ],
      0.023,
      c,
    );
    lock(
      s,
      [
        [side * 0.002, -0.052, 0.102],
        [side * 0.018, -0.054, 0.103],
        [side * 0.04, -0.061, 0.097],
        [side * 0.078, -0.059, 0.08],
        [side * 0.108, -0.023, 0.064],
      ],
      0.019,
      c,
      [0, 0, 1],
      0.854,
    );
    lock(
      s,
      [
        [side * 0.02, -0.057, 0.096],
        [side * 0.047, -0.067, 0.095],
        [side * 0.081, -0.064, 0.089],
        [side * 0.094, -0.046, 0.072],
      ],
      0.009,
      tint(c, 1.083),
      [0, 0, 1],
      0.9,
    );
  }
}
function hairCap(s: Sculpt, F: Features, hood: boolean) {
  const c = F.hair;
  const front = (p: number) => max(0, cos(p));
  const hairline = (p: number) => {
    const peak = p + 0.211;
    const temple = front(p);
    const recede = F.dwarf ? 0.141 : 0;
    return -0.273 + 0.711 * temple ** 1.496 + 0.12 * abs(sin(peak * 2)) + recede * temple;
  };
  s.patch(
    44,
    14,
    (u, v) => {
      const p = u * TAU;
      const alpha = mix(hairline(p), 1.566, v);
      const radius = cos(alpha) * (1 + 0.026 * sin(p * 6 + v * 2));
      return [
        0.104 * sin(p) * radius,
        0.014 + (hood ? 0.118 : 0.139) * sin(alpha),
        -0.014 + 0.118 * cos(p) * radius,
      ];
    },
    (u, v) => tint(c, 0.68 + 0.314 * v + 0.061 * cos(u * TAU * 8)),
    Mat.Fur,
    true,
  );
}

function hairstyle(s: Sculpt, a: Appearance, F: Features, id: number) {
  const style = a.hair,
    c = F.hair;
  const hood = id === ClassId.Huntress || id === ClassId.Reaper;
  const long = style === HairId.Long || style === HairId.SweptFringe || style === HairId.Bangs;
  const spiked = style === HairId.Spiked || style === HairId.Windswept;
  const r = random(736 + style);
  const tone = () => tint(c, 0.906 + r() * 0.236);
  hairCap(s, F, hood);
  for (const d of sides) {
    const center =
      style === HairId.Spiked
        ? 0.013
        : style === HairId.Long
          ? 0.002
          : style === HairId.Windswept
            ? -0.029
            : style === HairId.Tied
              ? 0.036
              : style === HairId.Bangs
                ? -0.015
                : 0.013;
    const count = hood ? 3 : s.detail ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1),
        k = 1 - u;
      const root: V = [center - d * 0.012, 0.086 + 0.022 * u, 0.048 - 0.122 * u];
      const peak: V = [
        center + d * 0.029 * (0.52 + u),
        0.133 + 0.019 * k + 0.011 * sin(i * 3),
        0.069 - 0.146 * u,
      ];
      const side: V = [d * (0.077 + 0.028 * u), 0.106 - 0.013 * k + 0.021 * cos(i), 0.069 - 0.148 * u];
      const fork: V = [d * (0.112 + 0.008 * sin(3 * i)), 0.056 - 0.043 * u, 0.018 - 0.114 * u];
      const tip: V = [d * (0.136 + 0.019 * r()), 0.002 - 0.057 * u, -0.091 - 0.079 * u];
      if (hood) {
        root[1] = 0.082;
        peak[1] = 0.105;
        side[0] *= 0.84;
        fork[0] *= 0.805;
        tip[0] *= 0.709;
      } else if (id === ClassId.Engineer) {
        peak[2] -= 0.032;
        peak[1] -= 0.004;
        side[1] += 0.019;
        side[2] -= 0.016;
        fork[0] *= 0.882;
        tip[0] *= 0.62;
        tip[1] += 0.082;
      } else if (long) {
        side[1] -= 0.031;
        fork[0] += 0.009 * d;
        fork[1] -= 0.023;
        tip[0] = d * 0.136;
        tip[1] -= 0.041;
      } else if (F.dwarf || style === HairId.Spiked) {
        root[0] = -d * 0.012;
        root[2] -= 0.033;
        peak[0] = d * 0.038;
        peak[1] += 0.015;
        peak[2] -= 0.041;
        side[1] += 0.013;
        side[2] -= 0.049;
        tip[1] += 0.083 + 0.031 * cos(i * 2);
        tip[2] -= 0.016;
      } else if (!spiked) {
        side[1] += 0.027;
        fork[0] *= 0.837;
        tip[0] *= 0.532;
        tip[1] += 0.113;
      } else {
        root[0] *= k;
        peak[0] += 0.011 * k;
        peak[1] -= 0.006;
        if (d === 1) {
          peak[0] += 0.012;
          peak[1] += 0.007;
          side[2] += 0.004;
          root[2] -= 0.008;
        }
        side[1] += 0.012;
        side[2] += 0.015;
        tip[1] += 0.038 * k + 0.021 * sin(i * 2);
      }
      const path: V[] = [
        root,
        peak,
        sum(lerp(peak, side, 0.547), [d * 0.009, 0.019, 0.008]),
        side,
        fork,
        tip,
      ];
      const wide = (hood ? 0.013 : 0.028) + r() * 0.008;
      lock(s, path, wide, tone(), [0, 1, 0], 0.683, i);
      if (s.detail) {
        const small = path.map((q, j): V => [
          q[0] + 0.003 * d * (j - 2),
          q[1] + (hood ? 0.006 : 0.017) * sin(j * PI * 0.231),
          q[2] + 0.01,
        ]);
        lock(s, small, 0.005 + r() * 0.006, tint(c, 1.131), [0, 1, 0], 0.652, 17 + i);
      }
    }
    if (hood || long || F.slim) {
      const count = hood ? 2 : style === HairId.Bun ? 2 : long ? 5 : 3;
      const length = hood
        ? 0.252
        : style === HairId.Bun
          ? 0.213
          : style === HairId.Long
            ? 0.352
            : style === HairId.Bangs
              ? 0.217
              : 0.298;
      for (let i = 0; i < count; i++) {
        const k = i / count;
        const w = hood ? 0.0084 : style === HairId.Bun ? 0.011 : 0.015;
        const q = 0.021 * sin(i + d * 0.416);
        const scale = hood ? 0.913 : 1;
        const path: V[] = [
          [d * 0.032, 0.119, 0.052],
          [d * (0.077 + 0.017 * k), 0.078, 0.081 - 0.046 * k],
          [d * (0.088 + 0.036 * k), 0.027, 0.073 - 0.037 * k],
          [d * (0.071 + 0.031 * k + q), -0.026, 0.078 - 0.019 * k],
          [d * (0.092 + 0.021 * k), -0.064, 0.056 + 0.034 * k],
          [d * (0.078 + 0.063 * k), -0.123, 0.036 + 0.058 * k],
          [d * (0.112 + 0.028 * k), 0.066 - length + 0.018 * cos(i), 0.105 - 0.057 * k],
          [d * (0.074 + 0.059 * k), 0.032 - length + 0.012 * sin(i), 0.139 - 0.048 * k],
        ];
        if (!hood && long) {
          path[5][0] += d * 0.012;
          path[6][2] += style === HairId.Bangs ? 0.008 : 0.051;
          path[7][2] += style === HairId.Bangs ? 0.005 : 0.062;
          path[6][1] -= 0.028 * sin(i * 1.52 + d);
          path[7][1] -= 0.032 * sin(i * 1.52 + d);
        }
        if (hood) {
          for (const pt of path) pt[0] *= scale;
          path[3][0] = d * (0.081 + 0.019 * k);
          if (style === HairId.Bangs && i === 0) {
            path[1][0] = d * 0.051;
            path[2][0] = d * 0.079;
            path[1][2] = 0.102;
          }
        }
        if (style === HairId.Bun) {
          path.splice(
            0,
            path.length,
            [d * 0.051, 0.118, 0.008],
            [d * 0.081, 0.066, 0.059 - 0.013 * i],
            [d * (0.105 - 0.013 * i), 0.03, 0.062 - 0.019 * i],
            [d * (0.092 + 0.011 * i), 0.001, 0.076 - 0.009 * i],
            [d * (0.076 + 0.013 * i), -0.029, 0.082 - 0.013 * i],
            [d * (0.103 + 0.01 * i), -0.062, 0.068 + 0.009 * i],
            [d * (0.108 - 0.006 * i), -0.093, 0.088 + 0.013 * i],
            [d * 0.091, -0.117 + 0.011 * i, 0.097 + 0.013 * i],
            [d * (0.094 - 0.012 * i), -0.136 + 0.014 * i, 0.103 + 0.014 * i],
          );
          for (let j = 0; j < path.length; j++) {
            path[j][0] += d * 0.011 * sin(j * 0.805 + i + d * 0.698);
            path[j][1] += 0.012 * sin(i * 1.35 + d * 0.651);
          }
        }
        lock(
          s,
          path,
          w * (style === HairId.Bun ? 0.794 : 1.123 - 0.547 * k),
          tone(),
          [0, 0, 1],
          0.506,
          i + d,
        );
        if (s.detail)
          lock(
            s,
            path.map((p, j) => sum(p, [d * (0.005 + 0.008 * sin(i + j * 1.61)), 0, 0.006])),
            0.0036,
            tint(c, 1.196),
            [0, 0, 1],
            0.58,
            2 * i,
          );
      }
    }
  }
  if (hood) {
    if (style === HairId.Bangs) {
      lock(
        s,
        [
          [-0.027, 0.119, 0.069],
          [-0.016, 0.093, 0.092],
          [-0.012, 0.052, 0.095],
          [0.003, 0.026, 0.097],
          [0.01, 0.018, 0.089],
        ],
        0.006,
        c,
      );
    }
    return;
  }
  const n = s.detail === 0 ? 8 : 15;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1),
      theta = PI * (k - 0.5);
    const x = 0.104 * sin(theta),
      z = -0.124 * cos(theta) - 0.013;
    const path: V[] = [
      [x * 0.46, 0.113, z * 0.46],
      [x, 0.076, z],
      [x * 1.03, -0.012, z - 0.008],
      [x * (spiked ? 1.26 : 1.04), -0.074 - 0.021 * cos(i), z - 0.028],
    ];
    if (long && style !== HairId.Bangs) {
      path[1][2] -= 0.017;
      const shoulder = Math.abs(sin(theta));
      path.push(
        [x * 1.098 + 0.017 * sin(i), -0.151 + 0.027 * shoulder, z - 0.064 - 0.061 * shoulder],
        [x * 1.17 + 0.024 * cos(i), -0.247 + 0.033 * shoulder, z - 0.099 - 0.083 * shoulder],
        [x * 1.061 + 0.023 * sin(i * 3), -0.376 + 0.049 * cos(i * 2), z - 0.147 - 0.069 * shoulder],
      );
    } else if (style === HairId.Bangs) {
      path[2] = [x * 1.081, -0.033, z - 0.011];
      path[3] = [x * 1.131, -0.139 + 0.029 * sin(theta), z - 0.021];
      path.push([x * 1.097, -0.182 + 0.031 * sin(theta) + 0.013 * sin(i * 1.781), z - 0.03]);
    } else if (style === HairId.Bun || style === HairId.TwinTails || style === HairId.Tied) {
      path[2] = [x, 0.017, z - 0.012];
      path[3] = [x * 0.38, 0.065, -0.127];
    } else {
      path[3][0] += 0.034 * sin(2 * i + 1.32);
      path[3][1] += 0.032 * cos(i * 1.42);
    }
    lock(s, path, long ? 0.034 : 0.029, tone(), [sin(theta), 0, -cos(theta)], 0.53, i);
  }
  if (style === HairId.Windswept || style === HairId.Tied) {
    lock(
      s,
      [
        [-0.024, 0.091, 0.046],
        [-0.012, 0.133, 0.079],
        [0.027, 0.149, 0.081],
        [0.071, 0.115, 0.084],
        [0.104, 0.097, 0.019],
        [0.123, 0.042, -0.067],
      ],
      0.026,
      tint(c, 1.127),
      [0, 0, 1],
      0.624,
      713,
    );
    lock(
      s,
      [
        [-0.027, 0.101, 0.063],
        [0.018, 0.132, 0.096],
        [0.049, 0.101, 0.099],
        [0.061, 0.061, 0.088],
        [0.043, 0.022, 0.091],
      ],
      0.014,
      tint(c, 1.07),
      [0, 0, 1],
      0.658,
    );
    lock(
      s,
      [
        [0.024, 0.119, 0.091],
        [0.068, 0.086, 0.091],
        [0.076, 0.042, 0.062],
        [0.088, 0.024, 0.044],
      ],
      0.009,
      tint(c, 1.211),
    );
  }
  if (style === HairId.Bun || style === HairId.TwinTails || style === HairId.Tied) {
    for (const d of style === HairId.TwinTails ? sides : [0]) {
      const x = d * 0.095,
        y = style === HairId.Tied ? 0.064 : 0.112,
        z = d ? -0.051 : -0.094;
      s.oval([x, y, z], [0.089, 0.084, 0.085], c, Mat.Fur, 14, 9);
      for (let i = 0; i < 9; i++) {
        const phi = (i * TAU) / 9;
        const path: V[] = [];
        for (let j = 0; j <= 5; j++) {
          const a = (j * PI) / 5;
          path.push([x + 0.081 * cos(phi) * sin(a), y + 0.081 * sin(phi) * sin(a), z + 0.087 * cos(a)]);
        }
        if (style === HairId.Tied)
          path.push(
            [x - 0.026 + 0.037 * sin(phi), -0.074, -0.221 + 0.019 * cos(phi)],
            [x + 0.035 + 0.026 * sin(phi), -0.237 + 0.026 * cos(phi), -0.226 + 0.031 * cos(phi)],
          );
        lock(s, path, 0.032, tone(), [0, 1, 0], 0.61, i);
      }
      s.group(T(x, y - 0.025, z + 0.044, 0, PI / 2), () => s.hoop(O, 0.072, 0.009, F.gold, Mat.Brass, 14, 5));
    }
  }
}
function cowl(s: Sculpt, F: Features) {
  const { dye, gold, masked } = F;
  const c = masked ? blend(dye, ink, 0.45) : dye;
  const hood = (u: number, v: number): V => {
    const a = u * TAU;
    const above = max(0, cos(a)),
      below = max(0, -cos(a));
    const scallop = 0.006 * cos(a * 5 + v * 1.1) + 0.0023 * sin(a * 11);
    const gathered = sin(v * PI);
    const x = (0.133 + 0.072 * below + 0.041 * gathered + scallop) * sin(a);
    const y =
      cos(a) * (0.161 + 0.032 * below + 0.037 * gathered + scallop) - 0.021 - 0.042 * above ** 12 * (1 - v);
    const z =
      0.108 + 0.065 * above ** 4 - 0.017 * below - v * (0.279 - 0.063 * below) + 0.017 * sin(a * 5 + v * 3);
    return [x, y, z];
  };
  s.patch(
    48,
    13,
    (u, v) => hood(u, v),
    (u, v) => tint(c, 0.86 + 0.18 * cos(u * TAU * 7 + v * 2) + 0.18 * (1 - v)),
    Mat.Cloth,
    true,
  );
  s.patch(
    40,
    8,
    (u, v) => {
      const p = hood(u, 1);
      return lerp(p, [0.036, -0.072, -0.247], v * 0.999);
    },
    tint(c, 0.71),
    Mat.Cloth,
    true,
  );
  const hem = masked ? blend(gold, steel, 0.47) : gold;
  for (const v of [0.005, 0.042]) piping(s, 54, (t) => hood(t, v), v < 0.04 ? 0.0047 : 0.0025, hem);
  // A substantial turned-under lip casts shade on the temples.
  s.patch(
    48,
    3,
    (u, v) => sum(scale(hood(u, 0), 1 - 0.072 * v), [0, 0, -0.013 * v]),
    tint(c, 0.44),
    Mat.Cloth,
    true,
  );
  for (const side of sides) {
    const k = side === 1 ? 0 : 1;
    for (let i = 0; i < 5; i++) {
      const shift = 0.052 + 0.041 * i;
      const a = hood(k + side * shift, 0.063),
        b = hood(k + side * (shift + 0.028), 0.081);
      strand(
        s,
        [a, sum(lerp(a, b, 0.5), [side * 0.004, 0.007, 0.012]), b],
        0.006,
        hem,
        [0, 0, 1],
        0.2,
        Mat.Brass,
      );
    }
    if (masked) {
      s.rod([0.115 * side, 0.066, 0.148], [0.155 * side, 0.106, 0.028], 0.008, hem, Mat.Brass, 0.002);
    }
  }
  if (masked) {
    const metal = blend(gold, iron, 0.46);
    const mask = (u: number, v: number): V => {
      const a = (u - 0.5) * 2.65;
      return [
        sin(a) * (0.095 + 0.009 * v),
        -0.143 + v * (0.138 - 0.022 * Math.cos(2.42 * a)),
        0.012 + (0.078 + 0.03 * v) * cos(a),
      ];
    };
    s.patch(28, 6, mask, (_u, v) => tint(iron, 0.56 + 0.42 * v), Mat.Metal);
    piping(s, 32, (t) => mask(t, 1), 0.005, metal);
    for (let i = -3; i <= 3; i++) {
      const k = i / 9;
      flute(
        s,
        [mask(0.5 + k, 1), mask(0.5 + k * 0.91, 0.72), mask(0.5 + k * 0.78, 0.14)],
        (v) => 0.0094 * (1 - v * 0.92),
        metal,
        Mat.Metal,
        0.34,
      );
    }
    s.group(T(0, -0.056, 0.121, 0, PI / 2), () => {
      s.hoop(O, 0.024, 0.004, gold, Mat.Brass);
      s.cylinder(O, 0.021, 0.005, tint(dye, 0.61), Mat.Metal, 12);
      s.cylinder([0.007, 0, 0], 0.014, 0.007, F.iris, Mat.Light, 9);
    });
  }
}
function goggles(s: Sculpt, F: Features, engineer: boolean) {
  const y = engineer ? 0.087 : 0.003;
  const r = engineer ? 0.042 : 0.036;
  const glass = engineer ? 0xe99736 : 0x9bd435;
  s.group(T(0, y, engineer ? -0.004 : -0.013, 0, engineer ? -0.173 : 0), () => {
    s.lathe(
      O,
      [
        [-0.016, 0.117, 0.138],
        [0.016, 0.117, 0.138],
      ],
      0x4b2a25,
      Mat.Wood,
      26,
      true,
      false,
    );
    for (const yy of [-0.013, 0.013])
      piping(s, 25, (t) => [0.117 * sin(t * TAU), yy, 0.139 * cos(t * TAU)], 0.0017, 0xb47c47, Mat.Wood);
    s.rod([-0.039, 0, 0.14], [0.039, 0, 0.14], 0.007, F.gold, Mat.Brass, 0.007, 7);
    for (const side of sides) {
      s.group(T(0.048 * side, 0, engineer ? 0.126 : 0.12, side * 0.318, engineer ? -0.209 : 0), () => {
        s.group(T(0, 0, 0, 0, PI / 2), () => {
          s.lathe(
            O,
            [
              [-0.037, r * 0.86],
              [-0.019, r * 1.04],
              [0.013, r * 1.072],
              [0.023, r],
            ],
            0x382439,
            Mat.Metal,
            24,
            true,
          );
          for (const z of [-0.014, 0.015, 0.022])
            s.hoop([0, z, 0], r, z > 0.02 ? 0.0036 : 0.0047, F.gold, Mat.Brass, 27, 6);
          s.hoop([0, 0.023, 0], r * 0.905, 0.0028, 0x68401f, Mat.Metal, 24);
          for (let k = 0; k < 8; k++) {
            const a = k * PI * 0.25;
            s.oval([r * sin(a), 0.024, r * cos(a)], [0.0019, 0.0019, 0.0019], 0xfedb8e, Mat.Brass, 5, 4);
          }
        });
        s.oval(
          [0, 0, 0.021],
          [r * 0.904, r * 0.904, 0.012],
          glass,
          Mat.Crystal,
          25,
          11,
          true,
          tint(glass, 0.193),
        );
        s.oval([-0.011, 0.014, 0.0317], [0.008, 0.0037, 0.0017], cream, Mat.Light, 9, 6);
        s.oval([-0.019, 0.007, 0.0318], [0.0019, 0.0018, 0.0011], cream, Mat.Light, 7, 4);
        for (const x of [-1, 1]) s.box([x * r, 0, 0.003], [0.008, 0.013, 0.021], F.gold, Mat.Brass, 0.002);
      });
      s.group(T(0.114 * side, 0, 0, side * 1.45), () => {
        s.box(O, [0.045, 0.036, 0.012], F.gold, Mat.Brass, 0.004);
        s.box([0, 0, 0.005], [0.034, 0.022, 0.009], 0x592f23, Mat.Cloth, 0.002);
        bolt(s, [0, 0, 0.011], 0.005, F.gold);
      });
    }
  });
}
function construct(s: Sculpt, F: Features, talk = false) {
  const metal = blend(F.dye, iron, 0.481),
    gold = F.gold;
  shape(
    s,
    [
      [-0.122, 0.048, 0.057, 0.032],
      [-0.078, 0.071, 0.074, 0.019],
      [0.015, 0.101, 0.114],
      [0.084, 0.091, 0.092],
      [0.126, 0.04, 0.031],
      [0.13, 0.002, 0.001],
    ],
    metal,
    Mat.Metal,
    12,
  );
  for (const side of sides) {
    s.group(T(0.088 * side, 0.016, -0.016, 0, 0, PI / 2), () => {
      cog(s, O, 0.061, gold);
      s.cylinder(O, 0.025, 0.031, F.iris, Mat.Light, 6);
    });
    s.group(T(side * 0.05, 0.004, 0.094, side * 0.455, 0, side * 0.226), () => {
      s.box(O, [0.081, 0.036, 0.013], ink, Mat.Metal, 0.005);
      s.box([0, 0.003, 0.008], [0.064, 0.009, 0.005], F.iris, Mat.Hot, 0.002);
      s.box([0, 0.022, 0.003], [0.091, 0.011, 0.021], gold, Mat.Brass, 0.003);
    });
    s.rod([side * 0.077, -0.027, 0.073], [side * 0.044, -0.102, 0.085], 0.018, gold, Mat.Brass, 0.009);
    for (let j = 0; j < 3; j++) {
      s.rod(
        [side * (0.009 + 0.009 * j), -0.054, 0.096],
        [side * (0.008 + 0.008 * j), -0.092, 0.094],
        0.003,
        ink,
        Mat.Metal,
      );
      if (talk)
        s.bind(expressionKeys.jaw, () =>
          s.rod(
            [side * (0.009 + 0.009 * j), -0.062, 0.099],
            [side * (0.008 + 0.008 * j), -0.078, 0.098],
            0.0019,
            F.iris,
            Mat.Light,
          ),
        );
    }
  }
  s.rod([0, -0.033, 0.114], [0, 0.078, 0.093], 0.013, gold, Mat.Brass, 0.018);
  s.crystal([0, 0.059, 0.114], 0.019, 0.051, F.iris);
}
function banker(s: Sculpt, F: Features) {
  const gold = F.gold,
    patina = 0x9c663a;
  s.lathe(
    O,
    [
      [-0.112, 0.045, 0.047, 0, 0.026],
      [-0.093, 0.082, 0.084, 0, 0.013],
      [-0.046, 0.102, 0.093],
      [0.057, 0.104, 0.106],
      [0.095, 0.078, 0.073],
      [0.104, 0.063, 0.058],
    ],
    patina,
    Mat.Brass,
    13,
    false,
    true,
    gold,
  );
  for (const d of sides) {
    s.group(T(d * 0.046, 0.01, 0.093, d * 0.283, 0.036), () => {
      s.group(T(0, 0, 0, 0, PI / 2), () => {
        s.lathe(
          O,
          [
            [-0.025, 0.046],
            [-0.011, 0.052],
            [0.012, 0.052],
            [0.026, 0.046],
          ],
          iron,
          Mat.Metal,
          13,
          true,
        );
        s.hoop([0, 0.026, 0], 0.041, 0.007, gold, Mat.Brass, 17);
        s.cylinder([0, 0.029, 0], 0.031, 0.006, ink, Mat.Metal, 15);
        s.cylinder([0, 0.033, 0], 0.021, 0.006, F.iris, Mat.Light, 15);
        s.cylinder([0, 0.036, 0], 0.009, 0.006, ink, Mat.Metal, 15);
        s.oval([0.011, 0.042, 0.011], [0.006, 0.002, 0.006], cream, Mat.Light, 8, 4);
      });
      s.box([0, 0.051, 0.003], [0.094, 0.019, 0.027], patina, Mat.Brass, 0.005);
    });
    s.group(T(0.105 * d, 0.026, 0, 0, 0, PI / 2), () => {
      cog(s, O, 0.046, gold, 11);
      s.cylinder(O, 0.021, 0.028, iron, Mat.Metal, 12);
    });
    s.rod([d * 0.006, -0.04, 0.101], [d * 0.053, -0.047, 0.098], 0.009, gold, Mat.Brass, 0.018);
    s.rod([d * 0.053, -0.047, 0.098], [d * 0.081, -0.031, 0.083], 0.018, gold, Mat.Brass, 0.005);
  }
  s.bind(expressionKeys.jaw, () => {
    s.box([0, -0.071, 0.089], [0.093, 0.027, 0.014], ink, Mat.Metal, 0.005);
    for (let i = -3; i <= 3; i++)
      s.box([0.013 * i, -0.071, 0.097], [0.006, 0.021, 0.007], gold, Mat.Brass, 0.002);
  });
  s.lathe(
    [0, 0.086, 0],
    [
      [0, 0.121, 0.113],
      [0.017, 0.122, 0.113],
      [0.021, 0.088, 0.081],
      [0.102, 0.093, 0.083],
      [0.111, 0.087, 0.078],
    ],
    0x283838,
    Mat.Cloth,
    15,
    true,
  );
  s.cylinder([0, 0.124, 0], 0.093, 0.021, patina, Mat.Brass, 15, 0.094);
  s.group(T(0.026, 0.13, 0.091, 0, PI / 2), () => cog(s, O, 0.023, gold, 8));
}
function retreatingHair(s: Sculpt, F: Features, elder: boolean) {
  const c = F.hair;
  for (const d of sides) {
    for (let i = 0; i < 9; i++) {
      const k = i / 8;
      const path: V[] = [
        [d * (0.077 - 0.023 * k), 0.048 + 0.036 * k, -0.007 - 0.071 * k],
        [d * (0.098 - 0.051 * k), 0.07 + 0.059 * k, -0.021 - 0.055 * k],
        [d * (0.122 - 0.08 * k), 0.022 + 0.063 * k, -0.078 - 0.061 * k],
        [d * (0.125 - 0.061 * k), -0.054 + 0.049 * k, -0.109 - 0.041 * k],
        [d * (0.091 - 0.058 * k), -0.103 + 0.021 * k, -0.086 - 0.053 * k],
      ];
      if (elder) for (const p of path) p[1] -= 0.028;
      lock(s, path, 0.022, tint(c, 0.871 + 0.231 * sin(k * PI)), [d, 0, 0], 0.851, i);
    }
    lock(
      s,
      [
        [0.064 * d, 0.03, 0.004],
        [0.087 * d, -0.013, 0.018],
        [0.081 * d, -0.069, 0.041],
        [0.064 * d, -0.084, 0.055],
      ],
      0.019,
      c,
    );
    if (!elder)
      lock(
        s,
        [
          [0.02 * d, 0.097, -0.037],
          [0.041 * d, 0.152, -0.063],
          [0.087 * d, 0.137, -0.098],
          [0.113 * d, 0.079, -0.106],
        ],
        0.026,
        tint(c, 0.79),
        [0, 1, 0],
      );
  }
}
function serviceLocks(s: Sculpt, F: Features, id: number) {
  const c = F.hair,
    lion = id === FacilityId.TrainingGrounds;
  if (id === FacilityId.GreatHall || lion) {
    s.oval([0, 0.164, -0.117], [0.079, 0.078, 0.099], c, Mat.Fur, 16, 8);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      lock(
        s,
        [
          [0.068 * sin(a), 0.12, -0.112 + 0.071 * cos(a)],
          [0.085 * sin(a), 0.176, -0.112 + 0.096 * cos(a)],
          [0.059 * sin(a), 0.236, -0.108 + 0.073 * cos(a)],
          [0.02 * sin(a), 0.214, -0.11 + 0.024 * cos(a)],
        ],
        0.024,
        tint(c, 0.91 + 0.19 * cos(a * 3)),
        [0, 1, 0],
        0.621,
        i,
      );
    }
    s.hoop([0, 0.138, -0.114], 0.081, 0.008, F.gold, Mat.Brass, 21);
  }
  if (id === FacilityId.Armory) {
    for (let i = 0; i < 5; i++) {
      const k = i * 0.006;
      lock(
        s,
        [
          [0.052, 0.101, 0.032],
          [0.033, 0.126, 0.069],
          [0.006, 0.095 + k, 0.088],
          [-0.053, 0.068 + k, 0.083],
          [-0.083, 0.022 + k, 0.054],
          [-0.092, -0.041 + k, 0.045],
        ],
        0.018,
        tint(c, 1.118 - 0.07 * i),
        [0, 0, 1],
        0.528,
        i,
      );
    }
  }
  if (id === FacilityId.ArcaneLibrary || id === FacilityId.PortalChamber) {
    for (const d of sides)
      for (let i = 0; i < 4; i++) {
        const z = 0.067 - i * 0.021;
        lock(
          s,
          [
            [d * 0.016, 0.096, z],
            [d * 0.046, 0.121, z + 0.01],
            [d * 0.079, 0.091, 0.045 - i * 0.023],
            [d * 0.107, 0.041, -0.044 - i * 0.01],
            [d * 0.061, 0.018, -0.133],
          ],
          0.019,
          tint(c, 1.075),
          [0, 1, 0],
          0.577,
          2 * i + d,
        );
      }
    s.group(T(0, 0.026, -0.148, 0, PI / 2), () => s.hoop(O, 0.061, 0.008, F.gold, Mat.Brass));
  }
}

function serviceCut(s: Sculpt, F: Features, id: number) {
  const c = F.hair;
  const swept =
      id === FacilityId.GreatHall || id === FacilityId.ArcaneLibrary || id === FacilityId.PortalChamber,
    lion = id === FacilityId.TrainingGrounds,
    bob = id === FacilityId.Armory || id === FacilityId.DefenseWorkshop;
  const out = id === FacilityId.GreatHall ? 0.104 : id === FacilityId.TrainingGrounds ? 0.123 : 0.108;
  const front =
    id === FacilityId.ArcaneLibrary ? 0.376 : id === FacilityId.PortalChamber ? 0.492 : lion ? 0.553 : 0.329;
  s.patch(
    38,
    13,
    (u, v) => {
      const a = TAU * u;
      const h = -0.271 + (front + 0.271) * max(0, cos(a)) ** 1.482 + 0.096 * abs(sin(a * 2.013 + 0.344));
      const el = mix(h, 1.569, v);
      const r = cos(el) * (1 + 0.014 * cos(17 * a + v * 1.235));
      return [out * sin(a) * r, 0.014 + 0.134 * sin(el), -0.014 + 0.115 * cos(a) * r];
    },
    (u, v) => tint(c, 0.781 + 0.209 * v + 0.07 * sin(u * TAU * 13 + 1.853 * v)),
    Mat.Fur,
    true,
  );
  for (const d of sides) {
    const sections = 8;
    for (let i = 0; i < sections; i++) {
      const k = i / (sections - 1);
      const part = id === FacilityId.Armory ? 0.058 : id === FacilityId.PortalChamber ? -0.028 : 0;
      const x = d * (0.012 + 0.087 * k);
      const path: V[] = [
        [x * 0.742 + part * 0.411, 0.073 - 0.056 * k, 0.068 - 0.05 * k],
        [x + part * (1 - k) * 0.534, 0.09 - 0.043 * k, 0.084 - 0.062 * k],
        [x * 1.107 + part * (1 - k) * 0.223, 0.154 - 0.084 * k, 0.034 - 0.039 * k],
        [x * 1.164, 0.162 - 0.091 * k, -0.045],
        [x * 1.089, 0.099 - 0.101 * k, -0.104],
      ];
      if (swept || lion) {
        if (id === FacilityId.GreatHall || lion)
          path.push([d * 0.046, 0.122, -0.158], [d * 0.023, 0.176, -0.183]);
        else
          path.push(
            [x * 1.021, -0.11, -0.129],
            [x * 1.278, -0.284, -0.204],
            [x * 1.476, -0.418 + 0.039 * sin(i), -0.223],
          );
        if (lion) for (const p of path) p[1] += 0.031 * (1 - k);
      } else if (bob) {
        path.push([d * 0.127, -0.122, -0.082], [d * 0.119, -0.177 + 0.027 * sin(i), -0.038]);
      }
      lock(
        s,
        path,
        0.022 + 0.006 * sin(2.94 * i),
        tint(c, 0.899 + 0.186 * sin(i * 1.692 + d)),
        [0, 1, 0],
        0.57,
        i,
      );
      if (s.detail > 1)
        lock(
          s,
          path.map((p) => sum(p, [0.002 * d, 0.008, 0.003])),
          0.0034,
          tint(c, 1.236),
          [0, 1, 0],
          0.52,
          i + d,
        );
    }
    if (bob) {
      for (let j = 0; j < 7; j++) {
        const u = j / 6;
        const strand: V[] = [
          [d * 0.032, 0.121, 0.011],
          [d * 0.079, 0.093, 0.066 - 0.133 * u],
          [d * 0.107, 0.036, 0.056 - 0.127 * u],
          [d * (0.102 + 0.014 * u), -0.032, 0.049 - 0.127 * u],
          [d * 0.118, -0.118, 0.062 - 0.141 * u],
          [d * (0.093 + 0.017 * u), -0.181 + 0.063 * u + 0.018 * sin(j), 0.073 - 0.126 * u],
        ];
        lock(s, strand, 0.026, tint(c, 0.92 + 0.23 * sin(j * 2.112)), [d, 0, 0], 0.55, 3 * j);
      }
    } else if (id === FacilityId.ArcaneLibrary) {
      const path: V[] = [
        [d * 0.049, 0.113, 0.039],
        [d * 0.078, 0.066, 0.056],
        [d * 0.092, 0.013, 0.047],
        [d * 0.091, -0.041, 0.039],
        [d * 0.117, -0.114, 0.061],
        [d * 0.112, -0.196, 0.145],
        [d * 0.14, -0.27, 0.196],
        [d * 0.114, -0.328, 0.212],
      ];
      lock(s, path, 0.022, c, [0, 0, 1], 0.73);
      lock(
        s,
        path.map((p) => sum(p, [d * 0.016, 0, 0.003])),
        0.009,
        tint(c, 1.081),
        [0, 0, 1],
        0.688,
      );
      s.cylinder(path[4], 0.025, 0.016, F.gold, Mat.Brass, 14);
    } else if (id === FacilityId.PortalChamber || lion) {
      for (let j = 0; j < 6; j++) {
        const u = j / 5;
        const fork: V[] = [
          [d * 0.084, 0.061, -0.016],
          [d * 0.106, 0.012, 0.014 - 0.087 * u],
          [d * 0.128, -0.079, -0.027 - 0.131 * u],
          [d * 0.126, -0.17, -0.036 - 0.112 * u],
          [d * (0.171 + 0.033 * sin(j)), -0.26 + 0.021 * sin(j * 2), -0.068 - 0.145 * u],
        ];
        if (lion) fork[4] = [d * (0.139 + 0.064 * u), -0.147 + 0.022 * sin(j * 2), -0.008 - 0.086 * u];
        lock(s, fork, 0.034, tint(c, 0.891 + 0.262 * sin(j)), [0, 0, 1], 0.642, j + d);
      }
      if (lion)
        for (let j = 0; j < 4; j++)
          lock(
            s,
            [
              [d * 0.068, 0.007 - j * 0.009, 0.046],
              [d * 0.089, -0.033 - j * 0.015, 0.029],
              [d * 0.116, -0.052 - j * 0.023, 0.039],
            ],
            0.018,
            tint(F.tone, 1.184 + 0.085 * j),
            [0, 0, 1],
            0.742,
            j + d,
          );
    }
  }
  serviceLocks(s, F, id);
}
function braids(s: Sculpt, F: Features, merchant: boolean) {
  const starts = merchant ? [1] : sides;
  for (const d of starts) {
    const spine: V[] = merchant
      ? [
          [0, 0.106, -0.091],
          [0.036, 0.109, -0.187],
          [0.148, 0.037, -0.139],
          [0.163, -0.043, -0.055],
          [0.146, -0.137, 0.034],
          [0.167, -0.184, 0.101],
          [0.178, -0.286, 0.162],
        ]
      : [
          [d * 0.093, 0.057, -0.033],
          [d * 0.123, 0.014, -0.041],
          [d * 0.123, -0.052, 0.007],
          [d * 0.111, -0.133, 0.044],
          [d * 0.114, -0.216, 0.099],
        ];
    const steps = merchant ? 17 : 10,
      r = merchant ? 0.045 : 0.023;
    for (let j = 0; j < 3; j++) {
      const strand: V[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          a = (j * TAU) / 3 + i * 1.396;
        strand.push(sum(curve(spine, t), [r * 0.541 * sin(a), 0.002 * r * cos(a), r * 0.541 * cos(a)]));
      }
      flute(
        s,
        strand,
        (v) => r * (0.668 - 0.199 * v),
        tint(F.hair, 0.812 + 0.167 * j),
        Mat.Fur,
        1,
        [0, 0, 1],
        9,
        2,
        0.079,
      );
    }
    for (const v of [0.337, 0.859, 0.944])
      s.cylinder(curve(spine, v), r * 1.028, 0.013, F.gold, Mat.Brass, 13);
    const end = curve(spine, 0.957);
    lock(
      s,
      [end, sum(end, [0.013 * d, -0.047, 0.013]), sum(end, [0.023 * d, -0.077, 0.026])],
      r * 0.966,
      F.hair,
    );
  }
}
const styledResidents: readonly number[] = [
  FacilityId.GreatHall,
  FacilityId.ArcaneLibrary,
  FacilityId.TrainingGrounds,
  FacilityId.Armory,
  FacilityId.PortalChamber,
  FacilityId.DefenseWorkshop,
];
export function head(s: Sculpt, a: Appearance, id: number, member = -1) {
  const F = features(a, id);
  if (member === FacilityId.Vault) banker(s, F);
  else if (a.species === SpeciesId.Construct) construct(s, F, member >= 0);
  else {
    portrait(s, a, F, member >= 0);
    if (member === FacilityId.Blacksmith || member === FacilityId.TrophyHall)
      retreatingHair(s, F, member === FacilityId.TrophyHall);
    else if (styledResidents.includes(member)) serviceCut(s, F, member);
    else hairstyle(s, a, F, id);
    if ((F.dwarf || F.beard) && !F.masked) {
      if (member >= 0) s.bind(expressionKeys.jaw, () => beard(s, F, true));
      else beard(s, F);
    }
    if (member === FacilityId.GreatHall || member === FacilityId.Marketplace)
      braids(s, F, member === FacilityId.Marketplace);
    if (member === FacilityId.ArcaneLibrary || member === FacilityId.TrophyHall) {
      s.rod([-0.017, -0.004, 0.095], [0.017, -0.004, 0.095], 0.0018, F.gold, Mat.Brass);
      for (const d of sides)
        s.group(T(0.036 * d, -0.008, 0.091, d * 0.238, 0.041), () => {
          s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, 0.026, 0.0026, F.gold, Mat.Brass, 22, 6));
          s.rod([d * 0.026, 0.002, 0], [d * 0.066, 0.017, -0.07], 0.0021, F.gold, Mat.Brass, 0.0016, 7);
          s.rod([d * 0.009, 0.019, 0.002], [d * 0.016, 0.013, 0.002], 0.0011, cream, Mat.Light, 0.0006, 5);
        });
    }
    if (member === FacilityId.Marketplace || member === FacilityId.GreatHall)
      for (const d of sides)
        s.group(T(d * 0.103, -0.063, 0.01, 0, PI / 2), () => {
          s.hoop(O, member === FacilityId.Marketplace ? 0.024 : 0.017, 0.0034, F.gold, Mat.Brass, 17);
          s.oval([0, 0, -0.021], [0.005, 0.005, 0.006], F.gold, Mat.Brass, 7, 5);
        });
    if (member === FacilityId.TrainingGrounds || member === FacilityId.DefenseWorkshop) {
      for (const d of sides) {
        for (let i = 0; i < 3; i++) {
          const root: V = [d * (0.013 + 0.011 * i), 0.063, 0.081 - i * 0.002];
          lock(
            s,
            [root, sum(root, [d * 0.005, -0.014, 0.004]), sum(root, [d * 0.013, -0.024, 0.003])],
            0.006,
            F.hair,
          );
          const cheek: V = [d * 0.029, -0.059 + 0.008 * i, 0.132];
          flute(
            s,
            [
              cheek,
              sum(cheek, [d * 0.038, 0.006, 0.003]),
              sum(cheek, [d * 0.091, -0.019 + 0.019 * i, 0.008]),
            ],
            (t) => 0.0013 * (1 - 0.937 * t),
            cream,
            Mat.Fur,
            1,
            [0, 0, 1],
            5,
          );
        }
      }
      if (member === FacilityId.TrainingGrounds)
        for (let i = -1; i <= 1; i++) s.crystal([i * 0.013, -0.083, 0.116], 0.004, 0.018, cream, Mat.Paint);
    }
  }
  if (id === ClassId.Huntress || id === ClassId.Reaper) cowl(s, F);
  if (id === ClassId.Engineer || id === ClassId.Alchemist) goggles(s, F, id === ClassId.Engineer);
  if (id === ClassId.Arcanist || a.armor === ArmorSkinId.AstralRegalia || a.armor === ArmorSkinId.Runebound) {
    const jewel = a.armor === ArmorSkinId.AstralRegalia ? arc : F.iris;
    for (const side of sides) {
      const start: V = [0, 0.039, 0.096],
        mid: V = [0.064 * side, 0.058, 0.094];
      const corner: V = [0.105 * side, 0.057, 0.026];
      flute(s, [start, mid, corner, [side * 0.084, 0.092, -0.088]], 0.0048, F.gold, Mat.Brass);
      flute(
        s,
        [mid, [0.082 * side, 0.051, 0.07], corner, [side * 0.139, 0.112, -0.027]],
        (v) => 0.008 - 0.007 * v,
        F.gold,
        Mat.Brass,
        0.7,
      );
      strand(
        s,
        [mid, [0.057 * side, 0.068, 0.093], [0.061 * side, 0.079, 0.084]],
        0.006,
        F.gold,
        [0, 0, 1],
        0.41,
        Mat.Brass,
      );
    }
    s.group(T(0, 0.049, 0.104, 0, 0, PI / 4), () => {
      s.box(O, [0.038, 0.038, 0.011], F.gold, Mat.Brass, 0.003);
      s.box([0, 0, 0.007], [0.027, 0.027, 0.009], jewel, Mat.Crystal, 0.003);
    });
  }
}
