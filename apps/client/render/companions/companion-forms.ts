import { AccessoryId } from '../../../../packages/progression/catalog';
import { CompanionId, type CatalogTable } from '../../../../packages/content/ids';
import {
  type Material,
  type Sculpt,
  type V,
  Mat,
  O,
  PI,
  T,
  TAU,
  abs,
  blend,
  cos,
  sides,
  sin,
  sum,
  tint,
} from '../core/sculpt';
import { plume } from '../core/relief';
import { flute } from '../actors/tailor';
import { brass, cog, iron } from '../actors/weapons';
import { type Coat, B, gold, oval, pearl } from './companion-kit';

type Dress = (s: Sculpt, p: Coat, accessory: number) => void;
const head = (s: Sculpt, make: () => void) => {
  s.bind(B.head, make);
};
/** Hoop with fewer sides on distant companions. */
function band(
  s: Sculpt,
  at: V,
  r: number,
  width: number,
  color: number,
  mat: Material = Mat.Brass,
  slices = 18,
  round = 5,
) {
  s.hoop(at, r, width, color, mat, s.detail ? Math.min(slices, 18) : 9, s.detail ? Math.min(round, 4) : 3);
}
/** A tapering spike along a bent path. */
function horn(s: Sculpt, path: V[], width: number, root: number, tip: number, mat: Material = Mat.Paint) {
  flute(
    s,
    path,
    (t) => width * (1 - 0.955 * t),
    (_, v) => blend(root, tip, v),
    mat,
    1,
    [0, 0, 1],
    s.detail ? 7 : 5,
    s.detail ? 3 : 1,
  );
}
function gem(s: Sculpt, at: V, size: number, color: number, mat: Material = Mat.Crystal) {
  s.crystal(at, size * 0.42, size, color, mat, 5);
}
/** Curling flame made of overlapping leaves. */
function flameTuft(s: Sculpt, at: V, size: number, root: number, tip: number, count = 5) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU,
      lean = 0.32 * size;
    const base = sum(at, [sin(a) * lean * 0.6, 0, cos(a) * lean * 0.6]);
    const end = sum(at, [
      sin(a + 0.6) * lean,
      size * (0.72 + 0.28 * ((i * 7) % 3)),
      cos(a + 0.6) * lean - 0.05,
    ]);
    plume(
      s,
      base,
      sum(base, [sin(a) * lean, size * 0.45, cos(a) * lean]),
      end,
      size * 0.22,
      [sin(a), 0, cos(a)],
      root,
      tip,
      Mat.Light,
    );
  }
}
/** A sphere with a banded cap and a short fuse. */
function firebomb(s: Sculpt, at: V, r: number) {
  s.oval(at, [r, r, r], 0x23202b, Mat.Metal, 10, 6, true, 0x4c4757);
  s.cylinder(sum(at, [0, r * 0.98, 0]), r * 0.36, r * 0.36, brass, Mat.Brass, 6);
  s.oval(sum(at, [0, r * 1.32, 0]), [r * 0.2, r * 0.26, r * 0.2], 0xffa030, Mat.Light, 6, 4);
}
/** Strap around the barrel of a four-legged or upright body. */
function girth(s: Sculpt, y: number, z: number, r: number, color: number) {
  s.group(T(0, y, z, 0, PI / 2), () => {
    band(s, O, r, 0.019, color, Mat.Cloth, 18, 5);
  });
}
function mushroom(s: Sculpt, at: V, size: number, cap: number) {
  s.rod(at, sum(at, [0, size * 0.7, 0]), size * 0.13, pearl, Mat.Paint);
  s.oval(sum(at, [0, size * 0.72, 0]), [size * 0.42, size * 0.3, size * 0.42], cap, Mat.Paint, 9, 5);
}
function flower(s: Sculpt, at: V, r: number, color: number) {
  const petals = s.detail ? 5 : 4;
  for (let i = 0; i < petals; i++) {
    const a = (TAU * i) / petals;
    s.oval(sum(at, [sin(a) * r, cos(a) * r, 0.01]), [r * 0.7, r * 0.7, r * 0.4], color, Mat.Leaf, 5, 3);
  }
  s.oval(sum(at, [0, 0, r * 0.35]), [r * 0.6, r * 0.6, r * 0.5], gold, Mat.Paint, 5, 3);
}
/** Six-armed snow crystal standing in the XY plane. */
function snowflake(s: Sculpt, at: V, r: number, color: number) {
  s.group(T(...at), () => {
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6,
        x = sin(a),
        y = cos(a);
      s.rod(O, [x * r, y * r, 0], r * 0.065, color, Mat.Crystal, r * 0.03, 5);
      for (const d of sides)
        s.rod(
          [x * r * 0.56, y * r * 0.56, 0],
          [x * r * 0.8 + d * y * r * 0.24, y * r * 0.8 - d * x * r * 0.24, 0],
          r * 0.05,
          color,
          Mat.Crystal,
          r * 0.02,
          4,
        );
    }
  });
}
/** Jagged bolt in the XY plane, from its root to the tip. */
function jag(s: Sculpt, at: V, d: number, size: number, color: number) {
  const points: V[] = [O, [d * 0.42, 0.36, -0.05], [d * 0.18, 0.46, -0.06], [d * 0.62, 1, -0.16]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    s.rod(
      sum(at, [a[0] * size, a[1] * size, a[2] * size]),
      sum(at, [b[0] * size, b[1] * size, b[2] * size]),
      size * (0.2 - 0.035 * i),
      color,
      Mat.Light,
      size * (i === 3 ? 0.02 : 0.15 - 0.025 * i),
      5,
    );
  }
}
/** Flat shield with a boss, facing outwards from the given side. */
function shield(s: Sculpt, at: V, d: number, w: number, h: number, face: number, rim: number, stone: number) {
  s.group(T(at[0], at[1], at[2], (d * PI) / 2), () => {
    s.box(O, [w, h, 0.045], rim, Mat.Gilt);
    s.box([0, 0, 0.018], [w * 0.8, h * 0.84, 0.04], face, Mat.Metal);
    gem(s, [0, 0.01, 0.045], h * 0.36, stone);
  });
}

const dresses: CatalogTable<typeof CompanionId, readonly [Dress, Dress]> = {
  [CompanionId.BabyDragon]: [
    (s, p) => {
      head(s, () => {
        for (const d of sides) {
          horn(
            s,
            [
              [d * 0.16, 0.76, 0.08],
              [d * 0.42, 0.88, -0.06],
              [d * 0.5, 0.68, 0.1],
              [d * 0.42, 0.58, 0.3],
            ],
            0.098,
            p.dark,
            0xffe2a8,
          );
        }
      });
      // Molten plates run down the chest and glow between their seams.
      for (let i = 0; i < 4; i++)
        gem(s, [0, 0.46 - i * 0.076, 0.29 - 0.012 * i * i], 0.13 - 0.014 * i, 0xffa52a, Mat.Light);
      flameTuft(s, [0, 0.52, -0.2], 0.27, 0xff5a1c, 0xffd860);
    },
    (s, p, accessory) => {
      girth(s, 0.38, -0.06, 0.255, 0x3a2c2c);
      for (const d of sides) {
        firebomb(s, [d * 0.3, 0.2, -0.06], 0.1);
        s.rod([d * 0.24, 0.37, -0.1], [d * 0.3, 0.29, -0.1], 0.012, iron, Mat.Metal);
      }
      const bare = accessory !== AccessoryId.Circlet && accessory !== AccessoryId.Goggles;
      // Flying cap and lifted goggles. Chosen headwear takes their place.
      if (bare)
        head(s, () => {
          s.oval([0, 0.76, 0.12], [0.222, 0.14, 0.21], 0x6a4630, Mat.Cloth, 10, 5);
          band(s, [0, 0.75, 0.13], 0.216, 0.018, 0x3a241c, Mat.Cloth, 18, 5);
          for (const d of sides)
            s.group(T(d * 0.086, 0.8, 0.31, d * 0.28, PI / 2 - 0.42), () => {
              s.cylinder(O, 0.074, 0.05, brass, Mat.Brass, 12);
              oval(s, [0, 0.027, 0], [0.056, 0.02, 0.056], 0x68d8ff, Mat.Crystal);
            });
        });
      s.bind(B.tail, () => {
        plume(
          s,
          [0, 0.36, -0.52],
          [0, 0.6, -0.6],
          [0, 0.72, -0.78],
          0.13,
          [1, 0, 0],
          p.dark,
          p.accent,
          Mat.Scale,
        );
      });
    },
  ],
  [CompanionId.MechanicalOwl]: [
    (s) => {
      head(s, () => {
        // Long sight over the right eye and a brass brow over the left.
        s.group(T(0.108, 0.636, 0.4, 0.06, PI / 2), () => {
          s.cylinder([0, 0.02, 0], 0.092, 0.1, 0x22242d, Mat.Metal, 10);
          s.cylinder([0, 0.12, 0], 0.07, 0.13, 0x22242d, Mat.Metal, 10, 0.082);
          band(s, [0, 0.185, 0], 0.08, 0.014, brass);
          oval(s, [0, 0.182, 0], [0.062, 0.018, 0.062], 0xff3a3a, Mat.Light);
        });
        s.rod([0.108, 0.74, 0.32], [0.05, 0.86, 0.12], 0.014, brass, Mat.Brass, 0.014, 5);
        for (const d of sides)
          horn(
            s,
            [
              [d * 0.13, 0.78, 0.1],
              [d * 0.24, 0.94, 0],
              [d * 0.27, 1.12, -0.12],
            ],
            0.062,
            0x1a1c25,
            0xff4d4d,
          );
      });
      s.group(T(0, 0.35, 0.3), () => {
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4;
          s.rod(
            [sin(a) * 0.05, cos(a) * 0.05, 0.02],
            [sin(a) * 0.14, cos(a) * 0.14, 0.01],
            0.011,
            0xff4d4d,
            Mat.Light,
            0.011,
            4,
          );
        }
      });
    },
    (s, p) => {
      head(s, () => {
        // A little lighthouse with a lit lamp room.
        s.cylinder([0, 0.87, 0.06], 0.15, 0.1, p.dark, Mat.Metal, 9, 0.13);
        s.cylinder([0, 0.94, 0.06], 0.165, 0.028, brass, Mat.Brass, 9);
        s.cylinder([0, 1.02, 0.06], 0.082, 0.13, 0xfff0a0, Mat.Light, 8);
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4 + PI / 4;
          s.rod(
            [sin(a) * 0.11, 0.95, 0.06 + cos(a) * 0.11],
            [sin(a) * 0.11, 1.09, 0.06 + cos(a) * 0.11],
            0.012,
            brass,
            Mat.Brass,
            0.012,
            4,
          );
        }
        s.cylinder([0, 1.14, 0.06], 0.155, 0.11, p.dark, Mat.Metal, 9, 0.012);
        s.oval([0, 1.21, 0.06], [0.024, 0.024, 0.024], gold, Mat.Gilt, 6, 4);
      });
      for (const d of sides) shield(s, [d * 0.22, 0.32, 0.06], d, 0.2, 0.25, p.dark, brass, p.accent);
    },
  ],
  [CompanionId.SpiritFox]: [
    (s, p) => {
      // The moon hangs between the ears and stars trail over the brushes.
      head(s, () => {
        s.group(T(0, 1.05, 0.07), () => {
          for (let i = 0; i < 9; i++) {
            const a = -2.2 + (i * 4.4) / 8 + PI / 2;
            const b = a + 4.4 / 8;
            const w = (k: number) => 0.012 + 0.03 * sin((PI * k) / 9);
            if (i < 8)
              s.rod(
                [sin(a) * 0.12, cos(a) * 0.12, 0],
                [sin(b) * 0.12, cos(b) * 0.12, 0],
                w(i),
                0xfff3c4,
                Mat.Light,
                w(i + 1),
                6,
              );
          }
        });
        gem(s, [0, 0.755, 0.37], 0.1, p.accent, Mat.Light);
      });
      s.bind(B.tail, () => {
        for (const [x, y, z, r] of [
          [0.2, 0.86, -0.62, 0.05],
          [-0.24, 0.74, -0.74, 0.04],
          [0.02, 1.02, -0.72, 0.062],
          [0.3, 0.6, -0.8, 0.034],
        ]) {
          s.crystal([x, y, z], r * 0.5, r * 2.6, 0xffffff, Mat.Light, 4);
          s.group(T(x, y, z, 0, 0, PI / 2), () => {
            s.crystal(O, r * 0.5, r * 2.6, 0xffffff, Mat.Light, 4);
          });
        }
      });
      band(s, [0, 0.47, 0.13], 0.205, 0.022, p.accent, Mat.Crystal, 20, 5);
    },
    (s, p) => {
      head(s, () => {
        // A second face, tied to the side of the head.
        s.group(T(0.27, 0.72, 0.2, 0.95, -0.15, 0.2), () => {
          oval(s, O, [0.135, 0.155, 0.05], 0xfffaf0, Mat.Paint);
          for (const d of sides) {
            s.crystal([d * 0.085, 0.15, 0], 0.045, 0.15, 0xe0342c, Mat.Paint, 4);
            s.oval([d * 0.052, 0.02, 0.046], [0.034, 0.013, 0.012], 0x201018, Mat.Paint, 7, 3);
            s.oval([d * 0.07, -0.05, 0.04], [0.024, 0.01, 0.012], 0xe0342c, Mat.Paint, 6, 3);
          }
          s.oval([0, -0.07, 0.052], [0.026, 0.02, 0.018], 0xe0342c, Mat.Paint, 7, 4);
        });
        band(s, [0, 0.72, 0.12], 0.222, 0.012, 0xc02c2c, Mat.Cloth, 18, 5);
      });
      // Two paper bells and a rope mark a temple fox.
      band(s, [0, 0.45, 0.13], 0.21, 0.032, 0xd8342c, Mat.Cloth, 20, 6);
      for (const d of sides) oval(s, [d * 0.06, 0.38, 0.33], [0.045, 0.05, 0.045], gold, Mat.Gilt);
      s.bind(B.tail, () => {
        for (const d of sides)
          for (const k of [0, 1])
            plume(
              s,
              [d * 0.05, 0.4, -0.3],
              [d * (0.34 + 0.12 * k), 0.42 + 0.2 * k, -0.6],
              [d * (0.42 - 0.06 * k), 0.78 + 0.16 * k, -0.7],
              0.15,
              [0, 0.3, 1],
              p.main,
              p.accent,
              Mat.Fur,
            );
      });
    },
  ],
  [CompanionId.StoneGolem]: [
    (s, p) => {
      for (const d of sides)
        s.bind(d > 0 ? B.rightArm : B.leftArm, () => {
          // Tower shields cover both forearms.
          s.group(T(d * 0.42, 0.31, 0.14, d * 0.5), () => {
            s.box(O, [0.3, 0.44, 0.05], brass, Mat.Gilt, 0.02);
            s.box([0, 0, 0.018], [0.245, 0.385, 0.05], 0x3a66b8, Mat.Metal, 0.018);
            s.box([0, 0, 0.04], [0.045, 0.36, 0.03], brass, Mat.Gilt);
            s.box([0, 0.05, 0.04], [0.22, 0.045, 0.03], brass, Mat.Gilt);
            gem(s, [0, 0.05, 0.07], 0.1, p.eye, Mat.Light);
          });
        });
      head(s, () => {
        for (let i = -2; i <= 2; i++)
          plume(
            s,
            [0, 0.86 - 0.01 * abs(i), 0.08 - 0.055 * i],
            [0, 1.0, 0.02 - 0.08 * i],
            [0, 1.12 - 0.03 * abs(i), -0.1 - 0.09 * i],
            0.07,
            [1, 0, 0],
            0x274a94,
            0x7fc0ff,
            Mat.Feather,
          );
        band(s, [0, 0.84, 0.03], 0.2, 0.02, brass, Mat.Gilt, 14, 5);
      });
    },
    (s, p) => {
      // The shoulders carry a length of castle wall with torches at each end.
      s.box([0, 0.66, -0.2], [0.78, 0.36, 0.16], p.main, Mat.Masonry, 0.02);
      for (let i = -2; i <= 2; i++)
        s.box([i * 0.17, 0.9, -0.2], [0.095, 0.13, 0.17], tint(p.main, 1.08), Mat.Masonry, 0.012);
      s.box([0, 0.83, -0.2], [0.82, 0.045, 0.2], p.dark, Mat.Stone, 0.01);
      for (const d of sides) {
        s.cylinder([d * 0.41, 0.68, -0.2], 0.11, 0.5, tint(p.main, 0.9), Mat.Masonry, 10);
        s.cylinder([d * 0.41, 0.95, -0.2], 0.13, 0.06, p.dark, Mat.Stone, 10);
        flameTuft(s, [d * 0.41, 0.98, -0.2], 0.17, 0xff6a20, 0xffd860, 4);
      }
      s.box([0, 0.34, 0.325], [0.2, 0.17, 0.05], 0x5a3a24, Mat.Wood, 0.012);
      for (const x of [-0.05, 0, 0.05]) s.rod([x, 0.265, 0.36], [x, 0.415, 0.36], 0.009, iron, Mat.Metal);
    },
  ],
  [CompanionId.Phoenix]: [
    (s, p) => {
      head(s, () => {
        // A rising sun stands behind the head.
        s.group(T(0, 0.72, -0.08, 0, PI / 2), () => {
          band(s, O, 0.33, 0.024, gold, Mat.Light, 28, 6);
        });
        for (let i = 0; i < 9; i++) {
          const a = -1.9 + (i * 3.8) / 8;
          const long = i % 2 ? 0.12 : 0.2;
          s.rod(
            [sin(a) * 0.36, 0.72 + cos(a) * 0.36, -0.08],
            [sin(a) * (0.38 + long), 0.72 + cos(a) * (0.38 + long), -0.1],
            0.026,
            0xfff0b0,
            Mat.Light,
            0.004,
            5,
          );
        }
      });
      gem(s, [0, 0.4, 0.29], 0.15, p.eye, Mat.Light);
    },
    (s) => {
      head(s, () => {
        flameTuft(s, [0, 0.8, 0.08], 0.36, 0xff3a4a, 0xffc040, 7);
      });
      // Charred twigs of the nest hang around the breast.
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        const b = a + 0.75;
        s.rod(
          [sin(a) * 0.29, 0.2 + 0.03 * (i % 3), cos(a) * 0.29 - 0.02],
          [sin(b) * 0.34, 0.27 - 0.025 * (i % 2), cos(b) * 0.34 - 0.02],
          0.026,
          i % 3 ? 0x3a2028 : 0x6a3030,
          Mat.Wood,
          0.012,
          5,
        );
        if (i % 2)
          s.oval([sin(a) * 0.31, 0.27, cos(a) * 0.31 - 0.02], [0.03, 0.036, 0.03], 0xff8a2a, Mat.Light, 6, 4);
      }
    },
  ],
  [CompanionId.Slime]: [
    (s, p) => {
      // Mirror facets float on the skin and catch shots.
      for (const [a, y, r] of [
        [1.15, 0.36, 0.1],
        [-1.15, 0.36, 0.1],
        [2.1, 0.44, 0.09],
        [-2.1, 0.44, 0.09],
        [3.14, 0.36, 0.11],
        [1.6, 0.17, 0.075],
        [-1.6, 0.17, 0.075],
      ]) {
        const reach = 0.37 - Math.max(0, y - 0.25) * 0.42;
        s.group(T(sin(a) * reach, y, cos(a) * reach, a, PI / 2 - 0.25), () => {
          s.cylinder(O, r, 0.03, gold, Mat.Gilt, 6);
          s.cylinder([0, 0.016, 0], r * 0.82, 0.03, 0xf2fbff, Mat.Crystal, 6);
        });
      }
      s.group(T(0, 0.66, 0), () => {
        band(s, O, 0.11, 0.024, gold, Mat.Gilt, 14, 5);
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5;
          s.crystal([sin(a) * 0.115, 0.055, cos(a) * 0.115], 0.03, 0.14, p.light, Mat.Crystal, 4);
        }
      });
    },
    (s, p) => {
      // A crown of reeds, with mushrooms and lily pads growing on the back.
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9,
          h = 0.2 + 0.07 * (i % 3);
        const at: V = [sin(a) * 0.13, 0.55, cos(a) * 0.13 - 0.02];
        s.rod(at, sum(at, [sin(a) * 0.06, h, cos(a) * 0.06]), 0.012, 0x7a8a3a, Mat.Leaf, 0.008, 5);
        if (i % 2 === 0)
          s.oval(
            sum(at, [sin(a) * 0.07, h + 0.03, cos(a) * 0.07]),
            [0.026, 0.066, 0.026],
            0x6a3a22,
            Mat.Fur,
            7,
            5,
          );
      }
      mushroom(s, [0.24, 0.36, -0.16], 0.2, 0xc8503a);
      mushroom(s, [0.32, 0.24, -0.02], 0.13, 0xe08a4a);
      mushroom(s, [-0.27, 0.32, -0.12], 0.16, 0xc8503a);
      for (const [x, z] of [
        [-0.36, 0.16],
        [0.36, 0.18],
        [0, -0.36],
      ])
        s.cylinder([x, 0.045, z], 0.13, 0.022, 0x5f9a3a, Mat.Leaf, 10);
      flower(s, [-0.36, 0.09, 0.18], 0.035, 0xffc0dc);
      s.oval([0, 0.13, 0.33], [0.1, 0.03, 0.03], p.dark, Mat.Leaf, 8, 4);
    },
  ],
  [CompanionId.ThunderWolf]: [
    (s, p) => {
      head(s, () => {
        for (const d of sides) jag(s, [d * 0.09, 0.8, 0.12], d, 0.36, 0xffe23a);
      });
      // A mane of gold blades stands up around the neck.
      for (let i = 0; i < 11; i++) {
        const a = -2.2 + (i * 4.4) / 10;
        plume(
          s,
          [sin(a) * 0.17, 0.5 + cos(a) * 0.14, 0.04],
          [sin(a) * 0.31, 0.52 + cos(a) * 0.27, -0.03],
          [sin(a) * 0.38, 0.53 + cos(a) * 0.36, -0.17],
          0.1,
          [0, 0, 1],
          p.dark,
          i % 2 ? p.accent : p.light,
          Mat.Fur,
        );
      }
    },
    (s, p) => {
      girth(s, 0.4, -0.07, 0.235, 0x8a2f2a);
      girth(s, 0.4, 0.1, 0.24, 0x8a2f2a);
      s.box([0, 0.63, -0.02], [0.2, 0.05, 0.28], 0x5a3a2a, Mat.Cloth, 0.02);
      // A pack banner makes the runner easy to find among foes.
      s.rod([0, 0.62, -0.1], [0, 1.16, -0.2], 0.014, 0xc8b08a, Mat.Wood);
      s.patch(
        6,
        5,
        (u, v) => [0.02 * sin(u * 7), 1.13 - v * 0.24 - u * 0.03, -0.2 - u * (0.34 - 0.1 * v)],
        (u) => (u > 0.45 && u < 0.7 ? 0xffffff : p.accent),
        Mat.Cloth,
      );
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          horn(
            s,
            [
              [d * 0.17, 0.5, 0.08 - 0.1 * i],
              [d * 0.29, 0.6, 0.05 - 0.1 * i],
              [d * 0.34, 0.72, -0.02 - 0.1 * i],
            ],
            0.04,
            iron,
            0xe0f4ff,
            Mat.Metal,
          );
      head(s, () => {
        s.box([0, 0.71, 0.36], [0.24, 0.04, 0.05], p.dark, Mat.Metal, 0.012);
        for (const d of sides) gem(s, [d * 0.08, 0.725, 0.395], 0.07, p.accent, Mat.Light);
      });
    },
  ],
  [CompanionId.Mimic]: [
    (s) => {
      head(s, () => {
        // Big tusks hang from the lid.
        for (const d of sides) {
          horn(
            s,
            [
              [d * 0.17, 0.47, 0.25],
              [d * 0.21, 0.37, 0.35],
              [d * 0.19, 0.2, 0.38],
            ],
            0.05,
            0xfff4d8,
            0xffffff,
          );
          horn(
            s,
            [
              [d * 0.24, 0.66, 0.02],
              [d * 0.44, 0.76, 0],
              [d * 0.47, 0.96, -0.05],
            ],
            0.07,
            0x3f1430,
            0xffd8a0,
          );
        }
        horn(
          s,
          [
            [0, 0.68, 0.1],
            [0, 0.82, 0.12],
            [0, 0.94, 0.04],
          ],
          0.05,
          0x3f1430,
          0xffd8a0,
        );
      });
      for (const d of sides) {
        horn(
          s,
          [
            [d * 0.1, 0.38, 0.28],
            [d * 0.115, 0.48, 0.35],
            [d * 0.1, 0.57, 0.36],
          ],
          0.038,
          0xfff4d8,
          0xffffff,
        );
        // Leftovers on the hinges.
        s.rod([d * 0.33, 0.12, -0.05], [d * 0.37, 0.34, -0.1], 0.02, pearl, Mat.Paint);
        for (const e of sides)
          oval(s, [d * 0.375 + e * 0.02, 0.35, -0.1], [0.028, 0.028, 0.024], pearl, Mat.Paint);
      }
    },
    (s, p) => {
      head(s, () => {
        // A heap of treasure no goblin can walk past.
        for (let i = 0; i < 22; i += s.detail ? 1 : 2) {
          const a = i * 2.4,
            r = 0.05 + 0.044 * Math.sqrt(i);
          s.group(T(sin(a) * r, 0.72 - r * 0.32, cos(a) * r * 0.7 - 0.03, a, 0.4 * sin(i)), () => {
            s.cylinder(O, s.detail ? 0.058 : 0.074, 0.02, i % 5 ? 0xffd34a : 0xffeaa0, Mat.Gilt, 9);
          });
        }
        gem(s, [0.13, 0.76, 0.05], 0.17, 0xff3a6a);
        gem(s, [-0.12, 0.76, 0], 0.15, 0x3af0b0);
        gem(s, [0.01, 0.8, -0.1], 0.2, 0x5ab0ff);
        s.group(T(0, 0.82, 0.06, 0, 0.12), () => {
          band(s, O, 0.095, 0.02, gold, Mat.Gilt, 14, 5);
          for (let i = 0; i < 6; i++) {
            const a = (i * TAU) / 6;
            s.crystal([sin(a) * 0.1, 0.05, cos(a) * 0.1], 0.026, 0.13, gold, Mat.Gilt, 4);
          }
        });
      });
      for (const d of sides) gem(s, [d * 0.16, 0.25, 0.3], 0.1, p.accent);
    },
  ],
  [CompanionId.MossStag]: [
    (s, p, accessory) => {
      head(s, () => {
        for (const d of sides) {
          for (const [x, y, z, r] of [
            [0.29, 1.2, -0.02, 0.058],
            [0.18, 1.0, 0.1, 0.05],
            [0.33, 1.02, 0.07, 0.045],
            [0.1, 0.84, 0.3, 0.04],
          ])
            flower(s, [d * x, y, z], r, d * x > 0.2 ? 0xffd0e0 : p.accent);
        }
        flower(s, [0, 0.83, 0.36], 0.05, 0xff7aa8);
      });
      // A garland crosses the chest and petals line the spine.
      for (let i = 0; i < 7 && s.detail && accessory !== AccessoryId.Scarf; i++) {
        const a = -1.5 + i / 2;
        flower(
          s,
          [sin(a) * 0.21, 0.42 - 0.05 * cos(a), 0.12 + cos(a) * 0.21],
          0.034,
          i % 2 ? 0xffd0e0 : p.accent,
        );
      }
      for (let i = 0; i < 4; i++)
        for (const d of sides)
          plume(
            s,
            [d * 0.04, 0.57, 0.02 - 0.09 * i],
            [d * 0.14, 0.68, -0.02 - 0.09 * i],
            [d * 0.24, 0.66, -0.1 - 0.09 * i],
            0.08,
            [0, 1, 0],
            0xb83a5a,
            0xffb0c8,
            Mat.Leaf,
          );
    },
    (s, p) => {
      head(s, () => {
        // The antlers have grown into a small tree crown.
        for (const [x, y, z, r] of [
          [0, 1.14, -0.05, 0.19],
          [0.26, 1.08, -0.06, 0.16],
          [-0.26, 1.08, -0.06, 0.16],
          [0.13, 1.0, -0.16, 0.15],
          [-0.13, 1.0, -0.16, 0.15],
        ])
          oval(s, [x, y, z], [r, r * 0.76, r], 0x3f8a42, Mat.Leaf, 0x9ade6a);
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4;
          s.oval(
            [sin(a) * 0.29, 1.09 + 0.05 * cos(i * 3), cos(a) * 0.17 + 0.02],
            [0.03, 0.034, 0.03],
            0xffe27a,
            Mat.Light,
            6,
            4,
          );
        }
      });
      // Bark plates and a lantern hung from the neck.
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          s.box([d * 0.2, 0.43 - 0.02 * i, 0.06 - 0.12 * i], [0.035, 0.17, 0.095], p.dark, Mat.Wood, 0.014);
      band(s, [0, 0.45, 0.14], 0.205, 0.02, 0x5a4632, Mat.Wood, 16, 5);
      s.cylinder([0, 0.33, 0.35], 0.05, 0.09, 0xfff0a0, Mat.Light, 8);
      s.cylinder([0, 0.39, 0.35], 0.062, 0.03, p.dark, Mat.Wood, 8);
    },
  ],
  [CompanionId.ClockworkBeetle]: [
    (s, p) => {
      head(s, () => {
        // Hard hat with a lamp.
        s.oval([0, 0.45, 0.26], [0.215, 0.15, 0.2], 0xffc81e, Mat.Paint, 16, 8);
        s.cylinder([0, 0.44, 0.27], 0.255, 0.025, 0xf0a800, Mat.Paint, 16);
        s.box([0, 0.55, 0.25], [0.05, 0.1, 0.3], 0xfff0a0, Mat.Paint, 0.014);
        s.group(T(0, 0.52, 0.45, 0, PI / 2), () => {
          s.cylinder(O, 0.056, 0.05, iron, Mat.Metal, 12);
          oval(s, [0, 0.03, 0], [0.045, 0.02, 0.045], 0xfff6c0, Mat.Light);
        });
      });
      // Hazard stripes run over the back.
      for (let i = 0; i < 4; i++)
        s.group(T(0, 0.35, 0.02 - 0.1 * i, 0, PI / 2, 0, 1, 1, 0.7), () => {
          band(s, O, 0.285 - 0.02 * i, 0.016, i % 2 ? p.accent : 0x1c1c22, Mat.Paint, 18, 5);
        });
    },
    (s) => {
      // Tool rack: crossed wrench and hammer over a spare gear.
      s.box([0, 0.57, -0.12], [0.3, 0.13, 0.26], 0x6a4028, Mat.Cloth, 0.03);
      s.group(T(0, 0.72, -0.24, 0, PI / 2), () => {
        cog(s, O, 0.19, brass, 9, 0.045);
      });
      s.rod([-0.17, 0.56, -0.12], [0.16, 0.95, -0.16], 0.02, 0x9ab0c0, Mat.Metal);
      for (const d of sides)
        s.rod(
          [0.16, 0.94, -0.16],
          [0.16 + d * 0.06 + 0.02, 1.02 - d * 0.03, -0.16],
          0.022,
          0xc0d4e0,
          Mat.Metal,
        );
      s.rod([0.17, 0.56, -0.08], [-0.14, 0.9, -0.1], 0.018, 0x9a6a3a, Mat.Wood);
      s.group(T(-0.16, 0.92, -0.1, 0, 0, 0.74), () => {
        s.box(O, [0.19, 0.085, 0.085], iron, Mat.Metal, 0.014);
      });
      for (const d of sides) {
        s.cylinder([d * 0.2, 0.55, -0.12], 0.05, 0.17, 0x6fe0e8, Mat.Crystal, 9);
        s.cylinder([d * 0.2, 0.65, -0.12], 0.054, 0.03, brass, Mat.Brass, 9);
      }
    },
  ],
  [CompanionId.GlassMoth]: [
    (s, p) => {
      for (let i = 0; i < 5; i++)
        for (const d of sides) {
          s.group(T(d * 0.07, 0.58 - 0.07 * i, -0.13 - 0.03 * i, 0, -0.7, d * -0.4), () => {
            s.crystal(
              O,
              0.045,
              0.25 - 0.025 * i,
              [0xff9ae0, 0xffe07a, 0x8affc0, 0x7ad0ff, 0xc09aff][i],
              Mat.Crystal,
              4,
            );
          });
        }
      head(s, () => {
        for (const [x, h] of [
          [0, 0.26],
          [0.085, 0.19],
          [-0.085, 0.19],
          [0.15, 0.13],
          [-0.15, 0.13],
        ])
          s.crystal(
            [x, 0.76 + h * 0.35 - abs(x) * 0.4, 0.12],
            0.042,
            h,
            x ? p.accent : 0xffffff,
            Mat.Crystal,
            4,
          );
      });
    },
    (s, p) => {
      head(s, () => {
        // The spiral that foes cannot stop watching.
        s.group(T(0, 1.0, 0.04), () => {
          s.group(T(0, 0, 0, 0, PI / 2), () => {
            s.cylinder(O, 0.2, 0.025, 0x1a1030, Mat.Paint, 22);
            band(s, O, 0.2, 0.018, gold, Mat.Gilt, 22, 5);
          });
          for (const face of sides) {
            const turns = s.detail ? 22 : 13;
            let last: V = [0, 0, 0.02 * face];
            for (let i = 1; i <= turns; i++) {
              const a = (i * 13.5) / turns,
                r = (0.177 * i) / turns;
              const next: V = [sin(a) * r * face, cos(a) * r, 0.02 * face];
              s.rod(last, next, 0.011, p.accent, Mat.Light, 0.011, 4);
              last = next;
            }
          }
        });
      });
      for (let i = 0; i < 7; i++) {
        const a = -1.7 + (i * 3.4) / 6;
        plume(
          s,
          [sin(a) * 0.12, 0.5, 0.05 + cos(a) * 0.1],
          [sin(a) * 0.23, 0.54, 0.05 + cos(a) * 0.16],
          [sin(a) * 0.29, 0.44, 0.05 + cos(a) * 0.23],
          0.09,
          [0, 1, 0],
          p.dark,
          p.light,
          Mat.Fur,
        );
      }
    },
  ],
  [CompanionId.TideOtter]: [
    (s) => {
      // Pearls, shell pauldrons and bubbles that never pop.
      for (let i = 0; i < 11; i++) {
        const a = -1.8 + (i * 3.6) / 10;
        s.oval(
          [sin(a) * 0.2, 0.46 - 0.05 * cos(a), 0.12 + cos(a) * 0.2],
          [0.032, 0.032, 0.032],
          pearl,
          Mat.Cornea,
          8,
          5,
        );
      }
      for (const d of sides)
        for (let i = -2; i <= 2; i++)
          plume(
            s,
            [d * 0.17, 0.5, 0.04],
            [d * 0.27, 0.53, 0.04 + 0.05 * i],
            [d * 0.33, 0.42, 0.04 + 0.085 * i],
            0.075,
            [d, 0.6, 0],
            0xf08ab0,
            0xffe0ec,
            Mat.Paint,
          );
      s.bind(B.crest, () => {
        for (const [x, y, z, r] of [
          [0.3, 0.82, -0.12, 0.075],
          [-0.33, 0.66, -0.1, 0.058],
          [0.16, 1.0, -0.12, 0.05],
          [-0.2, 0.93, -0.18, 0.082],
        ]) {
          oval(s, [x, y, z], [r, r, r], 0xa8e8ff, Mat.Crystal, 0xffffff);
          s.oval(
            [x + r * 0.4, y + r * 0.45, z + r * 0.72],
            [r * 0.2, r * 0.24, r * 0.12],
            0xffffff,
            Mat.Light,
            5,
            3,
          );
        }
      });
      head(s, () => flower(s, [0.14, 0.79, 0.28], 0.05, 0xff9ac0));
    },
    (s, p) => {
      // A breaking wave rides on the back.
      for (let i = 0; i < 6; i++) {
        const z = 0.04 - 0.075 * i,
          h = 0.34 - 0.045 * abs(i - 1.5);
        for (const d of sides)
          plume(
            s,
            [d * 0.05, 0.52, z],
            [d * 0.13, 0.55 + h * 0.8, z - 0.1],
            [d * 0.03, 0.56 + h, z + 0.09],
            0.13,
            [d, 0, 0.3],
            0x1f7ac0,
            0xe8ffff,
            Mat.Scale,
          );
      }
      head(s, () => {
        band(s, [0, 0.775, 0.14], 0.185, 0.02, gold, Mat.Gilt, 18, 5);
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.45;
          s.crystal(
            [sin(a) * 0.19, 0.84 - 0.02 * abs(i), 0.14 + cos(a) * 0.19],
            0.032,
            0.2 - 0.036 * abs(i),
            i ? 0xff7a8a : p.accent,
            i ? Mat.Paint : Mat.Light,
            4,
          );
        }
      });
      for (const d of sides) shield(s, [d * 0.235, 0.36, 0], d, 0.19, 0.2, p.dark, gold, p.accent);
    },
  ],
  [CompanionId.EmberLynx]: [
    (s, p) => {
      // Ember spines and a torn scarf that streams behind.
      for (let i = 0; i < 6; i++)
        plume(
          s,
          [0, 0.56, 0.06 - 0.075 * i],
          [0, 0.72, 0.02 - 0.075 * i],
          [0, 0.86 - 0.03 * abs(i - 2), -0.1 - 0.08 * i],
          0.085,
          [1, 0, 0],
          0x2a1a24,
          p.accent,
          Mat.Light,
        );
      band(s, [0, 0.46, 0.12], 0.21, 0.042, 0xc02a24, Mat.Cloth, 20, 6);
      for (const d of sides)
        plume(
          s,
          [d * 0.08, 0.47, -0.1],
          [d * 0.26, 0.58, -0.32],
          [d * 0.2, 0.46, -0.6],
          0.11,
          [0, 1, 0],
          0x8a1a1c,
          0xe0402c,
          Mat.Cloth,
        );
    },
    (s, p) => {
      girth(s, 0.4, -0.05, 0.235, 0x5a3a22);
      // Five traps, ready to drop.
      firebomb(s, [0, 0.66, -0.04], 0.1);
      for (const d of sides) {
        firebomb(s, [d * 0.19, 0.55, -0.02], 0.082);
        firebomb(s, [d * 0.12, 0.6, -0.2], 0.076);
      }
      head(s, () => {
        // Wide trapper hat with a feather.
        s.cylinder([0, 0.8, 0.12], 0.33, 0.03, 0x5a4026, Mat.Cloth, 18, 0.3);
        s.cylinder([0, 0.88, 0.1], 0.17, 0.15, 0x6e5030, Mat.Cloth, 14, 0.13);
        band(s, [0, 0.83, 0.11], 0.168, 0.018, p.accent, Mat.Cloth, 16, 5);
        plume(
          s,
          [0.15, 0.84, 0.1],
          [0.27, 0.98, 0],
          [0.26, 1.14, -0.16],
          0.07,
          [0, 0, 1],
          0x3a8a4a,
          0xc0f07a,
          Mat.Feather,
        );
      });
    },
  ],
  [CompanionId.FrostFinch]: [
    (s, p) => {
      head(s, () => {
        // Icicle crown.
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.48;
          s.group(T(sin(a) * 0.14, 0.82 - 0.012 * abs(i), 0.13 + cos(a) * 0.1, 0, -0.12, -a * 0.5), () => {
            s.crystal([0, 0.07, 0], 0.04, 0.3 - 0.04 * abs(i), i ? 0xbfefff : 0xffffff, Mat.Crystal, 5);
          });
        }
      });
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          s.group(T(d * (0.17 - 0.02 * i), 0.46 - 0.06 * i, 0.16 - 0.06 * i, 0, 0.5, d * -1.1), () => {
            s.crystal([0, 0.07, 0], 0.04, 0.22 - 0.03 * i, p.accent, Mat.Crystal, 5);
          });
      snowflake(s, [0, 0.36, 0.33], 0.1, p.accent);
    },
    (s, p) => {
      // A storm cloud for a collar and a great flake behind.
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10,
          r = 0.085 + 0.02 * (i % 3);
        oval(
          s,
          [sin(a) * 0.23, 0.48 + 0.02 * (i % 2), cos(a) * 0.22 + 0.03],
          [r, r * 0.8, r],
          0xaebcd8,
          Mat.Fur,
          0xffffff,
        );
      }
      snowflake(s, [0, 0.82, -0.2], 0.42, p.accent);
      head(s, () => {
        for (const d of sides)
          horn(
            s,
            [
              [d * 0.13, 0.78, 0.1],
              [d * 0.28, 0.9, 0.04],
              [d * 0.3, 1.08, 0.1],
            ],
            0.052,
            0x6ea2d2,
            0xf0ffff,
            Mat.Crystal,
          );
      });
    },
  ],
  [CompanionId.RiftRay]: [
    (s, p) => {
      // Golden rings are threaded along the spine and tied together.
      for (let i = 0; i < 4; i++)
        s.group(T(0, 0.6 - 0.01 * i, 0.22 - 0.17 * i, 0, PI / 2 + 0.25), () => {
          band(s, O, 0.15 - 0.018 * i, 0.021, gold, Mat.Gilt, 18, 6);
        });
      s.rod([0, 0.7, 0.24], [0, 0.66, -0.34], 0.018, p.light, Mat.Light);
      for (const d of sides) {
        horn(
          s,
          [
            [d * 0.1, 0.55, 0.36],
            [d * 0.2, 0.7, 0.4],
            [d * 0.14, 0.84, 0.3],
          ],
          0.044,
          p.dark,
          gold,
        );
        gem(s, [d * 0.21, 0.6, 0.08], 0.12, 0xffd45a, Mat.Light);
      }
    },
    (s) => {
      // A captive black star circles above the back.
      s.bind(B.crest, () => {
        oval(s, [0, 0.8, -0.04], [0.13, 0.13, 0.13], 0x08060f, Mat.Paint, 0x1a1030);
        s.group(T(0, 0.8, -0.04, 0, 0.36, 0.22), () => {
          s.ring([0, 0.004, 0], 0.27, 0.1, 0xffa040, Mat.Light, 26);
          band(s, O, 0.27, 0.012, 0xffe0a0, Mat.Light, 26, 4);
          band(s, O, 0.165, 0.014, 0xffffff, Mat.Light, 22, 4);
        });
      });
      for (const d of sides)
        for (let i = 0; i < 3; i++)
          gem(s, [d * (0.12 + 0.05 * i), 0.55, 0.24 - 0.15 * i], 0.09, 0xff8a3a, Mat.Light);
    },
  ],
};
/** Add the gear and growth of a chosen form to the finished species model. */
export function dressForm(s: Sculpt, p: Coat, form: number | undefined, accessory: number) {
  if (form !== undefined) dresses[p.id]?.[form]?.(s, p, accessory);
}
