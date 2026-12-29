import { WeaponSkinId } from '../../../../packages/progression/catalog';
import { WeaponId } from '../../../../packages/content/ids';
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
  sides,
  tint,
  blend,
  mix,
  lerp,
  multiply,
  clamp,
  pivot,
} from '../core/sculpt';
import type { Stage } from '../core/pipeline';

export const arc = 0x5ff6ed,
  ember = 0xff592e,
  brass = 0xe6b057,
  edge = 0xffdf96,
  steel = 0x7d8ca2,
  iron = 0x38435c,
  ink = 0x1e2338,
  wood = 0x915237,
  cream = 0xffedb6;
export const elements = [arc, 0xff7434, 0x6ecaff, 0xab72ff, 0xa0f956];
const skins = [iron, 0xffe6bc, 0xc27247, 0x358562, 0x291e40, 0x32688e];

export function cog(s: Sculpt, p: V, r: number, c = brass, teeth = 9, depth = r * 0.15) {
  s.group(T(...p), () => {
    s.cylinder(O, r * 0.82, depth, c, Mat.Brass, teeth * 2);
    s.cylinder(O, r * 0.59, depth * 1.14, ink, Mat.Metal, teeth);
    s.cylinder(O, r * 0.41, depth * 1.22, c, Mat.Brass, teeth);
    for (let i = 0; i < teeth; i++)
      s.group(T(0, 0, 0, (i * TAU) / teeth), () => {
        s.box([0, 0, r * 0.86], [(r * 2.7) / teeth, depth, r * 0.3], c, Mat.Brass);
      });
  });
}
export function bolt(s: Sculpt, p: V, r: number, c = brass) {
  s.oval(p, [r, r, r], c, Mat.Brass, 6, 4);
}
export function flask(s: Sculpt, p: V, size: number, c: number, glass = 0xabecee) {
  s.group(T(...p, 0, 0, 0, size), () => {
    s.lathe(
      O,
      [
        [-0.55, 0.25],
        [-0.46, 0.44],
        [-0.23, 0.54],
        [0.1, 0.48],
        [0.28, 0.25],
        [0.52, 0.23],
      ],
      tint(glass, 0.5),
      Mat.Crystal,
      12,
      true,
      true,
      glass,
    );
    s.lathe(
      O,
      [
        [-0.52, 0.28],
        [-0.44, 0.45],
        [-0.23, 0.55],
        [0.064, 0.5],
      ],
      tint(c, 0.6),
      Mat.Light,
      12,
      true,
      true,
      c,
    );
    s.cylinder([0, 0.52, 0], 0.28, 0.115, brass, Mat.Brass, 12);
    s.cylinder([0, 0.66, 0], 0.19, 0.18, wood, Mat.Wood, 8, 0.22);
    s.cylinder([0, -0.55, 0], 0.32, 0.08, brass, Mat.Brass, 12);
    s.oval([0.32, -0.05, -0.392], [0.045, 0.085, 0.033], cream, Mat.Light, 6, 4);
  });
}
export function shield(s: Sculpt, metal: number, trim: number, gem: number, size = 1, round = false) {
  s.group(T(0, 0, 0, 0, 0, 0, size), () => {
    if (round) {
      s.group(T(0, 0, 0, 0, PI / 2), () => {
        s.lathe(
          O,
          [
            [-0.07, 0.27],
            [-0.065, 0.36],
            [0, 0.39],
            [0.07, 0.32],
            [0.125, 0.17],
          ],
          metal,
          Mat.Metal,
          12,
        );
        s.hoop([0, 0.022, 0], 0.35, 0.032, trim);
        s.hoop([0, 0.122, 0], 0.17, 0.019, trim);
      });
    } else {
      // Convex kite shield with raised rim.
      for (let j = 0; j < 2; j++) {
        const q = j ? 0.85 : 1;
        const ring = (z: number, k: number): V[] => [
          [0, -0.48 * q * k, z + 0.07],
          [-0.295 * q * k, -0.24 * q * k, z],
          [-0.33 * q * k, 0.31 * q * k, z],
          [-0.26 * q * k, 0.39 * q * k, z],
          [0, 0.415 * q * k, z + 0.07],
          [0.26 * q * k, 0.39 * q * k, z],
          [0.33 * q * k, 0.31 * q * k, z],
          [0.295 * q * k, -0.24 * q * k, z],
        ];
        const front = ring(0.067 + j * 0.018, 1),
          back = ring(-0.021 + j * 0.08, 0.95);
        for (let i = 0; i < front.length; i++) {
          const n = (i + 1) % front.length;
          const center: V = [0, 0.04, 0.16 + j * 0.016];
          if (j && s.detail) {
            const a = lerp(center, front[n], 0.899);
            const b = lerp(center, front[i], 0.899);
            s.quad(a, front[n], front[i], b, blend(metal, ink, 0.521), Mat.Metal);
            s.tri(center, a, b, metal, Mat.Metal);
          } else s.tri(center, front[n], front[i], j ? metal : trim, j ? Mat.Metal : Mat.Brass);
          s.quad(front[i], front[n], back[n], back[i], j ? metal : trim, Mat.Brass);
          if (!j) s.tri([0, 0, -0.08], back[i], back[n], wood, Mat.Wood);
        }
      }
      for (const side of sides) {
        // Three feathers follow the convex face, with a bright upper bevel.
        for (let i = 0; i < 3; i++) {
          const root: V = [0.076 * side, 0.045 - i * 0.051, 0.164];
          const ridge: V = [(0.201 - i * 0.018) * side, 0.114 - i * 0.096, 0.129];
          const tip: V = [(0.227 - i * 0.018) * side, 0.243 - i * 0.119, 0.114];
          const quill: V = [0.105 * side, 0.089 - i * 0.061, 0.163];
          s.tri(root, side > 0 ? ridge : tip, side > 0 ? tip : ridge, trim, Mat.Brass);
          s.tri(root, side > 0 ? tip : quill, side > 0 ? quill : tip, blend(trim, cream, 0.46), Mat.Brass);
        }
        s.tri([0, 0.106, 0.182], [0.051 * side, 0.123, 0.183], [0, 0.305, 0.178], trim, Mat.Brass);
        s.tri([0, -0.092, 0.181], [0.046 * side, -0.075, 0.181], [0, -0.352, 0.164], trim, Mat.Brass);
        for (const y of [-0.18, 0.06, 0.29]) bolt(s, [side * 0.27, y, 0.103], 0.021, edge);
      }
    }
    s.group(T(0, 0.022, 0.17, 0, 0, PI * 0.25), () => {
      s.box(O, [0.2, 0.2, 0.05], trim, Mat.Brass, 0.023);
      s.box([0, 0, 0.03], [0.138, 0.138, 0.047], gem, Mat.Crystal, 0.02);
    });
  });
}
/** Face of an elemental pressure gauge. Its depth includes the entire bezel. */
function gauge(s: Sculpt, trim: number, gem: number) {
  s.cylinder([0, -0.07, 0], 1, 0.11, trim, Mat.Brass, 12, 0.93);
  s.cylinder(O, 0.794, 0.036, ink, Mat.Metal, 12);
  s.cylinder([0, 0.028, 0], 0.392, 0.038, gem, Mat.Crystal, 8, 0.306);
  if (!s.detail) return;
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8;
    s.ring(
      [0, 0.022, 0],
      0.718,
      0.116,
      i % 2 ? trim : gem,
      i % 2 ? Mat.Brass : Mat.Light,
      2,
      a - 0.18,
      a + 0.18,
    );
  }
  s.cylinder([0, 0.046, 0], 0.143, 0.01, cream, Mat.Light, 6);
}
function firearmGrip(s: Sculpt, trim: number) {
  s.group(T(0, 0.02, -0.018, 0, 0.21), () => s.box(O, [0.082, 0.27, 0.112], wood, Mat.Wood, 0.016));
  s.box([0, 0.03, 0.37], [0.086, 0.1, 0.197], wood, Mat.Wood, 0.013);
  s.group(T(0, -0.013, 0.401, 0, -0.073), () => {
    s.cylinder(O, 0.043, 0.202, wood, Mat.Wood, 10, 0.046);
    for (const y of [-0.097, -0.059, 0.024]) s.cylinder([0, y, 0], 0.05, 0.012, trim, Mat.Brass, 10);
  });
  s.rod([0, -0.072, 0.022], [0, -0.072, 0.108], 0.009, trim, Mat.Brass);
  s.rod([0, -0.072, 0.108], [0, 0.071, 0.129], 0.011, trim, Mat.Brass);
}
const barrelOffset = 0.098;
const rotorRadius = 0.089;
/** A short walnut stock and flared, paired muzzles mark the scattergun
 * even in profile. The grip and barrel centre line match the firing pose. */
function scattergun(s: Sculpt, metal: number, gem: number, trim: number) {
  const walnut = 0x843328;
  const n = s.detail ? 12 : 8;
  s.group(T(0, 0, 0, 0, PI / 2), () =>
    s.lathe(
      O,
      [
        [-0.299, 0.062, 0.108, 0, -0.018],
        [-0.261, 0.071, 0.103, 0, -0.028],
        [-0.17, 0.057, 0.071, 0, -0.056],
        [-0.121, 0.043, 0.043, 0, -0.092],
        [0.041, 0.067, 0.09, 0, -0.116],
      ],
      walnut,
      Mat.Wood,
      n,
      false,
      true,
      wood,
    ),
  );
  s.group(T(0, 0.018, -0.292, 0, -0.104), () => s.box(O, [0.146, 0.226, 0.047], trim, Mat.Brass, 0.012));
  s.box([0, 0.118, 0.112], [0.221, 0.175, 0.357], metal, Mat.Metal, 0.027);
  // Rounded loading gate above the free hand's reload target.
  s.group(T(0, -0.024, 0.192, 0, 0, PI / 2), () => {
    s.cylinder(O, 0.099, 0.173, walnut, Mat.Wood, 9);
    s.cylinder(O, 0.093, 0.185, trim, Mat.Brass, 8);
    s.cylinder(O, 0.074, 0.189, metal, Mat.Metal, 8);
    s.cylinder(O, 0.043, 0.194, trim, Mat.Brass, 6);
    if (s.detail) s.cylinder(O, 0.022, 0.199, ink, Mat.Metal, 6);
  });
  s.box([0, 0.043, 0.362], [0.264, 0.111, 0.388], walnut, Mat.Wood, 0.022);
  for (const z of [0.26, 0.528]) s.box([0, 0.049, z], [0.275, 0.123, 0.032], trim, Mat.Brass, 0.012);
  for (const d of sides) {
    // Brass hinge plates, twin hammers and a row of enamelled shells.
    s.group(T(d * 0.114, 0.119, 0.036, 0, 0, (-d * PI) / 2), () => {
      s.cylinder(O, 0.085, 0.024, trim, Mat.Brass, n);
      s.cylinder([0, 0.013, 0], 0.062, 0.015, ink, Mat.Metal, n);
      s.cylinder([0, 0.026, 0], 0.041, 0.024, gem, Mat.Crystal, 6, 0.023);
      if (s.detail) s.cylinder([0, 0.039, 0], 0.021, 0.004, gem, Mat.Light, 6);
    });
    s.rod([d * 0.066, 0.173, 0.054], [d * 0.066, 0.286, -0.046], 0.026, trim, Mat.Brass, 0.019, 6);
    if (s.detail) {
      s.box([d * 0.066, 0.282, -0.046], [0.046, 0.033, 0.067], trim, Mat.Brass, 0.007);
      s.rod([d * 0.069, 0.016, -0.281], [d * 0.049, 0.102, -0.107], 0.013, edge, Mat.Brass, 0.004, 5);
      for (let j = 0; j < 3; j++) {
        const x = d * 0.117;
        const z = 0.127 + 0.046 * j;
        s.cylinder([x, 0.151, z], 0.021, 0.118, 0xcb4027, Mat.Paint, 6);
        s.cylinder([x, 0.205, z], 0.022, 0.037, trim, Mat.Brass, 6);
      }
      for (let j = 0; j < 5; j++) {
        const z = 0.308 + j * 0.044;
        s.rod([d * 0.13, 0.024, z], [d * 0.13, 0.076, z + 0.026], 0.008, ink, Mat.Wood, 0.008, 4);
      }
    }
    const x = d * barrelOffset;
    s.group(T(x, 0.132, 0, 0, PI / 2), () => {
      s.lathe(
        O,
        [
          [0.185, 0.078],
          [0.33, 0.072],
          [0.597, 0.059],
          [0.747, 0.067],
          [0.865, 0.09],
        ],
        ink,
        Mat.Metal,
        n,
        false,
        false,
        metal,
      );
      for (const z of [0.276, 0.537, 0.78]) s.cylinder([0, z, 0], 0.081, 0.033, trim, Mat.Brass, n);
      s.cylinder([0, 0.86, 0], 0.093, 0.049, trim, Mat.Brass, n, 0.098);
      s.cylinder([0, 0.884, 0], 0.073, 0.006, ink, Mat.Metal, n);
      if (s.detail) {
        s.hoop([0, 0.888, 0], 0.058, 0.004, gem, Mat.Light, 12, 3);
        s.box([d * 0.065, 0.655, 0], [0.008, 0.18, 0.012], trim, Mat.Brass);
      }
    });
  }
  s.box([0, 0.153, 0.527], [0.092, 0.063, 0.611], metal, Mat.Metal);
  s.box([0, 0.19, 0.524], [0.036, 0.037, 0.62], trim, Mat.Brass, 0.006);
  s.crystal([0, 0.218, 0.786], 0.022, 0.063, gem, Mat.Light, 4);
}
function gun(s: Sculpt, id: number, metal: number, gem: number, trim: number) {
  const rockets = id === WeaponId.RocketLauncher,
    grenade = id === WeaponId.GrenadeLauncher,
    snipe = id === WeaponId.SniperRifle,
    mini = id === WeaponId.Minigun;
  const l = rockets ? 0.89 : grenade ? 0.66 : snipe ? 1.17 : 0.86;
  const radius = rockets ? 0.155 : grenade ? 0.112 : mini ? 0.136 : 0.057;
  const height = rockets ? 0.2 : 0.132;
  // Engine core and polished stock.
  firearmGrip(s, trim);
  if (id === WeaponId.Shotgun) return scattergun(s, metal, gem, trim);
  s.box([0, 0.088, -0.21], [0.118, 0.148, 0.34], wood, Mat.Wood, 0.032);
  s.group(T(0, 0.157, -0.244, 0, -0.058), () => s.box(O, [0.109, 0.054, 0.241], metal, Mat.Metal, 0.016));
  for (const hand of sides) {
    // Brass fillets under the cheek piece and an ivory inset down the wrist.
    s.rod([hand * 0.058, 0.036, -0.351], [hand * 0.06, 0.105, -0.109], 0.006, trim, Mat.Brass, 0.014, 5);
    if (s.detail)
      s.rod([hand * 0.057, 0.132, -0.34], [hand * 0.057, 0.132, -0.207], 0.006, cream, Mat.Brass, 0.003, 5);
  }
  s.box([0, 0.067, -0.38], [0.13, 0.207, 0.04], trim, Mat.Brass, 0.016);
  s.box([0, 0.136, 0.083], [0.173, 0.202, 0.392], metal, Mat.Metal, 0.026);
  s.box([0, 0.235, 0.075], [0.144, 0.046, 0.38], trim, Mat.Brass, 0.016);
  if (!rockets && !mini && !grenade) {
    s.bind(1, () =>
      s.group(T(0, -0.036, 0.19, 0, -0.15), () => {
        s.box(O, [0.097, 0.24, 0.14], iron, Mat.Metal, 0.015);
        s.box([0, -0.09, 0], [0.103, 0.035, 0.15], trim, Mat.Brass, 0.005);
        if (s.detail)
          for (const side of sides)
            for (const z of [-0.037, 0, 0.037])
              s.box([side * 0.049, 0, z], [0.005, 0.13, 0.013], ink, Mat.Metal);
      }),
    );
  }
  for (const side of sides) {
    // The launcher chamber sits over the receiver and carries the dial instead.
    if (!rockets && !grenade) {
      s.group(T(side * 0.097, 0.136, 0.056, 0, 0, -side * PI * 0.5, 0.081), () => gauge(s, trim, gem));
      s.box([side * 0.086, 0.136, 0.198], [0.008, 0.119, 0.116], ink, Mat.Metal);
      const n = 4;
      for (let i = 0; i < n; i++)
        s.group(T(side * 0.091, 0.136, 0.149 + (0.095 * (i + 0.5)) / n, 0, -0.197), () =>
          s.box(O, [0.009, 0.087, 0.049 / n], i === 0 ? gem : trim, i === 0 ? Mat.Light : Mat.Brass),
        );
      if (s.detail)
        for (const y of [0.087, 0.18])
          s.rod([side * 0.084, y, -0.055], [side * 0.097, y, -0.055], 0.012, trim, Mat.Brass, 0.008, 6);
    }
  }
  const tube = (x: number, y: number, a: number, b: number, r: number, c: number, n = 12) => {
    s.rod([x, y, a], [x, y, b], r, c, Mat.Metal, r, n, true);
  };
  if (rockets || grenade) {
    tube(0, height, -0.3, l, radius, metal);
    for (const z of [-0.3, -0.15, 0.22, 0.46, l - 0.12, l])
      tube(0, height, z - 0.024, z + 0.024, radius * 1.115, trim);
    tube(0, height, l + 0.024, l + 0.031, radius * 0.92, ink);
    tube(0, height, l + 0.03, l + 0.033, radius * 0.57, gem);
    if (grenade) {
      s.rod([-0.164, 0.128, 0.26], [0.164, 0.128, 0.26], 0.159, iron, Mat.Metal, 0.159, 10);
      for (const x of sides)
        s.group(T(0.16 * x, 0.128, 0.26, 0, 0, PI * 0.5), () => cog(s, O, 0.142, trim, 7));
    } else {
      for (const d of sides) {
        s.group(T(d * 0.17, height, 0.054, 0, 0, (-d * PI) / 2, 0.128), () => {
          s.cylinder([0, -0.394, 0], 0.885, 0.571, metal, Mat.Metal, 10);
          gauge(s, trim, gem);
        });
        for (const z of [-0.241, -0.203, 0.305, 0.347, 0.389])
          s.box([d * 0.154, height, z], [0.013, 0.076, 0.018], ink, Mat.Metal);
      }
      for (let i = 0; i < 3; i++)
        s.group(T(0, height, 0, 0, 0, (i * TAU) / 3), () => {
          s.box([0, 0.15, 0.615], [0.057, 0.024, 0.252], trim, Mat.Brass, 0.006);
          s.box([0, 0.163, 0.619], [0.024, 0.011, 0.178], gem, Mat.Crystal);
          s.box([0, 0.168, 0.03], [0.052, 0.065, 0.37], trim, Mat.Brass, 0.012);
          s.box([0, 0.201, 0.03], [0.023, 0.014, 0.28], gem, Mat.Light);
        });
    }
  } else if (mini) {
    tube(0, height, 0.1, 0.33, 0.16, metal);
    s.bind(1, () => {
      for (let i = 0; i < 6; i++)
        tube(
          rotorRadius * sin((i * TAU) / 6),
          height + rotorRadius * cos((i * TAU) / 6),
          0.2,
          l,
          0.035,
          steel,
          8,
        );
      for (const z of [0.32, 0.45, 0.74]) tube(0, height, z - 0.026, z + 0.026, 0.135, trim);
    });
    s.rod([-0.17, -0.015, 0.198], [0.17, -0.015, 0.198], 0.152, metal, Mat.Metal, 0.152, 12);
    s.rod([-0.18, -0.015, 0.198], [0.18, -0.015, 0.198], 0.106, trim, Mat.Brass, 0.106, 10);
  } else {
    const x = 0;
    tube(x, height, 0.21, l, radius, steel);
    tube(x, height, 0.529, l - 0.155, radius * 1.091, ink, 8);
    for (const sx of sides)
      s.box([x + sx * radius * 1.07, height, (l + 0.374) / 2], [0.009, 0.019, l - 0.721], trim, Mat.Brass);
    if (s.detail)
      for (const z of [0.562, 0.605, 0.648]) tube(x, height, z - 0.008, z + 0.008, radius * 1.144, metal, 8);

    tube(x, height, 0.28, 0.52, radius * 1.22, metal);
    for (const z of [0.3, 0.36, 0.48, l - 0.14]) tube(x, height, z - 0.017, z + 0.017, radius * 1.31, trim);
    tube(x, height, l - 0.08, l, radius * 1.32, metal);
    if (s.detail)
      for (const sx of sides)
        for (const z of [l - 0.061, l - 0.023])
          s.box([x + sx * radius * 1.299, height, z], [0.007, 0.044, 0.021], ink, Mat.Metal);
    tube(x, height, l, l + 0.025, radius * 1.39, trim);
    tube(x, height, l + 0.025, l + 0.027, radius, ink);
    for (const sx of sides)
      s.box([x + sx * radius * 1.24, height, 0.419], [0.01, 0.021, 0.086], gem, Mat.Light);
    if (snipe) {
      s.box([0, 0.258, 0.085], [0.06, 0.095, 0.15], metal, Mat.Metal, 0.01);
      tube(0, 0.323, -0.155, 0.347, 0.051, metal);
      for (const z of [-0.12, 0.24, 0.33]) tube(0, 0.323, z - 0.03, z + 0.03, 0.075, trim);
      tube(0, 0.323, -0.162, -0.15, 0.046, gem);
    } else {
      s.box([0, 0.27, 0.124], [0.043, 0.056, 0.076], iron, Mat.Metal, 0.012);
      s.box([0, 0.268, 0.086], [0.022, 0.03, 0.004], gem, Mat.Light);
    }
  }
}
const rail = 0.205;
const prod = 0.368;
const limbTip = -0.318;
const bowPull = 0.201;
/** The arrow runs beside the riser and above the bow hand. The crossbow
 * assembly is already centred over its stock by the rail transform. */
export function stringGrip(draw: number, crossbow = false): V {
  return crossbow ? [0, 0, -0.49] : [0.049, 0.096, -0.368 - bowPull * draw];
}
function bow(s: Sculpt, metal: number, trim: number, gem: number, crossbow = false) {
  const l = crossbow ? 0.49 : 0.84;
  const grip = stringGrip(0, crossbow);
  s.cylinder(O, 0.032, l * 0.306, wood, Mat.Wood, 8);
  for (const side of sides) {
    // Leaf-shaped laminations narrow into a hooked nock, with a second
    // brass limb under the tip and a glass channel on the outer face.
    const cuts = [
      [0.127, 0, 0.032, 0.031],
      [0.248, 0.054, 0.04, 0.064],
      [0.382, 0.082, 0.031, 0.051],
      [0.564, 0.044, 0.026, 0.042],
      [0.746, -0.079, 0.023, 0.039],
      [0.896, -0.218, 0.021, 0.029],
      [0.993, -0.271, 0.017, 0.019],
      [0.97, limbTip, 0.011, 0.017],
    ];
    const outer = cuts.map(([u, z, , d]) => [0, l * u * side, z + d] as V);
    s.loft(
      cuts.map(([u, z, w, d]) => [
        [0, l * u * side, z + d],
        [side * w, l * u * side, z + d * 0.33],
        [side * w, l * u * side, z - d * 0.4],
        [0, l * u * side, z - d],
        [-side * w, l * u * side, z - d * 0.4],
        [-side * w, l * u * side, z + d * 0.33],
      ]),
      metal,
      Mat.Metal,
      false,
      true,
      blend(metal, 0xacc7ce, 0.52),
    );
    for (let i = 1; i < cuts.length; i++) {
      const cap = i < 2 || i >= 6;
      s.rod(
        outer[i - 1],
        outer[i],
        cap ? 0.014 : 0.008,
        cap ? trim : gem,
        cap ? Mat.Brass : Mat.Crystal,
        cap ? 0.012 : 0.007,
        5,
      );
    }
    const root: V = [0, l * 0.213 * side, 0.081];
    const wing: V = [0, l * 0.458 * side, 0.198];
    s.rod(root, wing, 0.03, trim, Mat.Brass, 0.003, 6);
    s.rod(wing, [0, l * 0.551 * side, 0.076], 0.006, trim, Mat.Brass, 0.011, 5);
    s.crystal([0, side * l * 0.264, 0.135], 0.032, 0.146, gem);
    s.cylinder([0, l * 0.131 * side, 0], 0.04, 0.029, trim, Mat.Brass, 8);
    if (s.detail) {
      for (const d of sides) {
        const trimPath = cuts.slice(1, 6).map(([u, z, w]): V => [d * (w - 0.0055), l * side * u, z]);
        s.line(trimPath, 0.006, trim, Mat.Brass, 4);
      }
    }
    const nock: V = [0, l * 0.97 * side, limbTip];
    bolt(s, nock, 0.023, trim);
    // Skin only the four vertices at the fingers. Both tips stay fixed
    // and the string keeps its diameter all the way to full draw.
    s.patch(
      4,
      1,
      (u, v) => {
        const [x, y, z] = v ? grip : nock;
        return [x + 0.004 * cos(u * TAU), y, z + 0.004 * sin(u * TAU)];
      },
      cream,
      Mat.Light,
      true,
      (_i, end) => end,
    );
  }
  s.bind(2, () =>
    s.group(T(grip[0], grip[1], 0), () => {
      const tail = grip[2];
      s.rod([0, 0, tail], [0, 0, 0.52], 0.011, cream, Mat.Wood);
      for (const d of sides) {
        s.quad(
          [0, 0, tail + 0.028],
          [0, 0.042 * d, tail + 0.029],
          [0, 0.039 * d, tail + 0.13],
          [0, 0, tail + 0.182],
          0xc74e35,
          Mat.Cloth,
        );
        s.tri([0, 0.049 * d, 0.424], [0, 0, 0.483], [0, 0, 0.61], trim, Mat.Brass);
      }
      s.rod([0, 0, 0.45], [0, 0, 0.61], 0.036, gem, Mat.Crystal, 0.002, 5);
    }),
  );
}
/** The fuller, ricasso, grinding bevel and edge share one continuous section.
 * This keeps the inlay on the surface as the sword tapers in two axes. */
function blade(s: Sculpt, metal: number, trim: number, gem: number, h: number, w: number) {
  const scale = w / 0.154;
  const leather = 0x592f2b;
  s.cylinder([0, -0.052, 0], w * 0.25, 0.41, leather, Mat.Wood, 9);
  for (const y of [0.102, -0.178]) s.cylinder([0, y, 0], w * 0.34, 0.031, trim, Mat.Brass, 8);
  if (s.detail) {
    for (let i = 0; i < 6; i++)
      s.group(T(0, 0.071 - i * 0.042, 0, 0.19), () =>
        s.cylinder(O, w * 0.265, 0.013, i % 3 ? wood : trim, Mat.Wood, 8),
      );
  }
  s.lathe(
    [0, -0.243, 0],
    [
      [-0.071, w * 0.14],
      [-0.022, w * 0.415],
      [0.017, w * 0.415],
      [0.06, w * 0.217],
    ],
    trim,
    Mat.Brass,
    8,
  );
  s.cylinder([0, -0.246, 0], w * 0.43, 0.024, metal, Mat.Metal, 8);
  s.cylinder([0, 0.169, 0], w * 0.31, 0.094, ink, Mat.Metal, 8);
  const bladeStart = 0.187;
  const y = (u: number) => bladeStart + (h - bladeStart) * u;
  const dark = blend(ink, metal, 0.31);
  const ridge = blend(metal, 0xa6c0dc, 0.27);
  // Distance from the guard, width, thickness, width of the grooved inlay.
  const cuts = [
    [0, 0.605, 0.907, 0.304],
    [0.107, 0.838, 1, 0.428],
    [0.156, 0.864, 1, 0.403],
    [0.211, 0.731, 0.967, 0.296],
    [0.678, 0.637, 0.757, 0.219],
    [0.799, 0.574, 0.654, 0.136],
    [0.88, 0.387, 0.481, 0.017],
  ];
  const bands = [dark, trim, ridge, 0x8097b5, 0xd8e7ff];
  const tip: V = [0, h, 0];
  for (const face of sides) {
    for (const hand of sides) {
      let last: V[] = [];
      const winding = face === hand;
      for (const [u, width, thickness, channel] of cuts) {
        const at = (x: number, z: number): V => [x * w * hand, y(u), z * w * face * thickness];
        const row = [
          at(0, 0.128),
          at(channel * 0.78, 0.135),
          at(channel, 0.231),
          at(0.61 * width, 0.19),
          at(0.78 * width, 0.124),
          at(width, 0),
        ];
        for (let j = 0; j + 1 < last.length; j++) {
          const mat = j === 1 ? Mat.Brass : Mat.Metal;
          const pigment = u > 0.799 && j < 3 ? ridge : bands[j];
          if (winding) s.quad(last[j], last[j + 1], row[j + 1], row[j], pigment, mat);
          else s.quad(last[j + 1], last[j], row[j], row[j + 1], pigment, mat);
        }
        last = row;
      }
      for (let j = 0; j + 1 < last.length; j++) {
        const a = last[j],
          b = last[j + 1];
        s.tri(winding ? a : b, winding ? b : a, tip, j < 4 ? 0x9ab5d7 : bands[j], Mat.Metal);
      }
    }
    // A diamond and two separated rays. Keep the taper clear of the beveled lips.
    const inset = (x: number, u: number, z: number): V => [face * x * w, y(u), face * w * z];
    for (const side of sides) {
      const a = inset(0, 0.071, 0.15);
      const b = inset(0.241 * side, 0.141, 0.15);
      const c = inset(0, 0.251, 0.147);
      const d = inset(0, 0.141, 0.21);
      s.tri(a, side > 0 ? b : d, side > 0 ? d : b, gem, Mat.Crystal);
      s.tri(c, side > 0 ? d : b, side > 0 ? b : d, tint(gem, 0.86), Mat.Crystal);
    }
    s.tri(inset(-0.057, 0.271, 0.145), inset(0.057, 0.271, 0.145), inset(0, 0.633, 0.11), gem, Mat.Light);
    s.tri(inset(-0.05, 0.657, 0.11), inset(0.05, 0.657, 0.11), inset(0, 0.749, 0.104), gem, Mat.Crystal);
  }
  // Twin swept quillons cradle the same diamond as the Vanguard's belt.
  for (const hand of sides) {
    const guard = (x: number, y: number, z: number): V => [x * w * hand, 0.167 + y * scale, z * scale * hand];
    const sections = [
      [0, -0.044, 0.055, 0.051],
      [0.68, -0.053, 0.075, 0.049],
      [1.32, -0.018, 0.086, 0.037],
      [1.8, 0.079, 0.142, 0.012],
    ];
    let previous: V[] = [];
    for (const [x, bottom, top, z] of sections) {
      const ring: V[] = [
        guard(x, bottom, 0),
        guard(x, bottom * 0.76 + top * 0.24, z),
        guard(x, bottom * 0.38 + top * 0.62, z * 1.05),
        guard(x, top, 0),
        guard(x, bottom * 0.38 + top * 0.62, -z * 1.05),
        guard(x, bottom * 0.76 + top * 0.24, -z),
      ];
      for (let n = 0; n < previous.length; n++) {
        const k = (n + 1) % ring.length;
        const inset = n === 1 || n === 4;
        s.quad(
          previous[n],
          ring[n],
          ring[k],
          previous[k],
          inset ? metal : trim,
          inset ? Mat.Metal : Mat.Brass,
        );
      }
      previous = ring;
    }
    for (let i = 1; i < previous.length - 1; i++)
      s.tri(previous[0], previous[i + 1], previous[i], trim, Mat.Brass);
    s.group(T(0, 0.183, 0.047 * hand * scale, 0, 0, PI / 4, scale), () => {
      s.box(O, [0.137, 0.137, 0.035], trim, Mat.Brass, 0.009);
      s.box(O, [0.102, 0.102, 0.044], ink, Mat.Metal, 0.006);
      s.box(O, [0.077, 0.077, 0.067], gem, Mat.Crystal, 0.018);
    });
  }
}
// Edge Y/Z, spine Y/Z and half thickness. The floor constraint uses the
// same outline as the mesh, including the back point of the crescent.
const stations = [
  [-0.077, 0.002, 0.143, -0.032, 0.039],
  [-0.041, 0.106, 0.183, 0.133, 0.041],
  [0.003, 0.308, 0.209, 0.341, 0.039],
  [0.009, 0.455, 0.182, 0.557, 0.035],
  [-0.04, 0.614, 0.119, 0.747, 0.031],
  [-0.148, 0.762, 0.018, 0.888, 0.023],
  [-0.263, 0.873, -0.154, 0.976, 0.017],
];
const haft = 1.12;
const back: V = [0, haft + 0.151, -0.36];
const tip: V = [0, haft - 0.46, 1.02];
const crescentBounds: V[] = [tip, back, ...stations.map(([, , y, z]): V => [0, haft + y, z])];
const hammerBounds: V[] = [];
for (const x of sides) for (const z of sides) hammerBounds.push([x * 0.196, 1.03, z * 0.349]);
/** Follow both contours of the Reaper's crescent. Along the sweep each
 * section crosses the cutting edge, a light guide, steel, a gilded fillet
 * and a dark spine. The two sides of the blade meet at both points. */
function crescent(s: Sculpt, metal: number, trim: number, gem: number) {
  const h = haft;
  for (const side of sides) {
    const bands = [0xe3f4ff, gem, 0x829cbe, blend(metal, 0x8097ad, 0.32), trim, metal, ink];
    const sections = stations.map(([ey, ez, sy, sz, r]) => {
      const at = (u: number, x: number): V => [x * side * r, h + mix(ey, sy, u), mix(ez, sz, u)];
      return [
        at(0, 0),
        at(0.101, 0.211),
        at(0.183, 0.294),
        at(0.406, 0.696),
        at(0.608, 0.727),
        at(0.664, 0.945),
        at(0.895, 1),
        at(1, 0),
      ];
    });
    for (const [i, pigment] of bands.entries()) {
      const mat = i === 1 ? Mat.Crystal : i === 4 ? Mat.Brass : Mat.Metal;
      const a = side > 0 ? i : i + 1,
        b = side > 0 ? i + 1 : i;
      const first = sections[0],
        last = sections.at(-1)!;
      s.tri(back, first[b], first[a], pigment, mat);
      for (let j = 1; j < sections.length; j++) {
        const prev = sections[j - 1],
          next = sections[j];
        s.quad(prev[a], prev[b], next[b], next[a], pigment, mat);
      }
      s.tri(last[a], last[b], tip, pigment, mat);
    }
    s.group(T(0.042 * side, h + 0.052, 0, 0, 0, (-side * PI) / 2), () => {
      s.cylinder(O, 0.091, 0.023, trim, Mat.Brass, 10);
      s.cylinder([0, 0.011, 0], 0.067, 0.006, ink, Mat.Metal, 10);
      s.cylinder([0, 0.014, 0], 0.045, 0.006, gem, Mat.Crystal, 4);
    });
  }
}
function staff(s: Sculpt, id: number, metal: number, trim: number, gem: number) {
  const wand = id === WeaponId.Wand,
    scythe = id === WeaponId.Scythe,
    hammer = id === WeaponId.Hammer;
  const h = wand ? 0.44 : scythe ? haft : hammer ? 0.84 : 0.99;
  const low = wand ? -0.114 : hammer ? -0.31 : -0.86;
  const r = wand ? 0.028 : 0.039;
  s.rod([0, low, 0], [0, h, 0], r * 0.85, metal, Mat.Metal, r * 1.094, 10);
  s.cylinder(O, r * 1.048, wand ? 0.164 : 0.237, 0x6a372c, Mat.Wood, 9);
  for (const y of [low, h * 0.631, h * 0.831, h, wand ? 0.071 : 0.128]) {
    s.cylinder([0, y, 0], r * 1.47, wand ? 0.022 : 0.031, trim, Mat.Brass, 8);
  }
  if (s.detail)
    for (const hand of sides) {
      const crest: V = [hand * r * 1.009, h * 0.631, 0];
      const lip: V = [hand * r * 1.08, h * 0.811, 0];
      s.rod(crest, lip, 0.009, gem, Mat.Light, 0.007, 5);
      // Keep these tapered ferrules tight to the shaft, including its narrow heel.
      s.rod([hand * r * 0.934, wand ? 0.086 : 0.146, 0], crest, 0.004, trim, Mat.Brass, 0.008, 5);
      if (!wand && !hammer)
        s.rod([r * 0.938 * hand, -0.117, 0], [r * 0.843 * hand, low, 0], 0.004, trim, Mat.Brass, 0.009, 5);
    }
  s.crystal([0, low - 0.056, 0], 0.055, 0.186, gem);
  if (hammer) {
    s.box([0, h, 0], [0.37, 0.364, 0.55], metal, Mat.Metal, 0.065);
    for (const q of sides) {
      s.box([0, h, q * 0.26], [0.392, 0.38, 0.091], trim, Mat.Brass, 0.038);
      s.box([0, h, q * 0.323], [0.36, 0.32, 0.052], steel, Mat.Metal, 0.024);
      s.group(T(q * 0.181, h, 0, 0, 0, PI * 0.5), () => {
        cog(s, O, 0.151, trim, 7);
        s.cylinder(O, 0.044, 0.086, gem, Mat.Light, 6);
      });
    }
  } else if (scythe) {
    crescent(s, metal, trim, gem);
  } else {
    s.group(T(0, h, 0, 0, 0, 0, wand ? 0.55 : 1), () => {
      // Swept leaves cradle a detached gem at the casting socket.
      for (const side of sides) {
        const path: V[] = [
          [0, -0.147, 0],
          [side * 0.116, -0.061, 0],
          [side * 0.189, 0.058, 0],
          [side * 0.192, 0.16, 0],
          [side * 0.127, 0.269, 0],
        ];
        s.loft(
          path.map(([x, y], i) => {
            const w = [0.049, 0.052, 0.039, 0.026, 0.003][i];
            return [
              [x - w, y, 0],
              [x - w * 0.36, y, w * 0.88],
              [x + w * 0.613, y, w * 0.773],
              [x + w, y, 0],
              [x + w * 0.613, y, -w * 0.773],
              [x - w * 0.36, y, -w * 0.88],
            ];
          }),
          trim,
          Mat.Brass,
          false,
          true,
          blend(trim, cream, 0.611),
        );
        const vane: V = [side * 0.237, 0.016, 0];
        s.rod(path[1], vane, 0.031, metal, Mat.Metal, 0.019, 6);
        s.rod(vane, [side * 0.283, 0.145, 0], 0.021, trim, Mat.Brass, 0.003, 6);
        s.crystal([side * 0.241, 0.127, 0], 0.037, 0.149, gem);
        if (s.detail)
          for (const face of sides) {
            s.rod(
              [side * 0.124, -0.067, face * 0.041],
              [side * 0.178, 0.058, face * 0.033],
              0.012,
              metal,
              Mat.Metal,
              0.014,
              6,
            );
            s.rod(
              [side * 0.178, 0.058, face * 0.033],
              [side * 0.164, 0.194, face * 0.019],
              0.013,
              metal,
              Mat.Metal,
              0.002,
              5,
            );
          }
      }
      s.crystal([0, 0.131, 0], 0.093, 0.344, gem, Mat.Crystal, 6);
      const facets = s.detail ? 20 : 10;
      s.group(T(0, 0.131, 0, 0.12, 0.87), () => s.hoop(O, 0.205, 0.009, trim, Mat.Brass, facets, 4));
      s.group(T(0, 0.131, 0, -0.09, -0.946), () => s.hoop(O, 0.192, 0.006, gem, Mat.Light, facets, 4));
    });
  }
}
/** The outer point on the moving cutting edge or hammer face, in grip space. */
export function strikingPoint(id: number): V {
  if (id === WeaponId.Scythe) return tip;
  if (id === WeaponId.Hammer) return [0, 0.84, 0.349];
  return [0, id === WeaponId.Greatsword ? 1.395 : id === WeaponId.DualDaggers ? 0.63 : 1.07, 0];
}
export function cuttingEdge(id: number): readonly V[] {
  return id === WeaponId.Scythe
    ? crescentBounds
    : id === WeaponId.Hammer
      ? hammerBounds
      : [strikingPoint(id)];
}
/** Local origin is the dominant hand. The projectile path is +Z. */
export function weaponModel(s: Sculpt, id: number, element = 0, skin = 0) {
  const metal = skins[skin] ?? iron,
    gem = elements[element] ?? arc;
  const trim = skin === WeaponSkinId.Copper ? 0xa4ecde : skin === WeaponSkinId.Obsidian ? 0xb9a0ff : brass;
  if (id < WeaponId.Bow || id === WeaponId.GrenadeLauncher) gun(s, id, metal, gem, trim);
  else if (id === WeaponId.Bow) bow(s, metal, trim, gem);
  else if (id === WeaponId.Crossbow) {
    s.group(T(0, rail, prod, 0, 0, PI / 2), () => bow(s, metal, trim, gem, true));
    s.box([0, 0.083, 0.176], [0.103, 0.13, 0.915], wood, Mat.Wood, 0.027);
    s.box([0, 0.162, 0.22], [0.147, 0.052, 0.538], metal, Mat.Metal, 0.014);
    s.box([0, 0.06, -0.21], [0.131, 0.18, 0.085], trim, Mat.Brass, 0.017);
    s.box(O, [0.071, 0.184, 0.076], metal, Mat.Metal, 0.012);
    s.box([0, 0.047, 0.243], [0.118, 0.064, 0.681], metal, Mat.Metal, 0.014);
    for (const d of sides) {
      s.group(T(0.068 * d, 0.076, 0.105, 0, 0, (-d * PI) / 2, 0.064), () => gauge(s, trim, gem));
      s.rod([0.053 * d, 0.046, -0.161], [0.053 * d, 0.104, 0.043], 0.005, trim, Mat.Brass, 0.012, 5);
      s.rod([0.056 * d, 0.076, 0.169], [0.056 * d, 0.072, 0.576], 0.011, trim, Mat.Brass, 0.006, 5);
      if (s.detail)
        for (const z of [0.329, 0.397, 0.465])
          s.box([0.06 * d, 0.045, z], [0.009, 0.021, 0.035], gem, Mat.Crystal);
    }
    s.box([0, 0.083, 0.589], [0.128, 0.132, 0.052], trim, Mat.Brass, 0.013);
  } else if (([WeaponId.Staff, WeaponId.Wand, WeaponId.Scythe, WeaponId.Hammer] as number[]).includes(id))
    staff(s, id, metal, trim, gem);
  else
    blade(
      s,
      metal,
      trim,
      gem,
      strikingPoint(id)[1],
      id === WeaponId.Greatsword ? 0.154 : id === WeaponId.DualDaggers ? 0.079 : 0.11,
    );
}
export function muzzle(id: number, barrel = 0, motion?: Mechanism): V {
  if (id === WeaponId.Staff || id === WeaponId.Wand)
    return [0, id === WeaponId.Staff ? 0.99 + 0.131 : 0.44 + 0.131 * 0.55, 0];
  if (id === WeaponId.Minigun) {
    const angle = motion?.rotor ?? 0;
    return [-rotorRadius * sin(angle), 0.132 + rotorRadius * cos(angle), 0.87];
  }
  if (id === WeaponId.Bow) {
    const [x, y] = stringGrip(0);
    return [x, y, 0.62 - bowPull * (motion?.draw ?? 0)];
  }
  if (id === WeaponId.Crossbow) return [0, rail, prod + 0.613];
  return [
    id === WeaponId.Shotgun ? barrelOffset * barrel : 0,
    id === WeaponId.RocketLauncher ? 0.2 : 0.132,
    id === WeaponId.SniperRifle
      ? 1.2
      : id === WeaponId.GrenadeLauncher
        ? 0.698
        : id === WeaponId.RocketLauncher
          ? 0.932
          : 0.895,
  ];
}
/** Shared slide for the magazine mesh and the palm holding it. */
export function magazineOffset(reload: number): V {
  const pull = sin(PI * clamp((reload - 0.266) / 0.44)) ** 2;
  return [-0.071 * pull, -0.226 * pull, -0.034 * pull];
}
interface Mechanism {
  draw: number;
  age: number;
  rotor: number;
  reload: number;
}
function weaponJoints(root: M, id: number, { draw, age, rotor, reload }: Mechanism) {
  if (id === WeaponId.Minigun && rotor) return [root, multiply(root, pivot([0, 0.132, 0], 0, 0, rotor))];
  if ((id === WeaponId.AssaultRifle || id === WeaponId.SniperRifle) && reload)
    return [root, multiply(root, T(...magazineOffset(reload)))];
  if ((id === WeaponId.Bow || id === WeaponId.Crossbow) && (draw || age < 0.235)) {
    // The crossbow snaps forward and recocks while the next bolt seats.
    const crossbow = id === WeaponId.Crossbow;
    const [x, y, nockZ] = stringGrip(0, crossbow);
    const recoil = crossbow ? clamp(1 - (age - 0.061) / 0.141) : sin(age * 88) * Math.exp(-age * 24);
    const travel = draw ? bowPull * draw : -(crossbow ? 0.15 : 0.04) * recoil;
    const size = draw ? 1 : clamp((age - 0.129) / 0.106, 0.001, 1);
    const nock = (crossbow ? prod : 0) + nockZ;
    return [
      root,
      multiply(root, T(0, 0, -travel)),
      multiply(
        root,
        T(x * (1 - size), (crossbow ? rail : y) * (1 - size), nock * (1 - size) - travel, 0, 0, 0, size),
      ),
    ];
  }
}
export function drawWeapon(
  stage: Stage,
  root: M,
  id: number,
  element = 0,
  skin = 0,
  opacity = 1,
  detail = 1,
  motion?: Mechanism,
) {
  const key = 'weapon/' + [id, element, skin].join('/');
  stage.draw(
    key,
    (s) => weaponModel(s, id, element, skin),
    root,
    0xffffff,
    opacity,
    opacity < 1 ? 'translucent' : 'opaque',
    motion && weaponJoints(root, id, motion),
    detail,
  );
}
