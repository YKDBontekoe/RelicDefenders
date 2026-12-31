import { SpeciesId, BodyId } from '../../../../packages/progression/catalog';
import { FacilityId } from '../../../../packages/content/facilities';
import {
  Mat,
  O,
  PI,
  T,
  TAU,
  abs,
  blend,
  color,
  cos,
  max,
  mix,
  sides,
  sin,
  sum,
  tint,
  type Sculpt,
  type V,
} from '../core/sculpt';
import { flute, piping, seam, shape, strand, tab, type Cut } from './tailor';
import { head } from './faces';
import { setting, plume } from '../core/relief';

import { J } from './costumes';
import { type CastMember } from './portraits';
import { arc, bolt, cog, cream, ink, iron, steel } from './weapons';
import { veiledHead, sealCharm } from './vesper';
import { props } from '../world/instruments';

// The service rig has its own tool sockets. The hero device slot is free
// for the hem while the upper courses remain anchored at the belt.
export const coatHem = J.device;

const hide = 0x663827;
const cordovan = 0x411e22;
const linen = 0xffe6bb;
const gold = 0xe7b566;
const sand = 0xaf6b3b;

interface Livery {
  id: number;
  dye: number;
  velvet: number;
  lining: number;
  trim: number;
  hair: number;
  skin: number;
  iris: number;
  seam: number;
  cuff: number;
  mantle: number;
  shirt: number;
  shoulders: number;
  waist: number;
  slim: boolean;
  metal: boolean;
  stocky: boolean;
  fur: boolean;
}
function palette(a: CastMember): Livery {
  const { appearance: v, id } = a;
  const dye = color(v.dye);
  const stocky = v.body === BodyId.Broad,
    slim = v.body === BodyId.Slender;
  const trim = color(v.trim),
    seam = blend(dye, ink, 0.61),
    lining = blend(dye, 0xf8c87a, 0.37);
  const shirt = [
    0x21365b,
    color(v.skin),
    0x906797,
    0x443451,
    0x5c253a,
    0xd3c79c,
    0x602630,
    0x61768a,
    0x263e79,
    0xffdcad,
    0x855a3a,
    0x8c4c30,
    0x221429,
    0xdbc294,
  ][id];
  return {
    id,
    dye,
    lining,
    velvet: blend(dye, cordovan, 0.31),
    seam,
    trim,
    hair: color(v.hairColor),
    skin: v.species === SpeciesId.Construct ? blend(trim, iron, 0.41) : color(v.skin),
    iris: color(v.eyes),
    shoulders: stocky ? 0.219 : slim ? 0.184 : 0.195,
    waist: stocky ? 0.178 : slim ? 0.128 : 0.149,
    cuff: [
      dye,
      0x552c25,
      0x4b2757,
      trim,
      0xffd69a,
      0x71412c,
      dye,
      0x34445d,
      dye,
      0xb05a34,
      0xcc7740,
      0x784426,
      0x382139,
      0x8e532b,
    ][id],
    mantle: [
      0x283470,
      0x542a24,
      0x654272,
      dye,
      0x8e2220,
      0x649755,
      0xb65938,
      0x496688,
      0x2d4376,
      dye,
      0x183e3c,
      0x357d81,
      0x241733,
      0x205d51,
    ][id],
    shirt,
    slim,
    metal: v.species === SpeciesId.Construct,
    stocky,
    fur: v.species === SpeciesId.Beastfolk,
  };
}
/** A tiny front-facing jewel, coin or fastening, turned to the local surface. */
function clasp(s: Sculpt, p: V, r: number, c: number, glass = 0, angle = 0) {
  if (glass) return s.group(T(...p, angle), () => setting(s, O, r * 1.13, c, glass, 6));
  s.group(T(...p, angle, PI / 2), () => {
    s.lathe(
      O,
      [
        [-r * 0.37, r * 0.76],
        [-r * 0.176, r],
        [r * 0.157, r],
        [r * 0.367, r * 0.832],
      ],
      c,
      Mat.Brass,
      10,
      true,
    );
  });
}
function chain(s: Sculpt, a: V, b: V, fall: number, r: number, c: number) {
  const n = s.detail ? 12 : 5;
  const path = (t: number): V => [
    mix(a[0], b[0], t),
    mix(a[1], b[1], t) - fall * sin(t * PI),
    mix(a[2], b[2], t) + 0.026 * sin(t * PI),
  ];
  piping(s, n, path, r, c);
  if (s.detail > 1)
    for (let i = 0; i < n; i++) {
      const p = path(i / n);
      s.oval(p, [r * 1.711, r * 1.426, r * 1.339], c, Mat.Brass, 7, 5);
    }
}

function smithApron(s: Sculpt, p: Livery, profile: Cut[]) {
  const { skin, shoulders: r, trim } = p;
  // The split apron and its reinforced straps sit proud of the linen.
  shape(
    s,
    [
      [0.339, r, 0.139],
      [0.383, r * 0.925, 0.139, -0.004],
      [0.425, 0.139, 0.108],
      [0.476, 0.064, 0.063, 0.011],
    ],
    (_u, v) => tint(skin, 0.74 + 0.201 * v),
    Mat.Skin,
    20,
  );
  s.patch(
    18,
    9,
    (u, v) => {
      const a = (u - 0.5) * (1.901 - 0.74 * v);
      const [y, rx, rz, z] = seam(profile, 0.203 + v * 0.551);
      return [sin(a) * (rx + 0.027), y + 0.025 * cos(a * 3) * v * v, z + cos(a) * (rz + 0.021)];
    },
    (u, v) => tint(hide, 0.841 + 0.159 * cos(u * 21 + 0.32 * v)),
    Mat.Wood,
  );
  for (const d of sides) {
    const h: V = [d * 0.101, 0.355, 0.154];
    tab(
      s,
      [
        [d * 0.154, 0.397, -0.132],
        [d * 0.133, 0.444, 0.016],
        [d * 0.113, 0.417, 0.108],
        h,
        [d * 0.091, 0.279, 0.184],
      ],
      0.043,
      cordovan,
      sand,
    );
    clasp(s, h, 0.018, trim, 0, d * 0.282);
  }
  tab(
    s,
    [
      [-0.081, 0.241, 0.179],
      [-0.042, 0.231, 0.186],
      [0.046, 0.237, 0.184],
      [0.094, 0.25, 0.171],
    ],
    0.017,
    sand,
    trim,
  );
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.031;
    s.rod([x, 0.234, 0.182], [x + 0.013, 0.268 + i * 0.009, 0.197], 0.005, steel, Mat.Metal, 0.003);
  }
}

function coatLapels(s: Sculpt, p: Livery, profile: Cut[]) {
  const { id, trim, metal, dye, lining, velvet } = p;
  const runic = id === FacilityId.RuneLaboratory;
  const cravat =
    id === FacilityId.GreatHall || id === FacilityId.ArcaneLibrary || id === FacilityId.Marketplace;
  const lapel = id === FacilityId.Marketplace ? dye : id === FacilityId.PortalChamber ? 0x2f7092 : p.mantle;
  const placket =
    id === FacilityId.Marketplace || id === FacilityId.TrophyHall || id === FacilityId.GreatHall
      ? linen
      : id === FacilityId.Vault
        ? 0xd5833e
        : lining;
  const undercoat = (u: number, v: number, extra = 0, padding = 0): V => {
    const a = (u - 0.5) * (0.065 + 0.96 * v) + extra;
    const [y, rx, rz, z] = seam(profile, 0.207 + v * 0.699);
    const breast = 0.024 * sin(PI * v) ** 3;
    return [sin(a) * (rx + 0.022 + padding), y, z + cos(a) * (rz + 0.026 + breast + padding)];
  };
  s.patch(
    14,
    14,
    (u, v) => undercoat(u, v),
    (u, v) => tint(placket, 0.833 + 0.142 * sin(7 * PI * u + v)),
    metal ? Mat.Metal : Mat.Cloth,
  );
  for (const d of sides) {
    const lapelEdge = (u: number, v: number): V => {
      const angle = 0.19 + 0.194 * v + 0.107 * sin(PI * v);
      return undercoat(d > 0 ? 1 : 0, v, d * (angle * u - 0.017), 0.006 * (0.702 + 0.421 * sin(PI * u)));
    };
    s.patch(5, 14, lapelEdge, (u) => tint(lapel, 0.814 + 0.278 * sin(PI * u)), Mat.Cloth);
    for (const k of [0.017, 0.981]) piping(s, 17, (v) => lapelEdge(k, v), 0.003, trim);
    if (id === FacilityId.ArcaneLibrary || id === FacilityId.PortalChamber || metal)
      piping(s, 17, (v) => lapelEdge(0.693, v), 0.004, velvet, Mat.Cloth);
    if (id === FacilityId.GreatHall || id === FacilityId.TrophyHall || id === FacilityId.Vault)
      for (let i = 0; i < 4; i++) {
        const y = 0.112 + i * 0.041;
        const z = 0.127 + 0.043 * (i / 3);
        clasp(s, [d * (0.059 + i * 0.013), y, z], 0.008, trim, 0, 0.201 * d);
      }
  }
  if (cravat) {
    for (let i = 0; i < 3; i++) {
      const y = 0.36 + 0.044 * i;
      const z = 0.193 - 0.024 * i;
      const bow = (u: number, v: number): V => {
        const a = (0.51 - u) * 2.592,
          w = 0.069 - i * 0.006;
        return [
          sin(a) * w * (0.873 + 0.179 * v),
          y - 0.047 * cos(a) + 0.045 * v,
          z - 0.04 * (1 - cos(a)) + 0.024 * sin(u * PI * 7) ** 2,
        ];
      };
      s.patch(16, 3, bow, (u, v) => tint(placket, 0.746 + 0.131 * sin(PI * 7 * u) + v * 0.117), Mat.Cloth);
    }
  }
  clasp(s, [0, 0.381, 0.191], 0.027, trim, runic ? arc : id === FacilityId.Marketplace ? 0xee385f : p.iris);
}

function coatCollar(s: Sculpt, p: Livery, profile: Cut[], plated: boolean) {
  const { id, trim, seam: shade, metal } = p;
  const lapels =
    id !== FacilityId.TrainingGrounds && id !== FacilityId.Armory && id !== FacilityId.DefenseWorkshop;
  const c = metal
    ? trim
    : id === FacilityId.TrainingGrounds
      ? 0xd4ac84
      : id === FacilityId.Marketplace
        ? linen
        : shade;
  const collarHeight = metal
    ? 0.531
    : id === FacilityId.GreatHall || id === FacilityId.ArcaneLibrary || id === FacilityId.PortalChamber
      ? 0.518
      : 0.486;
  // Turned collar with a high back and dipped front.
  const roll = (u: number, v: number): V => {
    const a = u * TAU,
      front = cos(a);
    return [
      sin(a) * (0.133 - 0.035 * v),
      mix(0.399, collarHeight, v) - 0.03 * max(0, front) ** 3 + 0.019 * max(0, -front),
      0.007 + front * (0.126 - 0.035 * v),
    ];
  };
  s.patch(24, 5, roll, (_u, v) => tint(c, 0.871 + 0.183 * sin(PI * v)), plated ? Mat.Metal : Mat.Cloth, true);
  piping(s, 23, (t) => roll(t, 0.973), metal ? 0.009 : 0.004, trim);
  if (lapels) coatLapels(s, p, profile);
}

function coat(s: Sculpt, p: Livery) {
  const { id, dye, trim, skin, waist: w, shoulders: r, slim, stocky, metal } = p;
  const runic = id === FacilityId.RuneLaboratory,
    plated = metal || id === FacilityId.Armory;
  const chest = slim ? 0.159 : stocky ? 0.167 : 0.143;
  const profile: Cut[] = [
    [-0.058, w - 0.016, 0.092],
    [-0.036, w, 0.104],
    [0.006, w + 0.002, 0.11],
    [0.094, w + 0.003, 0.11],
    [0.166, w + 0.024, 0.116],
    [0.236, r * 0.914, chest * 0.902, 0.013],
    [0.298, r, chest, 0.012],
    [0.356, r * 1.018, chest * 0.931],
    [0.417, r * 0.901, 0.116, -0.005],
    [0.461, 0.079, 0.077, 0.009],
    [0.473, 0.047, 0.046, 0.006],
  ];
  const main =
    id === FacilityId.Blacksmith
      ? 0x653328
      : id === FacilityId.Armory
        ? 0x465575
        : id === FacilityId.Marketplace
          ? 0x892d48
          : dye;
  const jacket = (u: number, v: number, p: V) => {
    const t = cos(u * TAU),
      pattern = cos(v * 43 + u * 23);
    const scallop = 0.06 * pattern * (1 - Math.exp(-max(0, p[1]) * 0.39));
    return tint(
      main,
      0.868 + 0.143 * abs(t) + 0.042 * sin(9 * TAU * u + v * 0.697) + scallop - 0.063 * cos(v * 31),
    );
  };
  shape(s, profile, jacket, plated ? Mat.Metal : Mat.Cloth, 28, ([x, y, z], a, v) => {
    const d = cos(a),
      breast = slim ? 0.009 * max(0, d) ** 4 * (1 - cos(a * 7)) * max(0, sin((v - 0.41) * PI * 2.7)) : 0;
    return [x, y, z + breast];
  });
  const n = slim ? 0.81 : 1;
  shape(
    s,
    [
      [0.373, 0.094, 0.086],
      [0.444, 0.084 * n, 0.064, 0.009],
      [0.488, 0.064 * n, 0.056, 0.013],
      [0.548, 0.061 * n, 0.054, 0.019],
      [0.648, 0.063 * n, 0.058, 0.018],
    ],
    (_u, v) => tint(skin, 0.716 + 0.169 * v),
    metal ? Mat.Brass : Mat.Skin,
    20,
  );
  if (id === FacilityId.Blacksmith) smithApron(s, p, profile);
  else coatCollar(s, p, profile, plated);
  if (id === FacilityId.TrainingGrounds) {
    const red = 0x822526;
    for (let i = 0; i < 3; i++) {
      const scarf = (u: number, v: number): V => {
        const a = TAU * u,
          t = i / 2,
          sz = 0.116 + 0.033 * t;
        const edge = 0.031 * sin(a + i * 0.616) - 0.014 * cos(2 * a);
        return [sin(a) * sz, 0.487 + edge - 0.038 * i - 0.058 * v, 0.007 + cos(a) * (0.129 + t * 0.04)];
      };
      s.patch(24, 5, scarf, (_u, v) => tint(red, 0.71 + 0.361 * sin(PI * v)), Mat.Cloth, true);
      if (i === 2) piping(s, 24, (u) => scarf(u, 0.963), 0.007, trim);
    }
  }
  if (id === FacilityId.GreatHall) {
    // Braided aiguillette, two decorated shoulder epaulettes, and three service medals.
    for (let i = 0; i < 3; i++) {
      const a: V = [-0.197, 0.393, 0.097],
        b: V = [-0.068, 0.397, 0.151];
      chain(s, a, b, 0.052 + i * 0.029, 0.005, trim);
      const x = 0.091 + 0.024 * i,
        y = 0.281 + 0.006 * i,
        z = 0.192 - 0.017 * i;
      s.group(T(x, y, z, 0.508, 0, 0), () => {
        s.box(O, [0.022, 0.042, 0.005], [0xad3140, 0x265d79, 0x3e456c][i], Mat.Cloth);
        s.box([0, 0.021, 0.002], [0.023, 0.008, 0.005], trim, Mat.Brass);
        clasp(s, [0, -0.026, 0], 0.012, trim, i ? 0 : 0xc53745);
      });
    }
  } else if (
    id === FacilityId.ArcaneLibrary ||
    id === FacilityId.PortalChamber ||
    id === FacilityId.RuneLaboratory
  ) {
    // Constellations trace the yoke and rise up the back.
    for (const d of sides) {
      for (let i = 0; i < 2; i++)
        chain(s, [d * 0.141, 0.371, 0.139], [0, 0.352, 0.211], 0.037 + 0.036 * i, 0.003, trim);
      if (s.detail)
        for (let i = 0; i < 7; i++) {
          const a = i / 6,
            x = d * (0.024 + 0.134 * a),
            y = 0.26 + 0.104 * sin(a * PI);
          const z = -0.142 + 0.028 * a;
          s.crystal([x, y, z], 0.008, 0.026, trim, Mat.Brass);
          if (i > 0)
            s.rod(
              [x, y, z],
              [d * (0.024 + (0.134 * (i - 1)) / 6), 0.26 + 0.104 * sin(((i - 1) / 6) * PI), z - 0.004],
              0.0023,
              trim,
              Mat.Brass,
            );
        }
    }
    if (runic) {
      s.group(T(0, 0.274, 0.193, 0, PI / 2), () => {
        cog(s, O, 0.061, trim, 8);
        s.crystal([0, 0.011, 0], 0.034, 0.073, arc);
      });
      for (let i = 0; i < 3; i++) s.crystal([0, 0.092 + 0.041 * i, 0.141 + 0.009 * i], 0.012, 0.03, p.iris);
    }
  } else if (id === FacilityId.TrainingGrounds) {
    for (const d of sides)
      tab(
        s,
        [
          [d * 0.139, 0.41, 0.026],
          [d * 0.131, 0.356, 0.128],
          [d * 0.051, 0.279, 0.196],
          [-d * 0.124, 0.133, 0.149],
          [-d * 0.128, 0.039, 0.127],
        ],
        0.067,
        0x521e23,
        0xe29d5e,
      );
    for (let i = -1; i <= 1; i++)
      s.lathe(
        [0, 0.04 * i + 0.04, 0],
        [
          [-0.024, w + 0.047, 0.148],
          [0.024, w + 0.044, 0.151],
        ],
        i === 0 ? 0xc14628 : 0x961f20,
        Mat.Cloth,
        18,
        true,
        false,
      );
    for (const d of sides)
      for (let i = 0; i < 3; i++) {
        const k = i * 0.187;
        s.group(
          T(d * (0.088 - 0.026 * i), 0.377 - 0.012 * i, 0.156 + 0.011 * i, -d * k, 0, d * (0.25 + 0.13 * i)),
          () => s.crystal(O, 0.013, 0.067, cream, Mat.Paint),
        );
      }
  } else if (id === FacilityId.PetSanctuary) {
    const c = 0x8faa3d;
    for (const d of sides) {
      chain(s, [d * 0.113, 0.414, 0.09], [0, 0.289, 0.207], 0.026, 0.004, trim);
      if (s.detail)
        for (let i = 0; i < 4; i++) {
          const t = i * 0.014;
          strand(
            s,
            [
              [d * (0.088 + t), 0.441, 0.061],
              [d * (0.119 + t), 0.398, 0.107],
              [d * (0.143 + t), 0.342 + t, 0.111],
            ],
            0.018,
            tint(c, 0.926 + 0.089 * i),
            [0, 0, 1],
            0.32,
            Mat.Leaf,
          );
        }
    }
    s.oval([0, 0.269, 0.211], [0.027, 0.04, 0.027], trim, Mat.Brass, 10, 7);
    s.oval([0, 0.29, 0.211], [0.032, 0.023, 0.032], hide, Mat.Wood, 10, 6);
    s.rod([0, 0.297, 0.211], [0.012, 0.32, 0.231], 0.004, trim, Mat.Brass);
  } else if (id === FacilityId.Armory) {
    for (let i = 0; i < 3; i++) {
      const skirt = (u: number, v: number): V => {
        const a = (u - 0.5) * 2.436;
        const c = cos(a);
        return [
          sin(a) * (0.185 + 0.018 * i - 0.011 * v),
          0.062 + 0.089 * i + 0.108 * v - 0.054 * c,
          0.031 + c * (0.131 + 0.027 * i + 0.013 * v),
        ];
      };
      s.patch(18, 5, skirt, (_u, v) => tint(blend(steel, dye, 0.46), 0.743 + 0.163 * v), Mat.Metal);
      piping(s, 18, (u) => skirt(u, 0.098), 0.005, trim);
    }
    const knot: V = [0.037, 0.309, 0.231];
    for (const d of sides)
      tab(
        s,
        [[0.156 * d, 0.452, 0.024], [0.137 * d, 0.386, 0.134], [0.121 * d, 0.322, 0.187], knot],
        0.043,
        hide,
        trim,
      );
    clasp(s, knot, 0.031, trim, 0x409bd8);
  } else if (id === FacilityId.Vault) {
    for (let i = 0; i < 2; i++)
      chain(s, [-0.14, 0.287, 0.109], [0.097, 0.137, 0.129], 0.058 + 0.029 * i, 0.004, trim);
    s.group(T(0.109, 0.13, 0.136, 0.516, PI / 2), () => {
      s.cylinder(O, 0.043, 0.017, trim, Mat.Brass, 13);
      s.cylinder([0, 0.013, 0], 0.033, 0.008, linen, Mat.Paint, 13);
      for (const d of sides) s.rod([0, 0.018, 0], [d * 0.018, 0.018, 0.018 * d * d], 0.002, ink, Mat.Metal);
    });
  } else if (id === FacilityId.DefenseWorkshop) {
    for (const d of sides) {
      const h: V = [0.131 * d, 0.298, 0.143];
      tab(
        s,
        [
          [d * 0.097, 0.384, -0.137],
          [d * 0.131, 0.465, 0],
          [d * 0.14, 0.391, 0.113],
          h,
          [d * 0.068, 0.137, 0.127],
          [d * 0.021, 0.018, 0.127],
        ],
        0.047,
        hide,
        trim,
      );
      clasp(s, h, 0.017, trim);
    }
    s.group(T(-0.062, 0.224, 0.165, -0.13, PI / 2), () => cog(s, O, 0.048, trim, 8));
  }
}

function fullRobe(id: number) {
  return (
    id === FacilityId.ArcaneLibrary ||
    id === FacilityId.RuneLaboratory ||
    id === FacilityId.TrophyHall ||
    id === FacilityId.PortalChamber ||
    id === FacilityId.CursedMerchant
  );
}

const leftPouch: readonly number[] = [
  FacilityId.Outskirts,
  FacilityId.Blacksmith,
  FacilityId.ArcaneLibrary,
  FacilityId.PetSanctuary,
  FacilityId.Armory,
  FacilityId.Marketplace,
  FacilityId.DefenseWorkshop,
];
const rightPouch: readonly number[] = [
  FacilityId.GreatHall,
  FacilityId.TrainingGrounds,
  FacilityId.PetSanctuary,
  FacilityId.PortalChamber,
  FacilityId.Vault,
];
function coatSkirt(s: Sculpt, p: Livery, w: number, chest: boolean) {
  const { id, trim, seam: dark } = p;
  const long = fullRobe(id);
  const length = [
    0.444, 0.453, 0.802, 0.705, 0.291, 0.237, 0.738, 0.277, 0.813, 0.448, 0.321, 0.258, 0.819, 0.535,
  ][id];
  const c = chest ? hide : p.mantle;
  const n = s.detail ? (chest ? 20 : 48) : chest ? 9 : 20;
  const cut = (u: number, v: number): V => {
    const sweep = 1 - (1 - v) ** 5;
    const vent = long ? 0.068 + 0.5 * v : 0.12 + 0.334 * sweep + 0.772 * v;
    const a = chest ? (u - 0.5) * 2.039 : mix(vent, TAU - vent, u);
    const x = sin(a),
      z = cos(a);
    const t = abs(2 * u - 1);
    const folds = (0.014 * sin(a * 12 + 0.89 * v) + 0.011 * sin(a * 6 - v)) * v;
    const r = (long ? 0.153 : 0.041) * v + (long ? 0.045 : 0.056) * sweep + folds;
    const ragged =
      id === FacilityId.CursedMerchant ? v ** 8 * (0.035 * sin(a * 12) + 0.026 * sin(a * 17)) : 0;
    return [
      x * (w - 0.013 + r),
      0.072 + ragged - v * (length + 0.013 * sin(a * 4) + (long ? 0.049 : 0.071) * (1 - t * t)),
      z * (0.129 + r + (long ? 0.039 : 0.074) * sweep) - (long ? 0.044 : 0.065) * v + (chest ? 0.154 * v : 0),
    ];
  };
  if (long)
    shape(
      s,
      [
        [-0.781, w + 0.068, 0.207, -0.024],
        [-0.554, w + 0.054, 0.182, -0.017],
        [-0.371, w + 0.029, 0.161, -0.011],
        [-0.143, w + 0.011, 0.137],
        [0.059, w - 0.023, 0.122],
      ],
      (u, v) => tint(dark, 0.944 + 0.133 * sin(TAU * 11 * u + v)),
      Mat.Cloth,
      24,
    );
  else
    shape(
      s,
      [
        [-0.127, 0.104, 0.069],
        [-0.064, w - 0.017, 0.121],
        [0.007, w - 0.009, 0.129],
        [0.085, w - 0.023, 0.12],
      ],
      dark,
      Mat.Cloth,
      18,
    );
  const material = chest ? Mat.Leather : Mat.Cloth;
  const rows = s.detail
    ? [0, 0.067, 0.154, 0.249, 0.388, 0.503, 0.64, 0.722, 0.862]
    : [0, 0.162, 0.34, 0.61, 0.862];
  s.patch(
    n,
    rows.length - 1,
    (u, _v, _i, j) => cut(u, rows[j]),
    (u, v) => tint(c, 0.855 + 0.108 * sin(u * TAU * 12 + v) + 0.114 * sin(PI * v)),
    material,
    false,
    (_i, j) => (j < 2 ? J.belt : coatHem),
  );
  s.bind(coatHem, () => {
    // All bands share exact boundary positions with their neighbours.
    s.patch(
      n,
      s.detail ? 3 : 1,
      (u, v) => cut(u, mix(0.862, 0.926, v)),
      (u, v) => blend(dark, trim, 0.266 + 0.69 * abs(cos(u * TAU * (chest ? 4 : 12) + v * PI))),
      material,
    );
    s.patch(n, 1, (u, v) => cut(u, mix(0.926, 0.975, v)), dark, material);
    s.patch(n, 1, (u, v) => cut(u, mix(0.975, 1, v)), trim, Mat.Gilt);
    s.patch(
      n,
      1,
      (u, v) => {
        const [x, y, z] = cut(u, 1);
        return [x * (1 - 0.038 * v), y + 0.009 * v, z * (1 - 0.038 * v)];
      },
      dark,
      material,
    );
    if (s.detail) for (const edge of [0, 1]) piping(s, 13, (v) => cut(edge, v), 0.0058, trim);
  });
}

function sash(s: Sculpt, p: Livery) {
  if (fullRobe(p.id) || p.id === FacilityId.Blacksmith) return;
  const long = p.id === FacilityId.GreatHall || p.id === FacilityId.Marketplace;
  const reach = long ? 0.316 : 0.216;
  const w = long ? 0.089 : 0.07;
  const front = (u: number, v: number): V => {
    const pleat = cos(u * PI * 4 + v * 0.57) * 0.0043;
    return [
      (u * 2 - 1) * w * (0.667 + 0.333 * sin(PI * v)),
      0.053 - v * reach + v ** 4 * abs(2 * u - 1) * 0.066,
      0.147 + 0.045 * (1 - (1 - v) ** 6) + 0.089 * v + pleat - 0.011 * (u * 2 - 1) ** 2,
    ];
  };
  s.patch(8, 8, front, (u, v) => tint(p.mantle, 0.863 + 0.093 * cos(4 * PI * u + v * 0.57)), Mat.Cloth);
  for (const u of [0, 1]) piping(s, 9, (v) => front(u, v), 0.0045, p.trim);
  for (const v of [0.892, 1]) piping(s, 8, (u) => front(u, v), v === 1 ? 0.0048 : 0.0026, p.trim);
  if (!s.detail) return;
  for (const side of sides) {
    for (const q of [0.396, 0.545]) {
      const root = front(0.5 + 0.349 * side, q);
      const mid = front(0.5 + side * 0.176, q + 0.135);
      plume(
        s,
        sum(root, [0, 0, 0.006]),
        sum(mid, [0, 0, 0.009]),
        front(0.5, q + 0.196),
        0.011,
        [0, 0, 1],
        p.lining,
        p.trim,
        Mat.Gilt,
      );
    }
  }
}
function tails(s: Sculpt, p: Livery) {
  const { id, trim, stocky, metal } = p;
  const chest = id === FacilityId.Blacksmith;
  const w = stocky ? 0.208 : p.slim ? 0.172 : 0.189;
  coatSkirt(s, p, w, chest);
  sash(s, p);
  if (s.detail) {
    if (chest) {
      tab(
        s,
        [
          [-0.127, 0.011, 0.158],
          [-0.036, -0.018, 0.179],
          [0.089, -0.007, 0.161],
          [0.137, 0.006, 0.136],
        ],
        0.054,
        hide,
        sand,
      );
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.056;
        s.box([x, -0.128, 0.193], [0.043, 0.182, 0.047], cordovan, Mat.Wood, 0.008);
        s.rod([x, -0.121, 0.193], [x, -0.011, 0.204], 0.013, sand, Mat.Wood);
        s.box([x, -0.022, 0.206], [0.039, 0.021, 0.033], steel, Mat.Metal, 0.004);
      }
    }
  }
  s.lathe(
    O,
    [
      [0.025, w + 0.023, 0.173],
      [0.042, w + 0.027, 0.176],
      [0.114, w + 0.02, 0.161],
      [0.128, w + 0.011, 0.151],
    ],
    metal ? trim : cordovan,
    metal ? Mat.Brass : Mat.Wood,
    22,
    true,
  );
  s.box([0, 0.076, 0.169], [0.099, 0.074, 0.026], trim, Mat.Brass, 0.01);
  s.box([0, 0.076, 0.183], [0.071, 0.046, 0.017], p.seam, Mat.Cloth, 0.005);
  clasp(s, [0, 0.075, 0.193], 0.014, trim, metal ? p.iris : 0);
  if (!s.detail) return;
  for (const d of sides) {
    const k = d * 1.319;
    if ((d < 0 && leftPouch.includes(id)) || (d > 0 && rightPouch.includes(id))) {
      s.group(T((w + 0.012) * sin(k), 0.019, 0.164 * cos(k), k), () => {
        s.box([0, -0.013, 0.018], [0.151, 0.154, 0.087], hide, Mat.Wood, 0.019);
        s.box([0, 0.021, 0.018], [0.159, 0.078, 0.099], sand, Mat.Wood, 0.013);
        s.box([0, 0.009, 0.071], [0.031, 0.106, 0.019], cordovan, Mat.Wood, 0.004);
        clasp(s, [0, -0.024, 0.084], 0.012, trim);
      });
    } else {
      chain(s, [0.091 * d, 0.083, 0.15], [0.211 * d, 0.086, 0.049], 0.075, 0.005, trim);
      for (let j = 0; j < 3; j++)
        clasp(s, [d * (0.138 + j * 0.025), 0.092, 0.131 - j * 0.026], 0.008, trim, 0, d * 0.722);
    }
  }
}
function breeches(s: Sculpt, p: Livery, d: number) {
  const left = d < 0;
  s.bind(left ? J.thighL : J.thighR, () => {
    shape(
      s,
      [
        [-0.117, 0.052, 0.062],
        [0.059, 0.079, 0.086],
        [0.206, 0.084, 0.094, 0.003],
        [0.431, 0.079, 0.092, 0.006],
        [0.742, 0.068, 0.076],
        [0.91, 0.061, 0.065],
        [0.98, 0.053, 0.057],
        [1.063, 0.041, 0.043],
      ],
      p.seam,
      p.metal ? Mat.Metal : Mat.Cloth,
      13,
      ([x, y, z], a, v) => [x + 0.005 * sin(4 * a + 8 * v), y, z],
    );
    if (
      p.id === FacilityId.TrainingGrounds ||
      p.id === FacilityId.Armory ||
      p.id === FacilityId.DefenseWorkshop
    )
      s.lathe(
        [0, 0.438, 0],
        [
          [0, 0.091, 0.107],
          [0.116, 0.086, 0.099],
        ],
        hide,
        Mat.Wood,
        14,
        true,
        false,
      );
  });
  s.bind(left ? J.shinL : J.shinR, () => {
    const boot = p.metal ? 0x463839 : p.id === FacilityId.TrainingGrounds ? 0x482729 : 0x492626;
    s.lathe(
      O,
      [
        [-0.084, 0.048],
        [-0.026, 0.066],
        [0.071, 0.079],
        [0.201, 0.087],
        [0.414, 0.082],
        [0.663, 0.059],
        [0.855, 0.054],
        [1.013, 0.05],
      ],
      boot,
      p.metal ? Mat.Metal : Mat.Wood,
      s.detail ? 14 : 7,
      true,
    );
    for (const y of [0.129, 0.746]) {
      s.lathe(
        [0, y, 0],
        [
          [0, y > 0.5 ? 0.065 : 0.093],
          [0.066, y > 0.5 ? 0.062 : 0.086],
        ],
        y > 0.5 ? p.trim : p.cuff,
        Mat.Wood,
        11,
        true,
      );
    }
    if (p.metal || p.id === FacilityId.Armory) {
      s.oval([0, 0.073, 0.031], [0.084, 0.166, 0.064], p.metal ? p.trim : steel, Mat.Metal, 9, 6);
    } else if (p.id === FacilityId.TrainingGrounds && s.detail)
      for (let i = 0; i < 8; i++) {
        const y = 0.167 + i * 0.063;
        const r = 0.096 - (i / 8) ** 2 * 0.031;
        s.lathe(
          [0, y, 0],
          [
            [0, r],
            [0.068, r - 0.0016],
          ],
          i % 2 ? 0xbb9a6a : 0xf0cd91,
          Mat.Cloth,
          15,
          true,
          false,
        );
      }
  });
}
function legs(s: Sculpt, p: Livery, d: number) {
  // The full robe is closed from the belt to the ankles. Rigging knees and
  // cuffs underneath it pushed them through the cloth during the idle sway.
  const covered = fullRobe(p.id);
  if (!covered) breeches(s, p, d);
  s.bind(d < 0 ? J.footL : J.footR, () => {
    if (covered) s.cylinder([0, 0.075, 0], 0.049, 0.129, cordovan, Mat.Wood, 9);
    const plated = p.metal || p.id === FacilityId.Armory || p.id === FacilityId.Blacksmith;
    const rim = [0, -0.09, 0.041] as V;
    const segments = s.detail ? 18 : 10;
    s.lathe(
      rim,
      [
        [0, 0.068, 0.134],
        [0.009, 0.078, 0.146],
        [0.031, 0.077, 0.144],
      ],
      0x271827,
      Mat.Leather,
      segments,
      true,
    );
    s.lathe(
      rim,
      [
        [0.03, 0.076, 0.144],
        [0.038, 0.076, 0.144],
      ],
      plated ? p.trim : sand,
      plated ? Mat.Gilt : Mat.Leather,
      segments,
      true,
      false,
    );
    const profile: Cut[] = [
      [-0.052, 0.074, 0.142, 0.041],
      [-0.029, 0.075, 0.143, 0.04],
      [-0.009, 0.071, 0.132, 0.033],
      [0.013, 0.067, 0.091, 0.007],
      [0.054, 0.057, 0.065, -0.001],
      [0.072, 0.053, 0.053, 0],
    ];
    shape(
      s,
      profile,
      (_u, v) => tint(p.metal ? iron : cordovan, 0.86 + 0.34 * sin(v * PI)),
      p.metal ? Mat.Metal : Mat.Leather,
      segments,
    );
    if (plated) {
      const toe = (u: number, v: number): V => {
        const a = (u - 0.5) * 2.354;
        const [y, rx, rz, z] = seam(profile, v * (0.466 + 0.073 * cos(2 * a)));
        return [(rx + 0.004) * sin(a), y + 0.001, z + (rz + 0.006) * cos(a)];
      };
      s.patch(14, 5, toe, (_u, v) => blend(iron, p.trim, 0.29 + 0.31 * v), Mat.Metal);
      if (s.detail) piping(s, 14, (u) => toe(u, 1), 0.0034, p.trim);
    }
    if (s.detail)
      for (const v of [0.562, 0.657, 0.752]) {
        const [y, rx, rz, z] = seam(profile, v);
        piping(
          s,
          6,
          (t) => [rx * sin((t - 0.5) * 1.46), y + 0.002, z + (rz + 0.006) * cos((t - 0.5) * 1.46)],
          0.0035,
          sand,
          Mat.Leather,
        );
      }
  });
}
function hand(s: Sculpt, p: Livery, d: number, open: boolean) {
  const { id, skin, metal } = p;
  const glove =
    id === FacilityId.Blacksmith ||
    id === FacilityId.Armory ||
    id === FacilityId.DefenseWorkshop ||
    id === FacilityId.TrainingGrounds ||
    id === FacilityId.GreatHall;
  const c = glove ? hide : skin;
  const mat = metal ? Mat.Brass : glove ? Mat.Wood : Mat.Skin;
  if (!s.detail) {
    s.oval([0, 0, 0.009], [0.046, 0.051, 0.056], c, mat, 7, 5);
    return;
  }
  if (open) {
    const scale = p.stocky ? 1.091 : 1;
    s.group(T(0, 0, 0, 0, PI / 2, 0, scale), () => {
      s.lathe(
        O,
        [
          [-0.032, 0.029, 0.023],
          [-0.014, 0.033, 0.024],
          [0.013, 0.044, 0.024],
          [0.046, 0.048, 0.021],
          [0.068, 0.039, 0.017],
          [0.075, 0.029, 0.009],
        ],
        c,
        mat,
        15,
        true,
      );
    });
    const flesh = glove ? tint(hide, 1.176) : metal ? p.trim : blend(skin, 0xffdbac, 0.136);
    const nail = blend(skin, 0xffe6d3, 0.391);
    s.oval([-d * 0.019, 0.009, 0.027], [0.026, 0.018, 0.032], flesh, mat, 11, 7);
    for (let i = 0; i < 4; i++) {
      const k = i - 1.5,
        x = 0.0197 * k;
      const l = 0.129 - 0.014 * abs(k - 0.229),
        lift = 0.019 + 0.011 * sin(2.093 * i);
      const path: V[] = [
        [x * 0.769, 0.001, 0.038],
        [x, 0.001, 0.059],
        [x * 1.182, 0.004, l * 0.738],
        [x * 1.309, lift, l],
        [x * 1.308, lift + 0.012, l + 0.009],
      ];
      s.bind(d < 0 ? 32 : 33, () => {
        flute(
          s,
          path,
          (t) => 0.0119 - 0.0037 * t + 0.00071 * sin(3 * TAU * t),
          flesh,
          mat,
          0.969,
          [0, 1, 0],
          9,
          3,
        );
        s.oval(path[4], [0.008, 0.008, 0.008], flesh, mat, 9, 6);
        if (!glove && !metal)
          s.group(T(...path[3], k * 0.12, -0.618), () =>
            s.oval([0, -0.007, 0.006], [0.006, 0.002, 0.009], nail, Mat.Skin, 8, 5),
          );
        if (i === 2)
          s.group(T(...path[2], 0.109 * k, 0.867), () => s.hoop(O, 0.0097, 0.0025, p.trim, Mat.Brass, 12, 5));
      });
    }
    const thumb: V[] = [
      [-d * 0.021, 0.003, 0.011],
      [-d * 0.044, 0.008, 0.021],
      [-d * 0.061, 0.026, 0.043],
      [-d * 0.052, 0.037, 0.059],
    ];
    flute(s, thumb, (t) => 0.017 - 0.007 * t, flesh, mat, 1, [0, 1, 0], 10, 3);
    s.oval(thumb[3], [0.01, 0.01, 0.01], flesh, mat, 9, 6);
    if (!glove && !metal) s.oval([-d * 0.058, 0.043, 0.059], [0.006, 0.005, 0.009], nail, Mat.Skin, 8, 5);
    return;
  }
  s.oval([0, 0, -0.012], [0.049, 0.057, 0.044], c, mat, 11, 6);
  for (let i = 0; i < 4; i++) {
    const y = 0.034 - i * 0.023;
    flute(
      s,
      [
        [0.034 * d, y, -0.021],
        [0.042 * d, y, 0.019],
        [0.022 * d, y, 0.053],
        [-0.019 * d, y, 0.051],
        [-0.034 * d, y, 0.029],
      ],
      (t) => 0.0121 - 0.0031 * t,
      tint(c, 1.132),
      mat,
      0.922,
      [0, 1, 0],
      6,
      2,
    );
  }
  flute(
    s,
    [
      [0, 0.047, -0.034],
      [-0.037 * d, 0.036, -0.007],
      [-0.036 * d, 0.013, 0.024],
      [-0.023 * d, 0.022, 0.041],
    ],
    (v) => 0.016 - 0.005 * v,
    c,
    mat,
  );
  if (glove || metal) {
    s.oval([0.017 * d, 0, -0.042], [0.037, 0.048, 0.021], p.cuff, Mat.Metal, 9, 5);
    clasp(s, [0.044 * d, 0.006, -0.039], 0.011, p.trim, 0, d * 1.931);
  }
}

function forearmGuard(s: Sculpt, p: Livery, wide: boolean) {
  const { id, trim, metal } = p;
  if (wide) {
    s.lathe(
      [0, 0.858, 0],
      [
        [0, 0.054],
        [0.023, 0.053],
        [0.103, 0.046],
        [0.134, 0.043],
      ],
      trim,
      Mat.Brass,
      12,
      true,
    );
    const cut = (u: number, v: number): V => {
      const a = TAU * u,
        r = 0.068 + 0.084 * v * v;
      return [sin(a) * r, 0.044 + v * (0.749 + 0.111 * cos(a)), cos(a) * r];
    };
    s.patch(18, 5, cut, (u, v) => tint(p.mantle, 0.743 + 0.182 * sin(6 * TAU * u + v)), Mat.Cloth, true);
    for (const v of [0.878, 0.984]) piping(s, 18, (u) => cut(u, v), 0.005, trim);
  } else if (
    id === FacilityId.Marketplace ||
    id === FacilityId.PetSanctuary ||
    id === FacilityId.TrainingGrounds
  ) {
    const n = id === FacilityId.TrainingGrounds ? 8 : 3;
    for (let i = 0; i < n; i++) {
      const k = i / n,
        r = 0.076 - 0.032 * k;
      s.lathe(
        [0, 0.151 + k * 0.704, 0],
        [
          [0, r],
          [0.719 / n, r - 0.024 / n],
        ],
        id === FacilityId.TrainingGrounds ? (i % 2 ? 0xe6bf8f : linen) : i === 1 ? p.cuff : trim,
        id === FacilityId.TrainingGrounds ? Mat.Cloth : Mat.Brass,
        12,
        true,
        false,
      );
    }
  } else {
    const mat = metal || id === FacilityId.Armory ? Mat.Metal : Mat.Wood;
    s.lathe(
      O,
      [
        [0.167, 0.073],
        [0.223, 0.081],
        [0.484, 0.072],
        [0.751, 0.056],
        [0.885, 0.054],
      ],
      p.cuff,
      mat,
      12,
      true,
      false,
    );
    for (const y of [0.189, 0.281, 0.797]) {
      const r = y > 0.6 ? 0.059 : 0.084;
      s.lathe(
        [0, y, 0],
        [
          [0, r],
          [0.048, r - 0.004],
        ],
        trim,
        Mat.Brass,
        11,
        true,
        false,
      );
    }
  }
}

const openLeftHand: readonly number[] = [
  FacilityId.GreatHall,
  FacilityId.ArcaneLibrary,
  FacilityId.RuneLaboratory,
  FacilityId.TrainingGrounds,
  FacilityId.PetSanctuary,
  FacilityId.PortalChamber,
  FacilityId.Marketplace,
  FacilityId.Vault,
];
const openRightHand: readonly number[] = [
  FacilityId.ArcaneLibrary,
  FacilityId.RuneLaboratory,
  FacilityId.PetSanctuary,
  FacilityId.TrophyHall,
  FacilityId.Armory,
  FacilityId.PortalChamber,
  FacilityId.Marketplace,
  FacilityId.DefenseWorkshop,
];
function arms(s: Sculpt, p: Livery, d: number) {
  const left = d < 0;
  const { id, trim, shirt, metal, stocky } = p;
  const bare = id === FacilityId.Blacksmith || id === FacilityId.TrainingGrounds;
  const puff =
    id === FacilityId.Marketplace || id === FacilityId.PetSanctuary || id === FacilityId.TrophyHall;
  const wide =
    id === FacilityId.ArcaneLibrary || id === FacilityId.PortalChamber || id === FacilityId.RuneLaboratory;
  s.bind(left ? J.left : J.right, () => {
    const profile: Cut[] = [
      [-0.232, 0.008, 0.007],
      [-0.19, 0.058, 0.052],
      [-0.11, 0.085, 0.081],
      [0.067, 0.106, 0.096],
      [0.283, 0.089, 0.084],
      [0.448, 0.084, 0.076],
      [0.623, 0.077, 0.074],
      [0.859, 0.056, 0.061],
      [1.114, 0.053, 0.054],
    ];
    const size = stocky ? 1.142 : wide ? 1.026 : 0.894;
    const sleeve: Cut[] = [
      [-0.232, 0.008, 0.007],
      [-0.207, 0.042, 0.049],
      [-0.144, 0.077, 0.071],
      [-0.083, 0.091, 0.088],
      [0.025, 0.112, 0.099],
      [0.149, 0.122, 0.11],
      [0.229, 0.128, 0.116],
      [0.311, 0.116, 0.111],
      [0.414, 0.102, 0.099],
      [0.458, 0.104, 0.094],
      [0.598, 0.096, 0.091],
      [0.741, 0.089, 0.083],
      [0.784, 0.093, 0.083],
      [0.857, 0.064, 0.067],
      [1.018, 0.056, 0.055],
    ];
    const muscle: Cut[] = [
      [-0.227, 0.01, 0.01],
      [-0.202, 0.04, 0.043],
      [-0.163, 0.066, 0.059],
      [-0.098, 0.089, 0.079],
      [-0.011, 0.099, 0.094],
      [0.093, 0.103, 0.096],
      [0.217, 0.096, 0.091],
      [0.282, 0.088, 0.083],
      [0.397, 0.084, 0.078],
      [0.486, 0.088, 0.08],
      [0.588, 0.089, 0.078],
      [0.726, 0.075, 0.069],
      [0.891, 0.062, 0.063],
      [1.107, 0.054, 0.057],
    ];
    const pattern = puff ? sleeve : bare ? muscle : profile;
    const gather = (v: number, a: number) =>
      size *
      (1 +
        (puff
          ? 0.059 * sin(10 * a + v * 1.74) + 0.031 * sin(v * 43 + a * 3.1)
          : bare
            ? 0
            : 0.043 * sin(23 * v + 3 * a)));
    shape(
      s,
      pattern,
      (u, v) =>
        tint(
          bare ? p.skin : shirt,
          0.919 + 0.064 * sin(v * PI) + (bare ? 0 : 0.082 * sin(10 * TAU * u + v * 1.74)),
        ),
      bare ? Mat.Skin : metal ? Mat.Metal : Mat.Cloth,
      puff ? 31 : 21,
      ([x, y, z], a, v) => {
        const r = gather(v, a);
        return [x * r, y, z * r];
      },
    );
    if (puff) {
      const stitch = (u: number, v: number): V => {
        const a = TAU * u,
          [y, rx, rz] = seam(sleeve, v),
          q = 0.005 + gather(v, a);
        return [sin(a) * rx * q, y, cos(a) * rz * q];
      };
      for (const v of [0.429, 0.474, 0.884])
        piping(s, 32, (u) => stitch(u, v), v > 0.8 ? 0.005 : 0.003, v > 0.44 ? p.cuff : trim);
      if (s.detail)
        for (let i = 0; i < 10; i++) {
          const u = i * 0.1 + 0.024;
          piping(
            s,
            9,
            (t) => stitch(u - t * 0.018, 0.468 + 0.407 * t),
            0.0014,
            blend(trim, linen, 0.512),
            Mat.Cloth,
          );
        }
    }
    if (bare) {
      s.lathe(
        [0, 0.367, 0],
        [
          [0, 0.112, 0.104],
          [0.136, 0.104, 0.096],
        ],
        p.cuff,
        Mat.Wood,
        15,
        true,
        false,
      );
      for (let i = 0; i < 6; i++)
        bolt(s, [0.111 * sin((i * TAU) / 6), 0.428, 0.104 * cos((i * TAU) / 6)], 0.009, trim);
      if (id === FacilityId.TrainingGrounds)
        for (let i = 0; i < 3; i++)
          s.lathe(
            [0, 0.541 + 0.103 * i, 0],
            [
              [0, 0.099 - i * 0.006],
              [0.062, 0.097 - i * 0.006],
            ],
            p.hair,
            Mat.Fur,
            12,
            true,
            false,
          );
    }
    if (puff || id === FacilityId.DefenseWorkshop) {
      s.lathe(
        [0, 0.812, 0],
        [
          [0, 0.073 * size],
          [0.029, 0.089 * size],
          [0.113, 0.077 * size],
          [0.158, 0.071 * size],
        ],
        p.cuff,
        Mat.Wood,
        13,
        true,
        false,
      );
      s.lathe(
        [0, 0.846, 0],
        [
          [0, 0.089 * size],
          [0.026, 0.087 * size],
        ],
        trim,
        Mat.Brass,
        12,
        true,
        false,
      );
    }
  });
  if (!bare && !puff) {
    s.bind(left ? J.armourL : J.armourR, () => {
      const hard = id === FacilityId.GreatHall || id === FacilityId.Armory || metal;
      const shoulder = hard ? blend(p.dye, steel, 0.232) : p.mantle;
      const cap = (u: number, v: number): V => {
        const a = TAU * u,
          t = sin((0.002 + v * 0.617) * PI) ** 0.86;
        return [sin(a) * t * 0.126, 0.095 - 0.142 * v * v + 0.024 * d * sin(a) * v, cos(a) * t * 0.126];
      };
      s.patch(23, 9, cap, (_u, v) => tint(shoulder, 1.118 - 0.297 * v), hard ? Mat.Metal : Mat.Cloth, true);
      piping(s, 23, (u) => cap(u, 0.969), 0.008, trim);
      if (hard) piping(s, 23, (u) => cap(u, 0.682), 0.005, trim);
      if (id === FacilityId.GreatHall && s.detail)
        for (let j = 0; j < 12; j++) {
          const t = j / 11;
          const a = cap(d * t * 0.531, 1);
          const b = sum(a, [d * (0.03 + 0.032 * sin(PI * t)), -0.063 - 0.021 * sin(t * PI), 0.003]);
          s.rod(a, b, 0.006, j % 2 ? trim : gold, Mat.Brass, 0.008, 6);
        }
      if (id === FacilityId.Armory || metal) {
        for (let i = -1; i <= 1; i++) s.crystal([d * 0.092, 0.056, 0.048 * i], 0.021, 0.067, trim, Mat.Brass);
      }
    });
  }
  s.bind(left ? J.foreL : J.foreR, () => {
    const c =
      bare || id === FacilityId.PetSanctuary || id === FacilityId.Marketplace
        ? p.skin
        : id === FacilityId.DefenseWorkshop
          ? hide
          : shirt;
    s.lathe(
      O,
      [
        [-0.139, 0.035],
        [-0.034, 0.061],
        [0.172, 0.069],
        [0.336, 0.068],
        [0.617, 0.051],
        [0.852, 0.039],
        [0.944, 0.034],
      ],
      c,
      bare ? Mat.Skin : metal ? Mat.Metal : Mat.Cloth,
      12,
      true,
    );
    // A rounded cuff closes both sides of the elbow and wrist through a full bend.
    s.oval([0, 0, 0], [0.061, 0.193, 0.06], c, metal ? Mat.Metal : bare ? Mat.Skin : Mat.Cloth, 11, 6);
    s.oval(
      [0, 0.932, 0],
      [0.039, 0.109, 0.039],
      id === FacilityId.Blacksmith ||
        id === FacilityId.Armory ||
        id === FacilityId.DefenseWorkshop ||
        id === FacilityId.GreatHall
        ? hide
        : p.skin,
      metal ? Mat.Brass : Mat.Skin,
      11,
      6,
    );
    s.lathe(
      [0, 0.861, 0],
      [
        [0, 0.047],
        [0.041, 0.049],
        [0.071, 0.048],
        [0.096, 0.041],
      ],
      metal ? trim : p.cuff,
      metal ? Mat.Brass : Mat.Wood,
      16,
      true,
    );
    s.lathe(
      [0, 0.913, 0],
      [
        [0, 0.05],
        [0.017, 0.05],
      ],
      trim,
      Mat.Brass,
      16,
      true,
      false,
    );
    forearmGuard(s, p, wide);
  });
  const open = (left ? openLeftHand : openRightHand).includes(id);
  s.bind(left ? J.handL : J.handR, () => hand(s, p, d, open));
}

/** The distant silhouette swaps facial topology for a handful of broad shapes. */
function distant(s: Sculpt, p: Livery) {
  s.oval([0, -0.008, 0.006], [0.089, 0.117, 0.091], p.skin, p.metal ? Mat.Brass : Mat.Skin, 9, 6);
  if (!p.metal && p.id !== FacilityId.TrophyHall)
    s.oval([0, 0.069, -0.031], [0.103, 0.079, 0.117], p.hair, Mat.Fur, 9, 5);
  if (p.id === FacilityId.Blacksmith || p.id === FacilityId.TrophyHall)
    s.crystal([0, -0.108, 0.069], 0.116, 0.277, p.hair, Mat.Fur);
  if (p.fur) for (const d of sides) s.crystal([d * 0.077, 0.096, 0], 0.05, 0.17, p.skin, Mat.Fur);
  if (p.id === FacilityId.ArcaneLibrary || p.id === FacilityId.PortalChamber)
    s.oval([0, -0.061, -0.092], [0.107, 0.194, 0.069], p.hair, Mat.Fur, 9, 5);
  for (const d of sides)
    s.bind(J.eyes, () => {
      s.oval(
        [0.032 * d, 0, 0.095],
        [0.013, 0.009, 0.005],
        p.metal ? p.iris : blend(p.iris, ink, 0.77),
        p.metal ? Mat.Light : Mat.Cornea,
        7,
        4,
      );
      s.oval([0.032 * d + 0.003, 0.003, 0.1], [0.0023, 0.0023, 0.0012], linen, Mat.Paint, 5, 3);
    });
}
export function staffModel(s: Sculpt, a: CastMember, withTools = true) {
  const p = palette(a);
  if (!withTools) {
    p.mantle = blend(p.mantle, p.dye, 0.67);
    p.shirt = blend(p.shirt, p.dye, 0.33);
  }
  s.bind(J.head, () => {
    if (a.id === FacilityId.CursedMerchant) veiledHead(s);
    else if (s.detail)
      head(s, a.appearance, withTools && a.id === FacilityId.DefenseWorkshop ? 2 : 0, a.id, withTools);
    else distant(s, p);
  });
  s.bind(J.torso, () => coat(s, p));
  s.bind(J.belt, () => tails(s, p));
  for (const side of sides) {
    legs(s, p, side);
    arms(s, p, side);
  }
  if (p.fur)
    s.bind(J.tail, () => {
      const path: V[] = [
        [0, 0, -0.061],
        [0, -0.234, -0.351],
        [0.256, -0.32, -0.471],
        [0.473, -0.219, -0.576],
        [0.572, -0.041, -0.488],
      ];
      flute(
        s,
        path,
        (t) => 0.057 * (1 - 0.921 * t ** 6),
        (_u, v) => (v > 0.838 ? cream : sin(v * TAU * 7) > 0.24 ? p.hair : p.skin),
        Mat.Fur,
        0.87,
        [0, 1, 0],
        12,
        4,
        0.09,
      );
    });
  if (withTools && a.id === FacilityId.CursedMerchant) sealCharm(s);
  else if (withTools) props(s, a.id, p.dye, p.trim);
}
