import { ClassId } from '../../../../packages/content/ids';
import { SpeciesId, ArmorSkinId, BodyId } from '../../../../packages/progression/catalog';
import type { Appearance } from '../../../../packages/progression/types';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  sin,
  cos,
  sides,
  tint,
  blend,
  color,
  TAU,
  sum,
  lerp,
  abs,
  clamp,
  mix,
  max,
  O,
} from '../core/sculpt';
import { plume, setting, welt } from '../core/relief';
import { cream, ink, iron, steel, wood, bolt, cog, arc, flask, shield } from './weapons';
import { head, irisJoint, pupilJoint } from './faces';
import { type Cut, shape, flute, strand, curve, piping, tab, seam } from './tailor';

export const J = {
  torso: 0,
  head: 1,
  left: 2,
  right: 3,
  foreL: 4,
  foreR: 5,
  handL: 6,
  handR: 7,
  thighL: 8,
  thighR: 9,
  shinL: 10,
  shinR: 11,
  footL: 12,
  footR: 13,
  device: 15,
  belt: 16,
  tail: 17,
  armourL: 18,
  armourR: 19,
  eyes: irisJoint,
  pupils: pupilJoint,
  skirt: 22,
  tabard: 23,
  panelL: 24,
  panelR: 25,
} as const;
const costumeColors = [
  0, 0xdf472c, 0x68ba56, 0xae6842, 0xdf79f3, 0x76ceff, 0xfb7035, 0x61dace, 0x8e8bef, 0x65768d, 0xda73ff,
  0x66ecf9, 0xf57b32, 0xc3b7ff, 0xffcb61, 0x87ceeb,
];
const classLights = [0x76dce7, 0x71b5ff, 0x53ece8, 0x90f4bf, 0xc462fc, 0xabfe58];
const leather = 0x42232a,
  hide = 0x7f4530,
  tan = 0xb07950;
const legs = 0x272338;
export function bodyScale(a: Appearance, id = 0) {
  const h = [1.046, 1.017, 0.97, 1.001, 1.045, 0.957][id] ?? 1;
  const w = [1.08, 0.936, 0.971, 0.976, 1.011, 1.146][id] ?? 1;
  return {
    height: (a.species === SpeciesId.Dwarf ? 0.822 : a.species === SpeciesId.Elf ? 1.029 : 1) * h,
    width:
      (a.species === SpeciesId.Dwarf ? 1.077 : a.species === SpeciesId.Elf ? 0.966 : 1) *
      (a.body === BodyId.Broad ? 1.067 : a.body === BodyId.Slender ? 0.948 : 1) *
      w,
    head: a.species === SpeciesId.Dwarf ? 1.137 : a.body === BodyId.Broad ? 1.036 : 1,
  };
}
// Cut dimensions are relative to the joint, leaving the skeleton, hands,
// planted soles and held weapon sockets in their original positions.
interface CutSizes {
  shoulder: number;
  sleeve: number;
  cuff: number;
  leg: number;
  boot: number;
  waist: number;
}
const cut: Record<number, CutSizes> = {
  [ClassId.Vanguard]: { shoulder: 0.827, sleeve: 0.89, cuff: 0.84, leg: 0.91, boot: 0.91, waist: 0.147 },
  [ClassId.Arcanist]: { shoulder: 0.71, sleeve: 0.99, cuff: 0.75, leg: 0.84, boot: 0.86, waist: 0.119 },
  [ClassId.Engineer]: { shoulder: 0.78, sleeve: 0.91, cuff: 0.808, leg: 0.88, boot: 0.91, waist: 0.133 },
  [ClassId.Huntress]: { shoulder: 0.72, sleeve: 0.83, cuff: 0.81, leg: 0.85, boot: 0.885, waist: 0.121 },
  [ClassId.Reaper]: { shoulder: 0.76, sleeve: 0.82, cuff: 0.79, leg: 0.87, boot: 0.88, waist: 0.134 },
  [ClassId.Alchemist]: { shoulder: 0.81, sleeve: 0.86, cuff: 0.84, leg: 0.87, boot: 0.89, waist: 0.157 },
};
function taper(width: number, depth = width) {
  return T(0, 0, 0, 0, 0, 0, width, 1, depth);
}

interface Palette {
  cut: CutSizes;
  id: number;
  dye: number;
  trim: number;
  rim: number;
  glow: number;
  shade: number;
  main: number;
  accent: number;
  dark: number;
  metal: number;
  pants: number;
  cloth: number;
  skin: number;
  surface: typeof Mat.Metal | typeof Mat.Skin;
  hair: number;
  boot: number;
  strong: boolean;
  mage: boolean;
  scout: boolean;
  shadow: boolean;
  maker: boolean;
  dwarf: boolean;
  slim: boolean;
  light: boolean;
}
function palette(a: Appearance, id: number): Palette {
  const dye = color(a.dye),
    trim = color(a.trim),
    secondary = costumeColors[a.armor] || dye;
  const accent = blend(dye, secondary, 0.64);
  const main = blend(dye, accent, 0.72),
    shade = blend(ink, main, 0.48);
  const strong = id === 0,
    mage = id === 1,
    maker = id === 2,
    scout = id === 3,
    shadow = id === 4,
    dwarf = id === 5;
  return {
    id,
    cut: cut[id],
    dye,
    trim,
    rim: tint(trim, 1.26),
    glow: costumeColors[a.armor] || classLights[id],
    shade,
    main,
    accent,
    dark: blend(ink, main, 0.22),
    metal: blend(steel, dye, 0.47),
    pants: blend(legs, main, 0.14),
    cloth: blend(main, shade, 0.35),
    skin: a.species === SpeciesId.Construct ? blend(dye, iron, 0.481) : color(a.skin),
    surface: a.species === SpeciesId.Construct ? Mat.Metal : Mat.Skin,
    hair: color(a.hairColor),
    boot: scout ? 0x59382b : maker || dwarf ? hide : blend(ink, dye, 0.3),
    strong,
    mage,
    scout,
    shadow,
    maker,
    dwarf,
    slim: a.body === BodyId.Slender,
    light: maker || scout || dwarf,
  };
}
/** Riveted leather with a turned-over flap, on a belt or bandolier. */
function pouch(s: Sculpt, p: V, c: number, size = 1, angle = 0) {
  s.group(T(...p, angle, 0, 0, size), () => {
    s.box([0, -0.013, 0], [0.12, 0.154, 0.07], leather, Mat.Leather, 0.018);
    s.box([0, 0.021, 0.006], [0.132, 0.074, 0.081], hide, Mat.Leather, 0.01);
    s.box([0, 0.003, 0.043], [0.028, 0.073, 0.017], tan, Mat.Leather, 0.005);
    bolt(s, [0, -0.013, 0.051], 0.011, c);
    if (s.detail)
      for (const side of sides)
        s.rod([side * 0.052, 0.022, 0.045], [side * 0.051, -0.052, 0.038], 0.0025, tan, Mat.Cloth);
  });
}
function buckle(s: Sculpt, p: V, w: number, h: number, c: number, gem = 0) {
  s.group(T(...p), () => {
    s.box(O, [w, h, 0.019], c, Mat.Brass, 0.006);
    s.box([0, 0, 0.009], [w * 0.73, h * 0.62, 0.016], gem || leather, gem ? Mat.Crystal : Mat.Leather, 0.005);
    if (!gem) s.box([0, 0, 0.018], [w * 0.66, h * 0.116, 0.008], c, Mat.Brass, 0.002);
  });
}
function cabochon(s: Sculpt, p: V, r: number, c: number, gem: number) {
  setting(s, p, r * 0.69, c, gem, 4);
}
// Keep lacing, rivets and the separate toe cap on the articulated foot.
function instep(s: Sculpt, p: Palette, toe: (u: number, v: number) => V, width: number) {
  const cap = (u: number, v: number): V => {
    const point = toe(u, 0.44 + 0.12 * abs(2 * u - 1) + 0.4 * v);
    return sum(point, [(u - 0.5) * 0.004, 0.004 * sin(PI * u), 0.003]);
  };
  s.patch(
    s.detail ? 12 : 8,
    s.detail ? 4 : 2,
    cap,
    (u, v) => tint(p.light ? leather : p.metal, 0.66 + 0.37 * sin(PI * u) + 0.17 * v),
    p.light ? Mat.Leather : Mat.Metal,
  );
  piping(s, 12, (t) => cap(t, 0), 0.0032, p.trim);
  const tongue = (u: number, v: number, raise = 0): V => {
    const f = 2 * u - 1;
    return [
      width * f * (0.714 - 0.162 * v),
      0.119 - 0.089 * v - 0.026 * f * f + 0.009 * sin(PI * v) + raise,
      0.036 + 0.097 * v,
    ];
  };
  s.patch(
    s.detail ? 10 : 6,
    s.detail ? 6 : 3,
    (u, v) => tongue(u, v),
    (u) => tint(p.boot, 0.978 - 0.29 * sin(PI * u)),
    Mat.Leather,
  );
  if (!s.detail) return;
  for (const d of sides) {
    for (let i = 0; i < 3; i++) {
      const t = 0.327 + i * 0.175;
      const row = Array.from({ length: 6 }, (_, j) =>
        tongue(0.5 + d * 0.331 * (1 - 0.4 * j), t + j * 0.035, 0.003 + 0.0012 * d),
      );
      flute(s, row, 0.0025, p.light ? tan : p.rim, Mat.Leather, 0.66, [0, 1, 0], 4, 1);
      s.oval(row[0], [0.005, 0.004, 0.005], p.trim, Mat.Gilt, 6, 3);
      if (i === 2) s.oval(row[5], [0.005, 0.004, 0.005], p.trim, Mat.Gilt, 6, 3);
    }
  }
}

function boot(s: Sculpt, p: Palette, side: number) {
  const { strong, light, trim, main, boot } = p;
  const width = (strong ? 0.081 : light ? 0.068 : 0.07) * p.cut.boot;
  // The heel, ball and toe each have a separate last.
  const shoe = (u: number, v: number): V => {
    const a = u * TAU,
      t = cos(a),
      toe = max(t, 0),
      x = sin(a) * width * (1 - 0.18 * max(-t, 0));
    const z = t * 0.141 + 0.054;
    const tip = 0.051 - Math.pow(toe, 2) * 0.074;
    return [x * (1 + 0.056 * sin(PI * v)) - side * 0.014 * toe, mix(-0.074 + toe ** 6 * 0.013, tip, v), z];
  };
  s.patch(24, 7, shoe, (_u, v) => tint(boot, 0.72 + 0.28 * v), light ? Mat.Leather : Mat.Metal, true);
  s.patch(24, 3, (u, v) => lerp(shoe(u, 1), [0, 0.045, 0.02], v * 0.998), boot, Mat.Cloth, true);
  s.patch(24, 2, (u, v) => sum(shoe(u, 0), [0, -v * 0.016, 0]), ink, Mat.Leather, true);
  s.patch(
    24,
    3,
    (u, v) => lerp(sum(shoe(u, 0), [0, -0.016, 0]), [0, -0.089, 0.039], v * 0.997),
    ink,
    Mat.Leather,
    true,
  );
  s.oval([0, 0.011, 0.017], [width * 0.97, 0.095, 0.1], tint(boot, 0.87), Mat.Cloth, 14, 7);
  const toePlate = (u: number, v: number): V => {
    const a = (u - 0.5) * PI;
    const tip = sin(v * PI * 0.52);
    return [
      sin(a) * width * (1.025 - 0.44 * tip ** 4) - side * 0.011 * tip,
      -0.061 + cos(a) * (0.112 - 0.066 * tip) + 0.011 * tip,
      0.067 + tip * 0.133,
    ];
  };
  s.patch(
    14,
    8,
    toePlate,
    (_u, v) => tint(light ? hide : main, 0.85 + 0.24 * v),
    light ? Mat.Leather : Mat.Metal,
  );
  s.patch(
    14,
    4,
    (u, v) =>
      lerp(toePlate(u, 1), [width * (u - 0.5) - side * 0.011, -0.065, 0.199 + sin(PI * v) * 0.007], v),
    (_u, v) => tint(light ? hide : main, 0.865 - 0.34 * v),
    light ? Mat.Leather : Mat.Metal,
  );
  s.oval(
    [-side * 0.009, -0.038, 0.148],
    [width * 0.876, 0.041, 0.046],
    light ? hide : main,
    light ? Mat.Leather : Mat.Metal,
    14,
    7,
  );
  instep(s, p, toePlate, width);
  if (s.detail) piping(s, 22, (t) => shoe(t, 0.084), 0.0025, light ? tan : trim);
  if (s.detail && strong)
    for (const x of [0.25, 0.5, 0.75]) piping(s, 6, (t) => toePlate(x, t * 0.74 + 0.1), 0.003, trim);
}
function calfPlates(s: Sculpt, p: Palette, front: (u: number, v: number) => V) {
  const { light } = p;
  // Raised splines flare at the calf and narrow above the ankle.
  for (const d of sides) {
    const from = front(0.5, 0.79);
    const tip = front(0.5 + d * (light ? 0.34 : 0.29), 0.11);
    const bend = sum(front(0.5 + d * 0.18, 0.54), [d * 0.012, 0.024, 0.018]);
    plume(
      s,
      from,
      bend,
      tip,
      light ? 0.011 : 0.019,
      [0, 0, 1],
      p.dark,
      light ? tan : p.metal,
      light ? Mat.Leather : Mat.Metal,
    );
  }
  if (s.detail) {
    for (const v of [0.37, 0.53, 0.69]) {
      const r = 0.089 - (v - 0.4) * 0.064;
      s.patch(
        12,
        3,
        (u, k) => {
          const angle = 1.13 + u * 4.02;
          const radius = r + 0.006 * sin(k * PI);
          return [
            sin(angle) * radius,
            v + k * 0.071 + 0.034 * sin(angle + v * 6),
            cos(angle) * (radius + 0.013) - 0.011,
          ];
        },
        (_u, k) => tint(light ? hide : p.shade, 0.57 + 0.47 * sin(k * PI)),
        light ? Mat.Leather : Mat.Metal,
      );
    }
  }
}

function greave(s: Sculpt, p: Palette, side: number) {
  const { strong, mage, scout, shadow, trim, boot, shade, main, metal, light } = p;
  const h = mage ? 0.227 : strong ? 0.213 : scout ? 0.364 : 0.263;
  const profile: Cut[] = [
    [-0.073, 0.072, 0.078],
    [0.041, 0.079, 0.078],
    [0.198, 0.083, 0.087, -0.009],
    [0.35, 0.088, 0.101, -0.013],
    [0.478, 0.081, 0.087, -0.019],
    [0.612, 0.073, 0.077, -0.018],
    [0.747, 0.061, 0.071, -0.015],
    [0.894, 0.054, 0.064],
    [1.04, 0.061, 0.058],
  ];
  shape(
    s,
    profile,
    (u, v) => tint(boot, 0.73 + 0.22 * v + 0.071 * sin(u * TAU * 6)),
    Mat.Cloth,
    16,
    ([x, y, z], a, v) => {
      const crease = 1 + 0.037 * sin(a * 3 + v * 39) * v;
      return [x * crease, y, z * crease];
    },
  );
  const knee = !scout;
  if (knee) {
    const plate = (u: number, v: number): V => {
      const a = (u - 0.5) * PI * 1.04;
      const w = 0.094 - 0.008 * (1 - sin(v * PI)) - 0.037 * v ** 3;
      return [
        sin(a) * w,
        -0.094 + 0.392 * v - 0.047 * cos(a) * (1 - v) + 0.102 * cos(a) * v,
        (w + 0.021) * cos(a) + 0.009,
      ];
    };
    s.patch(
      s.detail ? 18 : 10,
      s.detail ? 9 : 5,
      plate,
      (u, _v) => tint(shadow ? metal : main, 0.84 + 0.23 * sin(PI * u)),
      Mat.Metal,
    );
    piping(s, 14, (t) => plate(t, 0), 0.009, trim);
    piping(s, 10, (t) => plate(0.5, t), 0.007, trim);

    for (const k of [0.1, 0.9]) bolt(s, plate(k, 0.193), 0.011, trim);
  }
  // A rounded gusset conceals the raw ends of the flexible joint at
  // full flexion. A turned leather cuff follows the top of the short boot.
  s.oval([0, 0, 0], [0.075, 0.158, 0.078], tint(boot, 0.81), Mat.Leather, 12, 7);
  if (!knee) {
    const cuff = (u: number, v: number): V => {
      const a = u * TAU;
      const r = 0.088 - 0.007 * v;
      return [sin(a) * r, -0.077 + 0.138 * v - 0.061 * cos(a), cos(a) * (r + 0.007)];
    };
    s.patch(18, 3, cuff, (_u, v) => tint(hide, 0.74 + 0.35 * sin(PI * v)), Mat.Leather, true);
    piping(s, 18, (t) => cuff(t, 0.13), 0.005, trim);
  }
  const w = light ? 0.84 : 0.99;
  const front = (u: number, v: number): V => {
    const a = (u - 0.5) * PI * w;
    const r = mix(0.092, 0.058, v) + 0.009 * sin(v * PI);
    return [
      sin(a) * r,
      h + v * (0.924 - h) + 0.071 * abs(sin(a)) * (1 - v) + 0.053 * cos(a) * v,
      (r + 0.019) * cos(a) + 0.003,
    ];
  };
  s.patch(
    s.detail ? 14 : 10,
    s.detail ? 7 : 4,
    front,
    (u, v) => tint(light ? boot : shade, 0.73 + 0.21 * sin(PI * u) + 0.122 * cos(v * 5)),
    light ? Mat.Leather : Mat.Metal,
  );
  welt(
    s,
    (t) => front(t, 0),
    ([x, y, z]) => [x * 0.81, y - 0.008, z * 0.81],
    trim,
    Mat.Gilt,
  );
  piping(s, 14, (t) => front(t, 0.031), 0.008, trim);
  calfPlates(s, p, front);
  piping(s, 14, (t) => front(t, 0.916), 0.0045, trim);
  if (mage || strong || shadow) {
    for (const a of [-1, 1]) {
      const path: V[] = [front(0.5, 0.71), front(0.5 + a * 0.21, 0.34), front(0.5 + a * 0.39, 0.063)];
      flute(s, path, (t) => 0.001 + 0.005 * sin(PI * t), trim, Mat.Brass);
    }
  } else {
    for (const y of [0.476, 0.769]) {
      const r = 0.09 - (y - 0.5) * 0.067;
      s.lathe(
        [0, y, -0.016],
        [
          [0, r, r + 0.007],
          [0.055, r - 0.001, r + 0.005],
        ],
        leather,
        Mat.Leather,
        14,
        true,
        false,
      );
      s.group(T(side * (r - 0.006), y + 0.024, 0.031, side * 1.1, 0, 0, 1, 2.1, 1), () =>
        buckle(s, O, 0.052, 0.026, trim),
      );
    }
  }
}
function thigh(s: Sculpt, p: Palette, side: number) {
  const { light, shade, trim, pants, scout, maker } = p;
  const profile: Cut[] = [
    // Keep the pivot inside the breeches at full knee lift. A cylindrical
    // thigh reaching above the hip shears through the belt on long strides.
    [-0.076, 0.038, 0.061],
    [0.044, 0.063, 0.084],
    [0.256, 0.097, 0.101, 0.005],
    [0.402, 0.094, 0.108, 0.013],
    [0.528, 0.089, 0.092, 0.01],
    [0.812, 0.073, 0.081],
    [0.913, 0.065, 0.069],
    [0.997, 0.054, 0.052],
  ];
  shape(
    s,
    profile,
    (u, v) => tint(pants, 0.85 + 0.18 * sin(u * TAU * 4 + 0.155) + 0.085 * cos(v * 35)),
    Mat.Cloth,
    18,
    ([x, y, z], a, v) => {
      const q = 0.0027 * cos(31 * v + 3 * a) + 0.0035 * cos(19 * v - 2 * a) * v;
      return [x + sin(a) * q, y, z + cos(a) * q];
    },
  );
  if (light) {
    const start = scout ? 0.134 : 0.18;
    for (let i = 0; i < 2; i++) {
      const y = start + 0.19 + i * 0.142,
        r = 0.11 - 0.008 * i;
      s.lathe(
        [0, y, 0.009],
        [
          [0, r, r + 0.023],
          [0.059, r - 0.003, r + 0.016],
        ],
        i ? leather : hide,
        Mat.Leather,
        14,
        true,
        false,
      );
      if (s.detail)
        s.group(T(0.057 * side, y + 0.032, 0.124 - i * 0.009, side * 0.56, 0, 0, 0.91, 1.65, 1), () =>
          buckle(s, O, 0.051, 0.035, trim),
        );
    }
    if (maker && side === -1)
      s.group(T(-0.096, 0.319, 0.048, -1.124, 0, 0, 0.79, 1.55, 0.84), () => pouch(s, O, trim));
  } else {
    const sideGuard = (u: number, v: number): V => {
      const a = (u - 0.5) * PI * 0.84 + 0.192 * side,
        r = 0.108 - 0.02 * v;
      return [r * sin(a), 0.323 + 0.29 * v + 0.083 * v * cos(a), 0.015 + (r + 0.014) * cos(a)];
    };
    s.patch(16, 6, sideGuard, (u, _v) => tint(shade, 0.74 + 0.21 * cos(u * TAU * 3)), Mat.Metal);
    for (const v of [0.042, 0.534, 0.965])
      piping(s, 15, (t) => sideGuard(t, v), v > 0.8 ? 0.006 : 0.003, trim);
  }
}
export type HandPose = 'grip' | 'gun' | 'free' | 'spell';
function fingers(s: Sculpt, p: Palette, side: number, pose: HandPose) {
  const { skin, light, dark, trim, main } = p;
  const glove = p.mage || p.scout ? dark : leather;
  if (pose === 'spell' && side < 0) {
    s.oval([0, -0.004, 0.006], [0.046, 0.026, 0.057], glove, Mat.Leather, 14, 9);
    s.oval([0, -0.022, 0.028], [0.032, 0.017, 0.041], main, Mat.Metal, 11, 6);
    for (let i = 0; i < 4; i++) {
      const k = i - 1.5,
        x = k * 0.021,
        l = 0.116 - 0.012 * abs(k - 0.33);
      const lift = 0.034 + 0.011 * sin(i * 1.573);
      const path: V[] = [
        [x * 0.72, -0.001, 0.016],
        [x, 0.004, 0.046],
        [x * 1.268, 0.012, l - 0.028],
        [x * 1.384, lift, l],
        [x * 1.362, lift + 0.018, l - 0.004],
      ];
      flute(s, path, (t) => 0.0121 - 0.0051 * t, tint(glove, 1.281), Mat.Leather, 0.937, [0, 1, 0], 8, 3);
      s.oval(path[4], [0.0069, 0.0077, 0.0074], trim, Mat.Brass, 8, 5);
      s.group(T(...path[2], 0.109 * k, 0.867), () => s.hoop(O, 0.009, 0.0023, trim, Mat.Brass, 9, 4));
    }
    flute(
      s,
      [
        [0.024, -0.004, 0.011],
        [0.048, 0.013, 0.022],
        [0.061, 0.033, 0.039],
        [0.055, 0.046, 0.054],
      ],
      (t) => 0.016 - 0.007 * t,
      tint(glove, 1.21),
      Mat.Leather,
    );
    return;
  }
  const loose = side < 0 && pose === 'free';
  const trigger = side > 0 && pose === 'gun';
  const gloveBack = tint(glove, 1.128);
  // A shaped palm seats on the grip. Each knuckle has its own reach and
  // bend radius, with the index finger extended through the trigger guard.
  s.oval([side * 0.019, -0.002, -0.025], [0.04, 0.049, 0.047], glove, Mat.Leather, 14, 9);
  s.oval([side * 0.04, -0.002, -0.028], [0.019, 0.04, 0.036], gloveBack, Mat.Leather, 12, 8);
  if (!light) {
    s.oval([side * 0.049, 0.003, -0.026], [0.012, 0.036, 0.03], main, Mat.Metal, 12, 7);
    if (s.detail) bolt(s, [side * 0.057, 0.011, -0.022], 0.006, trim);
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.035 - i * 0.023;
    const reach = [0.051, 0.055, 0.052, 0.045][i];
    const radius = [0.0118, 0.012, 0.0117, 0.0104][i];
    const bulge = reach * side;
    const bend = (i - 1.6) * 0.003;
    const ext = trigger && i === 0;
    const path: V[] = loose
      ? [
          [side * 0.024, y, -0.041],
          [side * 0.041, y, 0.002],
          [side * 0.038, y - bend, reach * 0.653],
          [side * 0.026, y - bend * 1.6, reach * 1.26],
          [side * 0.004, y - bend * 2, reach * 1.621],
          [-side * 0.013, y - bend * 2.15, reach * 1.505],
        ]
      : ext
        ? [
            [side * 0.029, y, -0.033],
            [bulge, y - 0.006, 0.019],
            [bulge, y - 0.019, 0.051],
            [side * 0.032, y - 0.029, 0.086],
            [side * 0.007, y - 0.036, 0.078],
            [-side * 0.009, y - 0.033, 0.061],
          ]
        : [
            [side * 0.029, y, -0.033],
            [bulge * 0.949, y - bend, 0.008],
            [bulge * 0.847, y - bend * 0.42, reach * 0.823],
            [side * 0.017, y - 0.003, reach * 1.076],
            [-side * 0.015, y - 0.002, reach * 0.89],
            [-side * 0.033, y + 0.004, reach * 0.487],
          ];
    const tip = path[path.length - 1];
    const hideColor = tint(glove, 1.21 + 0.047 * cos(i * 2.301));
    flute(
      s,
      path,
      (t) => radius * (1 - 0.224 * t + 0.035 * cos(t * PI * 6)),
      (_u, v) => (light && v > 0.68 ? skin : hideColor),
      Mat.Leather,
      0.936,
      [0, 1, 0],
      8,
      3,
    );
    if (s.detail) {
      s.oval(
        tip,
        [radius * 0.833, radius * 0.76, radius * 0.804],
        light ? skin : hideColor,
        light ? p.surface : Mat.Leather,
        8,
        5,
      );
      s.oval(
        path[2],
        [radius * 1.037, radius * 0.993, radius * 1.198],
        light ? gloveBack : main,
        light ? Mat.Leather : Mat.Metal,
        8,
        5,
      );
      if (!light || i === 1) {
        const q = path[1];
        s.oval([q[0] + side * 0.01, q[1], q[2]], [0.004, 0.008, 0.009], trim, Mat.Brass, 7, 5);
      }
    }
  }
  const thumb: V[] = [
    [side * 0.024, 0.026, -0.058],
    [-side * 0.008, 0.038, -0.049],
    [-side * 0.042, 0.036, -0.02],
    [-side * 0.05, 0.017, 0.007],
    [-side * 0.041, 0.007, 0.031],
    [-side * 0.017, 0.011, 0.041],
  ];
  if (loose) {
    thumb[3] = [-side * 0.056, 0.056, 0.001];
    thumb[4] = [-side * 0.047, 0.065, 0.016];
    thumb[5] = [-side * 0.036, 0.066, 0.028];
  }
  flute(
    s,
    thumb,
    (t) => 0.019 - 0.008 * t,
    (_u, t) => (light && t > 0.68 ? skin : gloveBack),
    Mat.Leather,
    1,
    [0, 1, 0],
    8,
    3,
  );
  if (s.detail)
    s.oval(thumb[5], [0.011, 0.011, 0.01], light ? skin : gloveBack, light ? p.surface : Mat.Leather, 9, 5);
}
function arms(s: Sculpt, p: Palette, side: number) {
  const { strong, mage, dwarf, maker, trim, main, shade, skin, slim } = p;
  const left = side < 0;
  s.bind(left ? J.left : J.right, () => {
    const bare = maker && side === 1;
    const cloth = dwarf ? 0xeed3b2 : bare ? skin : shade;
    const radius = (dwarf ? 1.18 : strong ? 1.09 : maker ? 0.867 : slim ? 0.92 : 1) * p.cut.sleeve;
    const sleeve: Cut[] = [
      [-0.081, 0.078, 0.073],
      [0.091, 0.102, 0.089],
      [0.257, 0.092, 0.084],
      [0.46, 0.081, 0.078],
      [0.631, 0.078, 0.074],
      [0.826, 0.058, 0.068],
      [1.089, 0.056, 0.06],
    ];
    const deltoid: Cut[] = [
      [-0.268, 0.004, 0.004],
      [-0.253, 0.038, 0.038],
      [-0.19, 0.079, 0.077],
      [-0.092, 0.106, 0.091],
      [0.059, 0.113, 0.1],
      [0.224, 0.1, 0.088],
      [0.32, 0.081, 0.078],
      [0.497, 0.088, 0.079],
      [0.648, 0.082, 0.075],
      [0.821, 0.065, 0.068],
      [1.048, 0.056, 0.059],
    ];
    if (!mage)
      shape(
        s,
        bare ? deltoid : sleeve,
        (u, v) =>
          tint(
            cloth,
            bare ? 0.941 + 0.043 * sin(PI * v) : 0.83 + 0.14 * sin(PI * v) + 0.072 * sin(5 * u * TAU),
          ),
        bare ? p.surface : Mat.Cloth,
        bare ? 20 : 12,
        ([x, y, z], a, v) => {
          const r = radius * (1 + (bare ? 0 : 0.059 * sin(v * 39 + a * 3) * sin(v * PI)));
          return [x * r, y, z * r];
        },
      );
    if (bare) {
      // Follow the shoulder itself so the sewn armband cannot float as the elbow bends.
      const strap = (u: number, v: number): V => {
        const [y, rx, rz] = seam(deltoid, 0.544 + v * 0.083);
        const a = TAU * u,
          t = sin(a) * 0.024;
        return [(rx * radius + 0.003) * sin(a), y + t, (rz * radius + 0.003) * cos(a)];
      };
      s.patch(24, 5, strap, (_u, v) => tint(hide, 0.7 + 0.266 * sin(PI * v)), Mat.Leather, true);
      for (const v of [0.018, 0.981]) piping(s, 20, (t) => strap(t, v), 0.003, trim);
      for (const t of [0.125, 0.375, 0.625, 0.875]) bolt(s, strap(t, 0.471), 0.009, trim);
    }
    if (!mage) {
      for (const y of [0.58, 0.691]) {
        const r = radius * (0.094 - (y - 0.58) * 0.07);
        s.cylinder(
          [0, y, 0],
          r,
          0.079,
          y < 0.68 ? leather : trim,
          y < 0.68 ? Mat.Cloth : Mat.Brass,
          14,
          r * 0.977,
          true,
        );
      }
    } else {
      shape(
        s,
        [
          [-0.108, 0.054, 0.058],
          [0.061, 0.08, 0.079],
          [0.235, 0.083, 0.081],
          [0.44, 0.093, 0.092],
          [0.607, 0.078, 0.077],
          [0.707, 0.064, 0.064],
          [1.046, 0.051, 0.053],
        ],
        (u, v) => tint(main, 0.81 + 0.208 * cos(6 * u * TAU - v)),
        Mat.Cloth,
        20,
        ([x, y, z], a, v) => {
          const gather = p.cut.sleeve * (1 + 0.09 * sin(a * 7 - v) * sin(v * PI));
          return [x * gather, y, z * gather];
        },
      );
      s.cylinder([0, 0.681, 0], 0.079, 0.055, trim, Mat.Brass, 14, 0.071);
    }
  });
  s.bind(left ? J.foreL : J.foreR, () => s.group(taper(p.cut.cuff), () => bracer(s, p, side, left)));
}

function bracer(s: Sculpt, p: Palette, side: number, left: boolean) {
  const { mage, maker, skin, main, trim, shade, light, boot, dark } = p;
  const elbow = maker && !left ? skin : mage ? main : p.dwarf ? 0xeed3b2 : shade;
  s.oval(O, [0.077, 0.205, 0.079], elbow, maker && !left ? p.surface : Mat.Cloth, 14, 7);
  if (s.detail && !mage) {
    s.oval([0, 0.037, -0.051], [0.071, 0.178, 0.043], maker ? main : shade, Mat.Metal, 12, 7);
    s.oval([0, 0.029, -0.092], [0.035, 0.095, 0.011], trim, Mat.Brass, 9, 6);
  }
  shape(
    s,
    [
      [0.011, 0.064, 0.065],
      [0.081, 0.085, 0.087],
      [0.203, 0.082, 0.084],
      [0.462, 0.068, 0.076],
      [0.733, 0.054, 0.058],
      [0.976, 0.053, 0.054],
      [1.087, 0.044, 0.048],
    ],
    (u, _v) => tint(light ? boot : dark, 0.9 + 0.14 * abs(cos(u * TAU * 6))),
    Mat.Cloth,
    15,
  );
  const sections = [10, 12, 14][s.detail];
  for (let i = 0; i < 3; i++) {
    // Layer each cuff over the next. The outside edge reaches past
    // the seam on the forearm, leaving room inside for the wrist.
    const y = 0.082 + i * 0.201;
    const r = 0.095 - 0.011 * i;
    const band = (u: number, v: number): V => {
      const a = u * TAU;
      const radius = r + 0.006 * sin(PI * v) - 0.008 * v;
      const flange = 0.061 * (1 - v) * Math.max(0, side * sin(a)) ** 4;
      return [sin(a) * radius, y + v * 0.234 - flange, cos(a) * (radius + 0.003)];
    };
    const c = light && i % 2 ? hide : i ? shade : main;
    s.patch(
      sections,
      s.detail ? 4 : 2,
      band,
      (u, v) => tint(c, 0.73 + 0.28 * sin(PI * v) + 0.09 * cos(u * TAU * 4)),
      light && i % 2 ? Mat.Leather : Mat.Metal,
      true,
    );
    welt(
      s,
      (t) => band(t, 0),
      ([x, y, z]) => [x * 0.91, y - 0.01, z * 0.91],
      p.dark,
      Mat.Leather,
      sections,
    );
    piping(s, 14, (t) => band(t, 0.136), 0.005, i === 0 || !light ? trim : tan, Mat.Gilt);
  }
  const channel = (t: number): V => [side * (0.093 - 0.039 * t), 0.125 + 0.627 * t, 0];
  const a = maker && left;
  flute(
    s,
    [channel(0), channel(0.4), channel(1)],
    (v) => 0.025 - 0.013 * v,
    a ? trim : main,
    Mat.Metal,
    0.69,
    [side, 0, 0],
  );
  if (a) {
    s.group(T(-0.099, 0.382, 0, 0, 0, PI / 2, 2.5, 1, 1), () => cog(s, O, 0.066, trim, 7));
    s.oval([-0.121, 0.382, 0], [0.01, 0.108, 0.034], arc, Mat.Crystal, 10, 6);
  }
  s.cylinder([0, 0.767, 0], 0.062, 0.064, trim, Mat.Brass, 12, 0.061);
  s.cylinder([0, 0.862, 0], 0.063, 0.043, main, Mat.Metal, 12, 0.059);
  s.oval([0, 0.952, 0], [0.052, 0.176, 0.052], leather, Mat.Leather, 11, 6);
}

// Waist to hem in bind space. The animation uses the same lengths to
// bunch loose panels above the floor while the belt remains rigid.
export const hemLength = [0, 0.847, 0, 0.398, 0.652, 0.417];

function skirt(s: Sculpt, p: Palette, reach: number) {
  const { mage, shadow, dwarf, main, trim, shade, glow } = p;

  for (const side of sides) {
    // All the courses share the same tessellation. Model the woven border
    // as part of the hem so straight chords never sink into a pleat.
    const n = s.detail ? 40 : 20;
    const panel = side < 0 ? J.panelL : J.panelR;
    const point = (t: number, v: number): V => {
      const open = 0.41 + 0.301 * (1 - (1 - v) ** 8) + 0.541 * v;
      const a = side * (mix(open, PI, t) + 0.034 * sin(v * 4 + t * 19) * sin(PI * t));
      const pleat = sin(t * TAU * 4 + 0.4 * v) * v;
      const fold = 1 - (1 - v) ** 11;
      const wr = 0.167 + 0.069 * fold + 0.067 * v + 0.019 * pleat + 0.037 * sin(PI * v);
      const y = 0.005 - reach * v * (0.66 + 0.198 * t + 0.166 * cos(11 * t));
      const z = (0.12 + 0.055 * fold + 0.154 * v + 0.021 * pleat) * cos(a) - 0.109 * v;
      return [sin(a) * wr, y, z];
    };
    const bands = s.detail
      ? [0, 0.049, 0.098, 0.16, 0.248, 0.361, 0.478, 0.58, 0.7, 0.8, 0.856]
      : [0, 0.107, 0.239, 0.45, 0.66, 0.852];
    const surface = (u: number, v: number): V =>
      point(u, v + 0.017 * cos(u * TAU * 8) * v ** 5 * (1 - v) * 9);
    const from = bands.at(-1)!;
    const bone = (x: number) => (x === n ? J.skirt : panel);
    s.patch(
      n,
      bands.length - 1,
      (u, _v, _i, j) => surface(u, bands[j]),
      (u, v) => tint(dwarf ? hide : main, 0.82 + 0.155 * cos(u * TAU * 4) + 0.034 * sin(6 * v)),
      Mat.Cloth,
      false,
      (x, y) => (y === 0 ? J.belt : bone(x)),
    );
    s.patch(
      n,
      s.detail ? 4 : 1,
      (u, v) => surface(u, mix(from, 0.93, v)),
      (u, v) => blend(shade, trim, 0.27 + 0.62 * abs(cos(u * TAU * 8 + v * PI))),
      Mat.Cloth,
      false,
      bone,
    );
    s.patch(n, 2, (u, v) => surface(u, mix(0.93, 0.986, v)), shade, Mat.Cloth, false, bone);
    s.patch(n, 2, (u, v) => surface(u, mix(0.986, 1, v)), trim, Mat.Gilt, false, bone);
    s.patch(
      n,
      1,
      (u, v) => {
        const [x, y, z] = surface(u, 1);
        return [x * (1 - 0.037 * v), y + 0.011 * v, z * (1 - 0.037 * v)];
      },
      p.dark,
      Mat.Cloth,
      false,
      bone,
    );
    s.bind(panel, () =>
      s.hinge(
        J.belt,
        (_x, y) => y >= 0,
        () => piping(s, 16, (t) => surface(0, t), 0.005, trim),
      ),
    );
  }
  if (mage || shadow)
    s.bind(J.tabard, () => {
      const center = (u: number, v: number): V => [
        (u - 0.5) * (0.152 - 0.056 * v),
        -0.013 - 0.496 * v + 0.117 * abs(u - 0.5) * 2 * v,
        0.119 + 0.023 * clamp(v * 8) + 0.026 * sin(PI * v) + 0.061 * v + 0.006 * cos(u * TAU * 2) * v,
      ];
      s.patch(9, 8, center, (u, _v) => tint(shade, 0.82 + 0.174 * cos(TAU * 2 * u)), Mat.Cloth);
      for (const u of [0, 1]) piping(s, 9, (t) => center(u, t), 0.006, trim);
      piping(s, 10, (t) => center(t, 1), 0.008, trim);
      for (const d of sides) {
        const a = center(0.5, 0.717);
        const b = sum(center(0.5 + 0.27 * d, 0.48), [0, 0, 0.012]);
        const end = center(0.5 + d * 0.34, 0.181);
        plume(s, a, b, end, 0.012, [0, 0, 1], p.metal, trim, Mat.Gilt);
      }
      cabochon(s, center(0.5, 0.768), 0.048, trim, glow);
    });
}

function tassets(s: Sculpt, p: Palette) {
  const { strong, mage, maker, shadow, scout, dwarf, trim, dark, main, pants, glow, slim } = p;
  const w = slim ? 0.161 : 0.171;
  // Breeches, angled flaps and strapped waist plates.
  shape(
    s,
    [
      [-0.155, 0.109, 0.114],
      [-0.115, w, 0.127],
      [-0.037, w + 0.009, 0.13],
      [0.045, w - 0.021, 0.116],
      [0.124, w - 0.048, 0.092],
    ],
    pants,
    Mat.Cloth,
  );
  const reach = hemLength[p.id];
  if (reach) {
    s.bind(J.skirt, () => skirt(s, p, reach));
  } else if (strong) {
    for (const side of sides)
      s.bind(side < 0 ? J.panelL : J.panelR, () =>
        s.hinge(
          J.belt,
          (_x, y) => y >= -0.002,
          () => {
            const panel = (t: number, v: number): V => {
              const a = side * (0.494 + 2.15 * t);
              return [
                side * 0.091 + (0.097 + 0.049 * (1 - (1 - v) ** 3)) * sin(a),
                0.004 - v * (0.147 + 0.061 * sin(PI * t)),
                (0.114 + 0.039 * (1 - (1 - v) ** 3)) * cos(a),
              ];
            };
            s.patch(14, 8, panel, (_u, v) => tint(main, 0.81 + 0.106 * cos(v * PI * 6)), Mat.Metal);
            for (const q of [0.22, 0.59, 0.94])
              piping(s, 14, (t) => panel(t, q), 0.0055, q > 0.9 ? trim : dark);
            for (const edge of [0, 1]) piping(s, 8, (t) => panel(edge, t), 0.0042, trim);
            for (const x of [0.13, 0.87]) bolt(s, panel(x, 0.333), 0.008, trim);
          },
        ),
      );
  }
  const belt = (u: number, v: number): V => {
    const a = u * TAU,
      fall = maker ? 0.027 : scout ? 0.021 : 0.012;
    return [
      (w + 0.029 - 0.021 * v) * sin(a),
      -0.008 + 0.086 * v + fall * sin(a),
      (0.161 - 0.009 * v) * cos(a),
    ];
  };
  s.patch(28, 6, belt, (_u, v) => tint(leather, 0.8 + 0.41 * sin(PI * v)), Mat.Leather, true);
  for (const v of [0.036, 0.91]) piping(s, 30, (t) => belt(t, v), 0.0043, trim);
  if (scout || maker || dwarf) {
    pouch(s, belt(0.164, 0.46), trim, 0.677, 1.043);
    if (!scout) pouch(s, belt(0.286, 0.53), trim, 0.597, 1.736);
    pouch(s, belt(0.738, 0.61), trim, 0.591, -1.45);
  }
  if (dwarf || maker || scout) {
    for (let i = 0; i < (dwarf ? 3 : 2); i++) {
      const k = 0.807 + 0.045 * i;
      const a = belt(k, 0.457);
      s.group(T(...a, k * TAU, 0, -0.076 + i * 0.18), () =>
        flask(s, [0, -0.033, 0.031], 0.054, [0x39cfff, 0xf85b34, 0x93f567][i]),
      );
    }
  }
  for (const v of [0, 1])
    welt(
      s,
      (t) => belt(t, v),
      ([x, y, z]) => [x * 0.744, y + (v ? -0.009 : 0.011), z * 0.73],
      leather,
      Mat.Leather,
      28,
    );
  for (const d of sides) {
    const band = (u: number, v: number) => {
      const a = d * (0.107 + 0.027 * u);
      const [x, y, z] = belt(a, v);
      return [x * 1.038, y, z * 1.041] as V;
    };
    s.patch(4, 4, band, hide, Mat.Leather);
    bolt(s, band(0.5, 0.72), 0.008, trim);
  }
  if (mage || strong || shadow) cabochon(s, [0, 0.035, 0.159], 0.067, trim, glow);
  else buckle(s, [0, 0.035, 0.159], 0.091, 0.06, trim);
}
/** Crown the existing shoulder plates. The same arm guard pivot follows
 * every class, including the Engineer's single plated shoulder. */
function thornCrown(s: Sculpt, p: Palette, side: number) {
  const branch = (points: V[], w: number) =>
    flute(
      s,
      points,
      (t) => 0.001 + w * (1 - 0.9 * t),
      (u, t) => tint(blend(0x65302a, 0xffc665, t * t), 0.79 + 0.24 * sin(u * TAU * 3)),
      Mat.Wood,
      0.858,
      [0, 0, 1],
      6,
      2,
      0.11,
    );
  const fork: V = [side * 0.141, 0.181, -0.075];
  branch(
    [[side * 0.059, 0.058, -0.034], fork, [side * 0.209, 0.216, -0.091], [side * 0.248, 0.315, -0.105]],
    0.056,
  );
  branch([fork, [side * 0.124, 0.234, -0.094], [side * 0.133, 0.297, -0.11]], 0.025);
  branch(
    [
      [side * 0.094, 0.096, 0.044],
      [side * 0.193, 0.12, 0.058],
      [side * 0.249, 0.18, 0.031],
    ],
    0.035,
  );
  for (const d of sides) {
    for (let j = 0; j < (s.detail ? 3 : 2); j++) {
      const z = d * (0.117 - 0.007 * j);
      strand(
        s,
        [
          [side * 0.022, 0.027 + j * 0.024, z * 0.51],
          [side * 0.112, 0.048 + j * 0.032, z],
          [side * (0.196 + j * 0.008), 0.007 + j * 0.043, z * 1.072],
        ],
        0.048,
        [0x155244, 0x458245, 0x9dc73c][j],
        [0, 0, 1],
        0.48,
        Mat.Leaf,
      );
    }
    const x = side * 0.068;
    s.crystal([x, 0.073, d * 0.149], 0.049, 0.163, p.trim, Mat.Brass, 4);
    s.crystal([x, 0.076, d * 0.168], 0.032, 0.127, 0xa2f76c, Mat.Crystal, 4);
  }
  s.crystal([side * 0.184, 0.174, -0.055], 0.023, 0.103, 0xa2f76c, Mat.Light, 5);
}

function millGear(s: Sculpt, p: Palette, side: number) {
  const bronze = 0xd8873c;
  // Face the wheel diagonally. Its teeth should break the roof line of the
  // shoulder from the over-the-shoulder camera as well as in the Codex.
  s.group(T(side * 0.106, 0.079, 0, side * 0.628, PI / 2), () => {
    cog(s, O, 0.16, bronze, 10, 0.092);
    for (const d of sides) {
      s.cylinder([0, d * 0.058, 0], 0.052, 0.038, steel, Mat.Metal, 8);
      s.cylinder([0, d * 0.079, 0], 0.035, 0.016, 0x85ecff, Mat.Light, 6);
      if (s.detail) {
        s.hoop([0, d * 0.047, 0], 0.114, 0.006, p.rim, Mat.Brass, 16, 3);
        for (let j = 0; j < 5; j++) {
          const a = (TAU * j) / 5;
          s.cylinder([sin(a) * 0.081, d * 0.053, cos(a) * 0.081], 0.009, 0.012, p.trim, Mat.Brass, 5);
        }
      }
    }
  });
  for (const d of sides)
    s.group(T(side * 0.167, -0.017, d * 0.059, 0, 0, side * 0.264), () => {
      s.box(O, [0.092, 0.097, 0.107], iron, Mat.Metal, 0.014);
      s.box([side * 0.046, -0.006, 0], [0.014, 0.031, 0.079], p.trim, Mat.Brass);
    });
}

function shoulderCrest(s: Sculpt, p: Palette, d: number, at: (u: number, v: number) => V) {
  const axis: V = [d * 0.65, 0.76, 0];
  const base = at(0.5, 0.347);
  if (p.strong || p.scout || p.shadow) {
    // Vanguard flutes fan upwards, the ranger's vanes trail behind
    // the bow arm and the Reaper's black barbs turn down the back.
    const count = p.strong ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const bend = sum(base, [d * 0.012, 0.084 - 0.021 * u, -0.06 - 0.087 * u]);
      const tip: V = p.strong
        ? [d * (0.092 + u * 0.054), 0.229 - 0.11 * u, -0.171 - 0.048 * u]
        : [d * (0.055 + u * 0.076), (p.scout ? 0.135 : 0.086) - 0.123 * u, -0.253 + 0.068 * u];
      const color = p.strong ? p.trim : p.scout ? (i % 2 ? p.rim : p.main) : p.metal;
      plume(
        s,
        at(0.49 - u * 0.056, 0.48),
        bend,
        tip,
        0.033,
        axis,
        p.shade,
        color,
        p.strong ? Mat.Gilt : Mat.Feather,
      );
    }
  } else if (p.mage) {
    for (const sign of sides) {
      const start = at(0.5 + 0.151 * sign, 0.243);
      const bend: V = [d * 0.141, 0.182, sign * 0.113];
      plume(s, start, bend, [d * 0.022, 0.186, -0.051 + sign * 0.038], 0.023, axis, p.metal, p.rim, Mat.Gilt);
    }
  } else if (p.maker) {
    for (let j = 0; j < 4; j++) {
      const depth = -0.096 + j * 0.046;
      const a: V = [-0.034, 0.105, depth];
      const b: V = [-0.118, 0.101, depth];
      const c: V = [-0.136, 0.039, depth];
      flute(s, [a, b, c], 0.013, j % 2 ? p.trim : p.metal, Mat.Metal, 0.51, [0, 1, 0], 6, 2);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const y = i * 0.04;
      plume(
        s,
        base,
        [d * 0.136, 0.085 + y, -0.073],
        [d * (0.142 - i * 0.042), 0.075 + y, -0.179],
        0.034,
        axis,
        p.dark,
        i === 1 ? p.glow : p.trim,
        Mat.Feather,
      );
    }
  }
}

function pauldron(s: Sculpt, p: Palette, side: number, a: Appearance) {
  const { strong, mage, maker, scout, shadow, dwarf, trim, rim, main, shade, metal, glow } = p;
  if (maker && side === 1) return;
  const gilded = strong || mage;
  const weight = strong ? 1.12 : mage ? 1.018 : dwarf ? 0.956 : scout ? 0.911 : 1;
  const size = weight * (side === 1 ? 0.919 : 1.034);
  const plate = (u: number, v: number, layer: number): V => {
    const a = (u - 0.5) * PI * 1.812;
    const front = cos(a);
    const lip = strong ? 0.073 : 0.042;
    const q = (1 - v) * 1.59;
    const r = size * (0.142 + layer * 0.009);
    const x = r * sin(q) * front,
      z = r * sin(q) * sin(a);
    const y =
      0.11 * size * cos(q) - 0.014 + layer * 0.038 + front * lip * (v - 0.5) + 0.028 * cos(a * 3) * (1 - v);
    return [side * (x - 0.033 * v + 0.016), y, z];
  };
  const plates = strong || shadow ? 2 : 1;
  for (let layer = 0; layer < plates; layer++) {
    const base = layer === plates - 1 ? main : layer ? metal : shade;
    welt(
      s,
      (t) => plate(t, 0, layer),
      ([x, y, z]) => [x * 0.89, y + 0.008, z * 0.89],
      p.dark,
      Mat.Leather,
      24,
    );
    const c = scout ? main : dwarf ? hide : base;
    s.patch(
      24,
      8,
      (u, v) => plate(u, v, layer),
      (_u, v) => tint(c, 0.73 + 0.27 * sin(PI * v) + 0.16 * v),
      scout || dwarf ? Mat.Leather : Mat.Metal,
    );
    piping(
      s,
      24,
      (t) => plate(t, 0.015, layer),
      layer === plates - 1 ? 0.007 : 0.005,
      layer === plates - 1 ? trim : gilded ? rim : tan,
    );
    if (s.detail && layer === plates - 1) {
      piping(s, 24, (t) => plate(t, 0.102, layer), 0.0025, trim);
      for (const j of [0.22, 0.367, 0.49, 0.632, 0.778]) bolt(s, plate(j, 0.128, layer), 0.008, trim);
    }
  }
  if (a.armor === ArmorSkinId.ThornRegent || a.armor === ArmorSkinId.Millbreaker) {
    s.group(T(0, 0, 0, 0, 0, 0, size, size * (dwarf ? 1.28 : 1), size), () => {
      if (a.armor === ArmorSkinId.ThornRegent) thornCrown(s, p, side);
      else millGear(s, p, side);
    });
    return;
  }
  shoulderCrest(s, p, side, (u, v) => plate(u, v, plates - 1));
  if (strong || shadow || mage) {
    const color = shadow ? metal : trim;
    const center = plate(0.5, 0.488, plates - 1);
    for (const q of sides) {
      const tip = plate(0.5 + q * 0.196, 0.394, plates - 1);
      const p2 = sum(lerp(center, tip, 0.45), [side * 0.025, 0.032, 0]);
      flute(s, [tip, p2, center], (t) => 0.003 + 0.009 * sin(PI * t), color, Mat.Brass, 0.61, [side, 0, 0]);
    }
    const pos = plate(0.5, 0.192, plates - 1);
    s.group(T(...pos, side * 1.5, 0.02), () => cabochon(s, O, 0.061, trim, glow));
    if (shadow || mage || a.armor) {
      const crown = a.armor ? 1 + (a.armor % 3) : 3;
      for (let j = 0; j < crown; j++) {
        const z = (j - 1) * 0.056;
        const ring: V[] = [
          [side * 0.038, 0.061, z],
          [side * 0.113, 0.129, z - 0.034],
          [side * (0.145 + 0.028 * j), 0.173 + 0.038 * j, z - 0.099],
        ];
        flute(
          s,
          ring,
          (t) => 0.032 * (1 - t) + 0.001,
          j === 1 ? glow : color,
          j === 1 ? Mat.Crystal : Mat.Metal,
          0.56,
        );
      }
    }
  } else if (scout) {
    for (let j = 0; j < 4; j++)
      strand(
        s,
        [
          [0.036 * side, 0.088, 0.038],
          [0.084 * side, 0.064, 0.03 - 0.023 * j],
          [0.17 * side, 0.096 - 0.026 * j, -0.124],
        ],
        0.027,
        j === 0 ? rim : main,
        [0, 1, 0],
        0.26,
        Mat.Cloth,
      );
  } else if (dwarf) {
    s.group(T(0.014, 0.089, -0.011, 0, 0, -side * 0.191), () => flask(s, O, 0.081, glow));
  } else if (maker) {
    s.group(T(-0.155, 0.054, 0.005, 0, 0, 1.174), () => {
      s.cylinder([0, -0.013, 0], 0.066, 0.051, leather, Mat.Metal, 14);
      cog(s, [0, 0.019, 0], 0.061, trim, 11);
      s.cylinder([0, 0.034, 0], 0.019, 0.015, glow, Mat.Crystal, 8);
    });
  }
}
function coat(s: Sculpt, p: Palette) {
  const { strong, mage, slim, light, shadow, dwarf, maker, scout, dark, main, trim, rim, metal, skin } = p;
  const w = strong ? 0.219 : mage ? 0.166 : slim ? 0.172 : dwarf ? 0.202 : 0.191;
  const waist = p.cut.waist;
  const chest = strong ? 0.144 : slim ? 0.133 : 0.134;
  const torso: Cut[] = [
    [-0.092, 0.139, 0.101],
    [-0.028, 0.154, 0.111],
    [0.029, waist + 0.009, 0.106],
    [0.114, waist, 0.099],
    [0.193, waist + 0.021, 0.115],
    [0.241, w * 0.9, chest * 0.953, 0.012],
    [0.306, w, chest, 0.011],
    [0.365, w * 0.978, chest * 0.886, 0.002],
    [0.408, w * 0.934, 0.115, -0.006],
    [0.461, 0.079, 0.086],
  ];
  // Cut away the hidden shirt at the chest. The shoulder, bib and
  // neckline share a perimeter so the lining cannot poke through leather.
  shape(
    s,
    torso.slice(0, 5),
    (u, v) => tint(light ? leather : dark, 0.77 + 0.138 * abs(cos(u * TAU * 9)) - 0.09 * cos(v * 22 + u * 5)),
    Mat.Cloth,
    24,
    ([x, y, z], _a, v) => {
      const r = 0.93 - 0.18 * max(0, (v - 0.71) * 3.3);
      return [x * r, y, z * r];
    },
  );
  const n = slim ? 0.832 : 0.924;
  shape(
    s,
    [
      [0.383, 0.091, 0.083],
      [0.462, 0.072 * n, 0.06, 0.007],
      [0.496, 0.063 * n, 0.054, 0.008],
      [0.521, 0.059 * n, 0.051, 0.01],
      [0.558, 0.06 * n, 0.051, 0.012],
      [0.59, 0.066 * n, 0.052, 0.017],
      [0.625, 0.06 * n, 0.051, 0.023],
    ],
    (u, v) => tint(skin, 0.684 + 0.22 * sin(PI * v) + 0.021 * sin(TAU * 5 * u)),
    p.surface,
    24,
  );
  // Layered breastplate or a fitted sleeveless doublet.
  const cuirass = (u: number, v: number): V => {
    const a = u * TAU;
    const center = max(0, cos(a));
    const [y, rx, rz, z] = seam(torso, mix(0.35, 0.924, v));
    const seamLine = sin(v * PI) ** 1.39;
    const centerDip = (strong ? 0.072 : mage ? 0.087 : 0.043) * center ** 3;
    const chestSeam = slim ? 0.021 * seamLine * center * 0.5 * (1 - cos(a * 7)) : 0;
    const detail = light ? 0.0038 * sin(a * 10 - 1.26 * v) : 0.004 * cos(a * 6);
    return [
      (rx + 0.012 + detail) * sin(a),
      y - centerDip * (1 - v) ** 2 - 0.032 * center ** 9 * v,
      z + cos(a) * (rz + 0.009 + detail) + chestSeam + 0.018 * center ** 7,
    ];
  };
  const polished = strong || mage || shadow;
  const cloth = maker ? hide : scout ? blend(dark, hide, 0.58) : dwarf ? blend(main, leather, 0.4) : main;
  // The chest, waist and turned collar meet ring for ring at each LOD.
  const sections = [24, 32, 40][s.detail];
  s.patch(
    sections,
    s.detail ? 14 : 9,
    cuirass,
    (u, v) => tint(cloth, 0.823 + 0.157 * sin(v * PI) + 0.061 * cos(TAU * u * 8)),
    polished ? Mat.Metal : Mat.Leather,
    true,
  );
  waistcoat(s, p, cuirass, polished, sections);
  for (const v of [0.02, 0.922]) piping(s, 40, (t) => cuirass(t, v), 0.0053, polished ? trim : tan);
  for (const side of sides) {
    const line = (u: number, t: number): V => {
      const v = 0.097 + 0.76 * t;
      const k = 0.011 + 0.144 * t + 0.031 * (u - 0.5);
      const pos = cuirass(side * k, v);
      return sum(pos, [side * 0.008, 0.009, 0.009]);
    };
    if (polished) {
      const meander: V[] = [];
      for (let i = 0; i < 7; i++) meander.push(line(0.5, i / 6));
      flute(s, meander, (t) => 0.009 + 0.009 * sin(PI * t), trim, Mat.Brass, 0.62);
      const knot: V[] = [
        line(0.5, 0.241),
        sum(line(0.5, 0.517), [-side * 0.044, 0.006, 0.031]),
        line(0.5, 0.657),
      ];
      flute(s, knot, (t) => 0.004 + 0.008 * sin(PI * t), rim, Mat.Brass, 0.62);
      const featherCount = strong ? 3 : mage ? 5 : 2;
      for (let i = 0; i < featherCount; i++) {
        const t = 0.468 + i * 0.103;
        const v = line(0.5, t);
        strand(
          s,
          [v, sum(v, [side * 0.03, 0.047, -0.006]), sum(v, [side * 0.043, 0.084, -0.01])],
          0.011,
          i === 1 ? trim : metal,
          [0, 0, 1],
          0.43,
          Mat.Brass,
        );
      }
    } else if (!scout || side === 1) {
      const line: V[] = [
        [side * 0.088, -0.019, 0.106],
        [side * (waist - 0.018), 0.115, 0.077],
        cuirass(side * 0.123, 0.344),
        cuirass(side * 0.123, 0.763),
        [side * 0.119, 0.436, 0.036],
      ];
      tab(s, line, dwarf ? 0.063 : 0.049, hide, tan, true);
      s.group(T(...line[2], side * 0.617), () => buckle(s, [0, 0.034, 0.014], 0.064, 0.041, trim));
      if (s.detail) for (let j = 0; j < 4; j++) bolt(s, curve(line, 0.185 + 0.143 * j), 0.0047, trim);
    }
  }
  breastplate(s, p, cuirass);
  collar(s, p, cuirass, sections);
}
// The top row is the actual bottom of the chest piece. Keep the middle
// leather courses on that same surface as the waist twists over the belt.
function waistcoat(s: Sculpt, p: Palette, at: (u: number, v: number) => V, plate: boolean, sections: number) {
  const waist = p.cut.waist;
  const panel = (u: number, v: number): V => {
    const a = TAU * u;
    const top = at(u, 0);
    const tuck = 0.008 * sin(v * PI);
    return [
      sin(a) * (mix(0.142, waist + 0.013, v) - tuck) + v * v * v * (top[0] - sin(a) * (waist + 0.013)),
      mix(-0.057, top[1], v),
      cos(a) * (mix(0.106, 0.117, v) - tuck) + v * v * v * (top[2] - cos(a) * 0.117),
    ];
  };
  const base = plate ? p.shade : leather;
  s.patch(
    sections,
    s.detail ? 8 : 5,
    panel,
    (u, v) => tint(base, 0.57 + 0.2 * sin(PI * v) + 0.089 * cos(u * TAU * 10)),
    plate ? Mat.Metal : Mat.Leather,
    true,
  );
  for (let i = 0; i < 3; i++) {
    const band = (u: number, v: number): V => {
      const a = TAU * u;
      const h = 0.22 + i * 0.252 + 0.242 * v;
      const [x, y, z] = panel(u, h);
      const r = 0.006 + 0.0036 * sin(v * PI);
      return [x + r * sin(a), y, z + r * cos(a)];
    };
    s.patch(
      sections,
      s.detail === 2 ? 4 : 2,
      band,
      (u, v) => tint(plate ? base : hide, 0.622 + 0.273 * sin(PI * v) + 0.082 * cos(u * TAU * 8)),
      plate ? Mat.Metal : Mat.Leather,
      true,
    );
    if (plate && s.detail) piping(s, 32, (t) => band(t, 0.164), 0.0025, i ? p.metal : p.trim);
  }
  if (plate) return;
  for (const d of sides) {
    const seam = (v: number) => sum(panel(d * 0.056, v), [0, 0, 0.012]);
    flute(s, [seam(0.19), seam(0.576), seam(0.973)], 0.009, leather, Mat.Leather);
    for (let i = 0; i < 3; i++) {
      const v = 0.28 + 0.176 * i;
      const start = seam(v),
        end = seam(v + 0.186);
      end[0] *= -1;
      const mid = sum(lerp(start, end, 0.5), [0, 0, 0.011]);
      flute(s, [start, mid, end], 0.0036, tan, Mat.Leather, 0.62);
      if (s.detail) bolt(s, start, 0.006, p.trim);
    }
  }
}

function breastplate(s: Sculpt, p: Palette, at: (u: number, v: number) => V) {
  const center = sum(at(0, 0.396), [0, 0, 0.012]);
  if (p.strong || p.mage || p.shadow) {
    const count = p.strong ? 3 : p.shadow ? 2 : 4;
    for (const d of sides) {
      for (let j = 0; j < count; j++) {
        const tip = sum(at(d * (0.052 + 0.014 * j), 0.447 + j * 0.095), [0, 0, 0.009]);
        const b = sum(lerp(center, tip, 0.54), [d * 0.016, -0.006 + j * 0.009, 0.03]);
        plume(s, center, b, tip, 0.014, [0, 0, 1], p.shade, j % 2 ? p.trim : p.metal, Mat.Gilt);
      }
    }
    const drop = sum(at(0, 0.092), [0, 0, 0.011]);
    plume(
      s,
      center,
      sum(lerp(center, drop, 0.5), [0, 0, 0.035]),
      drop,
      0.025,
      [0, 0, 1],
      p.trim,
      p.rim,
      Mat.Gilt,
    );
    setting(s, center, 0.034, p.trim, p.glow, p.shadow ? 4 : 6);
  } else {
    // Bias-cut doublet panels close beside the bandolier.
    for (const d of sides) {
      const fold = (u: number, v: number): V => {
        const pt = at(d * (0.068 + 0.062 * u + 0.016 * v), 0.039 + 0.548 * v);
        return sum(pt, [0.006 * d, 0, 0.004 + 0.006 * sin(PI * u)]);
      };
      s.patch(6, 7, fold, (u, v) => tint(p.main, 0.54 + 0.38 * sin(PI * u) + 0.18 * v), Mat.Leather);
      if (s.detail)
        for (let i = 0; i < 5; i++) {
          const part = i * 0.17;
          s.rod(fold(0.16, part), fold(0.16, part + 0.076), 0.0016, tan, Mat.Cloth, 0.0016, 4);
        }
    }
    if (p.dwarf) setting(s, center, 0.042, p.trim, p.glow, 8);
  }
}

function collar(s: Sculpt, p: Palette, cuirass: (u: number, v: number) => V, sections: number) {
  const { strong, mage, shadow, main, dark, maker, scout, trim, glow, rim } = p;
  if (strong || mage || shadow) {
    cabochon(s, cuirass(0, 0.697), 0.071, trim, glow);
    const sash = shadow ? dark : strong ? 0xb62b32 : main;
    const collar = (u: number, v: number): V => {
      const a = u * TAU,
        t = sin(a);
      const r = 0.103 + 0.044 * (1 - v) + 0.011 * cos(a * 3 + v * 1.24);
      const pleat = 0.009 * sin(PI * 3 * v + cos(a) * 2);
      return [
        (r + pleat) * t,
        0.398 + 0.116 * v - 0.064 * max(0, cos(a)) ** 2.5 + 0.017 * sin(a * 4 + v),
        (r + 0.037 + pleat) * cos(a) + 0.022,
      ];
    };
    s.patch(
      sections,
      s.detail ? 12 : 8,
      collar,
      (u, v) => tint(sash, 0.902 + 0.167 * sin(PI * 3 * v + cos(u * TAU) * 2)),
      Mat.Cloth,
      true,
    );
    s.patch(
      sections,
      s.detail ? 4 : 2,
      (u, v) => lerp(collar(u, 1), [0.055 * sin(u * TAU), 0.473, 0.049 * cos(u * TAU) + 0.014], v),
      (u, v) => tint(sash, 0.795 - 0.388 * v + 0.06 * cos(3 * u * TAU)),
      Mat.Cloth,
      true,
    );
    piping(s, 32, (t) => collar(t, 0.965), 0.0047, trim);
    if (strong) {
      for (let i = 0; i < 2; i++) {
        const path: V[] = [
          [-0.091, 0.405, -0.11],
          [-0.196, 0.361, -0.177],
          [-0.273 - i * 0.073, 0.31, -0.282],
          [-0.34 - i * 0.07, 0.106, -0.26],
          [-0.461, -0.035, -0.299 - i * 0.09],
        ];
        strand(s, path, 0.061, sash, [0, 0, -1], 0.21, Mat.Drape);
      }
    }
  } else {
    const c = maker ? 0x88442b : scout ? main : hide;
    const roll = (u: number, v: number): V => {
      const a = u * TAU,
        x = sin(a),
        z = cos(a);
      const base = cuirass(u, 1);
      const rim: V = [x * 0.141, 0.506 - 0.023 * max(0, z) ** 2 + sin(a * 3 + 1) * 0.009, z * 0.129 + 0.009];
      const p = lerp(base, rim, v);
      const r = -0.018 * sin(v * PI) + 0.005 * sin(v * TAU);
      return [p[0] + x * r, p[1], p[2] + z * r];
    };
    s.patch(
      sections,
      s.detail ? 9 : 5,
      roll,
      (u, v) => tint(c, 0.88 + 0.147 * cos(v * PI * 2) + 0.066 * sin(5 * u * TAU)),
      Mat.Leather,
      true,
    );
    s.patch(
      sections,
      s.detail ? 4 : 2,
      (u, v) => lerp(roll(u, 1), [0.047 * sin(u * TAU), 0.474, 0.044 * cos(u * TAU) + 0.009], v),
      (u, v) => tint(c, 0.666 - 0.322 * v + 0.051 * sin(u * TAU * 4)),
      Mat.Cloth,
      true,
    );
    piping(s, 40, (t) => roll(t, 0.98), 0.0046, tan, Mat.Leather);
    if (s.detail) piping(s, 40, (t) => roll(t, 0.149), 0.0026, tint(tan, 0.77), Mat.Leather);
    if (maker) {
      const clasp = (t: number): V => sum(roll(0.011 + 0.168 * t, 0.719), [0.007, 0, 0.009]);
      flute(s, [clasp(0), clasp(0.32), clasp(0.751), clasp(1)], 0.014, leather, Mat.Leather, 0.661);
      s.group(T(...clasp(0.517), 0.661, 0.021, 0.141), () => buckle(s, [0, 0, 0.006], 0.059, 0.046, trim));
    }
    if (maker || scout) {
      const path: V[] = [
        [0.108, 0.027, 0.089],
        [0.078, 0.123, 0.14],
        [0.052, 0.191, 0.174],
        [-0.034, 0.282, 0.211],
        [-0.099, 0.362, 0.161],
        [-0.141, 0.398, 0.092],
        [-0.154, 0.423, 0.013],
      ];
      tab(s, path, 0.052, scout ? hide : leather, tan, true);
      s.group(T(...path[3], 0, 0, 0.75), () => buckle(s, [0, 0, 0.011], 0.056, 0.043, trim));
      for (let i = 0; i < 4; i++) {
        const w = curve(path, 0.271 + 0.049 * i);
        s.group(T(...w, 0.26, 0.23, 0.811), () => {
          s.cylinder([0, 0, 0.022], 0.012, 0.068, trim, Mat.Brass, 7);
          s.cylinder([0, 0.041, 0.022], 0.012, 0.018, maker ? 0x6ad2dc : rim, Mat.Crystal, 7, 0.003);
        });
      }
    }
  }
}

function powerPack(s: Sculpt, p: Palette) {
  const { main, trim, glow, rim } = p;
  s.box([0, 0.222, -0.163], [0.331, 0.342, 0.17], leather, Mat.Leather, 0.047);
  s.box([0, 0.214, -0.228], [0.273, 0.302, 0.113], main, Mat.Metal, 0.036);
  s.box([0, 0.358, -0.19], [0.371, 0.077, 0.19], hide, Mat.Leather, 0.032);
  s.box([0, 0.071, -0.208], [0.34, 0.039, 0.175], trim, Mat.Brass, 0.013);
  for (const side of sides) {
    const x = 0.169 * side;
    s.lathe(
      [x, 0.253, -0.219],
      [
        [-0.214, 0.032],
        [-0.184, 0.054],
        [0.121, 0.054],
        [0.16, 0.038],
        [0.19, 0.032],
      ],
      iron,
      Mat.Metal,
      9,
    );
    for (const y of [0.123, 0.324, 0.406]) s.cylinder([x, y, -0.219], 0.06, 0.018, trim, Mat.Brass, 10);
    s.cylinder([x, 0.246, -0.219], 0.055, 0.084, glow, Mat.Light, 9);
    for (let j = 0; j < 4; j++)
      s.rod(
        [x - 0.042 + j * 0.029, 0.204, -0.272],
        [x - 0.042 + j * 0.029, 0.292, -0.272],
        0.004,
        trim,
        Mat.Brass,
      );
    const tube: V[] = [
      [x, 0.421, -0.192],
      [side * 0.124, 0.448, -0.084],
      [side * 0.136, 0.439, 0.031],
      [side * 0.14, 0.38, 0.081],
    ];
    flute(s, tube, 0.011, trim, Mat.Brass, 0.94);
    if (s.detail)
      for (let k = 0; k < 4; k++)
        s.box([side * 0.122, 0.148 + 0.034 * k, -0.284], [0.032, 0.013, 0.008], ink, Mat.Metal);
  }
  s.rod([-0.162, 0.441, -0.201], [-0.159, 0.641, -0.301], 0.009, trim, Mat.Brass, 0.006);
  bolt(s, [-0.159, 0.643, -0.301], 0.017, glow);
  s.group(T(0.127, 0.151, -0.272, 0, PI * 0.5), () => cog(s, O, 0.069, rim, 9));
  s.group(T(-0.11, 0.316, -0.26, 0, 0, -0.47), () => pouch(s, O, trim, 0.696, PI));
}
function kit(s: Sculpt, p: Palette, a: Appearance) {
  const { strong, mage, scout, dwarf, shadow, maker, main, trim, rim, glow, metal, shade } = p;
  if (strong) {
    // Leave room under the shield for the tail when the wearer leans back.
    const beastfolk = a.species === SpeciesId.Beastfolk;
    s.group(T(0, beastfolk ? 0.216 : 0.141, -0.239, PI, 0, -0.165, beastfolk ? 0.76 : 0.86), () => {
      shield(s, blend(main, iron, 0.42), trim, glow);
      for (const side of sides) {
        const path: V[] = [
          [side * 0.123, -0.27, 0.14],
          [side * 0.213, -0.181, 0.097],
          [side * 0.246, 0.089, 0.118],
          [side * 0.173, 0.253, 0.131],
          [0, 0.331, 0.156],
        ];
        flute(s, path, 0.008, trim);
        for (let i = 0; i < 4; i++) {
          const v = curve(path, 0.19 + 0.134 * i);
          strand(
            s,
            [v, sum(v, [-side * 0.011, 0.024, 0.016]), sum(v, [-side * 0.026, 0.057, 0.032])],
            0.011,
            rim,
            [0, 0, 1],
            0.41,
            Mat.Brass,
          );
        }
      }
    });
  }
  if (mage) {
    s.group(T(0, 0.244, -0.208, 0, PI / 2), () => {
      s.hoop(O, 0.122, 0.009, trim);
      s.hoop(O, 0.09, 0.005, glow, Mat.Light);
      s.cylinder(O, 0.06, 0.02, shade, Mat.Metal, 6);
    });
  }
  if (maker) powerPack(s, p);
  if (scout) {
    s.group(T(0.034, 0.183, -0.192, 0, 0.026, -0.588), () => {
      s.cylinder(O, 0.078, 0.515, leather, Mat.Wood, 12, 0.101, true);
      for (const y of [-0.241, 0.062, 0.201, 0.253]) s.cylinder([0, y, 0], 0.106, 0.02, trim, Mat.Brass, 14);
      for (let i = 0; i < 9; i++) {
        const x = 0.058 * cos((i * TAU) / 9),
          z = 0.058 * sin((i * TAU) / 9);
        const top = 0.598 + 0.074 * sin(i * 2.7);
        s.rod([x, 0.231, z], [x, top, z], 0.005, cream, Mat.Wood);
        for (const side of sides)
          strand(
            s,
            [
              [x, top - 0.134, z],
              [x + side * 0.014, top - 0.073, z],
              [x + side * 0.022, top - 0.019, z],
            ],
            0.012,
            i % 2 ? cream : 0xb54b38,
            [0, 0, 1],
            0.171,
            Mat.Cloth,
          );
        s.cylinder([x, top - 0.002, z], 0.006, 0.032, trim, Mat.Brass, 6);
      }
    });
  }
  if (shadow) {
    for (const side of sides) {
      const curve: V[] = [
        [side * 0.125, 0.089, -0.178],
        [side * 0.197, 0.201, -0.232],
        [side * 0.218, 0.363, -0.182],
        [side * 0.158, 0.526, -0.144],
      ];
      flute(s, curve, (t) => 0.047 * max(0.025, 1 - t * t), metal, Mat.Metal, 0.669);
      flute(
        s,
        curve.map((q) => sum(q, [0, 0, -0.018])),
        (t) => 0.006 * max(0.05, 1 - t * t),
        glow,
        Mat.Light,
      );
    }
  }
  if (dwarf) {
    s.oval([0, 0.212, -0.232], [0.182, 0.209, 0.137], 0x367967, Mat.Metal, 18, 12);
    s.oval([0, 0.213, -0.317], [0.164, 0.207, 0.139], glow, Mat.Crystal, 18, 12);
    s.cylinder([0, 0.43, -0.271], 0.091, 0.066, trim, Mat.Brass, 10);
    s.cylinder([0, 0.481, -0.271], 0.069, 0.046, wood, Mat.Wood, 8);
    for (const y of [0.068, 0.218, 0.348]) {
      const r = 0.177 * Math.sqrt(1 - ((y - 0.213) / 0.222) ** 2);
      s.group(T(0, y, -0.305, 0, 0, 0, 1.017, 1, 0.941), () => s.hoop(O, r, 0.012, trim, Mat.Brass, 22, 6));
    }
    for (const side of sides) {
      const x = side * 0.205;
      flask(s, [x, 0.157, -0.232], 0.137, side === 1 ? 0xf66b45 : 0x63e9fb);
      flute(
        s,
        [
          [x, 0.229, -0.262],
          [x, 0.367, -0.211],
          [x * 0.683, 0.422, -0.192],
        ],
        0.014,
        trim,
        Mat.Brass,
      );
    }
  }
}
/** The complete figure in one mesh, for inspection and fit checks. */
export function heroModel(
  s: Sculpt,
  a: Appearance,
  id: number,
  pose: HandPose = id === 1 ? 'spell' : 'grip',
) {
  heroBody(s, a, id);
  heroHands(s, a, id, pose, J.handL, J.handR);
}
/** Only the hands change shape with a weapon. Drawing them apart keeps a swap
 * from tessellating the whole costume again in the middle of a fight. */
export function heroHands(s: Sculpt, a: Appearance, id: number, pose: HandPose, left = 0, right = 1) {
  const p = palette(a, id);
  for (const side of sides) s.bind(side < 0 ? left : right, () => fingers(s, p, side, pose));
}
export function heroBody(s: Sculpt, a: Appearance, id: number) {
  const p = palette(a, id);
  s.bind(J.head, () => head(s, a, id));
  s.bind(J.torso, () => {
    coat(s, p);
    const packWidth = p.maker ? 0.88 : p.dwarf ? 0.84 : 1;
    const packDepth = p.dwarf ? 0.77 : p.maker ? 0.89 : p.strong ? 0.87 : 0.933;
    s.group(taper(packWidth, packDepth), () => kit(s, p, a));
  });
  s.bind(J.belt, () => tassets(s, p));
  s.bind(J.device, () => {
    if (p.maker) {
      s.group(T(0, 0, 0, 0, PI * 0.5), () => {
        cog(s, O, 0.093, p.trim, 12);
        s.cylinder(O, 0.033, 0.036, p.glow, Mat.Light, 8);
      });
    } else if (p.mage || a.armor === ArmorSkinId.AstralRegalia || a.armor === ArmorSkinId.Runebound) {
      for (let i = 0; i < 4; i++) {
        const k = (TAU * i) / 4;
        s.crystal([sin(k) * 0.447, 0.066 * cos(k), cos(k) * 0.447], 0.031, 0.126, p.glow);
      }
    }
  });
  for (const side of sides) {
    const left = side < 0;
    const pad = p.cut.shoulder;
    s.bind(left ? J.armourL : J.armourR, () => {
      s.group(T(0, 0.01, 0, 0, 0, 0, pad, 0.85, pad), () => pauldron(s, p, side, a));
    });
    arms(s, p, side);
    s.group(taper(p.cut.leg), () => {
      // Leg local +Y runs down to the next joint, so its +X points
      // towards the character's left. Put the fasteners on the outside.
      s.bind(left ? J.thighL : J.thighR, () => thigh(s, p, -side));
      s.bind(left ? J.shinL : J.shinR, () => greave(s, p, -side));
    });
    s.bind(left ? J.footL : J.footR, () => s.group(taper(1, p.cut.boot), () => boot(s, p, side)));
  }
  if (a.species === SpeciesId.Beastfolk)
    s.bind(J.tail, () => {
      const path: V[] = [
        [0, 0, -0.1],
        [0, -0.18, -0.341],
        [0.174, -0.235, -0.529],
        [0.34, -0.14, -0.738],
        [0.389, 0.03, -0.795],
      ];
      flute(
        s,
        path,
        (t) => 0.078 * (1 - t * t * 0.93),
        (_u, v) => blend(p.hair, cream, clamp((v - 0.62) * 3)),
        Mat.Tail,
        0.87,
        [0, 1, 0],
        12,
        4,
        0.09,
      );
    });
}
