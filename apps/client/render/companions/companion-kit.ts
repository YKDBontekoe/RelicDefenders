import { AccessoryId } from '../../../../packages/progression/catalog';
import { CompanionId } from '../../../../packages/content/ids';
import type { DisplayHero } from '../core/api';
import { formTones } from './companion-tones';
import {
  type V,
  type Material,
  type Sculpt,
  T,
  Mat,
  PI,
  TAU,
  cos,
  O,
  sides,
  sum,
  tint,
  blend,
  sin,
  abs,
} from '../core/sculpt';
import { arc, brass, iron } from '../actors/weapons';

export type Companion = NonNullable<DisplayHero['pet']>;
export const B = {
  body: 0,
  head: 1,
  leftWing: 2,
  rightWing: 3,
  tail: 4,
  leftHip: 5,
  rightHip: 6,
  leftArm: 7,
  rightArm: 8,
  crest: 9,
  iris: 10,
  leftEar: 11,
  rightEar: 12,
  leftMiddle: 13,
  rightMiddle: 14,
};
export const H: V = [0, 0.619, 0.208];
export const wingOrigin: V = [0.131, 0.471, -0.044];
export const rump: V = [0, 0.384, -0.194];
export const black = 0x171628;
export const gold = 0xffbc2f;
export const peach = 0xff917a;
export const pearl = 0xfff1de;
export type Coat = {
  main: number;
  dark: number;
  light: number;
  accent: number;
  eye: number;
  age: number;
  id: number;
  rare: boolean;
  /** Its form's outfit takes the place of the plain mature trim. */
  formed: boolean;
};
/** The lid edges and clockwork shutters meet at this height in bind space.
 * Heights follow content order, including the offset of the head group. */
export const eyeLine = [
  0.634, 0.628, 0.634, 0.687, 0.637, 0.296, 0.634, 0.623, 0.634, 0.35, 0.621, 0.634, 0.634, 0.637, 0.494,
];
const colors = [
  [0x57b8a0, 0x174861, 0xffde8a, 0xff7a37, gold], // Baby dragon
  [0xc97f3d, 0x174354, 0xffe7a6, 0x2adcd1, arc], // Mechanical owl
  [0xef743a, 0x853331, pearl, 0x83ffeb, 0x58eccd],
  [0x798884, 0x30374c, 0xa3ce57, 0x6af4e9, 0x77ffff],
  [0xe53535, 0x771b3c, 0xffc64a, 0xff671d, 0xffd758],
  [0x34cfb4, 0x10768c, 0xbeffcc, 0x7aff87, gold],
  [0x586893, 0x26344b, 0xb6e9ff, 0xffff5d, 0xffd638],
  [0xc36a37, 0x793329, 0xfdf0ba, 0xffb132, 0x69f5ee],
  [0x9f542d, 0x502e2d, 0xffdda5, 0xaad949, 0x82e981],
  [0x308780, 0x1d2b37, 0xe68c47, 0xffad39, 0x6de5df],
  [0x8653d9, 0x323459, 0x98f6ff, 0xfc8ee4, 0xffd280],
  [0xa26746, 0x422638, 0xffe3b2, 0x38dbdc, 0x69f4fb],
  [0xf8852c, 0x642435, 0xffdf8d, 0xff4a29, 0x70edb0],
  [0x5ca4ed, 0x14356e, 0xf2f9ff, 0x98ffff, 0x57edff],
  [0x6347af, 0x281943, 0x96a6fd, 0xe087ff, 0x63ffe5],
];
// Moonlit variants keep the signature gold and violet but have different secondary colors.
const rareTones = [
  0x54defa, 0x459baa, 0x8ddbef, 0x75df8c, 0x758aff, 0xa680fb, 0x5ca7ed, 0xc379d6, 0x669752, 0x3eaaa8,
  0x8647cc, 0x357575, 0xe59a50, 0x8a6ac9, 0x614bbe,
];
const fliers: readonly number[] = [
  CompanionId.BabyDragon,
  CompanionId.MechanicalOwl,
  CompanionId.Phoenix,
  CompanionId.GlassMoth,
  CompanionId.FrostFinch,
  CompanionId.RiftRay,
];
export const flying = (id: number) => fliers.includes(id);
const fourLegged: readonly number[] = [
  CompanionId.SpiritFox,
  CompanionId.ThunderWolf,
  CompanionId.MossStag,
  CompanionId.EmberLynx,
];
export const quadruped = (id: number) => fourLegged.includes(id);
export function coat({ kind, stage = 0, rare = false, form }: Companion): Coat {
  const [main, dark, light, accent, eye] =
    (form === undefined ? undefined : formTones[kind]?.[form]) ?? colors[kind] ?? colors[0];
  return {
    id: kind,
    age: stage,
    rare,
    formed: form !== undefined,
    main: rare ? blend(0xf4f8ff, rareTones[kind] ?? main, 0.351) : main,
    dark: rare ? blend(0x132344, rareTones[kind] ?? dark, 0.407) : dark,
    light: rare ? 0xffddb5 : light,
    accent: rare ? 0xffbc43 : accent,
    eye: rare ? 0xb47dff : eye,
  };
}
export function oval(s: Sculpt, p: V, r: V, c: number, m: Material = Mat.Fur, upper = c) {
  const small = Math.max(...r) < 0.077;
  const n = s.detail === 2 ? (small ? 9 : 20) : small ? 7 : 12;
  s.oval(p, r, c, m, n, Math.ceil(n * 0.61), true, upper);
}

// Two hinged folds slide over the lens without scaling its highlights.
// Only the free edge moves. The other rows inherit the local head or
// body binding (the ray and the slime have no separate neck).
function petLids(s: Sculpt, p: Coat) {
  const parent = p.id === CompanionId.RiftRay || p.id === CompanionId.Slime ? B.body : B.head;
  const n = s.detail > 1 ? 18 : s.detail ? 12 : 8;
  const lid = blend(p.main, p.dark, 0.19);
  for (const side of sides) {
    const top = side > 0;
    s.patch(
      n,
      2,
      (u, _v, _i, j) => {
        const t = PI * u;
        const x = cos(t);
        const arc = sin(t);
        if (j === 2) return [x * 1.129, side * 1.197 * arc, -0.042];
        if (j === 1) return [x * 1.084, side * 1.054 * arc, 0.673 - 0.226 * x * x];
        return [x * 1.052, side * (top ? 0.848 : 0.929) * arc, (top ? 0.936 : 0.908) - 0.39 * x * x];
      },
      (_u, v) => (v === 0 ? (top ? black : blend(black, lid, 0.264)) : tint(lid, 1.213 - 0.344 * v)),
      Mat.Fur,
      false,
      (_i, j) => (j === 0 ? B.iris : parent),
    );
  }
}

export function eye(s: Sculpt, p: V, coat: Coat, d: number, r = 0.055, scaleY = 1, slit = false) {
  const c = coat.eye;
  s.group(T(...p, d * 0.42, 0, 0, r, r * scaleY, r), () => {
    // A single continuous lens avoids intersections between stacked
    // spheres. The iris contracts horizontally for cats and dragons.
    const rings = [0.002, 0.56, 0.685, 0.729, 0.829, 0.907, 0.974, 1.035, 0.89];
    const n = s.detail === 2 ? 28 : s.detail ? 16 : 10;
    const amber = blend(c, 0xffcb71, 0.29);
    s.patch(
      n,
      rings.length - 1,
      (u, _v, _i, j) => {
        const a = u * TAU;
        const radius = rings[j];
        const inset = j < 3 ? 1 : j === 3 ? 0.8 : 0;
        const x = radius * sin(a) * (slit ? 1 - 0.277 * inset : 1) - 0.067 * d * inset;
        const y = radius * cos(a) * (1.028 + 0.054 * inset) + 0.047 * inset;
        return [x, y, j === 8 ? -0.071 : 0.765 - 0.426 * (x * x + y * y * 0.81)];
      },
      (u, v) => {
        const a = u * TAU;
        if (v < 0.346) return tint(black, 0.514 + 0.503 * v);
        if (v > 0.71) return tint(black, 0.63 + 0.37 * (1 - cos(a)));
        const lower = 0.5 - 0.5 * cos(a);
        const iris = blend(c, amber, lower * lower);
        const star = 0.106 * sin(9 * a) + 0.071 * cos(13 * a);
        const glow = 0.245 + lower * 0.84 + star;
        return tint(v === 0.375 ? blend(iris, pearl, lower * 0.253) : iris, glow);
      },
      Mat.Cornea,
      true,
    );
    s.oval([0.254, 0.359, 0.719], [0.204, 0.184, 0.055], pearl, Mat.Light, 8, 4);
    if (s.detail) {
      s.oval([-0.335, -0.384, 0.691], [0.086, 0.079, 0.034], 0xe9ffff, Mat.Light, 6, 3);
      if (s.detail > 1)
        s.oval([0.039, -0.776, 0.56], [0.178, 0.042, 0.024], blend(c, pearl, 0.79), Mat.Light, 7, 3);
    }
    petLids(s, coat);
  });
}

export function accessory(s: Sculpt, id: number, p: Coat, y: number, z: number, r = 0.236) {
  const color = p.rare
    ? 0x514ea9
    : p.id === CompanionId.Phoenix || p.id === CompanionId.Mimic || p.id === CompanionId.EmberLynx
      ? 0x307b9f
      : 0xbe2c43;
  if (id === AccessoryId.Scarf) {
    // The scarf wraps the chest on the hinged mimic and the short beetle neck.
    const drop =
      p.id === CompanionId.ClockworkBeetle
        ? 0.132
        : p.id === CompanionId.RiftRay
          ? 0.081
          : p.id === CompanionId.Mimic
            ? 0.226
            : p.id === CompanionId.Slime
              ? 0.229
              : 0.193;
    const tail =
      p.id === CompanionId.ClockworkBeetle
        ? 0.5
        : p.id === CompanionId.Slime
          ? 0.294
          : p.id === CompanionId.Mimic
            ? 0.412
            : 1;
    const scale = r / 0.236;
    const slope = p.id === CompanionId.Slime || p.id === CompanionId.Mimic ? 0.022 : 0.131;
    const width = p.id === CompanionId.Slime ? 1.52 : scale;
    const depth = p.id === CompanionId.Slime ? 1.521 : p.id === CompanionId.Mimic ? 1.102 : scale;
    s.group(T(0, y - drop, z, 0, slope, 0, width, scale, depth), () => {
      // A circular loop would pass through all four corners of the wooden box.
      if (p.id === CompanionId.Mimic) {
        s.box([0, 0.023, 0], [0.432, 0.074, 0.463], color, Mat.Cloth, 0.028);
        s.box([0, 0.057, 0], [0.427, 0.046, 0.468], tint(color, 1.26), Mat.Cloth, 0.019);
        if (s.detail) s.box([0, 0.026, 0], [0.438, 0.007, 0.474], brass, Mat.Brass);
      } else {
        const n = [10, 13, 20][s.detail] ?? 20,
          round = [4, 4, 6][s.detail] ?? 6;
        s.hoop([0, 0.021, 0], 0.192, 0.046, color, Mat.Cloth, n, round);
        s.hoop([0, 0.059, 0], 0.198, 0.032, tint(color, 1.28), Mat.Cloth, n, round);
        if (s.detail) s.hoop([0, 0.028, 0], 0.239, 0.0045, brass, Mat.Brass, n, 3);
      }
      if (s.detail) {
        s.crystal([0, 0.019, 0.241], 0.035, 0.096, brass, Mat.Brass, 4);
        s.crystal([0, 0.018, 0.263], 0.019, 0.051, p.eye, Mat.Crystal, 4);
      }
      oval(s, [0.185, 0.047, 0.107], [0.073, 0.063, 0.071], color, Mat.Cloth);
      for (const i of [1, -1]) {
        const f = (t: number): V => [
          0.201 + 0.13 * t,
          0.044 - tail * (0.227 + 0.076 * i) * t,
          0.106 - 0.14 * t + 0.068 * sin(t * PI * 1.6) + 0.138 * i * t,
        ];
        s.patch(
          5,
          9,
          (u, t) => sum(f(t), [(u - 0.5) * 0.084, 0.018 * sin(PI * u), 0.031 * (0.5 - u)]),
          (u, t) => tint(t > 0.74 && t < 0.87 ? gold : color, 0.7 + 0.36 * sin(PI * u)),
          Mat.Cloth,
        );
      }
    });
  } else if (id === AccessoryId.Circlet) {
    // A flat circlet sits above the circular lenses and the mimic's raised eyes.
    const high =
      p.id === CompanionId.Mimic || p.id === CompanionId.MechanicalOwl || p.id === CompanionId.StoneGolem;
    s.group(
      T(
        0,
        y + (p.id === CompanionId.Mimic ? 0.202 : high ? 0.174 : 0.151),
        z,
        0,
        high ? -0.045 : 0.131,
        0,
        r / 0.236,
      ),
      () => {
        s.hoop(O, 0.211, 0.021, brass);
        for (let j = -2; j <= 2; j++) {
          s.group(T(0, 0, 0, j * 0.497), () => {
            const k = 1 - abs(j) * 0.24;
            s.crystal([0, 0.028, 0.212], 0.045 * k, 0.152 * k, brass, Mat.Brass, 4);
            s.crystal([0, 0.029, 0.245], 0.028 * k, 0.084 * k, p.eye, Mat.Light, 4);
          });
        }
      },
    );
  } else if (id === AccessoryId.Goggles) {
    s.group(
      T(0, y + (p.id === CompanionId.Mimic ? 0.167 : 0.141), z + 0.008, 0, -0.478, 0, r / 0.236),
      () => {
        s.hoop(
          [0, -0.024, 0],
          0.228,
          0.028,
          0x532e29,
          Mat.Cloth,
          s.detail > 1 ? 16 : 13,
          s.detail > 1 ? 6 : 4,
        );
        for (const d of sides)
          s.group(T(0.089 * d, -0.019, 0.211, 0.272 * d, PI / 2), () => {
            s.cylinder(O, 0.092, 0.057, iron, Mat.Metal, 14);
            s.hoop([0, 0.033, 0], 0.079, 0.015, brass);
            oval(s, [0, 0.031, 0], [0.071, 0.024, 0.071], 0x277b94, Mat.Crystal);
            s.oval([0.016, 0.057, -0.021], [0.023, 0.008, 0.01], pearl, Mat.Light, 7, 3);
          });
      },
    );
  }
}
