import type { GearFinish } from '../../../../packages/progression/types';
import { alloy, enamel, ferrule, fillet, jewel } from './metalwork';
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
export function shield(
  s: Sculpt,
  metal: number,
  trim: number,
  gem: number,
  size = 1,
  round = false,
  finish: GearFinish = 0,
) {
  s.group(T(0, 0, 0, 0, 0, 0, size), () => {
    trim = alloy(finish, trim);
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
    jewel(s, [0, 0.022, 0.181], 0.136, gem, trim, finish);
    if (!round) {
      // Raised border follows the bevel rather than projecting a flat decal.
      for (const d of sides) {
        fillet(
          s,
          [
            [d * 0.244, 0.283, 0.115],
            [d * 0.222, -0.171, 0.122],
            [0, -0.388, 0.162],
          ],
          0.013,
          trim,
        );
        if (finish)
          fillet(
            s,
            [
              [d * 0.086, -0.114, 0.164],
              [d * 0.172, -0.126, 0.141],
              [0, -0.317, 0.17],
            ],
            0.029,
            trim,
            finish === 3,
          );
        if (s.detail) {
          s.rod([d * 0.077, -0.14, -0.076], [d * 0.077, 0.144, -0.076], 0.027, wood, Mat.Leather);
          for (const y of [-0.142, 0.145])
            s.rod([d * 0.077, y, -0.088], [d * 0.077, y, 0.031], 0.033, trim, Mat.Brass);
        }
      }
    }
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
function scattergun(s: Sculpt, metal: number, gem: number, trim: number, finish: GearFinish) {
  const walnut = 0xab3e2a;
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
    // A scalloped cheek plate joins the hinge and the walnut stock.
    s.group(T(d * 0.075, 0.036, -0.228, (d * PI) / 2), () => {
      fillet(
        s,
        [
          [d * 0.061, -0.066, 0],
          [0, 0.043, 0],
          [-d * 0.16, 0.094, -0.022],
        ],
        0.024,
        trim,
      );
    });
    if (finish)
      s.group(T(d * 0.133, 0.066, 0.391, (d * PI) / 2), () => jewel(s, O, 0.057, gem, trim, finish));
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
      // Inset bores with a bright machined inner lip.
      s.cylinder([0, 0.884, 0], 0.073, 0.006, 0x0a0c1b, Mat.Metal, n);
      s.ring([0, 0.8875, 0], 0.078, 0.011, edge, Mat.Brass, n);
      s.lathe(
        O,
        [
          [0.561, 0.065],
          [0.613, 0.076],
          [0.668, 0.071],
        ],
        tint(walnut, 0.61),
        Mat.Paint,
        n,
        false,
        false,
        walnut,
      );
      if (finish) ferrule(s, [0, 0.565, 0], 0.082, trim, finish);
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
interface Hardware {
  metal: number;
  gem: number;
  trim: number;
  finish: GearFinish;
}

function tube(s: Sculpt, x: number, y: number, a: number, b: number, r: number, c: number, n = 12) {
  s.rod([x, y, a], [x, y, b], r, c, Mat.Metal, r, n, true);
}

function receiver(s: Sculpt, id: number, { metal, gem, trim, finish }: Hardware) {
  const launcher = id === WeaponId.RocketLauncher || id === WeaponId.GrenadeLauncher;
  const snipe = id === WeaponId.SniperRifle;
  // Swept rifle stocks, a compact metal shoulder brace for the heavy arms.
  const rifle = !launcher && id !== WeaponId.Minigun;
  const stock = snipe ? 0x944329 : rifle ? 0xac6233 : metal;
  s.group(T(0, 0, 0, 0, PI / 2), () =>
    s.lathe(
      O,
      [
        [-0.38, 0.061, 0.102, 0, -0.068],
        [-0.317, 0.071, 0.107, 0, -0.069],
        [-0.218, 0.061, snipe ? 0.086 : 0.057, 0, -0.099],
        [-0.109, 0.046, 0.048, 0, -0.105],
        [-0.036, 0.076, 0.081, 0, -0.116],
      ],
      tint(stock, 0.63),
      rifle ? Mat.Wood : Mat.Metal,
      10,
      false,
      true,
      stock,
    ),
  );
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
  if (rifle) {
    s.bind(1, () =>
      s.group(T(0, -0.036, 0.19, 0, -0.15), () => {
        // A short box on the sniper. The longer curved magazine, ribs
        // and heel all ride the assault rifle's animated loading joint.
        if (snipe) {
          s.box([0, 0.043, 0], [0.107, 0.168, 0.17], iron, Mat.Metal, 0.018);
          s.box([0, -0.04, 0], [0.114, 0.035, 0.178], trim, Mat.Brass, 0.008);
        } else {
          s.lathe(
            O,
            [
              [-0.179, 0.057, 0.079, 0, 0.032],
              [-0.113, 0.058, 0.079, 0, 0.012],
              [-0.034, 0.056, 0.079],
              [0.118, 0.053, 0.078],
            ],
            steel,
            Mat.Metal,
            8,
          );
          s.group(T(0, -0.18, 0.033, 0, -0.27), () =>
            s.box(O, [0.126, 0.044, 0.172], trim, Mat.Brass, 0.011),
          );
          for (const d of sides)
            for (const z of [-0.032, 0, 0.032])
              s.line(
                [
                  [d * 0.055, 0.069, z],
                  [d * 0.055, -0.033, z],
                  [d * 0.056, -0.113, z + 0.012],
                  [d * 0.055, -0.168, z + 0.031],
                ],
                0.008,
                ink,
                Mat.Metal,
                4,
              );
        }
      }),
    );
  }
  for (const side of sides) {
    if (finish) {
      // Damascene chevrons, matched on both sides of the stock.
      s.group(T(side * 0.069, 0.089, -0.293, (side * PI) / 2), () => {
        jewel(s, O, 0.053, gem, trim, finish);
        fillet(
          s,
          [
            [0, 0.064, 0],
            [side * -0.074, 0.046, -0.004],
            [side * -0.199, 0.037, -0.004],
          ],
          0.017,
          trim,
        );
      });
    }
    // The launcher chamber sits over the receiver and carries the dial instead.
    if (!launcher) {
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
}

function launcher(s: Sculpt, grenade: boolean, { metal, gem, trim, finish }: Hardware) {
  const l = grenade ? 0.66 : 0.89;
  const radius = grenade ? 0.112 : 0.155;
  const height = grenade ? 0.132 : 0.2;
  tube(s, 0, height, -0.3, l, radius, metal);
  for (const z of [-0.3, -0.15, 0.22, 0.46, l - 0.12, l])
    tube(s, 0, height, z - 0.024, z + 0.024, radius * 1.115, trim);
  tube(s, 0, height, l + 0.024, l + 0.031, radius * 0.92, ink);
  s.group(T(0, height, l, 0, PI / 2), () => {
    s.ring([0, 0.032, 0], radius * 0.88, radius * 0.1, steel, Mat.Metal, 16);
    if (!grenade)
      s.lathe(
        O,
        [
          [0.031, 0.117],
          [0.036, 0.082],
          [0.039, 0.022],
        ],
        0xb52d27,
        Mat.Paint,
        12,
        false,
        true,
        gem,
      );
    else s.ring([0, 0.033, 0], 0.071, 0.008, gem, Mat.Crystal, 12);
  });
  if (grenade) {
    // Six exposed cartridges sit parallel to the bore, held by a pair of fluted collars.
    s.group(T(0, height - 0.058, 0, 0, PI / 2), () => {
      for (let i = 0; i < 6; i++)
        s.group(T(0, 0, 0, ((i + 0.5) * TAU) / 6), () => {
          s.cylinder([0, 0.244, 0.157], 0.073, 0.258, 0x446749, Mat.Paint, 10, 0.071);
          s.cylinder([0, 0.338, 0.157], 0.074, 0.044, trim, Mat.Brass, 10);
          s.cylinder([0, 0.386, 0.157], 0.063, 0.059, gem, Mat.Crystal, 8, 0.027);
          if (s.detail) s.cylinder([0, 0.171, 0.157], 0.075, 0.015, ink, Mat.Metal, 10);
        });
      for (const z of [0.116, 0.381]) {
        s.cylinder([0, z, 0], 0.231, 0.037, metal, Mat.Metal, 12);
        s.cylinder([0, z + 0.01, 0], 0.236, 0.017, trim, Mat.Brass, 12);
      }
      if (finish) ferrule(s, [0, 0.534, -0.058], 0.132, trim, finish);
    });
    s.box([0, 0.287, 0.054], [0.08, 0.082, 0.04], trim, Mat.Brass, 0.013);
    s.group(T(0, 0.363, 0.054, 0, PI / 2), () => s.hoop(O, 0.058, 0.012, trim, Mat.Brass, 12, 4));
  } else {
    s.group(T(0, height, 0, 0, PI / 2), () => {
      s.lathe(
        O,
        [
          [-0.369, 0.209],
          [-0.321, 0.203],
          [-0.15, 0.138],
        ],
        ink,
        Mat.Metal,
        12,
        false,
        true,
        metal,
      );
      s.cylinder([0, -0.362, 0], 0.213, 0.034, trim, Mat.Brass, 12);
      if (finish) ferrule(s, [0, 0.617, 0], 0.179, trim, finish);
      else s.cylinder([0, 0.675, 0], 0.158, 0.164, 0xc3402b, Mat.Paint, 12);
    });
    for (const d of sides) {
      s.group(T(0, height, 0.736, d * 0.36, 0, d * 0.85), () => {
        s.box([0, 0.146, 0], [0.044, 0.153, 0.213], 0xa63228, Mat.Paint, 0.016);
        s.box([0, 0.221, 0], [0.048, 0.024, 0.213], trim, Mat.Brass, 0.008);
      });
    }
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
}

function minigun(s: Sculpt, { metal, gem, trim, finish }: Hardware) {
  const height = 0.132,
    l = 0.86;
  tube(s, 0, height, 0.1, 0.33, 0.16, metal);
  s.bind(1, () => {
    for (let i = 0; i < 6; i++) {
      const x = rotorRadius * sin((i * TAU) / 6),
        y = height + rotorRadius * cos((i * TAU) / 6);
      tube(s, x, y, 0.2, l, 0.035, steel, 8);
      tube(s, x, y, l - 0.061, l + 0.002, 0.043, trim, 8);
      tube(s, x, y, l + 0.002, l + 0.003, 0.029, 0x0a1021, 8);
      if (s.detail) tube(s, x, y, 0.511, 0.687, 0.037, ink, 8);
    }
    for (const z of [0.32, 0.45, 0.74]) tube(s, 0, height, z - 0.026, z + 0.026, 0.135, trim);
  });
  s.rod([-0.17, -0.015, 0.198], [0.17, -0.015, 0.198], 0.152, metal, Mat.Metal, 0.152, 12);
  for (const d of sides)
    s.group(T(d * 0.172, -0.015, 0.198, (d * PI) / 2), () => {
      s.group(T(0, 0, 0, 0, PI / 2), () => cog(s, O, 0.143, trim, 10));
      jewel(s, [0, 0, 0.024], 0.064, gem, trim, finish);
    });
  s.line(
    [
      [0, 0.236, -0.062],
      [0, 0.394, -0.051],
      [0, 0.394, 0.261],
      [0, 0.267, 0.329],
    ],
    0.036,
    trim,
    Mat.Brass,
  );
  tube(s, 0, 0.394, -0.036, 0.25, 0.046, wood);
  if (s.detail) for (let j = 0; j < 5; j++) tube(s, 0, 0.394, j * 0.049, j * 0.049 + 0.015, 0.048, ink);
}

function rifleBarrel(s: Sculpt, snipe: boolean, { metal, gem, trim, finish }: Hardware) {
  const l = snipe ? 1.17 : 0.86,
    height = 0.132,
    radius = 0.057;
  const x = 0;
  tube(s, x, height, 0.21, l, radius, steel);
  tube(s, x, height, 0.529, l - 0.155, radius * 1.091, ink, 8);
  for (const sx of sides)
    s.box([x + sx * radius * 1.07, height, (l + 0.374) / 2], [0.009, 0.019, l - 0.721], trim, Mat.Brass);
  if (s.detail)
    for (const z of [0.562, 0.605, 0.648]) tube(s, x, height, z - 0.008, z + 0.008, radius * 1.144, metal, 8);

  tube(s, x, height, 0.28, 0.52, radius * 1.22, metal);
  for (const z of [0.3, 0.36, 0.48, l - 0.14]) tube(s, x, height, z - 0.017, z + 0.017, radius * 1.31, trim);
  tube(s, x, height, l - 0.08, l, radius * 1.32, metal);
  if (s.detail)
    for (const sx of sides)
      for (const z of [l - 0.061, l - 0.023])
        s.box([x + sx * radius * 1.299, height, z], [0.007, 0.044, 0.021], ink, Mat.Metal);
  tube(s, x, height, l, l + 0.025, radius * 1.39, trim);
  tube(s, x, height, l + 0.025, l + 0.027, radius, ink);
  for (const sx of sides)
    s.box([x + sx * radius * 1.24, height, 0.419], [0.01, 0.021, 0.086], gem, Mat.Light);
  if (snipe) {
    s.box([0, 0.258, 0.085], [0.06, 0.095, 0.15], metal, Mat.Metal, 0.01);
    s.group(T(0, 0.342, 0, 0, PI / 2), () => {
      s.lathe(
        O,
        [
          [-0.189, 0.073],
          [-0.096, 0.077],
          [-0.045, 0.049],
          [0.193, 0.049],
          [0.288, 0.098],
          [0.396, 0.105],
        ],
        ink,
        Mat.Metal,
        14,
        true,
        true,
        metal,
      );
      for (const z of [-0.168, -0.099, 0.112, 0.293, 0.396])
        s.cylinder([0, z, 0], z < 0 ? 0.083 : z > 0.2 ? 0.11 : 0.065, 0.034, trim, Mat.Brass, 14);
      s.cylinder([0, 0.416, 0], 0.083, 0.013, 0x3998eb, Mat.Crystal, 16);
      s.cylinder([0, -0.191, 0], 0.054, 0.008, gem, Mat.Crystal, 12);
    });
    s.cylinder([0, 0.397, 0.046], 0.041, 0.084, metal, Mat.Metal, 12);
    s.cylinder([0, 0.438, 0.046], 0.049, 0.024, trim, Mat.Brass, 12);
    if (finish) s.group(T(0, height, 0.804, 0, PI / 2), () => ferrule(s, O, 0.081, trim, finish));
  } else {
    // Stepped cooling jacket and protected front sight.
    s.box([0, 0.207, 0.428], [0.122, 0.062, 0.389], metal, Mat.Metal, 0.016);
    for (let i = 0; i < 5; i++)
      s.box([0, 0.241, 0.279 + i * 0.073], [0.131, 0.022, 0.032], trim, Mat.Brass, 0.006);
    s.box([0, 0.237, 0.692], [0.037, 0.141, 0.041], metal, Mat.Metal, 0.009);
    s.box([0, 0.314, 0.692], [0.074, 0.027, 0.048], trim, Mat.Brass, 0.005);
    if (finish) s.group(T(0, height, 0.553, 0, PI / 2), () => ferrule(s, O, 0.087, trim, finish));
    s.box([0, 0.27, 0.124], [0.043, 0.056, 0.076], iron, Mat.Metal, 0.012);
    s.box([0, 0.268, 0.086], [0.022, 0.03, 0.004], gem, Mat.Light);
  }
}

function gun(s: Sculpt, id: number, metal: number, gem: number, trim: number, finish: GearFinish) {
  firearmGrip(s, trim);
  if (id === WeaponId.Shotgun) return scattergun(s, metal, gem, trim, finish);
  const parts = { metal, gem, trim, finish };
  receiver(s, id, parts);
  if (id === WeaponId.RocketLauncher || id === WeaponId.GrenadeLauncher)
    launcher(s, id === WeaponId.GrenadeLauncher, parts);
  else if (id === WeaponId.Minigun) minigun(s, parts);
  else rifleBarrel(s, id === WeaponId.SniperRifle, parts);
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
function bow(s: Sculpt, metal: number, trim: number, gem: number, finish: GearFinish, crossbow = false) {
  const l = crossbow ? 0.49 : 0.84;
  const grip = stringGrip(0, crossbow);
  const stave = crossbow ? blend(0xb92f2f, metal, 0.22) : blend(0x9b4835, metal, 0.35);
  s.cylinder(O, 0.035, l * 0.306, wood, Mat.Leather, 8);
  if (s.detail)
    for (let j = -2; j <= 2; j++)
      s.cylinder([0, j * l * 0.042, 0], 0.038, l * 0.022, 0x552823, Mat.Leather, 8);
  for (const side of sides) {
    // Leaf-shaped laminations narrow into a hooked nock, with a second
    // brass limb under the tip and a glass channel on the outer face.
    const cuts = [
      [0.127, 0, 0.032, 0.031],
      [0.248, 0.054, 0.049, 0.078],
      [0.382, 0.082, 0.042, 0.075],
      [0.564, 0.044, 0.035, 0.061],
      [0.746, -0.079, 0.032, 0.054],
      [0.896, -0.218, 0.024, 0.037],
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
      stave,
      Mat.Wood,
      false,
      true,
      blend(stave, 0xe1522f, 0.25),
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
    // A recurved horn on the back of each limb and a matching cut inset
    // on either face. Neither passes through the travelling bowstring.
    for (const d of sides)
      s.group(T(0, 0, 0, (d * PI) / 2), () => {
        const pt = (u: number, z: number, w: number): V => [-z * d, l * u * side, w];
        fillet(
          s,
          [pt(0.39, 0.075, 0.042), pt(0.57, 0.023, 0.035), pt(0.76, -0.092, 0.029), pt(0.93, -0.232, 0.019)],
          0.022,
          trim,
        );
        fillet(s, [pt(0.69, 0, 0.021), pt(0.87, -0.116, 0.026), pt(1.02, -0.147, 0.002)], 0.032, trim);
        jewel(s, pt(0.288, 0.064, 0.046), crossbow ? 0.052 : 0.071, gem, trim, finish);
        if (finish) {
          // A second, swept limb leaves a sliver of air over the glass
          // channel. The longer tip clears the arrow even at full draw.
          fillet(
            s,
            [pt(0.29, 0.093, 0.031), pt(0.45, 0.205, 0.024), pt(0.58, 0.235, 0.017), pt(0.75, 0.194, 0)],
            0.045,
            trim,
            finish === 3,
          );
          fillet(s, [pt(0.43, 0.194, 0.024), pt(0.55, 0.158, 0.012), pt(0.65, 0.042, 0.012)], 0.018, trim);
        }
      });
    const nock: V = [0, l * 0.97 * side, limbTip];
    bolt(s, nock, 0.023, trim);
    // Skin only the four vertices at the fingers. Both tips stay fixed
    // and the string keeps its diameter all the way to full draw.
    s.patch(
      4,
      1,
      (u, v) => {
        const [x, y, z] = v ? grip : nock;
        return [x + 0.0065 * cos(u * TAU), y, z + 0.0065 * sin(u * TAU)];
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
      s.rod([0, 0, tail], [0, 0, 0.52], 0.015, cream, Mat.Wood);
      for (const d of sides) {
        s.quad(
          [0, 0, tail + 0.028],
          [0, 0.042 * d, tail + 0.029],
          [0, 0.039 * d, tail + 0.13],
          [0, 0, tail + 0.182],
          0xc74e35,
          Mat.Cloth,
        );
        s.tri([0, 0.059 * d, 0.424], [0, 0, 0.483], [0, 0, 0.61], trim, Mat.Brass);
        s.tri([0.053 * d, 0, 0.427], [0, 0, 0.61], [0, 0, 0.466], trim, Mat.Brass);
        s.tri([0, 0, tail + 0.023], [0.051 * d, 0, tail + 0.042], [0, 0, tail + 0.151], 0xcc361c, Mat.Cloth);
      }
      s.rod([0, 0, 0.45], [0, 0, 0.61], 0.036, gem, Mat.Crystal, 0.002, 5);
    }),
  );
}
/** The fuller, ricasso, grinding bevel and edge share one continuous section.
 * This keeps the inlay on the surface as the sword tapers in two axes. */
function bladeInlay(s: Sculpt, face: number, w: number, y: (u: number) => number, gem: number) {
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

function bladeFaces(s: Sculpt, h: number, w: number, { metal, gem, trim, finish }: Hardware) {
  const dagger = h < 0.7;
  const broad = h > 1.3;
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
    [0.463, dagger ? 1.027 : broad ? 0.785 : 0.689, 0.87, 0.264],
    [0.678, dagger ? 0.966 : broad ? 0.735 : 0.637, 0.757, 0.219],
    [0.799, 0.574, 0.654, 0.136],
    [0.88, 0.387, 0.481, 0.017],
  ];
  const bands = [dark, trim, ridge, dagger ? 0xb5accc : 0x97afcc, 0xe7f4ff];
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
    // Tapered etching alongside the fuller. Keep an unbroken cutting edge.
    if (finish || s.detail) {
      s.group(T(0, 0, 0, face > 0 ? 0 : PI), () => {
        for (const d of sides) {
          fillet(
            s,
            [
              [d * w * 0.49, y(0.127), w * 0.219],
              [d * w * 0.357, y(0.304), w * 0.202],
              [d * w * 0.266, y(0.583), w * 0.167],
            ],
            w * (finish ? 0.068 : 0.034),
            trim,
            finish === 3,
          );
        }
      });
    }
    bladeInlay(s, face, w, y, gem);
  }
}

function blade(
  s: Sculpt,
  metal: number,
  trim: number,
  gem: number,
  h: number,
  w: number,
  finish: GearFinish,
) {
  const scale = w / 0.154;
  const dagger = h < 0.7;
  const broad = h > 1.3;
  const leather = 0x592f2b;
  s.cylinder([0, -0.052, 0], w * 0.25, 0.41, leather, Mat.Leather, 9);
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
  bladeFaces(s, h, w, { metal, gem, trim, finish });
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
    s.group(T(0, 0.183, 0.053 * hand * scale, hand > 0 ? 0 : PI, 0, 0, scale), () => {
      jewel(s, O, 0.105, gem, trim, finish, dagger ? 0.88 : 1.14);
      for (const d of sides) {
        fillet(
          s,
          [
            [0.059 * d, -0.009, 0],
            [d * 0.168, 0.033, -0.009],
            [d * 0.267, 0.105, -0.042],
          ],
          0.016,
          trim,
        );
        if (broad || finish)
          fillet(
            s,
            [
              [d * 0.061, 0.002, 0],
              [d * 0.127, 0.089, -0.022],
              [d * 0.142, 0.199, -0.043],
            ],
            0.029,
            trim,
            finish === 3,
          );
        if (dagger)
          fillet(
            s,
            [
              [d * 0.061, -0.02, 0],
              [d * 0.234, -0.048, -0.026],
              [d * 0.25, -0.191, -0.051],
            ],
            0.048,
            trim,
          );
      }
    });
    if (finish)
      s.group(T(0, -0.245, hand * w * 0.42, hand > 0 ? 0 : PI), () =>
        jewel(s, O, w * 0.272, gem, trim, finish),
      );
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
function crescent(s: Sculpt, metal: number, trim: number, gem: number, finish: GearFinish) {
  const h = haft;
  for (const side of sides) {
    const bands = [0xe3f4ff, gem, 0x9799db, blend(metal, 0x745293, 0.5), trim, metal, ink];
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
    s.group(T(0.044 * side, h + 0.052, 0, (side * PI) / 2), () => {
      jewel(s, O, 0.113, gem, trim, finish);
      // A feathered counterweight inside the crescent's existing reach.
      fillet(
        s,
        [
          [0, -0.068, 0],
          [side * 0.177, 0.023, -0.015],
          [side * 0.351, 0.098, -0.044],
        ],
        0.048,
        trim,
      );
      fillet(
        s,
        [
          [0, -0.083, 0],
          [side * 0.115, -0.113, -0.022],
          [side * 0.203, -0.2, -0.043],
        ],
        0.052,
        metal,
      );
      for (let j = 0; j < (finish ? 4 : 2); j++) {
        const z = 0.139 + j * 0.104;
        fillet(
          s,
          [
            [-side * z, 0.03, -0.007],
            [-side * (z + 0.079), 0.122, -0.006],
            [-side * (z + 0.137), 0.129, -0.006],
          ],
          0.021,
          trim,
          finish === 3,
        );
      }
    });
  }
}
function hammerHead(s: Sculpt, h: number, { metal, gem, trim, finish }: Hardware) {
  s.box([0, h, 0], [0.37, 0.364, 0.55], metal, Mat.Metal, 0.065);
  for (const q of sides) {
    s.box([0, h, q * 0.26], [0.392, 0.38, 0.091], trim, Mat.Brass, 0.038);
    s.box([0, h, q * 0.323], [0.36, 0.32, 0.052], steel, Mat.Metal, 0.024);
    s.group(T(q * 0.186, h, 0, (q * PI) / 2), () => {
      s.group(T(0, 0, 0, 0, PI / 2), () => cog(s, O, 0.16, trim, 8));
      jewel(s, [0, 0, 0.022], 0.112, gem, trim, finish, 1.08);
      for (const d of sides) {
        s.box([d * 0.177, 0, 0], [0.043, 0.338, 0.043], ink, Mat.Metal, 0.01);
        for (const j of sides)
          fillet(
            s,
            [
              [0, 0.13 * j, 0.021],
              [d * 0.15, 0.113 * j, 0.024],
              [d * 0.193, 0.024 * j, 0.021],
            ],
            0.021,
            trim,
          );
      }
    });
    // Recessed striking plate with a segmented steel face.
    s.group(T(0, h, q * 0.348, q > 0 ? 0 : PI), () => {
      for (let j = -1; j <= 1; j++) s.box([0, j * 0.081, 0], [0.294, 0.016, 0.002], ink, Mat.Metal);
    });
  }
}

/** Crown the floating focus with two swept prongs, open at the casting point. */
function coronet(s: Sculpt, trim: number, gem: number, finish: GearFinish) {
  for (const d of sides) {
    fillet(
      s,
      [
        [d * 0.098, -0.079, 0],
        [d * 0.284, 0.001, 0],
        [d * 0.356, 0.169, 0],
        [d * 0.31, 0.376, 0],
      ],
      0.057,
      trim,
    );
    fillet(
      s,
      [
        [d * 0.282, 0.02, 0.012],
        [d * 0.236, -0.108, 0],
        [d * 0.084, -0.24, 0],
      ],
      0.036,
      trim,
      finish === 3,
    );
    s.crystal([d * 0.263, 0.211, 0], 0.045, 0.195, gem, Mat.Crystal, 5);
  }
}

function castingFocus(s: Sculpt, h: number, wand: boolean, { metal, gem, trim, finish }: Hardware) {
  s.group(T(0, h, 0, 0, 0, 0, wand ? 0.55 : 1), () => {
    if (wand) {
      // The wand is a miniature sunburst. Its central prism coincides
      // with the casting socket and stays visible from either side.
      s.group(T(0, 0.131, 0), () => {
        for (let j = 0; j < 8; j++) {
          const l = j % 2 ? 0.232 : 0.339;
          s.group(T(0, 0, 0, 0, 0, (j * PI) / 4), () => {
            s.lathe(
              O,
              [
                [0.081, 0.046, 0.022],
                [0.147, 0.063, 0.04],
                [l, 0.001, 0.001],
              ],
              trim,
              Mat.Brass,
              4,
              false,
              true,
              edge,
            );
            if (finish) s.crystal([0, 0.224, 0], 0.041, 0.164, gem, Mat.Crystal, 4);
          });
        }
        s.group(T(0, 0, 0, 0, PI / 2), () => s.hoop(O, 0.162, 0.016, trim, Mat.Brass, 16, 5));
        for (const d of sides)
          s.group(T(0, 0, 0, d < 0 ? PI : 0), () => jewel(s, O, 0.155, gem, trim, finish, 1.11));
      });
      return;
    }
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
    if (finish) coronet(s, trim, gem, finish);
    s.crystal([0, 0.131, 0], 0.122, 0.391, gem, Mat.Crystal, 6);
    for (const d of sides) {
      s.group(T(d * 0.152, 0.155, 0, -0.173, 0, -d * 0.467), () =>
        s.crystal(O, 0.058, 0.253, gem, Mat.Crystal, 5),
      );
      s.group(T(0, -0.062, d * 0.065, d < 0 ? PI : 0), () => jewel(s, O, 0.091, gem, trim, finish));
    }
    const facets = s.detail ? 20 : 10;
    s.group(T(0, 0.131, 0, 0.12, 0.87), () => s.hoop(O, 0.205, 0.009, trim, Mat.Brass, facets, 4));
    s.group(T(0, 0.131, 0, -0.09, -0.946), () => s.hoop(O, 0.192, 0.006, gem, Mat.Light, facets, 4));
  });
}

function winding(
  s: Sculpt,
  h: number,
  low: number,
  r: number,
  wand: boolean,
  hammer: boolean,
  trim: number,
  gem: number,
) {
  if (s.detail)
    for (let j = -2; j <= 2; j++) {
      s.group(T(0, j * 0.038, 0, 0.29), () => s.cylinder(O, r * 1.11, 0.016, 0x46202b, Mat.Leather, 10));
    }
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
}

function staff(s: Sculpt, id: number, metal: number, trim: number, gem: number, finish: GearFinish) {
  const wand = id === WeaponId.Wand,
    scythe = id === WeaponId.Scythe,
    hammer = id === WeaponId.Hammer;
  const h = wand ? 0.44 : scythe ? haft : hammer ? 0.84 : 0.99;
  const low = wand ? -0.114 : hammer ? -0.31 : -0.86;
  const r = wand ? 0.032 : hammer ? 0.046 : 0.045;
  s.rod([0, low, 0], [0, h, 0], r * 0.91, metal, Mat.Metal, r * 1.18, 10);
  // Fluted upper haft and leather winding around the lower grip.
  const neck = wand ? 0.261 : hammer ? 0.576 : scythe ? 0.916 : 0.769;
  ferrule(s, [0, neck, 0], r * (wand ? 1.54 : 1.88), trim, finish);
  s.lathe(
    O,
    [
      [0.137, r],
      [neck * 0.71, r * 1.28],
      [neck, r * 1.48],
    ],
    hammer ? 0x854433 : scythe ? 0x632569 : 0x245298,
    hammer ? Mat.Wood : Mat.Paint,
    8,
    false,
    true,
    metal,
  );
  for (const d of sides) {
    s.rod([0, 0.14, r * d], [0, neck, r * 1.461 * d], r * 0.13, trim, Mat.Brass, r * 0.25, 5);
    if (!wand) s.cylinder([0, -0.176 + d * 0.029, 0], r * 1.13, 0.027, trim, Mat.Brass, 9);
  }
  winding(s, h, low, r, wand, hammer, trim, gem);
  if (hammer) hammerHead(s, h, { metal, gem, trim, finish });
  else if (scythe) crescent(s, metal, trim, gem, finish);
  else castingFocus(s, h, wand, { metal, gem, trim, finish });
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
export function weaponModel(s: Sculpt, id: number, element = 0, skin = 0, finish: GearFinish = 0) {
  const metal = skin ? (skins[skin] ?? iron) : enamel(finish, iron),
    gem = elements[element] ?? arc;
  const trim = alloy(
    finish,
    skin === WeaponSkinId.Copper ? 0xa4ecde : skin === WeaponSkinId.Obsidian ? 0xb9a0ff : brass,
  );
  if (id < WeaponId.Bow || id === WeaponId.GrenadeLauncher) gun(s, id, metal, gem, trim, finish);
  else if (id === WeaponId.Bow) bow(s, metal, trim, gem, finish);
  else if (id === WeaponId.Crossbow) {
    s.group(T(0, rail, prod, 0, 0, PI / 2), () => bow(s, metal, trim, gem, finish, true));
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
    // Twin dovetailed rails leave a clear channel under the bolt.
    for (const d of sides) {
      s.box([d * 0.059, 0.194, 0.227], [0.032, 0.027, 0.638], trim, Mat.Brass, 0.006);
      s.box([d * 0.08, 0.152, 0.213], [0.032, 0.083, 0.497], 0xa92c25, Mat.Paint, 0.009);
      s.rod([d * 0.057, 0.093, -0.244], [d * 0.117, 0.13, -0.055], 0.024, metal, Mat.Metal, 0.055);
    }
    s.box([0, 0.083, 0.589], [0.128, 0.132, 0.052], trim, Mat.Brass, 0.013);
  } else if (([WeaponId.Staff, WeaponId.Wand, WeaponId.Scythe, WeaponId.Hammer] as number[]).includes(id))
    staff(s, id, metal, trim, gem, finish);
  else
    blade(
      s,
      metal,
      trim,
      gem,
      strikingPoint(id)[1],
      id === WeaponId.Greatsword ? 0.154 : id === WeaponId.DualDaggers ? 0.079 : 0.11,
      finish,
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
  finish: GearFinish = 0,
) {
  const key = 'weapon/' + [id, element, skin].join('/') + (finish ? '/' + finish : '');
  stage.draw(
    key,
    (s) => weaponModel(s, id, element, skin, finish),
    root,
    0xffffff,
    opacity,
    opacity < 1 ? 'translucent' : 'opaque',
    motion && weaponJoints(root, id, motion),
    detail,
  );
}
