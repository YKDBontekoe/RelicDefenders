import {
  type Material,
  type Sculpt,
  type V,
  Mat,
  PI,
  TAU,
  sin,
  cos,
  abs,
  clamp,
  tint,
  blend,
  lerp,
  sum,
  sub,
  unit,
  cross,
  scale,
  dot,
  UP,
} from './sculpt';

/** A tapered, folded blade. The central ridge catches light even when the
 * tip is only a couple of pixels wide. Axis points out of the parent surface. */
export function plume(
  s: Sculpt,
  base: V,
  bend: V,
  tip: V,
  width: number,
  axis: V,
  root: number,
  end: number,
  material: Material = Mat.Feather,
) {
  const d = unit(sub(tip, base));
  const crossAxis = abs(dot(d, axis)) > 0.985 ? (abs(d[1]) < 0.92 ? UP : ([1, 0, 0] as V)) : axis;
  const side = unit(cross(crossAxis, d));
  const up = cross(d, side);
  const rows = s.detail ? 6 : 3;
  const feather = material === Mat.Feather;
  s.patch(
    s.detail ? 6 : 4,
    rows,
    (u, v, _i, j) => {
      const vein = 1 - abs(u * 2 - 1);
      const notch = feather && j === rows - 2 && u === 1 ? 0.42 : 0;
      const spread = (0.018 + sin(PI * (0.133 + v * 0.867)) ** 0.72) * (1 - notch);
      const h = width * spread;
      const a = lerp(base, bend, v);
      const b = lerp(bend, tip, v);
      const center = lerp(a, b, v);
      const ridge = 0.37 * vein + 0.12 * vein ** 6;
      return sum(center, sum(scale(side, (2 * u - 1) * h), scale(up, ridge * h)));
    },
    (u, v) => {
      const ridge = 1 - abs(2 * u - 1);
      const t = clamp(v * 1.17 - 0.073);
      return tint(blend(root, end, t), 0.66 + 0.21 * sin(v * PI) + 0.23 * ridge + 0.17 * ridge ** 6);
    },
    material,
  );
}

/** A cut stone in a stepped setting. Face lies in XY, tip points along Z.
 * Radii are measured to the corners, not the flats. */
export function setting(s: Sculpt, p: V, radius: number, metal: number, gem: number, sides = 6) {
  const ring = (r: number, z: number): V[] =>
    Array.from({ length: sides }, (_, i) => {
      const angle = (i * TAU) / sides;
      return [p[0] + sin(angle) * r * radius, p[1] + cos(angle) * r * radius, p[2] + radius * z];
    });
  const outer = ring(1, 0.12);
  s.loft(
    [ring(0.87, -0.23), outer, ring(0.85, 0.28)],
    tint(metal, 0.58),
    Mat.Gilt,
    false,
    true,
    tint(metal, 1.19),
  );
  const girdle = ring(0.64, 0.33);
  s.loft([ring(0.73, 0.281), girdle], 0x211c33, Mat.Metal, false, false);
  s.loft([girdle, ring(0.38, 0.58)], tint(gem, 0.62), Mat.Crystal, false, true, gem);
  if (!s.detail) return;
  for (let i = 0; i < sides; i += 2) {
    const j = (i + 1) % sides;
    s.tri(outer[i], lerp(outer[i], outer[j], 0.42), girdle[i], metal, Mat.Gilt, undefined, tint(metal, 1.37));
  }
}

/** Fold the visible rim back into its lining instead of leaving a paper-thin edge. */
export function welt(
  s: Sculpt,
  path: (t: number) => V,
  inward: (p: V) => V,
  color: number,
  material: Material,
  n = 16,
) {
  s.patch(
    n,
    s.detail ? 3 : 1,
    (u, v) => {
      const p = path(u);
      return lerp(p, inward(p), v);
    },
    (_u, v) => tint(color, 1.18 - 0.69 * v),
    material,
  );
}
