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
  multiply,
  sum,
} from './sculpt';
import type { Stage } from './pipeline';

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
          s.tri([0, 0.04, 0.16 + j * 0.016], front[n], front[i], j ? metal : trim, j ? Mat.Metal : Mat.Brass);
          s.quad(front[i], front[n], back[n], back[i], j ? metal : trim, Mat.Brass);
          if (!j) s.tri([0, 0, -0.08], back[i], back[n], wood, Mat.Wood);
        }
      }
      for (const side of sides) {
        s.rod([0, -0.26, 0.152], [side * 0.204, 0.18, 0.134], 0.022, trim, Mat.Brass, 0.033);
        s.rod([0, 0.26, 0.152], [side * 0.204, -0.1, 0.134], 0.022, trim, Mat.Brass, 0.033);
        for (const y of [-0.18, 0.06, 0.29]) bolt(s, [side * 0.27, y, 0.103], 0.021, edge);
      }
    }
    s.group(T(0, 0.022, 0.17, 0, 0, PI * 0.25), () => {
      s.box(O, [0.2, 0.2, 0.05], trim, Mat.Brass, 0.023);
      s.box([0, 0, 0.03], [0.138, 0.138, 0.047], gem, Mat.Crystal, 0.02);
    });
  });
}
function gun(s: Sculpt, id: number, metal: number, gem: number, trim: number) {
  const rockets = id === 4,
    grenade = id === 14,
    snipe = id === 2,
    shotgun = id === 1,
    mini = id === 3;
  const l = rockets ? 0.89 : grenade ? 0.66 : snipe ? 1.17 : 0.86;
  const radius = rockets ? 0.155 : grenade ? 0.112 : mini ? 0.136 : shotgun ? 0.071 : 0.057;
  const height = rockets ? 0.2 : 0.132;
  // Engine core and polished stock.
  s.group(T(0, 0.02, -0.018, 0, 0.21), () => s.box(O, [0.082, 0.27, 0.112], wood, Mat.Wood, 0.016));
  s.box([0, 0.088, -0.21], [0.118, 0.148, 0.34], metal, Mat.Metal, 0.032);
  s.box([0, 0.067, -0.38], [0.13, 0.207, 0.04], trim, Mat.Brass, 0.016);
  s.box([0, 0.136, 0.083], [0.173, 0.202, 0.392], metal, Mat.Metal, 0.026);
  s.box([0, 0.235, 0.075], [0.144, 0.046, 0.38], trim, Mat.Brass, 0.016);
  if (!rockets && !mini && !grenade) {
    s.group(T(0, -0.036, 0.19, 0, -0.15), () => {
      s.box(O, [0.097, 0.24, 0.14], iron, Mat.Metal, 0.015);
      s.box([0, -0.09, 0], [0.103, 0.035, 0.15], trim, Mat.Brass, 0.005);
    });
  }
  for (const side of sides) {
    s.group(T(side * 0.091, 0.136, 0.079, 0, 0, PI * 0.5), () => {
      s.cylinder(O, 0.071, 0.016, trim, Mat.Brass, 8);
      s.cylinder(O, 0.048, 0.024, gem, Mat.Light, 8);
    });
    for (let i = 0; i < 4; i++)
      s.box([side * 0.088, 0.155, 0.172 + i * 0.024], [0.009, 0.076, 0.013], trim, Mat.Brass);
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
      for (let i = 0; i < 3; i++)
        s.group(T(0, height, 0, 0, 0, (i * TAU) / 3), () => {
          s.box([0, 0.168, 0.03], [0.052, 0.065, 0.37], trim, Mat.Brass, 0.012);
          s.box([0, 0.201, 0.03], [0.023, 0.014, 0.28], gem, Mat.Light);
        });
    }
  } else if (mini) {
    tube(0, height, 0.1, 0.33, 0.16, metal);
    s.bind(1, () => {
      for (let i = 0; i < 6; i++)
        tube(0.089 * sin((i * TAU) / 6), height + 0.089 * cos((i * TAU) / 6), 0.2, l, 0.035, steel, 8);
      for (const z of [0.32, 0.45, 0.74]) tube(0, height, z - 0.026, z + 0.026, 0.135, trim);
    });
    s.rod([-0.17, -0.015, 0.198], [0.17, -0.015, 0.198], 0.152, metal, Mat.Metal, 0.152, 12);
    s.rod([-0.18, -0.015, 0.198], [0.18, -0.015, 0.198], 0.106, trim, Mat.Brass, 0.106, 10);
  } else {
    const barrels = shotgun ? sides : [0];
    for (const side of barrels) {
      const x = side * 0.067;
      tube(x, height, 0.21, l, radius, steel);
      tube(x, height, 0.28, 0.52, radius * 1.22, metal);
      for (const z of [0.3, 0.36, 0.48, l - 0.14]) tube(x, height, z - 0.017, z + 0.017, radius * 1.31, trim);
      tube(x, height, l - 0.08, l, radius * 1.32, metal);
      tube(x, height, l, l + 0.025, radius * 1.39, trim);
      tube(x, height, l + 0.025, l + 0.027, radius, ink);
      for (const sx of sides)
        s.box([x + sx * radius * 1.24, height, 0.419], [0.01, 0.021, 0.086], gem, Mat.Light);
    }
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
  s.box([0, 0.03, 0.37], [0.086, 0.1, 0.197], wood, Mat.Wood, 0.013);
  s.group(T(0, -0.013, 0.401, 0, -0.073), () => {
    s.cylinder(O, 0.043, 0.202, wood, Mat.Wood, 10, 0.046);
    for (const y of [-0.097, -0.059, 0.024]) s.cylinder([0, y, 0], 0.05, 0.012, trim, Mat.Brass, 10);
  });
  s.rod([0, -0.072, 0.022], [0, -0.072, 0.108], 0.009, trim, Mat.Brass);
  s.rod([0, -0.072, 0.108], [0, 0.071, 0.129], 0.011, trim, Mat.Brass);
}
function bow(s: Sculpt, metal: number, trim: number, gem: number, crossbow = false) {
  const l = crossbow ? 0.49 : 0.84;
  for (const side of sides) {
    const chain: V[] = [
      [0, 0, 0],
      [0, l * side * 0.24, 0.046],
      [0, l * side * 0.47, 0.021],
      [0, l * side * 0.78, -0.108],
      [0, l * side, -0.26],
      [0, l * side * 0.97, -0.318],
    ];
    for (let i = 1; i < chain.length; i++) {
      const k = i === 1 || i === chain.length - 1;
      s.rod(chain[i - 1], chain[i], k ? 0.042 : 0.036, k ? trim : metal, Mat.Brass, k ? 0.032 : 0.03, 7);
      if (i > 1) {
        const shift: V = [0, 0, 0.034];
        s.rod(sum(chain[i - 1], shift), sum(chain[i], shift), 0.009, gem, Mat.Light, 0.008, 5);
      }
      bolt(s, chain[i], 0.039, trim);
    }
    s.bind(crossbow ? 0 : 1, () => s.rod(chain.at(-1)!, [0, 0, -0.49], 0.004, cream, Mat.Light, 0.004, 4));
    s.crystal([0, side * l * 0.28, 0.076], 0.037, 0.152, gem);
  }
  s.bind(crossbow ? 0 : 2, () => {
    s.rod([0, 0, -0.52], [0, 0, 0.52], 0.011, cream, Mat.Wood);
    s.rod([0, 0, 0.45], [0, 0, 0.61], 0.043, gem, Mat.Crystal, 0.002, 5);
  });
}
function blade(s: Sculpt, metal: number, trim: number, gem: number, h: number, w: number) {
  s.cylinder([0, -0.052, 0], w * 0.25, 0.41, wood, Mat.Wood, 9);
  for (let i = 0; i < 5; i++) s.cylinder([0, 0.084 - i * 0.067, 0], w * 0.28, 0.018, trim, Mat.Brass, 8);
  s.oval([0, -0.242, 0], [w * 0.47, 0.072, w * 0.47], trim, Mat.Brass, 8, 4);
  s.box([0, 0.169, 0], [w * 3, 0.095, 0.12], metal, Mat.Metal, 0.025);
  for (const side of sides) {
    s.rod([w * 0.56 * side, 0.152, 0], [w * 1.9 * side, 0.302, 0], 0.068, trim, Mat.Brass, 0.014);
    s.rod([w * side, 0.162, 0], [w * 1.45 * side, 0.09, 0], 0.041, trim, Mat.Brass, 0.002);
  }
  const profiles: [number, number][] = [
    [0.18, 0.66],
    [h * 0.26, 0.98],
    [h * 0.34, 0.84],
    [h * 0.76, 1.04],
    [h, 0.008],
  ];
  s.lathe(
    O,
    profiles.map(([y, k]) => [y, k * w, k * w * 0.295]),
    0xb2c6e0,
    Mat.Metal,
    4,
    false,
    true,
    0xeaf0ff,
  );
  for (const side of sides) {
    s.tri(
      [0, 0.185, w * 0.31 * side],
      [w * 0.66, h * 0.32, w * 0.093 * side],
      [0, h * 0.904, w * 0.088 * side],
      metal,
      Mat.Metal,
    );
    s.tri(
      [0, 0.185, w * 0.31 * side],
      [-w * 0.66, h * 0.32, w * 0.093 * side],
      [0, h * 0.904, w * 0.088 * side],
      metal,
      Mat.Metal,
    );
    s.rod([0, 0.192, w * 0.32 * side], [0, h * 0.83, w * 0.207 * side], w * 0.061, gem, Mat.Light, 0.002, 5);
    s.group(T(0, 0.191, 0.062 * side, 0, 0, PI / 4), () => {
      s.box(O, [0.117, 0.117, 0.032], trim, Mat.Brass, 0.012);
      s.box(O, [0.078, 0.078, 0.042], gem, Mat.Crystal, 0.012);
    });
  }
}
function staff(s: Sculpt, id: number, metal: number, trim: number, gem: number) {
  const wand = id === 8,
    scythe = id === 11,
    hammer = id === 12;
  const h = wand ? 0.44 : scythe ? 1.12 : hammer ? 0.84 : 0.99;
  const low = wand ? -0.114 : hammer ? -0.31 : -0.86;
  s.rod([0, low, 0], [0, h, 0], wand ? 0.027 : 0.039, metal, Mat.Metal, wand ? 0.034 : 0.044, 10);
  for (const y of [low, h * 0.59, h * 0.71, h * 0.86, h]) {
    s.cylinder([0, y, 0], wand ? 0.043 : 0.063, wand ? 0.032 : 0.054, trim, Mat.Brass, 8);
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
    const near: V[] = [
      [0, h - 0.073, 0],
      [0, h, 0.28],
      [0, h - 0.016, 0.53],
      [0, h - 0.132, 0.78],
      [0, h - 0.46, 1.02],
    ];
    const far: V[] = [
      [0, h + 0.153, -0.36],
      [0, h + 0.193, 0.31],
      [0, h + 0.124, 0.64],
      [0, h - 0.018, 0.87],
      near[4],
    ];
    for (let i = 1; i < near.length; i++) {
      s.quad(near[i - 1], near[i], far[i], far[i - 1], 0xcfddf1, Mat.Metal);
      s.rod(far[i - 1], far[i], 0.058, metal, Mat.Metal, 0.013);
      s.rod(near[i - 1], near[i], 0.018, gem, Mat.Light, 0.007);
    }
    s.group(T(0, h + 0.037, 0, 0, 0, PI * 0.5), () => cog(s, O, 0.132, trim));
  } else {
    s.group(T(0, h, 0, 0, 0, 0, wand ? 0.55 : 1), () => {
      for (const side of sides) {
        s.rod([0, -0.153, 0], [side * 0.184, 0.072, 0], 0.064, trim, Mat.Brass, 0.042);
        s.rod([side * 0.184, 0.072, 0], [side * 0.123, 0.273, 0], 0.043, trim, Mat.Brass, 0.005);
        s.crystal([side * 0.25, 0.114, 0], 0.042, 0.124, gem);
      }
      s.crystal([0, 0.131, 0], 0.108, 0.344, gem);
      s.group(T(0, 0.131, 0, 0.12, 0.87), () => s.hoop(O, 0.21, 0.012, gem, Mat.Light));
    });
  }
}
/** Local origin is the dominant hand. The projectile path is +Z. */
export function weaponModel(s: Sculpt, id: number, element = 0, skin = 0) {
  const metal = skins[skin] ?? iron,
    gem = elements[element] ?? arc;
  const trim = skin === 2 ? 0xa4ecde : skin === 4 ? 0xb9a0ff : brass;
  if (id < 5 || id === 14) gun(s, id, metal, gem, trim);
  else if (id === 5) bow(s, metal, trim, gem);
  else if (id === 6) {
    s.group(T(0, 0.132, 0.368, 0, 0, PI / 2), () => bow(s, metal, trim, gem, true));
    s.box([0, 0.083, 0.176], [0.103, 0.13, 0.915], wood, Mat.Wood, 0.027);
    s.box([0, 0.162, 0.22], [0.147, 0.052, 0.538], metal, Mat.Metal, 0.014);
    s.box([0, 0.06, -0.21], [0.131, 0.18, 0.085], trim, Mat.Brass, 0.017);
    s.box(O, [0.071, 0.184, 0.076], metal, Mat.Metal, 0.012);
  } else if ([7, 8, 11, 12].includes(id)) staff(s, id, metal, trim, gem);
  else if (id === 9) blade(s, metal, trim, gem, 1.395, 0.154);
  else if (id === 10) blade(s, metal, trim, gem, 0.63, 0.079);
  else blade(s, metal, trim, gem, 1.07, 0.11);
}
export function muzzle(id: number): V {
  if (id === 7 || id === 8) return [0, id === 7 ? 1.11 : 0.52, 0.05];
  if (id === 5) return [0, 0, 0.62];
  if (id === 6) return [0, 0.132, 0.981];
  return [
    0,
    id === 4 ? 0.2 : 0.132,
    id === 2 ? 1.2 : id === 14 ? 0.698 : id === 4 ? 0.932 : id === 3 ? 0.87 : 0.895,
  ];
}
export function drawWeapon(
  stage: Stage,
  root: M,
  id: number,
  element = 0,
  skin = 0,
  opacity = 1,
  detail = 1,
  drawing = 0,
  shotAge = 2,
) {
  const key = 'weapon/' + [id, element, skin].join('/');
  const stretch = 1 + (drawing * 0.135) / 0.172;
  const matrices =
    id === 3 && shotAge < 0.31
      ? [
          root,
          multiply(
            root,
            multiply(T(0, 0.132, 0, 0, 0, TAU * (1 - (1 - shotAge / 0.31) ** 2)), T(0, -0.132, 0)),
          ),
        ]
      : id === 5 && (drawing || shotAge < 0.223)
        ? [
            root,
            multiply(root, T(0, 0, 0.318 * (stretch - 1), 0, 0, 0, 1, 1, stretch)),
            multiply(
              root,
              T(
                0,
                0,
                -0.135 * drawing,
                0,
                0,
                0,
                drawing ? 1 : Math.min(1, Math.max(0.001, (shotAge - 0.123) * 10)),
              ),
            ),
          ]
        : undefined;
  stage.draw(
    key,
    (s) => weaponModel(s, id, element, skin),
    root,
    0xffffff,
    opacity,
    opacity < 1 ? 'translucent' : 'opaque',
    matrices,
    detail,
  );
}
