import { CompanionId } from '../../../../packages/content/ids';
import {
  type V,
  type Sculpt,
  Mat,
  sides,
  sum,
  tint,
  blend,
  T,
  TAU,
  sin,
  cos,
  lerp,
  PI,
} from '../core/sculpt';
import { plume, setting } from '../core/relief';
import { type Coat, B, gold } from './companion-kit';

/** Coordinates local to the cranium. Keep the eye socket clear while
 * tapering the coat into the neck on each side of the muzzle. */
export function facialCoat(s: Sculpt, p: Coat) {
  const { id, main, dark, light, age } = p;
  const drake = id === CompanionId.BabyDragon;
  const stag = id === CompanionId.MossStag;
  const otter = id === CompanionId.TideOtter;

  const lynx = id === CompanionId.EmberLynx;
  const count = otter ? 2 : drake && s.detail < 2 ? 2 : 3 + age;
  for (const d of sides) {
    for (let j = 0; j < count; j++) {
      const v = j / (count - 1);
      const root: V = [d * (drake ? 0.188 : 0.148), -0.017 - v * 0.095, 0.135 - 0.022 * v];
      const k = otter ? 0.021 : stag ? 0.036 : drake ? 0.058 : 0.062;
      const tip: V = [
        d * (0.223 + k * (0.72 + 0.26 * age) - 0.055 * v),
        (drake ? 0.067 : lynx ? 0.053 : 0.018) - v * (otter ? 0.136 : 0.212),
        (otter ? 0.078 : -0.063) + v * 0.123,
      ];
      const mid = sum(root, [d * 0.117, -0.017, 0.012 - 0.036 * v]);
      const end = drake ? (j % 2 ? p.accent : light) : lynx && j % 2 ? dark : j === 0 ? main : light;
      plume(
        s,
        root,
        mid,
        tip,
        drake ? 0.038 : 0.045,
        [d * 0.68, 0, 0.75],
        blend(main, dark, 0.46),
        end,
        drake ? Mat.Scale : Mat.Fur,
      );
    }
    if (otter || stag || drake) templeScales(s, d, light, drake);
  }
}
function templeScales(s: Sculpt, d: number, light: number, drake: boolean) {
  if (s.detail < (drake ? 2 : 1)) return;
  for (let j = 0; j < 3; j++) {
    const y = 0.084 + 0.024 * j;
    const k = 0.015 - 0.002 * j;
    s.oval(
      [d * (0.169 - 0.029 * j), y, 0.139 + 0.008 * j],
      [k, k * 0.68, k],
      tint(light, 1.08),
      drake ? Mat.Scale : Mat.Fur,
      6,
      3,
    );
  }
}

/** Layer the leading wing coverts over the roots of the primaries. Keep
 * the hinges in local wing space for both the downstroke and the glide. */
export function coverts(s: Sculpt, p: Coat) {
  const owl = p.id === CompanionId.MechanicalOwl;
  const fire = p.id === CompanionId.Phoenix;
  const count = 3 + p.age;
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const a: V = [0.076 + 0.236 * u, 0.072 + 0.081 * u, 0.086];
    const b: V = [0.178 + 0.339 * u, 0.088 + 0.128 * u, 0.151];
    const tip: V = [
      0.218 + (fire ? 0.432 : 0.371) * u,
      -0.146 + 0.138 * u + (fire ? 0.219 : 0.143) * u * u,
      0.094 - 0.046 * u,
    ];
    plume(
      s,
      a,
      b,
      tip,
      0.069 - 0.018 * u,
      [0, 0, 1],
      p.dark,
      owl ? p.main : i % 2 ? p.accent : p.light,
      owl ? Mat.Gilt : Mat.Feather,
    );
    if (s.detail === 2) {
      const inlay = lerp(a, tip, 0.604);
      plume(
        s,
        sum(a, [0, 0, 0.02]),
        sum(b, [0, 0, 0.031]),
        sum(inlay, [0, 0.016, 0.059]),
        0.016,
        [0, 0, 1],
        p.main,
        owl ? p.accent : p.light,
        owl ? Mat.Crystal : Mat.Feather,
      );
    }
  }
}

/** Ocelli lie on the curved membrane itself. Each ring follows the same
 * camber as the wing, from its thick leading edge to its narrow trailing edge. */
export function eyespot(s: Sculpt, p: Coat, arc: (u: number, v: number) => V, u: number, top: boolean) {
  const size = (u === 0.487 ? 1 : 0.524) * (top ? 1 : 0.793);
  const rings = [0.002, 0.285, 0.501, 0.664, 0.773, 0.926, 1];
  const colors = [p.dark, p.main, p.accent, p.light, p.light, p.dark, p.dark];
  s.patch(
    s.detail ? 16 : 9,
    rings.length - 1,
    (x, _y, _i, j) => {
      const a = x * TAU;
      const r = rings[j] * size;
      return sum(arc(u + 0.093 * r * sin(a), 0.62 + 0.109 * r * cos(a)), [
        0,
        0,
        0.008 + 0.018 * (1 - rings[j]),
      ]);
    },
    (_x, y) => colors[Math.round(y * (rings.length - 1))],
    Mat.Cornea,
    true,
  );
  if (s.detail && size > 0.625) {
    s.oval(sum(arc(u + 0.015, 0.646), [0, 0, 0.025]), [0.011, 0.012, 0.006], 0xfff9e9, Mat.Light, 6, 3);
  }
}

/** Small fronds follow the hard silhouette and the gold repairs. */
export function garden(s: Sculpt, p: Coat) {
  for (const d of sides) {
    const base: V = [d * 0.126, 0.831, 0.112];
    for (let i = 0; i <= p.age + 1; i++) {
      const t = i / (p.age + 1);
      const b: V = sum(base, [d * 0.073, 0.104, 0.06 * t]);
      const tip: V = sum(base, [d * (0.14 - 0.182 * t), 0.04 + 0.067 * sin(PI * t), 0.087 + 0.029 * t]);
      plume(s, base, b, tip, 0.038, [0, 0.51, 1], tint(p.light, 0.41), p.light, Mat.Leaf);
    }
    const corner: V = [d * 0.144, 0.805, 0.177];
    if (s.detail)
      for (let j = 0; j < 3; j++) {
        const bud = sum(corner, [d * 0.026 * j, 0.024 * sin(j * 2.7), 0.004 * j]);
        s.oval(bud, [0.019, 0.021, 0.022], p.dark, Mat.Leaf, 7, 4, true, p.light);
      }
    s.group(T(d * 0.096, 0.687, 0.235), () => {
      const frame = (u: number, v: number): V => {
        const a = u * TAU;
        return [0.048 * sin(a) * (1 + 0.218 * v), 0.054 * cos(a) * (1 + 0.116 * v), 0.006 * sin(v * PI)];
      };
      s.patch(14, 3, frame, (_u, v) => tint(p.main, 0.61 + 0.53 * sin(v * PI)), Mat.Metal, true);
    });
  }
}

/** Cast hinges, fluted corner braces and a brow fixed to the moving lid. */
export function chaseChest(s: Sculpt, p: Coat) {
  for (const d of sides) {
    s.group(T(d * 0.149, 0.421, -0.223, 0, 0, PI * 0.5), () => {
      s.cylinder([0, 0, 0], 0.042, 0.178, p.dark, Mat.Metal, 10);
      for (const end of sides) s.cylinder([0, 0.059 * end, 0], 0.048, 0.036, gold, Mat.Gilt, 10);
    });
    for (const z of sides) {
      const a: V = [d * 0.235, 0.137, z * 0.247];
      const b: V = [d * 0.166, 0.146, z * 0.242];
      const tip: V = [d * 0.083, 0.228, z * 0.237];
      plume(s, a, b, tip, 0.029, [0, 0, z], tint(gold, 0.41), gold, Mat.Gilt);
      if (s.detail)
        plume(
          s,
          [d * 0.21, 0.304, z * 0.246],
          [d * 0.167, 0.314, z * 0.244],
          [d * 0.089, 0.274, z * 0.239],
          0.017,
          [0, 0, z],
          p.dark,
          gold,
          Mat.Gilt,
        );
    }
    s.bind(B.head, () => {
      const a: V = [d * 0.047, 0.642, 0.213];
      const tip: V = [d * 0.212, 0.713 + 0.018 * p.age, 0.157];
      plume(s, a, [d * 0.115, 0.73, 0.26], tip, 0.033, [0, 0, 1], p.dark, gold, Mat.Gilt);
      if (s.detail) setting(s, [d * 0.234, 0.509, 0.239], 0.024, p.dark, p.accent, 4);
    });
  }
}

/** Short, luminous filaments sit inside the curled cephalic fins. */
export function rayMarkings(s: Sculpt, p: Coat, d: number) {
  for (let j = 0; j <= 1 + p.age; j++) {
    const a: V = [0.028 * d, 0.551, 0.298 - 0.07 * j];
    const b: V = [0.143 * d, 0.621, 0.213 - 0.076 * j];
    const c: V = [(0.231 + 0.027 * j) * d, 0.507, 0.144 - 0.094 * j];
    plume(s, a, b, c, 0.022, [0, 1, 0], p.light, j % 2 ? p.accent : p.main, Mat.Scale);
  }
  if (s.detail)
    for (let j = 0; j < 4; j++) {
      const a: V = [(0.178 + 0.014 * j) * d, 0.42 + 0.004 * j, 0.416 + 0.031 * j];
      s.oval(a, [0.01, 0.01, 0.015], j % 2 ? p.light : p.accent, Mat.Cornea, 6, 3);
    }
}
