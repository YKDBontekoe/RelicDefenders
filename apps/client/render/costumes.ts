import type { Appearance } from '../../../packages/progression/types';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  pivot,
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
} from './sculpt';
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
  mantle: 14,
  device: 15,
  belt: 16,
  tail: 17,
  armourL: 18,
  armourR: 19,
  eyes: irisJoint,
  pupils: pupilJoint,
  skirt: 22,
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
    height: (a.species === 2 ? 0.822 : a.species === 1 ? 1.029 : 1) * h,
    width:
      (a.species === 2 ? 1.077 : a.species === 1 ? 0.966 : 1) *
      (a.body === 2 ? 1.067 : a.body === 1 ? 0.948 : 1) *
      w,
    head: a.species === 2 ? 1.137 : a.body === 2 ? 1.036 : 1,
  };
}
interface Palette {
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
  caped: boolean;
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
    skin: color(a.skin),
    hair: color(a.hairColor),
    boot: scout ? 0x59382b : maker || dwarf ? hide : blend(ink, dye, 0.3),
    strong,
    mage,
    scout,
    shadow,
    maker,
    dwarf,
    slim: a.body === 1,
    light: maker || scout || dwarf,
    caped: !!a.cape,
  };
}
/** Riveted leather with a turned-over flap, on a belt or bandolier. */
function pouch(s: Sculpt, p: V, c: number, size = 1, angle = 0) {
  s.group(T(...p, angle, 0, 0, size), () => {
    s.box([0, -0.013, 0], [0.12, 0.154, 0.07], leather, Mat.Cloth, 0.018);
    s.box([0, 0.021, 0.006], [0.132, 0.074, 0.081], hide, Mat.Cloth, 0.01);
    s.box([0, 0.003, 0.043], [0.028, 0.073, 0.017], tan, Mat.Wood, 0.005);
    bolt(s, [0, -0.013, 0.051], 0.011, c);
    if (s.detail)
      for (const side of sides)
        s.rod([side * 0.052, 0.022, 0.045], [side * 0.051, -0.052, 0.038], 0.0025, tan, Mat.Cloth);
  });
}
function buckle(s: Sculpt, p: V, w: number, h: number, c: number, gem = 0) {
  s.group(T(...p), () => {
    s.box(O, [w, h, 0.019], c, Mat.Brass, 0.006);
    s.box([0, 0, 0.009], [w * 0.73, h * 0.62, 0.016], gem || leather, gem ? Mat.Crystal : Mat.Wood, 0.005);
    if (!gem) s.box([0, 0, 0.018], [w * 0.66, h * 0.116, 0.008], c, Mat.Brass, 0.002);
  });
}
function cabochon(s: Sculpt, p: V, r: number, c: number, gem: number) {
  s.group(T(...p, 0, 0, PI * 0.25), () => {
    s.box(O, [r, r, r * 0.23], c, Mat.Brass, r * 0.09);
    s.box([0, 0, r * 0.122], [r * 0.75, r * 0.75, r * 0.19], ink, Mat.Metal, r * 0.056);
    s.box([0, 0, r * 0.216], [r * 0.54, r * 0.54, r * 0.19], gem, Mat.Crystal, r * 0.054);
  });
}
// Set the gear and the fabric beneath it on the same slope. The loose
// panel swings from just below the gear instead of from the shoulders.
const capeTop = 0.437;
const backPitch = 0.15;
const backDepth = (y: number) => -0.23 + Math.tan(backPitch) * y;
const hingeAt = (y: number): V => [0, y, backDepth(y)];
const capeHinges: Partial<Record<number, V>> = {
  0: hingeAt(-0.23), // Vanguard shield
  3: hingeAt(-0.135), // Huntress quiver
};
export function mantlePose(id: number, yaw: number, pitch: number, roll: number) {
  const hinge = capeHinges[id];
  return hinge ? pivot(hinge, yaw, pitch, roll) : T(0, capeTop, 0, yaw, pitch, roll);
}
function cape(s: Sculpt, a: Appearance, p: Palette) {
  if (!p.caped) return;
  const hinge = capeHinges[p.id];
  // The cut, border and embroidery follow the same seam even when their
  // patch grids differ. Pin the cloth above it to the torso.
  function panel(
    cols: number,
    rows: number,
    sample: (u: number, v: number) => V,
    color: number | ((u: number, v: number) => number),
  ) {
    s.patch(cols, rows, sample, color, Mat.Drape, false, (_i, _j, point) =>
      hinge && point[1] >= hinge[1] ? J.torso : J.mantle,
    );
  }
  const { strong, mage, scout, shadow, trim, dye, rim } = p;
  const c = [0, dye, 0xb12c28, 0x232e48, 0x42886b, 0x8054bd][a.cape] ?? dye;
  const drape = (u: number, v: number): V => {
    const k = u * 2 - 1;
    const edge = abs(k);
    const reach = strong ? 1.259 : mage ? 1.352 : scout ? 0.965 : shadow ? 1.197 : 0.837;
    const x =
      k * (0.204 + v * (strong ? 0.244 : shadow ? 0.248 : 0.127)) + 0.103 * v * v + 0.017 * sin(PI * v);
    const y =
      -v *
      (reach +
        v * (0.068 * sin(u * PI * 3 + 0.4) - edge * edge * 0.137) +
        (shadow ? 0.127 * abs(cos(u * 28)) : 0.012));
    const folds =
      sin(23 * u - 0.64 * v) * (0.016 + 0.032 * v) +
      cos(37 * u + v) * (0.011 + 0.012 * v) +
      sin(14 * u + 0.48 * v) * 0.014;
    const z = -0.115 - 0.171 * sin(v * 1.72) - 0.129 * v + folds + 0.078 * k * k;
    if (hinge) {
      const height = capeTop + y;
      const fitted = backDepth(height) + 0.34 * folds + 0.058 * k * k;
      const loose = clamp((hinge[1] - height) / (scout ? 0.25 : 0.39));
      return [x, height, mix(fitted, z, loose * loose * (3 - 2 * loose))];
    }
    return [x, y, z];
  };
  const n = s.detail ? 46 : 20;
  // A vented mantle accommodates the beastfolk tail instead of intersecting
  // its mesh. The seam trims and lining use the exact same parametric cut.
  if (a.species === 3) {
    for (const side of sides) {
      const cut = (u: number, v: number, raise = 0): V => {
        const hole = 0.206 * clamp((v - 0.168) * 4.98);
        const t = 0.5 + side * (hole + (0.5 - hole) * u);
        return sum(drape(t, v), [0, 0, -raise]);
      };
      panel(
        n / 2,
        16,
        (u, v) => cut(u, v),
        (u, v) => tint(c, 0.799 + 0.145 * cos(11 * u - v) + 0.121 * sin(v * PI)),
      );
      for (const edge of [0, 0.954]) panel(1, 16, (u, v) => cut(edge + u * 0.046, v, 0.005), trim);
      panel(n / 2, 1, (u, v) => cut(u, 0.978 + v * 0.019, 0.007), trim);
      if (s.detail) {
        panel(n / 2, 1, (u, v) => cut(u, 0.916 + v * 0.012, 0.008), rim);
        for (const d of sides)
          panel(
            2,
            20,
            (u, v) => cut(0.5 + d * (0.242 + 0.068 * u) * sin(v * PI), 0.416 + 0.301 * v, 0.013),
            trim,
          );
      }
    }
    return;
  }
  panel(n, s.detail ? 13 : 7, drape, (u, v) =>
    tint(c, 0.72 + 0.18 * cos(22 * u - 0.64 * v) + 0.095 * cos(37 * u) + 0.12 * sin(PI * v)),
  );
  // The embroidery is laid in the same pattern coordinates as the cape.
  // Both layers use the same deformation, including the shaped lower edge.
  const layer = (u: number, v: number, z = 0.009): V => sum(drape(u, v), [0, 0, -z]);
  const rows = s.detail ? 13 : 7;
  for (const side of [0, 1]) {
    const edge = (u: number) => (side === 0 ? u : 1 - u);
    panel(1, rows, (u, v) => layer(edge(0.028 * u), v, 0.005), trim);
    if (s.detail) panel(1, rows, (u, v) => layer(edge(0.047 + 0.009 * u), v, 0.007), rim);
  }
  panel(n, 1, (u, v) => layer(u, 0.975 + 0.022 * v, 0.006), trim);
  if (!s.detail) return;
  if (shadow || mage || strong || scout) {
    const high = shadow ? 0.939 : 0.927;
    panel(n, 1, (u, v) => layer(u, high + 0.008 * v), rim);
    for (let i = 1; i < 13; i++) {
      const k = i / 13;
      panel(
        3,
        3,
        (u, v) => layer(k + 0.026 * (u - 0.5) * sin(0.01 + v * (PI - 0.02)), high - 0.074 + 0.057 * v, 0.014),
        trim,
      );
    }
    for (const side of [-1, 1]) {
      const sigil = (u: number, v: number, scale: number): V => {
        const w = side * (0.157 + 0.036 * u) * scale;
        const k = v < 0.375 ? v / 0.375 : 1 - (v - 0.375) / 0.625;
        const a = clamp(0.5 + w * k * (0.911 + 0.084 * sin(v * PI)));
        return layer(a, 0.585 + scale * (v - 0.5) * 0.443, 0.016);
      };
      panel(2, 27, (u, v) => sigil(u, v, 1), trim);
      panel(2, 21, (u, v) => sigil(u, v, 0.676), rim);
      for (let j = 0; j < 3; j++)
        panel(
          2,
          4,
          (u, v) => layer(0.5 + side * (0.041 + 0.015 * u) * (1 - v), 0.502 + j * 0.055 + 0.059 * v, 0.017),
          trim,
        );
    }
  }
}
function boot(s: Sculpt, p: Palette, side: number) {
  const { strong, light, trim, main, boot } = p;
  const width = strong ? 0.085 : light ? 0.069 : 0.072;
  // The heel, ball and toe each have a separate last.
  const shoe = (u: number, v: number): V => {
    const a = u * TAU,
      t = cos(a),
      toe = max(t, 0),
      x = sin(a) * width * (1 - 0.18 * max(-t, 0));
    const z = t * 0.141 + 0.054;
    const tip = 0.061 - Math.pow(toe, 2) * 0.083;
    return [x * (1 + 0.056 * sin(PI * v)) - side * 0.014 * toe, mix(-0.074 + toe ** 6 * 0.013, tip, v), z];
  };
  s.patch(24, 7, shoe, (_u, v) => tint(boot, 0.72 + 0.28 * v), light ? Mat.Wood : Mat.Metal, true);
  s.patch(24, 3, (u, v) => lerp(shoe(u, 1), [0, 0.045, 0.02], v * 0.998), boot, Mat.Cloth, true);
  s.patch(24, 2, (u, v) => sum(shoe(u, 0), [0, -v * 0.016, 0]), ink, Mat.Wood, true);
  s.patch(
    24,
    3,
    (u, v) => lerp(sum(shoe(u, 0), [0, -0.016, 0]), [0, -0.089, 0.039], v * 0.997),
    ink,
    Mat.Wood,
    true,
  );
  s.oval([0, 0.014, 0.017], [width, 0.102, 0.107], tint(boot, 0.87), Mat.Cloth, 14, 7);
  const toePlate = (u: number, v: number): V => {
    const a = (u - 0.5) * PI;
    const tip = sin(v * PI * 0.52);
    return [
      sin(a) * width * (1.025 - 0.44 * tip ** 4) - side * 0.011 * tip,
      -0.061 + cos(a) * (0.112 - 0.066 * tip) + 0.011 * tip,
      0.067 + tip * 0.129,
    ];
  };
  s.patch(
    14,
    8,
    toePlate,
    (_u, v) => tint(light ? hide : main, 0.85 + 0.24 * v),
    light ? Mat.Wood : Mat.Metal,
  );
  s.patch(
    14,
    4,
    (u, v) =>
      lerp(toePlate(u, 1), [width * (u - 0.5) - side * 0.011, -0.065, 0.194 + sin(PI * v) * 0.007], v),
    (_u, v) => tint(light ? hide : main, 0.865 - 0.34 * v),
    light ? Mat.Wood : Mat.Metal,
  );
  s.oval(
    [-side * 0.009, -0.038, 0.148],
    [width * 0.876, 0.041, 0.046],
    light ? hide : main,
    light ? Mat.Wood : Mat.Metal,
    14,
    7,
  );
  piping(s, 13, (t) => toePlate(t, 0.19), 0.0047, trim);
  if (s.detail) piping(s, 22, (t) => shoe(t, 0.084), 0.0025, light ? tan : trim);
  if (s.detail && strong)
    for (const x of [0.25, 0.5, 0.75]) piping(s, 6, (t) => toePlate(x, t * 0.74 + 0.1), 0.003, trim);
}
function greave(s: Sculpt, p: Palette, side: number) {
  const { strong, mage, scout, dwarf, shadow, maker, trim, boot, shade, main, dark, metal, light } = p;
  const h = mage ? 0.227 : strong ? 0.213 : scout ? 0.364 : 0.263;
  const profile: Cut[] = [
    [-0.049, 0.068, 0.071],
    [0.041, 0.079, 0.078],
    [0.198, 0.083, 0.087, -0.009],
    [0.35, 0.085, 0.092, -0.008],
    [0.478, 0.081, 0.087, -0.019],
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
  const knee = strong || shadow || maker || dwarf;
  if (knee) {
    const plate = (u: number, v: number): V => {
      const a = (u - 0.5) * PI * 1.04;
      const w = 0.103 - 0.016 * (1 - sin(v * PI)) - 0.054 * v ** 4;
      return [
        sin(a) * w,
        -0.112 + 0.414 * v - 0.061 * cos(a) * (1 - v) + 0.103 * cos(a) * v,
        (w + 0.024) * cos(a) + 0.002,
      ];
    };
    s.patch(18, 9, plate, (u, _v) => tint(shadow ? metal : main, 0.84 + 0.23 * sin(PI * u)), Mat.Metal);
    piping(s, 14, (t) => plate(t, 0), 0.009, trim);
    piping(s, 10, (t) => plate(0.5, t), 0.007, trim);
    s.oval([0, 0.076, 0.068], [0.073, 0.164, 0.043], dark, Mat.Metal, 12, 7);
    for (const k of [0.1, 0.9]) bolt(s, plate(k, 0.193), 0.011, trim);
  }
  const w = light ? 0.84 : 0.99;
  const front = (u: number, v: number): V => {
    const a = (u - 0.5) * PI * w;
    const r = mix(0.096, 0.057, v) + 0.008 * sin(v * PI);
    return [
      sin(a) * r,
      h + v * (0.924 - h) + 0.071 * abs(sin(a)) * (1 - v) + 0.053 * cos(a) * v,
      (r + 0.015) * cos(a) - 0.003,
    ];
  };
  s.patch(
    14,
    7,
    front,
    (u, v) => tint(light ? boot : shade, 0.73 + 0.21 * sin(PI * u) + 0.122 * cos(v * 5)),
    light ? Mat.Wood : Mat.Metal,
  );
  piping(s, 14, (t) => front(t, 0.031), 0.008, trim);
  piping(s, 14, (t) => front(t, 0.916), 0.0045, trim);
  if (mage || strong || shadow) {
    for (const a of [-1, 1]) {
      const path: V[] = [front(0.5, 0.71), front(0.5 + a * 0.21, 0.34), front(0.5 + a * 0.39, 0.063)];
      flute(s, path, (t) => 0.001 + 0.005 * sin(PI * t), trim, Mat.Brass);
    }
  } else {
    for (const y of [0.5, 0.712, 0.807]) {
      const r = 0.092 - (y - 0.5) * 0.064;
      s.lathe(
        [0, y, 0],
        [
          [0, r, r + 0.007],
          [0.055, r - 0.001, r + 0.005],
        ],
        leather,
        Mat.Wood,
        14,
        true,
        false,
      );
      s.group(T(0.079 * side, y + 0.024, 0.036, side * 1.1, 0, 0, 1, 2.1, 1), () =>
        buckle(s, O, 0.052, 0.026, trim),
      );
    }
  }
}
function thigh(s: Sculpt, p: Palette, side: number) {
  const { light, shade, trim, pants, scout, maker } = p;
  const profile: Cut[] = [
    [-0.245, 0.093, 0.119, -0.017],
    [-0.103, 0.104, 0.131, -0.011],
    [0.136, 0.104, 0.121, 0.005],
    [0.397, 0.093, 0.108, 0.013],
    [0.528, 0.089, 0.092, 0.01],
    [0.812, 0.073, 0.081],
    [0.932, 0.071, 0.074],
    [1.039, 0.068, 0.069],
  ];
  shape(
    s,
    profile,
    (u, v) => tint(pants, 0.85 + 0.18 * sin(u * TAU * 4 + 0.155) + 0.085 * cos(v * 35)),
    Mat.Cloth,
    18,
    ([x, y, z], a, v) => {
      const q = 0.0045 * cos(31 * v + 3.1 * a);
      return [x + sin(a) * q, y, z + cos(a) * q];
    },
  );
  if (light) {
    const start = scout ? 0.02 : 0.21;
    for (let i = 0; i < 2; i++) {
      const y = start + 0.19 + i * 0.134,
        r = 0.11 - 0.01 * i;
      s.lathe(
        [0, y, 0],
        [
          [0, r, r + 0.021],
          [0.075, r - 0.003, r + 0.016],
        ],
        i ? leather : hide,
        Mat.Wood,
        14,
        true,
        false,
      );
      if (s.detail)
        s.group(T(0.063 * side, y + 0.038, 0.104, side * 0.56, 0, 0, 1, 2.1, 1), () =>
          buckle(s, O, 0.051, 0.035, trim),
        );
    }
    if (maker && side === 1)
      s.group(T(0.096, 0.319, 0.048, 1.124, 0, 0, 0.79, 1.55, 0.84), () => pouch(s, O, trim));
  } else {
    const sideGuard = (u: number, v: number): V => {
      const a = (u - 0.5) * PI + 0.617 * side,
        r = 0.129 - 0.041 * v;
      return [r * sin(a), 0.126 + 0.45 * v + 0.108 * v * cos(a), 0.011 + (r + 0.013) * cos(a)];
    };
    s.patch(16, 6, sideGuard, (u, _v) => tint(shade, 0.74 + 0.21 * cos(u * TAU * 3)), Mat.Metal);
    for (const v of [0.042, 0.356, 0.69, 0.965])
      piping(s, 15, (t) => sideGuard(t, v), v > 0.8 ? 0.009 : 0.004, trim);
  }
}
export type HandPose = 'grip' | 'gun' | 'free' | 'spell';
function fingers(s: Sculpt, p: Palette, side: number, pose: HandPose) {
  const { skin, light, dark, trim, main } = p;
  const glove = p.mage || p.scout ? dark : leather;
  if (pose === 'spell' && side < 0) {
    s.oval([0, -0.004, 0.006], [0.046, 0.026, 0.057], glove, Mat.Cloth, 14, 9);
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
      flute(s, path, (t) => 0.0121 - 0.0051 * t, tint(glove, 1.281), Mat.Cloth, 0.937, [0, 1, 0], 8, 3);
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
      Mat.Cloth,
    );
    return;
  }
  const loose = side < 0 && pose === 'free';
  const trigger = side > 0 && pose === 'gun';
  const gloveBack = tint(glove, 1.128);
  // A shaped palm seats on the grip. Each knuckle has its own reach and
  // bend radius, with the index finger extended through the trigger guard.
  s.oval([side * 0.019, -0.002, -0.025], [0.043, 0.053, 0.051], glove, Mat.Cloth, 14, 9);
  s.oval([side * 0.041, -0.002, -0.028], [0.024, 0.043, 0.039], gloveBack, Mat.Cloth, 12, 8);
  if (!light) {
    s.oval([side * 0.054, 0.003, -0.026], [0.014, 0.042, 0.034], main, Mat.Metal, 12, 7);
    if (s.detail) bolt(s, [side * 0.063, 0.011, -0.022], 0.008, trim);
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.035 - i * 0.023;
    const reach = [0.051, 0.055, 0.052, 0.045][i];
    const radius = [0.0126, 0.0129, 0.0124, 0.0109][i];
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
      Mat.Cloth,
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
        light ? Mat.Skin : Mat.Cloth,
        8,
        5,
      );
      s.oval(
        path[2],
        [radius * 1.037, radius * 0.993, radius * 1.198],
        light ? gloveBack : main,
        light ? Mat.Cloth : Mat.Metal,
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
    Mat.Cloth,
    1,
    [0, 1, 0],
    8,
    3,
  );
  if (s.detail)
    s.oval(thumb[5], [0.011, 0.011, 0.01], light ? skin : gloveBack, light ? Mat.Skin : Mat.Cloth, 9, 5);
}
function arms(s: Sculpt, p: Palette, side: number, pose: HandPose) {
  const { strong, mage, dwarf, maker, trim, main, shade, light, dark, boot, skin, slim } = p;
  const left = side < 0;
  s.bind(left ? J.left : J.right, () => {
    const bare = maker && side === 1;
    const cloth = dwarf ? 0xeed3b2 : bare ? skin : shade;
    const radius = dwarf ? 1.22 : strong ? 1.09 : maker ? 0.837 : slim ? 0.88 : 1;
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
    shape(
      s,
      bare ? deltoid : sleeve,
      (u, v) =>
        tint(
          cloth,
          bare ? 0.941 + 0.043 * sin(PI * v) : 0.83 + 0.14 * sin(PI * v) + 0.072 * sin(5 * u * TAU),
        ),
      bare ? Mat.Skin : Mat.Cloth,
      bare ? 20 : 12,
      ([x, y, z], a, v) => {
        const r = radius * (1 + (bare ? 0 : 0.052 * sin(v * 39 + a * 3)));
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
      s.patch(24, 5, strap, (_u, v) => tint(hide, 0.7 + 0.266 * sin(PI * v)), Mat.Wood, true);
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
          [0.04, 0.087, 0.081],
          [0.235, 0.105, 0.106],
          [0.44, 0.117, 0.118],
          [0.756, 0.073, 0.091],
          [0.992, 0.067, 0.068],
        ],
        (u, v) => tint(main, 0.81 + 0.208 * cos(6 * u * TAU - v)),
        Mat.Cloth,
        20,
      );
      s.cylinder([0, 0.691, 0], 0.106, 0.084, trim, Mat.Brass, 14, 0.096);
    }
  });
  s.bind(left ? J.foreL : J.foreR, () => {
    s.oval(
      O,
      [0.065, 0.183, 0.068],
      maker && !left ? skin : leather,
      maker && !left ? Mat.Skin : Mat.Cloth,
      14,
      7,
    );
    if (s.detail && !mage) {
      s.oval([0, 0.034, -0.039], [0.071, 0.188, 0.052], maker ? main : shade, Mat.Metal, 12, 7);
      s.oval([0, 0.023, -0.082], [0.035, 0.095, 0.011], trim, Mat.Brass, 9, 6);
    }
    shape(
      s,
      [
        [-0.08, 0.061, 0.065],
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
    for (let i = 0; i < 3; i++) {
      const y = 0.096 + i * 0.205,
        r = 0.095 - 0.01 * i;
      s.lathe(
        [0, y, 0],
        [
          [0, r, r],
          [0.042, r + 0.004, r + 0.004],
          [0.241, r - 0.009, r - 0.008],
        ],
        light && i % 2 ? hide : i ? shade : main,
        light && i % 2 ? Mat.Wood : Mat.Metal,
        12,
        false,
        false,
      );
      s.cylinder([0, y + 0.021, 0], r + 0.006, 0.04, i === 0 || !light ? trim : tan, Mat.Brass, 12);
    }
    const channel = (t: number): V => [side * (0.096 - 0.037 * t), 0.125 + 0.627 * t, 0];
    const a = maker && left;
    flute(
      s,
      [channel(0), channel(0.4), channel(1)],
      (v) => 0.034 - 0.014 * v,
      a ? trim : main,
      Mat.Metal,
      0.69,
      [side, 0, 0],
    );
    if (a) {
      s.group(T(-0.099, 0.382, 0, 0, 0, PI / 2, 2.5, 1, 1), () => cog(s, O, 0.066, trim, 7));
      s.oval([-0.121, 0.382, 0], [0.01, 0.108, 0.034], arc, Mat.Crystal, 10, 6);
    }
    s.cylinder([0, 0.767, 0], 0.067, 0.084, trim, Mat.Brass, 12, 0.061);
    s.cylinder([0, 0.862, 0], 0.063, 0.043, main, Mat.Metal, 12, 0.059);
    s.oval([0, 0.952, 0], [0.052, 0.176, 0.052], leather, Mat.Cloth, 11, 6);
  });
  s.bind(left ? J.handL : J.handR, () => fingers(s, p, side, pose));
}

// Waist to hem in bind space. The animation uses the same lengths to
// bunch loose panels above the floor while the belt remains rigid.
export const hemLength = [0, 0.847, 0, 0.398, 0.652, 0.417];

function skirt(s: Sculpt, p: Palette, reach: number) {
  const { mage, shadow, dwarf, scout, main, trim, shade, glow } = p;

  for (const side of sides) {
    const f = (t: number, v: number): V => {
      const a = side * mix(0.042 + 0.68 * v, PI * 0.998, t) + 0.038 * sin(v * 4 + t * 19);
      const wr = 0.17 + 0.138 * v + 0.044 * sin(t * TAU * 4) * v + 0.044 * sin(PI * v);
      const y = 0.018 - reach * v * (0.64 + 0.198 * t + 0.19 * cos(11 * t)) - 0.036 * sin(PI * t);
      // The Huntress's coat tails hang closer to the legs under a cape.
      const facing = cos(a);
      const flare = scout && p.caped && facing < 0 ? -0.016 : 0.198;
      const z = (0.16 + flare * v + 0.038 * sin(5 * t * TAU + v) * v) * facing - 0.119 * v;
      return [sin(a) * wr, y, z];
    };
    s.patch(
      24,
      12,
      f,
      (u, v) => tint(dwarf ? hide : main, 0.82 + 0.155 * cos(u * TAU * 4) + 0.034 * sin(6 * v)),
      Mat.Cloth,
    );
    piping(s, 22, (t) => f(t, 0.99), 0.006, trim);
    piping(s, 12, (t) => f(0, t), 0.008, trim);
    if (s.detail) piping(s, 22, (t) => f(t, 0.924), 0.003, trim);
  }
  if (mage || shadow) {
    const center = (u: number, v: number): V => [
      (u - 0.5) * (0.188 - 0.061 * v),
      -0.01 - 0.525 * v + 0.132 * abs(u - 0.5) * 2 * v,
      0.162 + 0.023 * sin(PI * v) + 0.065 * v,
    ];
    s.patch(9, 8, center, (u, _v) => tint(shade, 0.82 + 0.174 * cos(TAU * 2 * u)), Mat.Cloth);
    for (const u of [0, 1]) piping(s, 9, (t) => center(u, t), 0.006, trim);
    piping(s, 10, (t) => center(t, 1), 0.008, trim);
    cabochon(s, center(0.5, 0.768), 0.061, trim, glow);
  }
}

function tassets(s: Sculpt, p: Palette) {
  const { strong, mage, maker, shadow, scout, dwarf, trim, dark, main, pants, glow, slim } = p;
  const w = slim ? 0.178 : 0.185;
  // Breeches, angled flaps and strapped waist plates.
  shape(
    s,
    [
      [-0.155, 0.109, 0.114],
      [-0.115, w, 0.127],
      [-0.037, w + 0.013, 0.142],
      [0.045, w - 0.031, 0.133],
      [0.124, w - 0.048, 0.092],
    ],
    pants,
    Mat.Cloth,
  );
  const reach = hemLength[p.id];
  if (reach) {
    s.bind(J.skirt, () => skirt(s, p, reach));
  } else if (strong) {
    for (const side of sides) {
      const panel = (t: number, v: number): V => {
        const a = side * (0.356 + 2.271 * t);
        return [
          (0.184 + 0.05 * v) * sin(a),
          -0.021 - v * (0.193 + 0.036 * sin(PI * t)),
          (0.156 + 0.041 * v) * cos(a),
        ];
      };
      s.patch(14, 8, panel, (_u, v) => tint(main, 0.81 + 0.106 * cos(v * PI * 6)), Mat.Metal);
      for (const q of [0.22, 0.59, 0.94]) piping(s, 14, (t) => panel(t, q), 0.008, q > 0.9 ? trim : dark);
    }
  }
  const belt = (u: number, v: number): V => {
    const a = u * TAU,
      fall = maker ? 0.041 : scout ? 0.032 : 0.015;
    return [(0.194 - 0.018 * v) * sin(a), -0.06 + 0.107 * v + fall * sin(a), (0.159 - 0.014 * v) * cos(a)];
  };
  s.patch(28, 6, belt, (_u, v) => tint(leather, 0.8 + 0.41 * sin(PI * v)), Mat.Wood, true);
  for (const v of [0.036, 0.91]) piping(s, 30, (t) => belt(t, v), 0.0043, trim);
  if (scout || maker || dwarf) {
    pouch(s, belt(0.164, 0.46), trim, 0.794, 1.043);
    pouch(s, belt(0.286, 0.53), trim, 0.69, 1.736);
    pouch(s, belt(0.738, 0.61), trim, 0.739, -1.45);
  }
  if (dwarf || maker || scout) {
    for (let i = 0; i < 3; i++) {
      const k = 0.801 + 0.043 * i;
      const a = belt(k, 0.457);
      s.group(T(...a, k * TAU, 0, -0.076 + i * 0.18), () =>
        flask(s, [0, -0.059, 0.024], 0.065, [0x39cfff, 0xf85b34, 0x93f567][i]),
      );
    }
  }
  if (mage || strong || shadow) cabochon(s, [0, 0, 0.165], 0.083, trim, glow);
  else buckle(s, [0, 0, 0.159], 0.11, 0.075, trim);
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
      0.11 * size * cos(q) - 0.036 + layer * 0.032 + front * lip * (v - 0.5) + 0.028 * cos(a * 3) * (1 - v);
    return [side * (x - 0.033 * v + 0.016), y, z];
  };
  const plates = strong || shadow ? 3 : 2;
  for (let layer = 0; layer < plates; layer++) {
    const base = layer === plates - 1 ? main : layer ? metal : shade;
    const c = scout ? (layer ? main : hide) : dwarf ? (layer ? hide : leather) : base;
    s.patch(
      24,
      8,
      (u, v) => plate(u, v, layer),
      (_u, v) => tint(c, 0.73 + 0.27 * sin(PI * v) + 0.16 * v),
      scout || dwarf ? Mat.Wood : Mat.Metal,
    );
    piping(
      s,
      24,
      (t) => plate(t, 0.015, layer),
      layer === plates - 1 ? 0.009 : 0.006,
      layer === plates - 1 ? trim : gilded ? rim : tan,
    );
    if (s.detail && layer === plates - 1) {
      piping(s, 24, (t) => plate(t, 0.102, layer), 0.0025, trim);
      for (const j of [0.22, 0.367, 0.49, 0.632, 0.778]) bolt(s, plate(j, 0.128, layer), 0.008, trim);
    }
  }
  if (a.armor === 2 || a.armor === 3) {
    s.group(T(0, 0, 0, 0, 0, 0, size, size * (dwarf ? 1.28 : 1), size), () => {
      if (a.armor === 2) thornCrown(s, p, side);
      else millGear(s, p, side);
    });
    return;
  }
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
  const {
    strong,
    mage,
    slim,
    light,
    shadow,
    dwarf,
    maker,
    scout,
    dark,
    main,
    trim,
    rim,
    metal,
    skin,
    shade,
    glow,
  } = p;
  const w = strong ? 0.232 : mage ? 0.179 : slim ? 0.184 : dwarf ? 0.221 : 0.206;
  const waist = slim ? 0.132 : dwarf ? 0.18 : 0.157;
  const chest = strong ? 0.161 : slim ? 0.151 : 0.148;
  const torso: Cut[] = [
    [-0.099, 0.159, 0.124],
    [-0.038, 0.171, 0.129],
    [0.029, waist + 0.011, 0.113],
    [0.114, waist, 0.108],
    [0.193, waist + 0.028, 0.123],
    [0.241, w * 0.9, chest * 0.953, 0.012],
    [0.306, w, chest, 0.011],
    [0.365, w * 0.978, chest * 0.886, 0.002],
    [0.408, w * 0.934, 0.115, -0.006],
    [0.461, 0.079, 0.086],
  ];
  shape(
    s,
    torso,
    (u, v) => tint(light ? leather : dark, 0.87 + 0.11 * abs(cos(u * TAU * 9)) - 0.12 * cos(v * 32 + u * 5)),
    Mat.Cloth,
    24,
  );
  const n = slim ? 0.832 : 0.924;
  shape(
    s,
    [
      [0.383, 0.091, 0.083],
      [0.484, 0.067 * n, 0.059, 0.009],
      [0.561, 0.062 * n, 0.055, 0.017],
      [0.632, 0.066, 0.059, 0.021],
    ],
    (u, v) => tint(skin, 0.733 + 0.158 * sin(PI * v) + 0.023 * sin(TAU * 5 * u)),
    Mat.Skin,
    24,
  );
  // Layered breastplate or a fitted sleeveless doublet.
  const cuirass = (u: number, v: number): V => {
    const a = u * TAU;
    const center = max(0, cos(a));
    const [y, rx, rz, z] = seam(torso, mix(0.35, 0.983, v));
    const seamLine = sin(v * PI) ** 1.39;
    const centerDip = (strong ? 0.072 : mage ? 0.087 : 0.043) * center ** 3;
    const chestSeam = slim ? 0.021 * seamLine * center * 0.5 * (1 - cos(a * 7)) : 0;
    const detail = light ? 0.005 * sin(a * 12 - 0.261 * v) : 0.006 * cos(a * 6);
    return [
      (rx + 0.018 + detail) * sin(a),
      y - centerDip * (1 - v) ** 2 - 0.032 * center ** 9 * v,
      z + cos(a) * (rz + 0.011 + detail) + chestSeam + 0.024 * center ** 7,
    ];
  };
  const polished = strong || mage || shadow;
  const cloth = maker ? hide : scout ? blend(dark, hide, 0.58) : dwarf ? blend(main, leather, 0.4) : main;
  s.patch(
    40,
    14,
    cuirass,
    (u, v) => tint(cloth, 0.823 + 0.157 * sin(v * PI) + 0.061 * cos(TAU * u * 8)),
    polished ? Mat.Metal : Mat.Cloth,
    true,
  );
  if (polished) {
    const plate = (u: number, v: number, j: number): V => {
      const a = u * TAU;
      const front = max(0, cos(a));
      return [
        (0.169 + 0.013 * j) * sin(a),
        0.018 + 0.046 * j + 0.054 * v + 0.068 * abs(sin(a)),
        (0.142 + 0.019 * j) * cos(a) + 0.012 * front ** 6,
      ];
    };
    for (let j = 0; j < 3; j++) {
      s.patch(
        24,
        4,
        (u, v) => plate(u, v, j),
        (_u, v) => tint(j === 2 ? main : shade, 0.6 + 0.42 * sin(PI * v)),
        Mat.Metal,
        true,
      );
      piping(s, 20, (t) => plate(t, 0.074, j), 0.0045, j === 2 ? trim : metal);
    }
  }
  for (const v of [0.026, 0.91]) piping(s, 30, (t) => cuirass(t, v), 0.0076, polished ? trim : tan);
  for (const side of sides) {
    const line = (u: number, t: number): V => {
      const v = 0.097 + 0.76 * t;
      const k = 0.011 + 0.144 * t + 0.031 * (u - 0.5);
      const pos = cuirass(side * k, v);
      return sum(pos, [side * 0.015, 0.012, 0.013]);
    };
    if (polished) {
      const meander: V[] = [];
      for (let i = 0; i < 7; i++) meander.push(line(0.5, i / 6));
      flute(s, meander, (t) => 0.011 + 0.013 * sin(PI * t), trim, Mat.Brass, 0.62);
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
        [side * 0.102, -0.019, 0.121],
        [side * 0.154, 0.115, 0.086],
        [side * 0.158, 0.247, 0.158],
        [side * 0.152, 0.385, 0.121],
        [side * 0.138, 0.423, 0.04],
      ];
      tab(s, line, dwarf ? 0.081 : 0.059, hide, tan);
      s.group(T(...line[2], side * 0.617), () => buckle(s, [0, 0.034, 0.014], 0.077, 0.047, trim));
      if (s.detail) for (let j = 0; j < 4; j++) bolt(s, curve(line, 0.185 + 0.143 * j), 0.0047, trim);
    }
  }
  if (strong || mage || shadow) {
    cabochon(s, cuirass(0, 0.697), 0.087, trim, glow);
    const sash = shadow ? dark : strong ? 0xb62b32 : main;
    const collar = (u: number, v: number): V => {
      const a = u * TAU,
        t = sin(a);
      const r = 0.127 + 0.043 * (1 - v) + 0.014 * cos(a * 3 + v * 1.24);
      const pleat = 0.012 * sin(PI * 3 * v + cos(a) * 2);
      return [
        (r + pleat) * t,
        0.38 + 0.139 * v - 0.083 * max(0, cos(a)) ** 2.5 + 0.017 * sin(a * 4 + v),
        (r + 0.047 + pleat) * cos(a) + 0.022,
      ];
    };
    s.patch(
      35,
      12,
      collar,
      (u, v) => tint(sash, 0.902 + 0.167 * sin(PI * 3 * v + cos(u * TAU) * 2)),
      Mat.Cloth,
      true,
    );
    s.patch(
      35,
      6,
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
          [-0.273 - i * 0.073, 0.31, p.caped ? -0.205 : -0.282],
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
      const ry = 0.143 + 0.02 * cos(v * TAU) - 0.014 * v;
      return [
        x * (ry + 0.014),
        0.341 + 0.173 * v - 0.042 * max(0, z) ** 2 + sin(a * 3 + v) * 0.009,
        z * ry + 0.01,
      ];
    };
    s.patch(
      39,
      9,
      roll,
      (u, v) => tint(c, 0.88 + 0.147 * cos(v * PI * 2) + 0.066 * sin(5 * u * TAU)),
      Mat.Wood,
      true,
    );
    s.patch(
      39,
      6,
      (u, v) => lerp(roll(u, 1), [0.047 * sin(u * TAU), 0.474, 0.044 * cos(u * TAU) + 0.009], v),
      (u, v) => tint(c, 0.666 - 0.322 * v + 0.051 * sin(u * TAU * 4)),
      Mat.Cloth,
      true,
    );
    piping(s, 38, (t) => roll(t, 0.973), 0.0041, tan, Mat.Wood);
    if (maker) {
      const clasp = (t: number): V => sum(roll(0.011 + 0.168 * t, 0.719), [0.007, 0, 0.009]);
      flute(s, [clasp(0), clasp(0.32), clasp(0.751), clasp(1)], 0.014, leather, Mat.Wood, 0.661);
      s.group(T(...clasp(0.517), 0.661, 0.021, 0.141), () => buckle(s, [0, 0, 0.006], 0.059, 0.046, trim));
    }
    if (maker || scout) {
      const path: V[] = [
        [0.133, 0.054, 0.107],
        [0.071, 0.175, 0.174],
        [-0.036, 0.268, 0.209],
        [-0.147, 0.387, 0.124],
        [-0.162, 0.45, 0.013],
      ];
      tab(s, path, 0.063, scout ? hide : leather, tan);
      s.group(T(...path[2], 0, 0, 0.75), () => buckle(s, [0, 0, 0.011], 0.068, 0.052, trim));
      for (let i = 0; i < 4; i++) {
        const w = curve(path, 0.211 + 0.059 * i);
        s.group(T(...w, 0.26, 0.23, 0.811), () => {
          s.cylinder([0, 0, 0.022], 0.012, 0.068, trim, Mat.Brass, 7);
          s.cylinder([0, 0.041, 0.022], 0.012, 0.018, maker ? 0x6ad2dc : rim, Mat.Crystal, 7, 0.003);
        });
      }
    }
  }
}

function kit(s: Sculpt, p: Palette, a: Appearance) {
  const { strong, mage, scout, dwarf, shadow, maker, main, trim, rim, glow, metal, shade } = p;
  if (strong) {
    // Leave room under the shield for the tail when the wearer leans back.
    const vented = p.caped && a.species === 3;
    const y = vented ? 0.216 : 0.141;
    const z = p.caped ? backDepth(y) - 0.081 : -0.239;
    s.group(T(0, y, z, PI, p.caped ? -backPitch : 0, -0.165, vented ? 0.76 : 0.86), () => {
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
  if (maker) {
    s.box([0, 0.222, -0.163], [0.331, 0.342, 0.17], leather, Mat.Wood, 0.047);
    s.box([0, 0.214, -0.228], [0.273, 0.302, 0.113], main, Mat.Metal, 0.036);
    s.box([0, 0.358, -0.19], [0.371, 0.077, 0.19], hide, Mat.Wood, 0.032);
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
  if (scout) {
    const y = 0.183;
    const z = p.caped ? backDepth(y) - 0.118 : -0.192;
    s.group(T(0.034, y, z, 0, p.caped ? backPitch : 0.026, -0.588), () => {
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
    s.oval([0, 0.212, -0.232], [0.194, 0.231, 0.184], 0x367967, Mat.Metal, 15, 9);
    s.oval([0, 0.206, -0.299], [0.157, 0.19, 0.127], glow, Mat.Crystal, 15, 9);
    s.cylinder([0, 0.43, -0.271], 0.091, 0.066, trim, Mat.Brass, 10);
    s.cylinder([0, 0.481, -0.271], 0.069, 0.046, wood, Mat.Wood, 8);
    for (const y of [0.068, 0.218, 0.348]) s.hoop([0, y, -0.27], y > 0.12 ? 0.173 : 0.154, 0.017, trim);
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
export function heroModel(
  s: Sculpt,
  a: Appearance,
  id: number,
  pose: HandPose = id === 1 ? 'spell' : 'grip',
) {
  const p = palette(a, id);
  s.bind(J.head, () => head(s, a, id));
  s.bind(J.torso, () => {
    coat(s, p);
    kit(s, p, a);
  });
  cape(s, a, p);
  s.bind(J.belt, () => tassets(s, p));
  s.bind(J.device, () => {
    if (p.maker) {
      s.group(T(0, 0, 0, 0, PI * 0.5), () => {
        cog(s, O, 0.113, p.trim, 12);
        s.cylinder(O, 0.033, 0.036, p.glow, Mat.Light, 8);
      });
    } else if (p.mage || a.armor === 11 || a.armor === 15) {
      for (let i = 0; i < 4; i++) {
        const k = (TAU * i) / 4;
        s.crystal([sin(k) * 0.447, 0.066 * cos(k), cos(k) * 0.447], 0.031, 0.126, p.glow);
      }
    }
  });
  for (const side of sides) {
    const left = side < 0;
    s.bind(left ? J.armourL : J.armourR, () => pauldron(s, p, side, a));
    arms(s, p, side, pose);
    s.bind(left ? J.thighL : J.thighR, () => thigh(s, p, side));
    s.bind(left ? J.shinL : J.shinR, () => greave(s, p, side));
    s.bind(left ? J.footL : J.footR, () => boot(s, p, side));
  }
  if (a.species === 3)
    s.bind(J.tail, () => {
      // Curve through the vent below the point of the Vanguard's shield.
      const path: V[] = a.cape
        ? [
            [0, 0, -0.116],
            p.strong ? [0, -0.29, -0.21] : [0, -0.119, -0.311],
            [0.04, p.strong ? -0.31 : -0.23, -0.514],
            [0.115, -0.186, -0.776],
            [0.16, -0.062, -0.892],
          ]
        : [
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
