import { stallScene } from './cursed-stall';
import { DefenseId, WeaponId } from '../../../../packages/content/ids';
import { FacilityId } from '../../../../packages/content/facilities';
import type { Director } from '../core/camera';
import type { Stage, Environment } from '../core/pipeline';
import type { Region } from './regions';
import type { View } from '../core/api';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  sin,
  cos,
  abs,
  hypot,
  sides,
  at,
  sum,
  sub,
  random,
  point,
  lerp,
  clamp,
  tint,
  blend,
} from '../core/sculpt';
import {
  arc,
  brass,
  cream,
  edge,
  ink,
  wood,
  steel,
  iron,
  cog,
  bolt,
  ember,
  shield,
  weaponModel,
  elements,
  flask,
} from '../actors/weapons';
import { contact, fire, band, halo, mote, lantern } from './ambient';
import { oak, tuft, banner } from './landscape';
import { chest } from './shrines';
import { ogee, gateYaw, keepGate } from './architecture';
import { drawTower } from '../defenses/fortifications';
import { actor } from '../actors/actors';
import { attendant } from './people';
import { townsfolk, squareClock } from './townsfolk';
import { gardens } from './gardens';
import { castle } from '../../../../packages/content/castle';
import { castleHall } from './castle-hall';
import { frontage } from './guildhalls';
import { activity } from './workdays';
import { exhibitTower } from './exhibits';
import { drawPet } from '../companions/companions';
import { bench, brazier, gemStand, decorate, runeModel, runeCircle } from './decorations';
import { strand } from '../actors/tailor';

type Fortress = Extract<View, { mode: 'mission' }>;
const woods = [0x4c2b27, 0x75422d, 0xaf6241];
const electrum = 0xd7b16e;
const scroll = 0xf5dfb3;
const labels = [
  0x37589f, 0x923732, 0x6d459d, 0x543499, 0x7d3245, 0x2a846c, 0x904120, 0x3e598e, 0x147690, 0x932e57,
  0x755137, 0x50687b,
];
const lights = [
  0xffd376, 0xff6a23, 0xb87eff, 0x9873ff, 0xff8a59, 0x86fc89, 0xffbf5c, 0x7ed2ff, 0x62fcf3, 0xff8375,
  0xffde63, 0x87edff,
];
const safe = (level: number) => clamp(Math.floor(level), 0, 3);
function hallmark(s: Sculpt, id: number, light: number) {
  // A different silhouette above each door, readable through the haze.
  const stroke = (...points: [number, number][]) =>
    s.line(
      points.map(([x, y]) => [x, y, 0]),
      0.043,
      light,
      Mat.Light,
      6,
    );
  const disk = (x: number, y: number, r: number) =>
    s.rod([x, y, 0.011], [x, y, -0.021], r, light, Mat.Light, r, 14);
  const wheel = (r: number) =>
    s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, r, 0.038, light, Mat.Light, 16, 5));
  switch (id) {
    case FacilityId.GreatHall:
      stroke(
        [-0.239, -0.171],
        [-0.317, 0.164],
        [-0.126, 0.04],
        [0, 0.273],
        [0.126, 0.04],
        [0.317, 0.164],
        [0.239, -0.171],
        [-0.239, -0.171],
      );
      stroke([-0.181, -0.264], [0.181, -0.264]);
      break;
    case FacilityId.Blacksmith:
      s.group(T(0, 0, 0, 0, 0, -0.637), () => {
        s.box([0, 0.164, 0], [0.502, 0.164, 0.099], light, Mat.Light, 0.041);
        stroke([0, -0.32], [0, 0.171]);
      });
      break;
    case FacilityId.ArcaneLibrary:
      for (const d of sides)
        stroke([0, -0.221], [0, 0.16], [0.257 * d, 0.241], [0.257 * d, -0.153], [0, -0.221]);
      break;
    case FacilityId.RuneLaboratory:
      stroke([0, 0.308], [-0.24, 0], [0, -0.31], [0.24, 0], [0, 0.308]);
      disk(0, 0, 0.074);
      break;
    case FacilityId.TrainingGrounds:
      wheel(0.237);
      disk(0, 0, 0.067);
      stroke([0, 0], [0.319, 0.311]);
      break;
    case FacilityId.PetSanctuary:
      disk(0, -0.104, 0.154);
      for (const d of sides) {
        disk(d * 0.116, 0.171, 0.071);
        disk(d * 0.251, 0.051, 0.056);
      }
      break;
    case FacilityId.TrophyHall:
      stroke(
        [-0.181, 0.251],
        [0.181, 0.251],
        [0.126, -0.031],
        [0, -0.106],
        [-0.126, -0.031],
        [-0.181, 0.251],
      );
      for (const d of sides)
        stroke([d * 0.173, 0.168], [d * 0.294, 0.171], [d * 0.266, 0.026], [d * 0.143, -0.019]);
      stroke([0, -0.106], [0, -0.28]);
      stroke([-0.139, -0.289], [0.139, -0.289]);
      break;
    case FacilityId.Armory:
      stroke(
        [0, -0.293],
        [-0.217, -0.082],
        [-0.231, 0.222],
        [0, 0.299],
        [0.231, 0.222],
        [0.217, -0.082],
        [0, -0.293],
      );
      stroke([0, 0.201], [0, -0.148]);
      break;
    case FacilityId.PortalChamber:
      wheel(0.256);
      stroke([-0.16, 0], [0.15, 0]);
      stroke([0, 0.149], [0, -0.15]);
      break;
    case FacilityId.Marketplace:
      stroke([-0.232, 0.141], [0.232, 0.141], [0.276, -0.227], [-0.276, -0.227], [-0.232, 0.141]);
      stroke([-0.176, 0.149], [0, 0.312], [0.176, 0.149]);
      break;
    case FacilityId.Vault:
      wheel(0.267);
      disk(0, 0.086, 0.093);
      stroke([0, 0.086], [0, -0.142]);
      break;
    case FacilityId.DefenseWorkshop:
      s.group(T(0, 0, 0, 0, PI / 2), () => cog(s, O, 0.31, light, 8));
      disk(0, 0, 0.063);
      break;
  }
}
/** Local +Z faces the court. The walls and posts share the exact footprint
 * of the authoritative alcove solids. The backs stay clear of all exits. */
function shell(s: Sculpt, r: Region, w: number, overhead: boolean, gate: boolean) {
  const x = w * 0.5 - 0.39;
  if (!gate) s.box([0, 2.15, -4.55], [w, 4.3, 2.9], tint(r.stone, 0.81), Mat.Masonry, 0.071);
  s.box([0, 0.011, 0.451], [w, 0.073, 7.049], r.road, Mat.Ground, 0.026);
  s.box([0, 0.061, 3.947], [w, 0.026, 0.162], r.trim, Mat.Stone, 0.006);
  s.box([0, 0.058, 3.818], [w, 0.027, 0.049], brass, Mat.Brass, 0.01);
  if (!gate) s.box([0, 0.232, -3.016], [w, 0.435, 0.229], r.trim, Mat.Stone, 0.061);
  s.box([0, 3.99, -3.051], [w, 0.326, 0.218], woods[0], Mat.Wood, 0.041);
  s.box([0, 3.813, -2.974], [w, 0.062, 0.091], electrum, Mat.Brass, 0.017);
  for (const d of sides) {
    s.group(T(x * d, 0, 3.59), () => {
      s.box([0, 2.15, 0], [0.78, 4.3, 0.82], r.stone, Mat.Masonry, 0.084);
      for (const y of [0.22, 0.508, 3.588, 3.941]) {
        const a = y < 0.51 ? 0.98 : 0.912;
        s.box(
          [0, y, 0],
          [a, y === 0.22 ? 0.457 : y > 3.9 ? 0.527 : 0.139, a + 0.056],
          r.trim,
          Mat.Stone,
          0.061,
        );
        s.box([0, y + 0.116, 0], [a - 0.056, 0.044, a + 0.019], brass, Mat.Brass, 0.017);
      }
      s.box([0, 2.058, 0.41], [0.432, 2.946, 0.042], r.roof, Mat.Wood, 0.021);
      s.box([0, 2.057, 0.438], [0.198, 2.673, 0.034], r.cloth, Mat.Cloth, 0.019);
      for (const k of sides)
        s.box([0.193 * k, 2.058, 0.439], [0.046, 2.74, 0.048], r.metal, Mat.Brass, 0.008);
      s.rod([0, 2.927, 0.404], [0, 2.944, 0.798], 0.041, iron, Mat.Metal);
      lantern(s, [0, 2.544, 0.789], r.light, 1.336);
    });
    s.box([x * d, 2.157, -3.06], [0.686, 4.263, 0.421], r.stone, Mat.Stone, 0.041);
    s.box([x * d, 3.984, 0.122], [0.446, 0.486, 6.482], woods[1], Mat.Wood, 0.052);
    for (const z of [-2.939, 3.38]) {
      s.rod([d * x, 2.978, z], [d * (x - 1.153), 4.238, z], 0.13, woods[1], Mat.Wood, 0.14, 6);
      s.rod([d * x, 3.211, z], [d * x, 4.123, z + (z > 0 ? -1.071 : 0.973)], 0.112, woods[1], Mat.Wood);
    }
    for (const z of [-2.264, -0.592, 1.072, 2.747]) {
      s.box([d * x, 4.031, z], [0.492, 0.566, 0.091], iron, Mat.Metal, 0.017);
      bolt(s, [d * x, 3.719, z], 0.073, electrum);
    }
    if (w > 8) {
      banner(s, [d * (x - 0.702), 3.619, -2.919], 0, r.cloth, 2.334, 1.148, electrum);
      s.rod([d * (x - 0.702), 3.668, -3.13], [d * (x - 0.702), 3.668, -2.89], 0.053, wood, Mat.Wood);
    }
  }
  if (!overhead) {
    s.box([0, 4.067, 3.615], [w, 0.499, 0.668], woods[0], Mat.Wood, 0.043);
    s.box([0, 4.149, 3.915], [w, 0.111, 0.184], woods[2], Mat.Wood, 0.019);
    s.box([0, 4.213, 4.067], [w + 0.294, 0.122, 0.118], r.metal, Mat.Brass, 0.014);
    for (const z of [-2.647, -1.293, 0.028, 1.352, 2.738])
      s.box([0, 4.18, z], [w, 0.239, 0.131], woods[0], Mat.Wood, 0.023);
    for (const d of sides) {
      s.box([d * x, 4.371, 3.823], [0.87, 0.633, 0.592], r.roof, Mat.Wood, 0.092);
      s.group(T(d * x, 4.535, 4.126, 0, 0, PI / 4), () => {
        s.box(O, [0.414, 0.414, 0.153], brass, Mat.Brass, 0.043);
        s.box([0, 0, 0.077], [0.307, 0.307, 0.088], r.cloth, Mat.Cloth, 0.009);
      });
    }
  }
}
function service(s: Sculpt, i: number, w: number, level: number, overhead: boolean) {
  const c = labels[i],
    light = lights[i];
  const levelMetal = level === 0 ? 0xab7955 : level === 1 ? steel : level === 2 ? brass : edge;
  s.box([0, 0.064, 0.339], [2.491, 0.026, 6.081], c, Mat.Cloth, 0.018);
  for (const d of sides) {
    s.box([d * 1.092, 0.078, 0.339], [0.048, 0.008, 6.074], electrum, Mat.Cloth);
    s.box([d * 1.186, 0.078, 0.339], [0.018, 0.008, 6.074], electrum, Mat.Cloth);
  }
  for (let j = 0; j < 21; j++)
    for (const d of sides) {
      const x = (j / 20 - 0.5) * 2.381;
      s.box([x, 0.07, 0.339 + d * 3.072], [0.049, 0.011, 0.113], electrum, Mat.Cloth);
    }
  s.ring([0, 0.084, 0.524], 0.781, 0.017, electrum, Mat.Brass, 28);
  s.ring([0, 0.084, 0.524], 0.646, 0.037, electrum, Mat.Brass, 24);
  s.group(T(0, 0.091, 0.524, 0, -PI / 2), () => hallmark(s, i, electrum));
  for (const side of sides) {
    if (!overhead) {
      if (i !== 7)
        s.group(T(side * w * 0.214, 3.977, 4.036), () => {
          const width = w * 0.39;
          s.box([0, 0.012, 0], [width, 0.352, 0.071], c, Mat.Cloth, 0.019);
          for (const d of sides) s.box([0, d * 0.157, 0.041], [width, 0.036, 0.048], levelMetal, Mat.Brass);
          for (let n = 0; n < 9; n++) {
            const x = width * ((n + 0.5) / 9 - 0.5);
            s.tri(
              [x - width / 18, -0.147, 0.01],
              [x + width / 18, -0.147, 0.01],
              [x, n % 2 ? -0.25 : -0.357, 0.021],
              c,
              Mat.Cloth,
            );
          }
        });
      for (let j = 0; j < level; j++)
        s.crystal([side * (0.941 + j * 0.326), 4.445, 4.098], 0.091, 0.336, light);
    }
  }
  if (overhead) return;
  s.group(T(0, 4.137, 4.158), () => {
    s.rod([0, 0, -0.219], [0, 0, 0.01], 0.779, levelMetal, Mat.Brass, 0.704, 8);
    s.rod([0, 0, 0.013], [0, 0, 0.091], 0.589, tint(c, 0.617), Mat.Metal, 0.61, 8);
    s.group(T(0, 0, 0.112, 0, PI / 2), () => s.hoop(O, 0.544, 0.019, levelMetal, Mat.Brass, 8, 5));
    s.group(T(0, 0, 0.154, 0, 0, 0, 1.268), () => hallmark(s, i, light));
  });
}
function rack(s: Sculpt, c: number, n = 3) {
  s.box([0, 0.117, 0], [2.231, 0.226, 0.491], woods[1], Mat.Wood, 0.032);
  for (const x of [-0.93, 0.93]) {
    s.box([x, 0.942, -0.106], [0.112, 1.872, 0.139], woods[0], Mat.Wood, 0.027);
    s.cylinder([x, 1.891, -0.106], 0.093, 0.167, brass, Mat.Brass, 6, 0.037);
  }
  for (const y of [0.273, 1.118, 1.696]) {
    s.box([0, y, -0.143], [2.061, 0.124, 0.091], woods[1], Mat.Wood, 0.02);
    s.box([0, y, -0.091], [2.003, 0.045, 0.042], brass, Mat.Brass, 0.009);
  }
  for (let j = 0; j < n; j++) {
    const x = (j - (n - 1) * 0.5) * 0.443;
    s.group(T(x, 0.623, 0.104, 0, 0, -0.123), () => {
      s.group(T(0, 1.081, -0.138), () => s.hoop(O, 0.082, 0.022, iron, Mat.Metal, 8, 4));
      if (j === 0 || j === n - 1)
        s.group(T(0, 0.07, 0, 0, 0, 0, 0.812), () =>
          weaponModel(s, j ? WeaponId.Scythe : WeaponId.Greatsword),
        );
      else {
        s.rod([0, -0.369, 0], [0, 1.384, 0], 0.033, wood, Mat.Wood, 0.028, 8);
        s.rod([0, 0.347, 0], [0, 0.563, 0], 0.051, c, Mat.Cloth);
        s.rod([0, 1.046, 0], [0, 1.118, 0], 0.051, brass, Mat.Brass);
        s.crystal([0, 1.343, 0], 0.092, 0.462, steel, Mat.Metal, 4);
      }
    });
  }
}
function benchTable(s: Sculpt, width: number, c: number) {
  s.box([0, 0.863, 0], [width, 0.158, 0.913], woods[0], Mat.Wood, 0.032);
  for (let i = 0; i < 4; i++)
    s.box(
      [0, 0.968, (i - 1.5) * 0.249],
      [width + 0.096, 0.127, 0.241],
      i % 2 ? wood : woods[1],
      Mat.Wood,
      0.024,
    );
  for (const d of sides) {
    const x = d * (width * 0.5 - 0.163);
    for (const j of sides) {
      s.box([x, 0.423, j * 0.297], [0.183, 0.846, 0.193], woods[1], Mat.Wood, 0.037);
      s.box([x, 0.143, j * 0.297], [0.219, 0.113, 0.221], iron, Mat.Metal, 0.016);
      bolt(s, [x, 0.869, j * 0.467], 0.053, brass);
    }
  }
  s.box([0, 0.571, 0.377], [width - 0.58, 0.493, 0.152], c, Mat.Wood, 0.052);
  s.box([0, 0.571, 0.463], [width - 0.871, 0.321, 0.095], woods[0], Mat.Wood, 0.047);
  s.box([0, 0.571, 0.514], [width - 1.043, 0.249, 0.039], c, Mat.Cloth, 0.027);
}
function petals(s: Sculpt, p: V, c: number) {
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    s.oval(sum(p, [sin(a) * 0.045, 0.019, cos(a) * 0.045]), [0.022, 0.028, 0.021], c, Mat.Leaf, 5, 4);
  }
  s.oval(sum(p, [0, 0.019, 0]), [0.032, 0.036, 0.032], cream, Mat.Leaf, 6, 3);
}
function planter(s: Sculpt, p: V, r: Region, accent: number, seed: number) {
  s.group(T(...p), () => {
    s.lathe(
      O,
      [
        [0, 0.274],
        [0.079, 0.315],
        [0.183, 0.304],
        [0.504, 0.423],
        [0.608, 0.463],
        [0.633, 0.439],
      ],
      0x9e4e30,
      Mat.Stone,
      11,
    );
    s.hoop([0, 0.497, 0], 0.411, 0.033, brass);
    s.hoop([0, 0.608, 0], 0.454, 0.036, brass);
    s.cylinder([0, 0.614, 0], 0.412, 0.041, woods[0], Mat.Stone, 11);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39 + seed;
      const d = 0.341 + 0.157 * sin(i * 1.4);
      const end: V = [d * sin(a), 0.97 + 0.331 * cos(i), d * cos(a)];
      strand(
        s,
        [[0, 0.612, 0], sum(lerp([0, 0.612, 0], end, 0.611), [0, 0.162, 0]), end],
        0.139,
        i % 2 ? r.tree : tint(r.tree, 1.44),
        [0, 1, 0],
        0.25,
        Mat.Leaf,
      );
      if (i % 2 === 0) petals(s, end, accent);
    }
  });
}
function stainedGlass(s: Sculpt, c: number, accent: number) {
  s.group(T(0, 2.39, -2.934, 0, PI / 2), () => {
    s.cylinder(O, 1.362, 0.196, ink, Mat.Stone, 16);
    s.hoop([0, 0.113, 0], 1.28, 0.071, electrum, Mat.Brass, 22);
    s.hoop([0, 0.114, 0], 1.118, 0.017, accent, Mat.Light, 22);
    s.hoop([0, 0.126, 0], 0.543, 0.026, brass, Mat.Brass, 16);
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      s.group(T(0, 0.124, 0, a), () => {
        const center: V = [0, 0.031, 0.398],
          peak: V = [0, 0.011, 1.078];
        for (const d of sides) {
          const m: V = [0.175 * d, 0.026, 0.735];
          s.tri(center, m, peak, i % 3 ? c : tint(accent, 0.711), Mat.Crystal);
          s.rod(center, m, 0.013, electrum, Mat.Brass, 0.013, 4);
          s.rod(m, peak, 0.012, electrum, Mat.Brass, 0.014, 4);
        }
      });
    }
  });
}
function greatHall(s: Sculpt, c: number, light: number) {
  stainedGlass(s, c, light);
  s.group(T(0, 0.092, -1.972), () => {
    for (let j = 0; j < 3; j++)
      s.box(
        [0, 0.084 + j * 0.167, 0],
        [2.932 - 0.286 * j, 0.169, 1.821 - 0.264 * j],
        0x8c8190,
        Mat.Stone,
        0.037,
      );
    s.box([0, 0.652, 0], [1.403, 0.33, 1.119], woods[0], Mat.Wood, 0.042);
    s.box([0, 0.878, 0.043], [1.219, 0.271, 1.023], 0x973733, Mat.Cloth, 0.099);
    s.box([0, 1.657, -0.497], [1.178, 1.989, 0.193], woods[0], Mat.Wood, 0.074);
    s.box([0, 1.752, -0.387], [0.927, 1.741, 0.151], 0xa8312e, Mat.Cloth, 0.061);
    for (const d of sides) {
      const x = d * 0.59;
      s.box([x, 1.653, -0.491], [0.161, 2.272, 0.186], brass, Mat.Brass, 0.048);
      s.box([x, 0.972, 0.331], [0.167, 0.531, 0.197], brass, Mat.Brass, 0.026);
      s.box([x, 1.245, 0.071], [0.228, 0.191, 1.139], woods[1], Mat.Wood, 0.041);
      s.box([x, 1.256, 0.631], [0.186, 0.144, 0.069], brass, Mat.Brass, 0.031);
      s.crystal([x, 2.828, -0.491], 0.119, 0.342, light);
      for (let i = 0; i < 5; i++) bolt(s, [x * 0.579, 1.173 + i * 0.313, -0.298], 0.044, brass);
      s.group(T(d * 2.417, 0, 0.31, -d * 0.327), () => brazier(s, light));
      s.group(T(d * 3.715, 0, 0.61, -d * 1.068), () => bench(s, c));
    }
    s.group(T(0, 2.299, -0.269, 0, 0, 0, 0.517), () => hallmark(s, 0, edge));
  });
}

function blacksmith(s: Sculpt, c: number) {
  s.group(T(0, 0.068, -2.613), () => {
    s.box([0, 0.288, 0.093], [3.047, 0.58, 1.121], ink, Mat.Masonry, 0.066);
    s.box([0, 0.611, 0.124], [3.264, 0.156, 1.195], steel, Mat.Stone, 0.035);
    s.box([0, 2.348, -0.094], [2.603, 3.719, 0.657], ink, Mat.Masonry, 0.058);
    s.group(T(0, 0.616, 0.529, 0, 0, 0, 1.073), () => ogee(s, 1.877, 0.912, 0.581, 0x77514c, 0xa26b58));
    s.box([0, 3.188, 0.286], [2.698, 0.261, 0.913], woods[0], Mat.Wood, 0.029);
    for (const d of sides) {
      s.box([d * 0.951, 3.608, 0.347], [0.207, 1.251, 0.143], iron, Mat.Metal, 0.021);
      s.box([d * 1.584, 1.813, 0.23], [0.412, 3.696, 0.741], c, Mat.Masonry, 0.032);
      s.rod([d * 1.471, 0.567, 0.483], [d * 1.471, 3.181, 0.483], 0.113, steel, Mat.Metal);
      for (const y of [0.913, 2.589, 2.931])
        s.cylinder([d * 1.471, y, 0.483], 0.157, 0.179, brass, Mat.Brass, 9);
    }
    for (let i = 0; i < 36; i++) {
      const k = i * 2.39;
      s.oval(
        [sin(k) * 0.887, 0.751 + 0.057 * cos(i), 0.48 + cos(k) * 0.162],
        [0.157, 0.098, 0.171],
        i % 4 ? 0x362b2d : ember,
        i % 4 ? Mat.Stone : Mat.Hot,
        6,
        3,
        false,
      );
    }

    for (const d of sides) s.group(T(d * 2.968, 0, 0.833, -d * 0.214), () => rack(s, c));
  });
}
function shelf(s: Sculpt, seed: number) {
  const rng = random(seed);
  s.box([0, 1.632, -0.258], [2.231, 3.153, 0.122], woods[0], Mat.Wood, 0.042);
  for (const d of sides) {
    s.box([d * 1.081, 1.681, 0], [0.112, 3.326, 0.62], woods[1], Mat.Wood, 0.029);
    s.box([d * 1.081, 1.681, 0.284], [0.059, 3.199, 0.121], brass, Mat.Brass, 0.017);
  }
  for (let i = 0; i <= 6; i++) {
    const y = 0.171 + i * 0.513;
    s.box([0, y, 0.024], [2.253, 0.079, 0.582], woods[1], Mat.Wood, 0.014);
    if (i === 6) break;
    let x = -1.022;
    while (x < 0.964) {
      const w = 0.074 + rng() * 0.164,
        h = 0.191 + rng() * 0.223;
      if (x + w > 1.031) break;
      const c = [0x4b2d36, 0x7d3445, 0x215156, 0x444584, 0x695a39, 0x64457e][Math.floor(rng() * 6)];
      s.box([x + w * 0.5, y + 0.046 + h * 0.5, 0.073], [w - 0.006, h, 0.427], c, Mat.Wood);
      if (s.detail) {
        s.box([x + w * 0.5, y + 0.049 + h * 0.783, 0.29], [w * 0.881, 0.024, 0.021], electrum, Mat.Brass);
        if (w > 0.172)
          s.box([x + w * 0.5, y + 0.041 + h * 0.513, 0.291], [w * 0.566, 0.063, 0.022], scroll, Mat.Wood);
      }
      x += w;
    }
  }
}
function codex(s: Sculpt) {
  for (const d of sides)
    s.group(T(0, 0, 0, 0, 0, d * 0.241), () => {
      s.box([d * 0.283, 0, 0], [0.582, 0.067, 0.862], 0x773449, Mat.Wood, 0.024);
      s.box([d * 0.267, 0.064, 0], [0.532, 0.096, 0.794], scroll, Mat.Cloth, 0.024);
      for (let i = 0; i < 11; i++) {
        const w = 0.308 + 0.059 * sin(i * 3.6);
        s.box([d * (0.079 + w * 0.5), 0.115, (i - 5) * 0.053], [w, 0.005, 0.012], 0x573a42, Mat.Paint);
      }
      s.box([d * 0.274, 0.114, 0.346], [0.342, 0.008, 0.021], brass, Mat.Brass);
    });
}
function library(s: Sculpt, c: number) {
  for (const j of [-1, 0, 1]) s.group(T(j * 2.317, 0.076, -2.619), () => shelf(s, j + 133));
  s.group(T(0, 0.078, -1.186), () => {
    benchTable(s, 2.709, c);
    s.rod([-0.932, 1.082, -0.212], [-0.916, 1.082, 0.141], 0.053, scroll, Mat.Cloth, 0.063);
    s.cylinder([0.978, 1.122, 0.141], 0.084, 0.178, ink, Mat.Metal, 7, 0.074);
    s.rod([0.971, 1.134, 0.129], [1.129, 1.69, 0.019], 0.008, cream, Mat.Wood);
    strand(
      s,
      [
        [1.024, 1.272, 0.121],
        [1.128, 1.548, 0.081],
        [1.136, 1.71, 0.042],
      ],
      0.052,
      cream,
    );
    lantern(s, [1.236, 1.265, -0.14], 0xffc465, 1.118);
  });
}
function laboratory(s: Sculpt, c: number) {
  s.group(T(0, 0.074, -1.712), () => {
    s.cylinder([0, 0.312, 0], 0.894, 0.623, iron, Mat.Metal, 11, 0.767);
    s.cylinder([0, 0.654, 0], 0.935, 0.134, brass, Mat.Brass, 11, 0.875);
    s.hoop([0, 0.124, 0], 0.916, 0.061, brass);
    s.hoop([0, 0.433, 0], 0.834, 0.022, arc, Mat.Light);
    s.group(T(0, 0.714, 0), () => runeCircle(s, c, 0.816));
    for (const d of sides) {
      const x = d * 1.621;
      s.lathe(
        [x, 0, 0],
        [
          [0, 0.384],
          [0.242, 0.335],
          [0.345, 0.221],
          [2.058, 0.18],
          [2.343, 0.311],
        ],
        0x262538,
        Mat.Stone,
        6,
      );
      for (let j = 0; j < 5; j++) s.cylinder([x, 0.351 + 0.46 * j, 0], 0.236, 0.091, brass, Mat.Brass, 6);
      s.crystal([x, 2.543, 0], 0.219, 0.526, c);
      s.group(T(d * 1.919, 0, 1.051), () => gemStand(s, d < 0 ? elements[1] : elements[2]));
      for (let j = -1; j < 2; j++)
        flask(s, [d * 1.923 + j * 0.233, 0.814, 1.054], 0.203, elements[(j + 2) % 5]);
    }
  });
}
function target(s: Sculpt, c: number) {
  s.rod([0, 0.051, -0.23], [0, 2.266, -0.117], 0.101, woods[1], Mat.Wood);
  for (const d of sides)
    s.rod([d * 0.496, 0.062, 0.157], [0, 0.917, -0.176], 0.078, woods[1], Mat.Wood, 0.062);
  for (let i = 0; i < 5; i++) {
    const z = 0.031 * i;
    s.rod(
      [0, 1.542, z - 0.152],
      [0, 1.542, z],
      0.734 - 0.139 * i,
      i === 0 ? woods[0] : i % 2 ? scroll : c,
      i ? Mat.Cloth : Mat.Wood,
      0.734 - 0.139 * i,
      22,
    );
  }
  s.rod([0, 1.531, 0.142], [0.273, 1.738, 0.77], 0.021, wood, Mat.Wood);
  s.rod([-0.187, 1.464, 0.132], [-0.328, 1.18, 0.68], 0.021, wood, Mat.Wood);
}
function training(s: Sculpt, c: number) {
  s.group(T(0, 0.048, -2.612), () => rack(s, c, 5));
  for (const d of sides) s.group(T(d * 1.911, 0.064, -1.923, -d * 0.218), () => target(s, c));
  s.group(T(0, 2.928, -2.843, 0, 0, 0, 1.571), () => shield(s, c, brass, arc, 1, true));
}
function nursery(s: Sculpt, r: Region, c: number) {
  for (const d of [-1, 0, 1]) {
    const x = d * 1.793,
      z = -1.895 - 0.28 * Number(!d);
    s.cylinder([x, 0.337, z], 0.62, 0.602, woods[1], Mat.Wood, 10, 0.526);
    s.hoop([x, 0.548, z], 0.573, 0.044, brass, Mat.Brass, 10);
    s.hoop([x, 0.666, z], 0.543, 0.118, 0xd78f4e, Mat.Fur, 12);
    for (let i = 0; i < 9; i++) {
      const a = (TAU * i) / 9;
      tuft(s, [x + 0.411 * sin(a), 0.661, z + 0.411 * cos(a)], i % 2 ? 0xa9d153 : r.tree, 0.228, i);
    }
    s.lathe(
      [x, 0.642, z],
      [
        [0, 0.086],
        [0.063, 0.236],
        [0.214, 0.309],
        [0.414, 0.283],
        [0.641, 0.209],
        [0.772, 0.082],
        [0.785, 0.021],
      ],
      0x879275,
      Mat.Paint,
      16,
      true,
      true,
      cream,
    );
    for (let j = 0; j < 8; j++) {
      const a = (TAU * j) / 8;
      s.oval(
        [x + sin(a) * 0.283, 0.91 + 0.102 * sin(j * 2), z + cos(a) * 0.283],
        [0.055, 0.075, 0.057],
        [0x57aeff, 0xd98348, 0x70c364][d + 1],
        Mat.Paint,
        7,
        5,
      );
    }
  }
  for (const d of sides) {
    s.group(T(2.346 * d, 0.053, -2.127, 0, 0, 0, 0.712), () => oak(s, 3.585, r.tree, 41 + d, !s.detail));
    planter(s, [d * 2.417, 0.075, 0.682], r, c, 71 + d);
  }
}
function trophyHall(s: Sculpt, c: number, light: number) {
  stainedGlass(s, c, light);
  s.group(T(0, 0.062, -1.567), () => {
    gemStand(s, light);
    s.lathe(
      [0, 0.669, 0],
      [
        [0, 0.33],
        [0.093, 0.361],
        [0.296, 0.115],
        [0.706, 0.09],
        [0.838, 0.398],
        [1.051, 0.543],
        [1.467, 0.663],
        [1.501, 0.564],
        [1.232, 0.451],
      ],
      0xb77633,
      Mat.Brass,
      18,
      true,
      true,
      edge,
    );
    s.hoop([0, 2.137, 0], 0.619, 0.064, edge, Mat.Brass, 19);
    s.hoop([0, 1.263, 0], 0.138, 0.061, brass, Mat.Brass, 12);
    s.crystal([0, 1.857, 0.568], 0.129, 0.345, light, Mat.Light);
    for (const d of sides) {
      s.group(T(d * 0.604, 1.711, 0, 0, PI / 2), () => s.hoop(O, 0.237, 0.051, brass));
      s.group(T(d * 2.862, 0, -0.413), () => gemStand(s, light));
      s.group(T(d * 2.862, 1.397, -0.413, 0, 0, 0, 1.616), () => shield(s, c, brass, light));
    }
  });
}
function armory(s: Sculpt, c: number, light: number) {
  for (const j of sides) {
    const x = j * 3.779;
    s.group(T(x, 0.06, -2.22), () => rack(s, c, 4));
    s.group(T(x, 2.941, -2.849, 0, 0, -j * 0.193, 1.241), () =>
      shield(s, j < 0 ? c : steel, brass, light, 1, j > 0),
    );
  }
}
function portal(s: Sculpt, r: Region) {
  s.group(T(0, 0.041, -2.582, 0, 0, 0, 0.761), () => keepGate(s, r, false));
  for (const d of sides) s.group(T(d * 3.174, 0.062, -2.019), () => brazier(s, arc));
}
/** Striped merchant canopy shared by the marketplace and the roadside trading posts. */
export function marketplace(s: Sculpt, c: number) {
  const p: V = [0, 0.062, -1.448];
  s.group(T(...p), () => {
    benchTable(s, 4.173, c);
    for (let j = 0; j < 9; j++) {
      const x = (j - 4) * 0.526;
      const stripe = j % 2 ? c : scroll;
      s.patch(
        1,
        11,
        (u, v) => [x + (u - 0.5) * 0.526, 3.62 - 0.789 * v - 0.238 * sin(v * PI), -1.304 + v * 2.097],
        stripe,
        Mat.Cloth,
      );
      s.box([x, 2.749, 0.789], [0.526, 0.191, 0.038], stripe, Mat.Cloth);
      s.tri([x - 0.263, 2.66, 0.794], [x + 0.263, 2.66, 0.794], [x, 2.505, 0.815], stripe, Mat.Cloth);
    }
    for (const d of sides) {
      s.rod([d * 2.23, 0.053, 0.665], [d * 2.23, 2.936, 0.665], 0.072, wood, Mat.Wood, 0.051);
      s.rod([d * 2.231, 2.791, 0.699], [d * 2.231, 3.584, -1.288], 0.04, brass, Mat.Brass, 0.06);
      lantern(s, [d * 1.88, 2.257, 0.684], 0xffc35d, 1.103);
      s.rod([d * 1.88, 2.582, 0.694], [d * 1.88, 2.871, 0.715], 0.022, ink, Mat.Metal);
    }
    s.group(T(-1.264, 1.043, 0, 0.201, 0, 0, 0.742), () => chest(s, woods[1], brass, arc, -0.669));
    for (let j = -2; j <= 2; j++) {
      flask(s, [0.026 + j * 0.267, 1.191, -0.12 + 0.099 * cos(j)], 0.269, elements[j + 2]);
      const x = 1.393 + 0.314 * cos(j * 2),
        z = 0.217 * sin(j * 2);
      s.cylinder([x, 1.114, z], 0.096, 0.163, brass, Mat.Brass, 10);
      s.crystal([x, 1.251, z], 0.097, 0.232, elements[j + 2]);
    }
  });
}
function vault(s: Sculpt, light: number) {
  s.group(T(0, 1.918, -2.836, 0, PI / 2), () => {
    s.cylinder(O, 1.713, 0.441, iron, Mat.Metal, 24);
    s.hoop([0, 0.219, 0], 1.572, 0.092, brass, Mat.Brass, 29);
    s.cylinder([0, 0.233, 0], 1.331, 0.21, steel, Mat.Metal, 16);
    s.hoop([0, 0.361, 0], 1.234, 0.052, iron, Mat.Metal, 21);
    for (let i = 0; i < 12; i++) {
      s.group(T(0, 0, 0, (i * PI) / 6), () => {
        s.box([0, 0.371, 1.147], [0.176, 0.176, 0.742], iron, Mat.Metal, 0.039);
        bolt(s, [0, 0.462, 1.376], 0.054, light);
        s.rod([0, 0.42, 0.061], [0, 0.42, 0.834], 0.059, brass, Mat.Brass, 0.031);
      });
    }
    s.hoop([0, 0.419, 0], 0.821, 0.063, brass, Mat.Brass, 14);
    cog(s, [0, 0.431, 0], 0.39, brass, 9, 0.138);
  });
  for (const d of sides) {
    for (let j = 0; j < 2; j++) {
      const x = d * (1.297 + j * 0.718),
        z = -1.386 - 0.755 * j;
      s.group(T(x, 0.054, z, -d * 0.281), () => chest(s, woods[1], brass, light, j ? 0 : -0.78));
      for (let i = 0; i < 7; i++) {
        s.cylinder(
          [x + 0.317 * sin(i * 1.79), 0.136, z + 0.414 + 0.147 * cos(i * 1.79)],
          0.077,
          0.18 + 0.076 * sin(i),
          brass,
          Mat.Brass,
          10,
        );
      }
    }
  }
}
function workshop(s: Sculpt, c: number) {
  for (const d of sides)
    s.group(T(d * 1.834, 0.051, -2.24), () => {
      s.box([0, 1.263, 0], [0.527, 2.513, 0.631], iron, Mat.Metal, 0.082);
      for (const y of [0.247, 0.434, 2.216, 2.389])
        s.box([0, y, 0], [0.661, 0.109, 0.734], brass, Mat.Brass, 0.027);
      s.group(T(0, 2.897, -0.049, 0, PI / 2), () => cog(s, O, 0.738, brass, 13, 0.157));
      s.group(T(0, 1.879, 0.306, 0, PI / 2), () => cog(s, O, 0.327, steel, 11, 0.107));
      s.crystal([0, 1.164, 0.341], 0.129, 0.683, arc);
    });
  s.group(T(0, 0.05, -1.341), () => benchTable(s, 2.748, c));
}
function interior(s: Sculpt, r: Region, id: number) {
  const c = labels[id],
    light = lights[id];
  switch (id) {
    case FacilityId.GreatHall:
      greatHall(s, c, light);
      break;
    case FacilityId.Blacksmith:
      blacksmith(s, c);
      break;
    case FacilityId.ArcaneLibrary:
      library(s, c);
      break;
    case FacilityId.RuneLaboratory:
      laboratory(s, light);
      break;
    case FacilityId.TrainingGrounds:
      training(s, c);
      break;
    case FacilityId.PetSanctuary:
      nursery(s, r, light);
      break;
    case FacilityId.TrophyHall:
      trophyHall(s, c, light);
      break;
    case FacilityId.Armory:
      armory(s, c, light);
      break;
    case FacilityId.PortalChamber:
      portal(s, r);
      break;
    case FacilityId.Marketplace:
      marketplace(s, c);
      break;
    case FacilityId.Vault:
      vault(s, light);
      break;
    case FacilityId.DefenseWorkshop:
      workshop(s, c);
      break;
  }
}

function portalSpiral(s: Sculpt) {
  for (let i = 0; i < 5; i++) {
    s.patch(
      24,
      2,
      (u, v) => {
        const r = 0.172 + u * 0.863 + v * 0.083,
          a = (i * TAU) / 5 + u * 2.293;
        return [r * cos(a), r * sin(a), 0.019 + 0.061 * v];
      },
      (_u, v) => blend(arc, 0x408fd5, v),
      Mat.Crystal,
    );
  }
}

function serviceMotion(
  stage: Stage,
  lens: Director,
  e: Environment,
  root: M,
  id: number,
  yaw: number,
  near: boolean,
  level: number,
) {
  const t = e.time;
  const c = lights[id];
  const anchor = at(root, [0, 1.869, -0.317]);
  if (near) {
    stage.light(anchor, c, 5.64, id === FacilityId.Blacksmith ? 2.36 + 0.127 * sin(t * 4.68) : 1.056);
    stage.light(at(root, [0, 2.638, 2.39]), 0xffdbac, 5.97, 0.856);
  }
  switch (id) {
    case FacilityId.GreatHall:
    case FacilityId.PortalChamber: {
      for (const d of sides) {
        const p = at(root, [
          d * (id === FacilityId.GreatHall ? 2.417 : 3.174),
          1.182,
          id === FacilityId.GreatHall ? -1.662 : -2.019,
        ]);
        fire(stage, lens, p, t + d, 0.811, !near || e.low);
      }
      if (id !== FacilityId.PortalChamber) break;
      const p = at(root, [0, 1.452, -2.337]);
      stage.draw('portal-spiral', portalSpiral, T(...p, yaw, 0, t * 0.712));
      halo(stage, lens, p, 2.076, arc, 0.626);
      break;
    }
    case FacilityId.Blacksmith: {
      const p = at(root, [0, 0.786, -2.083]);
      fire(stage, lens, p, t, 1.082, e.low || !near);
      halo(stage, lens, p, 2.217, ember, 0.492);
      if (near)
        for (let i = 0; i < (e.low ? 6 : 23); i++) {
          const k = (i * 0.1726 + t * 0.443) % 1;
          const a = at(root, [0.648 * sin(i * 1.73 + 0.056 * t), 0.781 + k * 1.57, -1.944 + k * 0.71]);
          mote(stage, a, 0.041, i % 2 ? edge : ember, 1 - k, 1.813);
        }
      break;
    }
    case FacilityId.ArcaneLibrary: {
      const p = at(root, [-0.573, 1.418 + 0.056 * sin(t * 1.941), -1.127]);
      stage.draw(
        'library/codex',
        codex,
        T(...p, yaw + 0.153 * sin(t * 0.71), -0.471, 0.042 * sin(t * 1.178)),
      );
      halo(stage, lens, p, 0.981, c, 0.317);
      for (let j = 0; j < (near ? 16 : 6); j++) {
        const a = j * 1.489 + t * 0.219;
        const q = (j * 0.41 + t * 0.312) % 1;
        mote(stage, sum(p, [0.417 * sin(a), 0.036 + q * 0.674, 0.381 * cos(a)]), 0.024, c, 1 - q);
      }
      break;
    }
    case FacilityId.RuneLaboratory: {
      const p = at(root, [0, 1.77 + 0.059 * sin(t * 1.77), -1.707]);
      stage.draw('focus/3/2', (s) => runeModel(s, 3, 2), T(...p, yaw + t * 0.381, 0, 0, 0.92));
      for (let j = 0; j < 2; j++)
        stage.draw(
          'focus/hoop',
          (s) => {
            s.hoop(O, 1, 0.024, brass, Mat.Brass, 30);
            for (let i = 0; i < 9; i++) {
              const a = (i * TAU) / 9;
              s.crystal([sin(a), 0, cos(a)], 0.063, 0.193, elements[(1 + i) % 5]);
            }
          },
          T(...p, j ? t * 0.398 : -t * 0.728, j ? -0.666 : 0.626),
        );
      halo(stage, lens, p, 1.62, c, 0.519);
      break;
    }
    case FacilityId.PetSanctuary: {
      for (let j = -1; j < 2; j++)
        halo(
          stage,
          lens,
          at(root, [j * 1.793, 1.102, j ? -1.895 : -2.175]),
          0.741,
          j === 0 ? edge : arc,
          0.349,
        );
      break;
    }
    case FacilityId.TrophyHall: {
      const p = at(root, [0, 2.691 + 0.051 * sin(t * 1.781), -1.567]);
      stage.draw('trophy/jewel', (s) => s.crystal(O, 0.227, 0.681, c, Mat.Crystal), T(...p, yaw + t * 0.77));
      halo(stage, lens, p, 1.073, c, 0.614);
      break;
    }
    case FacilityId.Vault: {
      const p = at(root, [0, 1.917, -2.349]);
      stage.draw('vault/key', (s) => s.crystal(O, 0.111, 0.434, c, Mat.Light), T(...p, yaw, t * 0.567));
      halo(stage, lens, p, 0.772, c, 0.321);
      break;
    }
    case FacilityId.DefenseWorkshop: {
      const model = exhibitTower(DefenseId.IronWall, yaw + 0.196 * sin(t * 2), 1 + level, level % 2);
      const p = at(root, [0, 1.137, -1.33]);
      [model.x, model.y, model.z] = p;
      drawTower(stage, model, e, lens, { inspect: true, scale: 0.714 });
      break;
    }
  }
}
function hiddenRooms(s: Sculpt, r: Region) {
  for (const d of sides) {
    s.group(T(26 * d, 4.846, -24 * d, d > 0 ? -PI / 2 : PI / 2), () => {
      s.ring([0, 0.007, 0], 1.651, 0.132, r.metal, Mat.Brass, 28);
      s.ring([0, 0.006, 0], 1.55, 1.55, tint(r.roof, 0.663), Mat.Stone, 24);
      for (const side of sides) {
        s.lathe(
          [side * 1.649, 0, -1.61],
          [
            [0, 0.44],
            [0.26, 0.322],
            [2.666, 0.217],
            [2.81, 0.401],
            [3.16, 0.386],
          ],
          r.stone,
          Mat.Stone,
          8,
        );
        s.cylinder([side * 1.649, 0.37, -1.61], 0.36, 0.071, r.metal, Mat.Brass, 8);
        s.cylinder([side * 1.649, 2.44, -1.61], 0.317, 0.076, r.metal, Mat.Brass, 8);
        s.crystal([side * 1.649, 3.588, -1.61], 0.198, 0.791, r.light);
        banner(s, [side * 1.053, 2.853, -1.475], 0, r.cloth, 1.823, 0.742);
      }
      s.box([0, 2.934, -1.617], [3.964, 0.318, 0.412], r.trim, Mat.Stone, 0.091);
      s.group(T(0, 3.016, -1.387, 0, 0, 0, 0.637), () => shield(s, r.roof, r.metal, r.light));
      for (let j = 0; j < 5; j++) {
        const x = (j - 2) * 0.593;
        s.rod([x, 0.166, -1.58], [x, 2.868, -1.58], 0.026, brass, Mat.Brass, 0.028);
      }
    });
  }
}
function onScreen(camera: Director, p: V, radius: number) {
  const dx = p[0] - camera.eye[0],
    dy = p[1] - camera.eye[1],
    dz = p[2] - camera.eye[2];
  const depth = dx * camera.forward[0] + dy * camera.forward[1] + dz * camera.forward[2];
  if (depth < -radius) return false;
  const hor = abs(dx * camera.right[0] + dz * camera.right[2]);
  const vert = abs(dx * camera.up[0] + dy * camera.up[1] + dz * camera.up[2]);
  const half = (depth + radius) * Math.tan(camera.fov * 0.5);
  return vert < half + radius && hor < (half * camera.width) / camera.height + radius;
}
function residents(stage: Stage, lens: Director, e: Environment, view: Fortress) {
  if (view.overhead) return;
  const t = e.time;
  for (const [index, hero] of (view.residents ?? []).entries()) {
    // The first squad occupies the armory. Further heroes form an honor guard.
    const row = index < 4;
    const j = index - 4,
      d = j % 2 ? 1 : -1;
    const p: V = row
      ? [[-3.997, -2.022, 2.022, 3.997][index], 0.074, 20.911]
      : [d * (9.44 + (Math.floor(j / 2) % 2) * 0.526), 0.029, -12.17 + 2.688 * Math.floor(j / 2)];
    const yaw = row ? PI + Math.sign(p[0]) * 0.168 : (-d * PI) / 2;
    const dist = hypot(...sub(lens.eye, p));
    if (!onScreen(lens, sum(p, [0, 1, 0]), 1.43) && dist > 9.51) continue;
    stage.draw(
      'residents/pedestal',
      (s) => {
        s.cylinder([0, 0.126, 0], 0.657, 0.248, 0x4b5067, Mat.Stone, 12, 0.618);
        s.cylinder([0, 0.251, 0], 0.631, 0.058, electrum, Mat.Brass, 12, 0.659);
        s.ring([0, 0.288, 0], 0.599, 0.041, arc, Mat.Light, 28);
      },
      T(...p),
    );
    const root = T(p[0], p[1] + 0.288, p[2], yaw);
    actor(stage, root, hero, {
      time: t + index * 1.867,
      detail: dist < 7.7 && !e.low ? 1 : 0,
      resident: true,
    });
    contact(stage, [p[0], p[1] + 0.296, p[2]], 0.519, 0.517);
  }
  for (const [i, pet] of (view.pets ?? []).entries()) {
    if (!pet) continue;
    const a = i * 2.783 + t * (0.097 + 0.041 * sin(i * 1.371));
    const r = i === 0 || i % 4 === 0 ? 2.144 : 4.963 + 1.414 * sin(i * 0.777 + t * 0.162);
    const x = i % 4 === 0 ? -20.792 + sin(a) * r : sin(a) * r;
    const z = i % 4 === 0 ? 11.949 + cos(a) * r : cos(a) * r;
    const p: V = [x, 0.072, z];
    const d = hypot(...sub(lens.eye, p));
    if (!onScreen(lens, p, 1.334) && d > 6.849) continue;
    drawPet(stage, lens, e, p, a + PI / 2, pet, {
      scale: 0.792,
      speed: 0.946,
      phase: i * 1.536,
      detail: d < 8.23 && !e.low ? 1 : 0,
    });
  }
}
export function fortress(stage: Stage, lens: Director, e: Environment, r: Region, view: Fortress) {
  const home = view.home,
    overhead = !!view.overhead;
  const surface = String(r.roof);
  const level = home?.rooms ?? [];
  const visitor = view.snapshot.players.find((p) => p.id === view.me);
  const clock = squareClock(lens, view, e);
  const residentFrame = { ...e, time: clock.t };
  const env = overhead ? 0 : 1;
  castleHall(stage, lens, e, r, overhead, labels[castle.armory]);
  gardens(stage, lens, e, r, overhead);
  stage.draw('vaults/' + surface, (s) => hiddenRooms(s, r));
  drawAlcove(stage, lens, e, residentFrame, overhead, visitor);
  for (const [i, p] of lens.layout.facilities.entries()) {
    if (i === FacilityId.Outskirts) {
      if (!overhead) {
        const guide = lens.layout.npcs[i];
        const pos = point(guide);
        if (onScreen(lens, pos, 4.2) || hypot(...sub(lens.eye, pos)) < 9) {
          const post = T(...pos, guide.yaw);
          stage.draw('outskirts/trailhead', trailhead, post);
          attendant(stage, lens, residentFrame, i, false, visitor ? point(visitor) : undefined);
          if (lens.dialogueBlend < 0.26) band(stage, at(post, [0, 0.13, 0]), 1.22, 0x68f9cf, 0.64);
          halo(stage, lens, at(post, [-0.8, 2.1, -0.53]), 0.44, 0xffdb86, 0.86);
        }
      }
      continue;
    }
    if (i === FacilityId.CursedMerchant) continue;
    const yaw = gateYaw(point(p)),
      wide = i < 3 || (i >= 6 && i < 9),
      w = wide ? 11 : 7;
    const node: V = [p.x, 0, wide ? Math.sign(p.z) * 22 : p.z];
    const root = T(...node, yaw);
    if (!overhead) frontage(stage, lens, e, root, i, r, w, labels[i]);
    const d = hypot(...sub(lens.eye, node));
    if (!overhead && !onScreen(lens, node, 8.64) && d > 16.667) continue;
    const tier = safe(level[i] ?? 0);
    stage.draw(
      'alcove/' + surface + '/' + w + '/' + env + '/' + (i === castle.armory),
      (s) => shell(s, r, w, overhead, i === castle.armory),
      root,
      0xffffff,
      1,
      'opaque',
      undefined,
      e.low ? 0 : 1,
    );
    stage.draw('insignia/' + i + '/' + tier + '/' + env, (s) => service(s, i, w, tier, overhead), root);
    const near = d < 11.736;
    stage.draw(
      'furnishings/' + surface + '/' + i,
      (s) => interior(s, r, i),
      root,
      0xffffff,
      1,
      'opaque',
      undefined,
      near && !e.low ? 1 : 0,
    );
    attendant(stage, lens, residentFrame, i, overhead, visitor ? point(visitor) : undefined);
    if (!overhead) activity(stage, lens, e, root, i, labels[i], near);
    if (!overhead && d < 39) serviceMotion(stage, lens, e, root, i, yaw, near, tier);
    if (!overhead)
      for (const d of sides)
        halo(stage, lens, at(root, [d * (w * 0.5 - 0.39), 2.544, 4.379]), 0.781, r.light, 0.413);
    const npc = lens.layout.npcs[i];
    if (lens.dialogueBlend < 0.26) band(stage, [npc.x, 0.131, npc.z], 1.514, lights[i], 0.53);
  }
  residents(stage, lens, e, view);
  if (!overhead) townsfolk(stage, lens, e, view, clock);
  drawDecorations(stage, lens, e, view, overhead);
}

function drawDecorations(stage: Stage, lens: Director, e: Environment, view: Fortress, overhead: boolean) {
  const home = view.home;
  for (const d of home?.decor ?? []) {
    if (d.id === view.decorPreview?.id) continue;
    const p = point(d);
    p[1] += 0.049;
    if (!overhead && !onScreen(lens, sum(p, [0, 1, 0]), 2.04) && hypot(...sub(p, lens.eye)) > 8) continue;
    decorate(stage, lens, e, d.kind, d.variant, p, d.yaw);
  }
  if (view.decorPreview) {
    const d = view.decorPreview;
    decorate(stage, lens, e, d.kind, d.variant, [d.x, d.y + 0.063, d.z], d.yaw, {
      ghost: true,
      valid: d.valid,
    });
  }
}

function drawAlcove(
  stage: Stage,
  lens: Director,
  e: Environment,
  residentFrame: Environment,
  overhead: boolean,
  visitor?: Fortress['snapshot']['players'][number],
) {
  if (overhead) return;
  const i = FacilityId.CursedMerchant,
    p = lens.layout.npcs[i];
  const pos = point(p),
    distance = hypot(...sub(lens.eye, pos));
  if (distance < 12 || (distance < 38 && onScreen(lens, pos, 4))) {
    stallScene(stage, lens, e, T(...pos, p.yaw), distance < 14);
    attendant(stage, lens, residentFrame, i, false, visitor ? point(visitor) : undefined);
  }
}

/** Rowan's compass banner and travel gear face the courtyard beside the portal. */
function trailhead(s: Sculpt) {
  s.box([0, 0.04, 1.42], [1.416, 0.046, 3.04], 0x246e65, Mat.Cloth);
  for (const d of sides) s.box([d * 0.644, 0.064, 1.42], [0.036, 0.005, 3.04], 0xfed48a, Mat.Cloth);
  s.cylinder([0, 0.038, 0], 0.87, 0.096, 0x92755a, Mat.Stone, 16);
  s.hoop([0, 0.095, 0], 0.772, 0.018, brass, Mat.Brass, 16);
  const post = 0x5e3426;
  for (const d of sides) {
    s.box([d * 0.83, 1.58, -0.83], [0.137, 3.2, 0.138], post, Mat.Wood, 0.017);
    s.crystal([d * 0.83, 3.3, -0.83], 0.113, 0.32, brass, Mat.Brass);
    for (const y of [0.2, 2.77, 3.121])
      s.box([d * 0.83, y, -0.83], [0.17, 0.111, 0.17], brass, Mat.Brass, 0.008);
    s.rod([d * 0.82, 2.39, -0.83], [d * 0.21, 3.03, -0.83], 0.063, post, Mat.Wood);
    s.rod([d * 0.83, 2.61, -0.88], [d * 0.83, 2.45, -0.43], 0.046, post, Mat.Wood);
    s.cylinder([d * 0.8, 2.1, -0.53], 0.116, 0.255, 0xffdd8f, Mat.Light, 6);
    s.rod([d * 0.8, 2.2, -0.53], [d * 0.83, 2.51, -0.49], 0.01, iron, Mat.Metal);
    for (const y of [1.961, 2.235]) s.cylinder([d * 0.8, y, -0.53], 0.143, 0.082, brass, Mat.Brass, 6, 0.084);
  }
  s.box([0, 2.95, -0.83], [2.12, 0.18, 0.21], post, Mat.Wood, 0.029);
  s.box([0, 2.6, -0.715], [0.96, 0.74, 0.058], 0x207569, Mat.Cloth);
  for (const d of sides) {
    s.box([d * 0.44, 2.6, -0.675], [0.035, 0.74, 0.016], brass, Mat.Brass);
    s.rod([0, 2.62, -0.665], [0.257 * d, 2.62, -0.665], 0.069, cream, Mat.Paint, 0.002, 4);
    s.rod([0, 2.62, -0.665], [0, 2.62 + d * 0.31, -0.665], 0.08, cream, Mat.Paint, 0.002, 4);
  }
  s.group(T(0, 2.62, -0.672, 0, PI / 2), () => s.hoop(O, 0.182, 0.018, brass, Mat.Brass, 16));
  s.box([0.732, 0.299, -0.273], [0.414, 0.59, 0.392], 0x9e5429, Mat.Wood, 0.059);
  s.rod([0.437, 0.652, -0.26], [0.99, 0.652, -0.26], 0.118, 0xc0ad76, Mat.Cloth);
  for (const x of [0.57, 0.889]) s.rod([x, 0.652, -0.26], [x + 0.039, 0.652, -0.26], 0.122, post, Mat.Wood);
}
