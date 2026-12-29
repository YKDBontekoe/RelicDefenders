import { ClassId } from '../../../../packages/content/ids';
import { FacilityId } from '../../../../packages/content/facilities';
import { SpeciesId, ArmorSkinId, BodyId, MarkId } from '../../../../packages/progression/catalog';
import type { Appearance } from '../../../../packages/progression/types';
import {
  type V,
  type M,
  multiply,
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
import { lock, hairstyle } from './hair';
import { plume, setting } from '../core/relief';
import { cream, ink, iron, steel, bolt, cog, arc } from './weapons';
import { type Cut, shape, flute, strand, curve, piping } from './tailor';

const gauss = (x: number) => Math.exp(-x * x);
export const irisJoint = 20;
// Hero portraits use a compact rig. This slot belongs to the jaw in the
// separate talking character rig, which has its own pupil channel.
export const pupilJoint = 21;
export const speakingJoint = 21;
// Heroes share the brow pivots with the conversation rig. Slot 14 is
// the hero's lower lip, separate from the speaking cast's jaw and teeth.
export const lowerLip = 14;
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
  hooded: boolean;
  construct: boolean;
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
    hooded: id === ClassId.Reaper || id === ClassId.Huntress,
    construct: a.species === SpeciesId.Construct,
    tone,
    lips: blend(tone, 0x9f3343, slim ? 0.572 : 0.337),
    iris: color(a.eyes),
    hair: color(a.hairColor),
    gold: color(a.trim),
    dye: color(a.dye),
    jaw: (f % 4) * 0.038 + (wide ? 0.13 : slim ? -0.066 : 0),
    bridge: 0.84 + 0.076 * ((f + 2) % 3) + (wide ? 0.19 : 0),
    eye: 0.0324 + 0.0008 * (f % 3),
    brow: Math.floor(f / 4) * 0.00103 + (wide ? 0.00152 : 0),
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

/**
 * Two lid rims sweep over a round, independently tracked iris. Their
 * outer rows stay attached to the socket. At contact the top lid laps
 * the bottom one, even on a narrow eye. Mechanical shutters use the
 * same close signal in the eye slot.
 */
export function eyePose(head: M, close: number, x: number, y: number) {
  const follow = 1 - close;
  const gaze = T(x * follow, y * follow, -0.0039 * close ** 3);
  const upper = T(0, -0.00094 * close, 0.00049 * close, 0, 0, 0, 1, 1 - 1.323 * close, 1);
  const lower = T(0, 0, 0.00044 * close, 0, 0, 0, 1, 1 - 0.69 * close, 1);
  return { upper: multiply(head, upper), lower: multiply(head, lower), gaze: multiply(head, gaze) };
}
type Aperture = (t: number, v: number, pad?: number) => V;
function iris(s: Sculpt, f: Features, eye: Aperture, side: number) {
  const rings = [0.0001, 0.433, 0.548, 0.624, 0.791, 0.866, 0.946, 1];
  const pupil = 0x171728;
  const light = blend(f.iris, 0xffd695, 0.324);
  const lens = (x: number, y: number): V => {
    const t = 0.481 + side * x * (f.wide ? 0.262 : 0.285);
    const h = clamp(0.546 + (y * (f.wide ? 0.689 : 0.648)) / (1 - 0.213 * x * x), 0.017, 0.992);
    const depth = 0.00053 + 0.00133 * max(0, 1 - x * x - y * y);
    return eye(t, h, depth);
  };
  s.patch(
    s.detail === 2 ? 32 : 16,
    rings.length - 1,
    (u, _v, _i, j) => {
      const r = rings[j];
      return lens(sin(u * TAU) * r * (f.beast && j < 3 ? 0.742 : 1), cos(u * TAU) * r);
    },
    (u, v) => {
      if (v < 0.34 || v > 0.817) return pupil;
      const a = u * TAU;
      const low = (1 - cos(a)) * 0.5;
      const spoke = 0.072 * sin(a * 12) + 0.056 * cos(a * 7);
      const color = blend(f.iris, light, low * low * (v < 0.47 ? 0.94 : 0.37));
      return tint(color, 0.31 + 0.825 * low + spoke);
    },
    Mat.Cornea,
    true,
  );
  s.oval(lens(0.273, 0.267), [0.00194, 0.00174, 0.00062], 0xfff9f0, Mat.Light, 8, 4);
  if (s.detail) s.oval(lens(-0.385, -0.421), [0.00082, 0.00076, 0.00038], 0xc3e6f4, Mat.Paint, 6, 3);
}

function eyelid(s: Sculpt, f: Features, eye: Aperture, face: FaceSurface) {
  const tone = f.tone;
  const lash = blend(0x331f26, f.hair, f.dwarf ? 0.44 : 0.13);
  const n = s.detail ? 20 : 10;
  for (const top of [0, 1]) {
    const edge = top ? expressionKeys.blink : irisJoint;
    const pad = top ? 0.00214 : 0.00156;
    const rim = (u: number) => eye(u, top ? 0.956 : 0.037, pad * (0.32 + 0.68 * sin(u * PI)));
    s.patch(
      n,
      3,
      (u, v) => {
        const [x, y, z] = rim(u);
        const arc = sin(PI * u);
        const h = y + (top ? 0.0058 : -0.0037) * v * arc;
        return [x, h, mix(z, face(x, h) + 0.00011, v) + arc * 0.00072 * sin(PI * v)];
      },
      (u, v) => {
        const warmth = blend(tone, 0xcf796d, 0.15 * sin(u * PI));
        return tint(warmth, top ? 0.82 + 0.184 * sin(v * PI) - 0.04 * v : 1.07 - 0.11 * v);
      },
      Mat.Skin,
      false,
      (i, j) => (j === 0 && i > 0 && i < n ? edge : 1),
    );
    // Taper the ends into the tear duct. Most of the dark contour
    // belongs to the upper lid, leaving the bottom edge soft.
    s.bind(edge, () => {
      if (!top) return;
      const path = Array.from({ length: 11 }, (_, i) => sum(rim(i / 10), [0, 0, 0.00043]));
      flute(
        s,
        path,
        (t) => (f.slim ? 0.00204 : 0.00173) * (0.18 + sin(PI * t) ** 0.58) * (0.63 + 0.71 * t),
        lash,
        Mat.Fur,
        0.86,
        [0, 0, 1],
        6,
        1,
      );
      if (f.slim) {
        const tip = rim(1);
        s.tri(tip, sum(tip, [Math.sign(tip[0]) * 0.0058, 0.0036, -0.001]), rim(0.79), lash, Mat.Fur);
      }
    });
  }
}

function lips(s: Sculpt, f: Features, line: (t: number, pad?: number) => V, voice: boolean) {
  const crease = blend(f.lips, 0x23162a, 0.71);
  const lip = (top: boolean) =>
    s.patch(
      20,
      4,
      (t, v) => {
        const [x, y, z] = line(t);
        const bow = gauss((t - 0.5) / 0.101);
        const arc = sin(PI * t);
        const depth = top ? (f.slim ? 0.007 : 0.0055) - 0.0026 * bow : f.slim ? -0.0074 : -0.0059;
        return [x, y + arc * depth * v, z + arc * (0.0015 + 0.0018 * sin(PI * v) - 0.0016 * v)];
      },
      (u, v) =>
        tint(
          blend(f.lips, f.tone, v * v * 0.52),
          (top ? 0.81 : 0.94 + 0.23 * sin(v * PI)) + 0.079 * sin(u * PI),
        ),
      Mat.Skin,
    );
  lip(true);
  if (voice || !s.detail) lip(false);
  else s.bind(lowerLip, () => lip(false));
  piping(s, 16, (t) => line(t, 0.00205), 0.00087, crease, Mat.Fur);
}

type FaceSurface = (x: number, y: number) => number;

// A naturally curved fold in the helix, with the cuff wrapped around
// the upper edge. Its centre sits directly on the ear even at low detail.
function innerEar(s: Sculpt, F: Features, d: number, rim: V[]) {
  if (!s.detail) return;
  const shade = blend(F.tone, 0x75283a, 0.41);
  const a: V = [d * 0.089, -0.022, 0.01];
  const b: V = [d * 0.1, 0.003, 0.001];
  const tip = lerp(rim[4], rim[3], F.elf ? 0.68 : 0.54);
  plume(s, a, b, tip, F.elf ? 0.011 : 0.008, [d * 0.5, 0, 1], shade, tint(F.tone, 1.14), Mat.Skin);
  if (!F.elf) return;
  for (const u of [0.61, 0.71]) {
    const p = lerp(rim[2], rim[3], u);
    s.group(T(...p, -d * 0.424, 0, -d * 0.878), () => {
      s.hoop([0, 0.001, 0], 0.0093, 0.002, F.gold, Mat.Gilt, 10, 4);
    });
  }
}

// Taper the guard hairs toward the jowls instead of ending the coat
// abruptly at the muzzle. Ruffs turn with the head, not the jaw.
function ruff(s: Sculpt, F: Features, d: number, whiskers: boolean) {
  const light = blend(F.tone, cream, 0.522);
  const root = blend(F.tone, F.hair, 0.27);
  for (let i = 0; i < 4; i++) {
    const u = i / 3;
    const a: V = [d * 0.059, -0.022 - 0.027 * u, 0.044];
    const b: V = [d * (0.104 - 0.017 * u), -0.035 - 0.014 * u, 0.039];
    const tip: V = [d * (0.12 - 0.049 * u), -0.027 - 0.076 * u, -0.019 + 0.057 * u];
    plume(s, a, b, tip, 0.022, [d * 0.61, 0, 0.82], root, i === 0 ? F.hair : light, Mat.Fur);
  }
  if (!s.detail) return;
  for (let i = 0; i < 3; i++) {
    const p: V = [d * (0.021 + 0.006 * i), -0.057 + 0.005 * i, 0.141 - i * 0.002];
    s.oval(p, [0.0018, 0.00155, 0.0013], tint(root, 0.43), Mat.Fur, 5, 3);
    if (whiskers)
      flute(
        s,
        [p, sum(p, [d * 0.032, 0.006, 0.006]), sum(p, [d * (0.081 + i * 0.009), 0.015 * i - 0.024, -0.014])],
        (t) => 0.00116 * (1 - 0.94 * t),
        cream,
        Mat.Fur,
        0.78,
        [0, 0, 1],
        4,
        3,
      );
  }
}

function ear(s: Sculpt, F: Features, side: number) {
  const { tone, slim, dwarf, beast } = F;
  // Pointed ears turn back inside a cowl. The helix and the recessed
  // plane share their rim, including the tucked tip.
  const length = F.hooded ? 0.121 : 0.184;
  const path: V[] = [
    [side * 0.072, -0.037, 0.006],
    [side * 0.091, -0.039, 0.006],
    [side * 0.104, -0.011, -0.01],
    [side * (F.elf ? length : 0.102), F.elf ? 0.055 : 0.018, F.elf ? -0.046 : -0.018],
    [side * 0.087, 0.018, -0.003],
    [side * 0.077, 0.004, 0.011],
  ];
  if (!beast) {
    innerEar(s, F, side, path);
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
}

function eye(s: Sculpt, F: Features, side: number, voice: boolean, faceZ: FaceSurface) {
  const { slim, dwarf, expression } = F;
  const e = F.eye;
  const eyeWidth = voice && dwarf ? 0.0197 : slim ? 0.0216 : 0.0206;
  const rise = (t: number) => 0.00028 + (slim ? 0.0031 : 0.002) * (t - 0.5);
  const upper = (t: number) =>
    rise(t) + ((F.wide ? 0.009 : 0.0105) - expression * 0.0006) * sin(t * PI) ** 0.71 * (1.076 - 0.152 * t);
  const lower = (t: number) =>
    rise(t) -
    ((F.wide ? 0.00666 : 0.00787) + expression * 0.00041) * sin(t * PI) ** 0.75 * (0.834 + 0.332 * t);
  const eyeAt: Aperture = (t, v, pad = 0) => {
    const x = side * (e + (t * 2 - 1) * eyeWidth);
    const y = mix(lower(t), upper(t), v);
    return [x, y, faceZ(x, y) + 0.00132 + 0.00159 * sin(t * PI) * sin(v * PI) + pad];
  };
  s.patch(
    16,
    6,
    (t, v) => eyeAt(t, v),
    (t, v) => tint(0xffebdc, 0.709 + 0.244 * sin(v * PI) * sin(t * PI) - 0.197 * v ** 3),
    Mat.Paint,
  );
  s.bind(voice ? expressionKeys.pupils : pupilJoint, () => iris(s, F, eyeAt, side));
  eyelid(s, F, eyeAt, faceZ);
}

function folds(s: Sculpt, F: Features, side: number, faceZ: FaceSurface) {
  const { tone, dwarf } = F;
  const count = dwarf ? 3 : F.age > 1 ? 2 : 1;
  for (let j = 0; j < count; j++) {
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

function eyebrows(s: Sculpt, F: Features, side: number, voice: boolean, faceZ: FaceSurface) {
  const { slim, dwarf, expression } = F;
  const eyebrow = (t: number): V => {
    const x = side * (0.012 + 0.05 * t);
    const slope = voice
      ? dwarf
        ? -0.0034
        : slim
          ? 0.0041
          : 0.005
      : (slim ? 0.00053 : 0.0025) + 0.52 * F.brow;
    const y =
      (voice && dwarf ? 0.0177 : 0.0189) +
      slope * (t - 0.5) +
      sin(t * PI) * (0.0041 + 0.004 * expression) * (0.67 + 0.82 * t);
    return [x, y, faceZ(x, y) + 0.0027];
  };
  const hair = F.dwarf ? F.hair : blend(F.hair, 0x241624, F.elf ? 0.62 : 0.28);
  const brow = () => {
    flute(
      s,
      [eyebrow(0), eyebrow(0.4), eyebrow(0.73), eyebrow(1)],
      (t) => (slim ? 0.00248 : dwarf ? 0.0051 : 0.00397) * (0.04 + sin(PI * t) ** 0.48) * (1.26 - 0.67 * t),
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
  if (voice || s.detail) s.bind(side < 0 ? expressionKeys.left : expressionKeys.right, brow);
  else brow();
}

function muzzle(s: Sculpt, F: Features, voice: boolean, faceZ: FaceSurface) {
  const { tone, slim, dwarf, beast } = F;
  if (!beast) {
    const w = dwarf ? 1.7 : slim ? 0.89 : 1;

    for (const side of sides) {
      const ala = (t: number): V => {
        const x = side * w * (0.0057 + 0.0071 * t),
          y = -0.0438 + 0.00161 * sin(PI * t) + 0.0011 * t;
        return [x, y, faceZ(x, y) + 0.00049];
      };
      flute(
        s,
        [ala(0), ala(0.35), ala(0.73), ala(1)],
        (t) => 0.00016 + 0.00096 * sin(PI * t),
        tint(tone, 0.423),
        Mat.Skin,
        0.59,
        [0, 0, 1],
        5,
        2,
      );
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
    s.oval([0, -0.033, 0.135], [0.024, 0.012, 0.014], 0x251729, Mat.Cornea, 14, 8, true, 0x503445);
    for (const d of sides) {
      ruff(s, F, d, !voice);
      s.oval([d * 0.012, -0.035, 0.146], [0.005, 0.0026, 0.0022], ink, Mat.Fur, 7, 4);
    }
  }
}

// The exposed ear and its hooded version share a tapered, concave shell.
// On a hood the base is traced directly on the cloth and bound in braid.
function pointedEar(s: Sculpt, F: Features, d: number, hood?: (u: number, v: number) => V) {
  const n = s.detail ? 20 : 12;
  const tip: V = [d * (hood ? 0.192 : 0.154), hood ? 0.235 : 0.231, -0.028];
  const base = (u: number): V => {
    const a = TAU * u;
    if (hood) return hood(d * (0.107 + 0.044 * sin(a)), 0.451 - 0.166 * cos(a));
    return [d * (0.086 + 0.059 * sin(a)), 0.094 - 0.015 * sin(a), 0.002 + 0.039 * cos(a)];
  };
  const ear = (u: number, v: number): V => {
    const a = TAU * u;
    const p = lerp(base(u), tip, v);
    const bend = sin(PI * v);
    return [
      p[0] + d * (0.007 * sin(a) - 0.011) * bend,
      p[1] + 0.013 * bend,
      p[2] + (0.008 * cos(a) - 0.017 * max(0, cos(a)) ** 4) * bend,
    ];
  };
  s.patch(
    n,
    8,
    (u, v) => ear(u, v * 0.999),
    (u, v) => blend(tint(F.hair, 0.68 + 0.29 * abs(sin(TAU * u))), F.tone, 0.59 * (1 - v)),
    Mat.Fur,
    true,
  );
  const inner = (u: number, v: number): V => sum(ear((u - 0.5) * 0.328, 0.191 + 0.61 * v), [0, 0, 0.002]);
  s.patch(
    n / 2,
    6,
    inner,
    (u, v) => blend(tint(F.tone, 0.43), 0xf59477, 0.71 * sin(PI * u) * sin(PI * v)),
    Mat.Skin,
  );
  for (const k of [0, 1]) piping(s, 8, (t) => inner(k, t), 0.0033, F.hair, Mat.Fur);
  if (hood) {
    s.patch(n, 3, (u, v) => sum(ear(u, v * 0.129), [d * 0.002, 0, 0]), tint(F.dye, 0.61), Mat.Cloth, true);
    piping(s, n, (t) => ear(t, 0.121), 0.0046, F.gold, Mat.Gilt);
  }
  if (s.detail)
    for (let i = 0; i < 3; i++) {
      const u = (i - 1) * 0.098;
      const start = ear(u, 0.152);
      plume(
        s,
        start,
        sum(ear(u, 0.26), [0, 0, 0.012]),
        sum(ear(u + 0.082, 0.33 + 0.114 * i), [0, 0, 0.004]),
        0.012,
        [0, 0, 1],
        F.hair,
        blend(cream, F.tone, 0.4),
        Mat.Fur,
      );
    }
}

/** A single smooth facial surface, including eye sockets, nasolabial and cheek planes. */
function portrait(s: Sculpt, a: Appearance, F: Features, voice = false) {
  const { tone, slim, beard, jaw, dwarf, bridge, beast, expression } = F;
  const chin = 1 + jaw * 0.81,
    round = dwarf ? 1.11 : slim ? 1.014 : 1.041;
  const profile: Cut[] = [
    [-0.111, 0.001, 0.001, 0.052],
    [-0.108, 0.021 * chin, 0.024, 0.038],
    [-0.102, 0.036 * chin, 0.042, 0.024],
    [-0.093, 0.047 * chin, 0.058, 0.011],
    [-0.082, 0.057 * chin, 0.067, 0.004],
    [-0.068, 0.064 * chin, 0.075, 0.001],
    [-0.052, 0.069 * chin, 0.079, 0],
    [-0.034, 0.079 * round, 0.083, -0.001],
    [-0.019, 0.084 * round, 0.086, -0.002],
    [0.003, 0.085 * round, 0.087, -0.004],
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
    // Cubic interpolation with derivatives in units per metre. The chin
    // needs very tight cuts, while the cranium can afford longer spans.
    const a = profile[max(0, n - 2)],
      b = profile[Math.min(profile.length - 1, n + 1)];
    const interp = (i: 1 | 2 | 3) => {
      const m = (q[i]! - a[i]!) / (q[0] - a[0]);
      const k = (b[i]! - p[i]!) / (b[0] - p[0]);
      return mix(p[i]!, q[i]!, u * u * (3 - 2 * u)) + (q[0] - p[0]) * u * (1 - u) * ((1 - u) * m - u * k);
    };
    return [interp(1), interp(2), interp(3)];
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
    const tip =
      gauss(x / (dwarf ? 0.023 : slim ? 0.0121 : 0.015)) * gauss((y + 0.033) / (dwarf ? 0.018 : 0.0117));
    const wings = gauss((sx - (dwarf ? 0.019 : 0.0125)) / 0.007) * gauss((y + 0.039) / 0.0064);
    const philtrum = gauss(x / 0.0043) * gauss((y + 0.05) / 0.0059);
    const chin = gauss(x / 0.026) * gauss((y + 0.094) / 0.016);
    const temple = gauss((sx - 0.061) / 0.016) * gauss((y + 0.012) / 0.023);
    return (
      z +
      d * front +
      front *
        (bunny * 0.009 +
          malar * 0.0096 -
          orbit * 0.004 +
          brow * 0.006 +
          (beast
            ? 0
            : bridge *
              (septum * 0.0096 + tip * (dwarf ? 0.023 : 0.0146) + wings * 0.0071 - philtrum * 0.00125)) +
          chin * 0.0057 +
          temple * 0.005 +
          nx * nx * 0.023 * clamp(radius / 0.055))
    );
  }
  const half = F.masked || s.detail === 0;
  s.patch(
    half ? 32 : s.detail === 2 ? 96 : 56,
    half ? 21 : s.detail === 2 ? 57 : 31,
    (u, v) => {
      // Move rings from the hidden back of the skull to the eyes and
      // cheeks, retaining a smooth round silhouette at the temples.
      const angle = u * TAU - 0.321 * sin(u * TAU),
        y = mix(-0.111, 0.128, v + 0.039 * sin(TAU * v)),
        [w, d, z] = profileAt(y);
      const x = sin(angle) * w;
      // Tuck the hidden upper scalp inside the crown, including broad
      // heads with the close-fitting hood. Leave exposed foreheads and
      // receding hairlines at their full volume.
      const fit = voice ? 1 : 1 - 0.154 * clamp((y - 0.054) / 0.043);
      const depth = cos(angle) >= 0 ? faceZ(x, y) : z + cos(angle) * d;
      return [x * fit, y, z + (depth - z) * fit];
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
        0.746 + 0.307 * front - 0.142 * gauss((y - 0.069) / 0.045) - 0.122 * gauss((y + 0.083) / 0.016);
      return tint(c, shade * (1 - (0.27 * recess + 0.168 * eye) * front));
    },
    Mat.Skin,
    true,
  );
  function smooth(z: number) {
    return clamp(0.5 + z * 6);
  }
  const freckles = random(a.face * 13 + 3);
  for (const side of sides) {
    ear(s, F, side);
    eye(s, F, side, voice, faceZ);
    if (voice && s.detail) folds(s, F, side, faceZ);
    eyebrows(s, F, side, voice, faceZ);
    cheekMark(s, a, F, side, faceZ);
    if (s.detail && slim)
      for (let i = 0; i < 12; i++) {
        const x = side * (0.007 + 0.046 * freckles()),
          y = -0.025 + 0.016 * freckles();
        s.oval([x, y, faceZ(x, y) + 0.0001], [0.00092, 0.00083, 0.00057], tint(tone, 0.64), Mat.Skin, 5, 3);
      }
  }
  if (!F.masked) muzzle(s, F, voice, faceZ);
  if (beast && !F.hooded) for (const d of sides) pointedEar(s, F, d);
  if (!F.masked && !beast) {
    const width = (slim ? 0.0278 : 0.0296) + 0.0011 * (a.face % 3);
    const line = (t: number, pad = 0): V => {
      const x = (t - 0.5) * width * 2;
      const smile = expression + (voice ? 0.14 : 0) - (F.wide ? 0.213 : 0);
      const y =
        -0.0614 +
        (0.0018 + smile * 0.0079) * (1 - sin(t * PI) ** 0.59) -
        smile * 0.0048 * (t - 0.5) +
        0.00097 * cos((t - 0.5) * TAU * 2.35) * sin(t * PI);
      return [x, y, faceZ(x, y) + 0.0012 + pad];
    };
    lips(s, F, line, voice);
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

// A continuous undercoat follows the jaw all the way round the corner.
// The fine whiskers taper independently into the skin at the sideburns.
function closeBeard(s: Sculpt, c: number) {
  const chin = (u: number, v: number, pad = 0): V => {
    const a = (u - 0.5) * 3.27;
    const d = sin(a),
      k = abs(d);
    const top = -0.08 + 0.013 * k + 0.058 * k ** 6 - 0.003 * cos(a * 7);
    const bottom = -0.122 + 0.052 * k ** 2;
    const lip = sin(PI * v);
    return [
      d * (0.087 - 0.022 * v + 0.004 * lip + pad),
      mix(top, bottom, v),
      cos(a) * (0.083 - 0.022 * v + 0.014 * lip + pad) + 0.004 - 0.017 * k * k * v,
    ];
  };
  s.patch(
    48,
    9,
    (u, v) => chin(u, v),
    (u, v) => tint(c, 0.613 + 0.195 * sin(v * PI) + 0.094 * sin(u * TAU * 23 + v * 1.6)),
    Mat.Fur,
  );
  const count = s.detail === 2 ? 42 : s.detail ? 26 : 14;
  for (let j = 0; j < count; j++) {
    const k = (j + 0.5) / count;
    const angle = (k - 0.5) * PI;
    const delta = 0.019 * sin(angle);
    const root = chin(k, -0.063, -0.004);
    const tip = chin(k - delta, 0.942 + 0.067 * sin(13.13 * j), 0);
    const path = [root, chin(k, 0.201, 0.002), chin(k - delta * 0.61, 0.639, 0.001), tip];
    lock(
      s,
      path,
      0.358 / count,
      tint(c, 0.846 + 0.234 * cos(9.12 * j)),
      [sin(angle), 0, cos(angle)],
      0.484,
      j,
    );
  }
}
function beard(s: Sculpt, F: Features, steward = false) {
  const c = F.hair;
  const long = F.dwarf || (F.beard && F.age === 2);
  if (!long) {
    closeBeard(s, c);
    for (const d of sides) {
      for (let j = 0; j < 4; j++) {
        const z = 0.012 + 0.008 * j;
        const path: V[] = [
          [d * 0.083, 0.029, z],
          [d * 0.088, 0.003, z],
          [d * 0.085, -0.023 - 0.009 * j, z + 0.004],
          [d * 0.066, -0.063 - 0.008 * j, z + 0.016],
        ];
        lock(s, path, 0.009, tint(c, 0.87 + 0.09 * j), [d, 0, 0.2], 0.67, j);
      }
      const path: V[] = [
        [d * 0.0006, -0.053, 0.089],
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
  const drape = steward ? 0.066 : 0.052;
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
          -0.077 - 0.217 * k,
          0.088 + (0.056 + drape) * k + 0.016 * sin(PI * k) + 0.009 * cos(a),
        ]);
      }
      flute(s, path, (u) => 0.013 - 0.006 * u, tint(c, 1 - 0.084 * j), Mat.Fur, 1, [0, 0, 1], 8, 2, 0.084);
    }
    for (const k of [0.31, 0.76, 0.82])
      s.cylinder(
        [side * (0.064 - 0.031 * k), -0.077 - 0.217 * k, 0.088 + (0.056 + drape) * k + 0.016 * sin(PI * k)],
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
      cos(a) * (0.169 + 0.024 * below + 0.047 * gathered + scallop) - 0.021 - 0.042 * above ** 12 * (1 - v);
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
  if (F.beast) for (const d of sides) pointedEar(s, F, d, hood);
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
    if (s.detail) {
      const offset = side * 0.097;
      const seam = (v: number) => hood(offset * (1 - 0.76 * v), v);
      piping(s, 24, seam, 0.0027, tint(c, 1.53), Mat.Cloth);
      for (let j = 0; j < 4; j++) {
        const q = 0.11 + j * 0.132;
        const a = seam(q);
        const b = seam(q + 0.117);
        const peak = sum(hood(offset * (1 - 0.76 * q) + side * 0.017, q + 0.091), [
          side * 0.012,
          0.011,
          0.002,
        ]);
        plume(s, a, peak, b, 0.009, [side * 0.55, 0.81, 0], tint(hem, 0.46), hem, Mat.Gilt);
      }
    }
    const a = hood(side * 0.16, 0.045);
    const b = hood(side * 0.101, 0.02);
    const tip = sum(b, [0.041 * side, 0.035, -0.073]);
    plume(
      s,
      a,
      sum(b, [side * 0.044, 0.012, 0.007]),
      tip,
      0.017,
      [side * 0.4, 0.4, 0.9],
      tint(hem, 0.42),
      hem,
      Mat.Gilt,
    );
    setting(s, a, 0.011, hem, F.iris, 4);
  }
  if (masked) faceGuard(s, F);
}

function faceGuard(s: Sculpt, F: Features) {
  const { gold } = F;
  const metal = blend(gold, iron, 0.46);
  const depth = F.beast ? 0.047 : F.construct ? 0.024 : 0;
  const mask = (u: number, v: number): V => {
    const a = (u - 0.5) * 2.65;
    return [
      sin(a) * (0.095 + 0.009 * v + depth * 0.32),
      -0.143 + v * (0.138 - 0.022 * Math.cos(2.42 * a)),
      0.012 + (0.078 + 0.03 * v + depth * (0.64 + 0.41 * sin(v * PI * 0.71))) * cos(a),
    ];
  };
  s.patch(28, 6, mask, (_u, v) => tint(iron, 0.56 + 0.42 * v), Mat.Metal);
  piping(s, 32, (t) => mask(t, 1), 0.005, metal);
  for (let i = -3; i <= 3; i++) {
    const k = i / 9;
    const fluteAt = (u: number, v: number): V => {
      const w = 0.034 * (1 - v * 0.924);
      const point = mask(0.5 + k * (1 - 0.218 * v) + (u - 0.5) * w, 1 - v * 0.866);
      return sum(point, [0.003 * k, 0, 0.0013 + 0.0044 * sin(u * PI) * (1 - v)]);
    };
    s.patch(4, 8, fluteAt, (u, v) => tint(metal, 0.71 + 0.38 * sin(u * PI) - 0.25 * v), Mat.Metal);
  }
  setting(s, sum(mask(0.5, 0.73), [0, 0, 0.008]), 0.029, gold, F.iris, 6);
}
function goggles(s: Sculpt, F: Features, engineer: boolean) {
  const y = engineer ? 0.087 : 0.003;
  const r = engineer ? 0.042 : 0.036;
  const glass = engineer ? 0xe99736 : 0x9bd435;
  s.group(T(0, y, engineer ? -0.004 : -0.013, 0, engineer ? -0.173 : 0), () => {
    const w = F.construct ? (engineer ? 0.093 : 0.108) : 0.117;
    const rear = F.construct ? (engineer ? 0.102 : 0.115) : 0.139;
    const strap = (u: number, v: number): V => {
      const a = TAU * u;
      return [w * sin(a), 0.032 * v - 0.016, cos(a) * mix(rear, 0.138, (1 + cos(a)) * 0.5)];
    };
    s.patch(32, 3, strap, 0x4b2a25, Mat.Leather, true);
    for (const v of [0.072, 0.928]) piping(s, 32, (t) => strap(t, v), 0.0019, 0xc48355, Mat.Leather);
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
      s.group(T(w * side, 0, 0, side * 1.45), () => {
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
      s.bind(irisJoint, () => s.box([0, 0.003, 0.008], [0.061, 0.011, 0.005], F.iris, Mat.Light, 0.002));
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
  setting(s, [0, 0.061, 0.114], 0.026, gold, F.iris, 4);
  for (const d of sides) {
    const a: V = [d * 0.012, 0.065, 0.097];
    const b: V = [d * 0.052, 0.126, 0.056];
    plume(s, a, b, [d * 0.066, 0.114, -0.021], 0.029, [d * 0.4, 0.73, 0.7], metal, gold, Mat.Gilt);
    const cheek: V = [d * 0.076, -0.028, 0.068];
    plume(
      s,
      cheek,
      [d * 0.072, -0.065, 0.096],
      [d * 0.043, -0.108, 0.071],
      0.024,
      [d * 0.6, 0, 0.8],
      iron,
      metal,
      Mat.Metal,
    );
    if (s.detail) {
      setting(s, [d * 0.066, -0.041, 0.091], 0.0102, gold, F.iris);
      for (let j = 0; j < 3; j++) {
        const x = d * (0.031 + 0.011 * j);
        flute(
          s,
          [
            [x, 0.057, 0.093],
            [x, 0.099, 0.081 - 0.013 * j],
            [x, 0.126 - 0.008 * j, -0.022],
            [x, 0.073, -0.094],
          ],
          0.0037,
          j === 1 ? F.iris : gold,
          j === 1 ? Mat.Light : Mat.Gilt,
        );
      }
    }
  }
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
        s.bind(irisJoint, () => {
          s.cylinder([0, 0.033, 0], 0.022, 0.006, F.iris, Mat.Cornea, 15);
          s.cylinder([0, 0.036, 0], 0.014, 0.006, ink, Mat.Metal, 15);
          s.oval([0.011, 0.042, 0.011], [0.006, 0.002, 0.006], cream, Mat.Light, 8, 4);
        });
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
          [0.016 * d, 0.091, -0.047],
          [0.044 * d, 0.112, -0.081],
          [0.082 * d, 0.083, -0.118],
          [0.103 * d, 0.029, -0.106],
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
        [x * 0.742 + part * 0.411, 0.064 - 0.053 * k, 0.063 - 0.051 * k],
        [x + part * (1 - k) * 0.534, 0.081 - 0.046 * k + 0.008 * sin(i), 0.086 - 0.062 * k],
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
        0.023 + 0.004 * sin(2.94 * i),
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
export function head(s: Sculpt, a: Appearance, id: number, role = -1, resident = true) {
  const member = resident ? role : -1;
  const F = features(a, id);
  if (member === FacilityId.Vault) banker(s, F);
  else if (a.species === SpeciesId.Construct) construct(s, F, role >= 0);
  else {
    portrait(s, a, F, role >= 0);
    if (member === FacilityId.Blacksmith || member === FacilityId.TrophyHall)
      retreatingHair(s, F, member === FacilityId.TrophyHall);
    else if (styledResidents.includes(member)) serviceCut(s, F, member);
    else hairstyle(s, a, id, role >= 0);
    if ((F.dwarf || F.beard) && !F.masked && !F.beast) {
      if (role >= 0) s.bind(expressionKeys.jaw, () => beard(s, F, true));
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
  headgear(s, a, id, F);
}
function headgear(s: Sculpt, a: Appearance, id: number, F: Features) {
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
        [mid, [0.082 * side, 0.051, 0.07], corner, [side * 0.117, 0.088, 0.006]],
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
    setting(s, [0, 0.049, 0.105], 0.027, F.gold, jewel, 4);
  }
}
