/** Shared fittings for the enemy rigs. All geometry is baked once per detail level. */
import {
  type Sculpt,
  type Material,
  type V,
  type Profile,
  Mat,
  TAU,
  PI,
  T,
  O,
  sides,
  sin,
  cos,
  abs,
  max,
  unit,
  dot,
  sub,
  cross,
  lerp,
  blend,
  tint,
} from './sculpt';

export const Joint = {
  chest: 1,
  head: 2,
  arm: 3,
  leg: 5,
  knee: 7,
  wing: 9,
  orbit: 11,
  wheel: 12,
  jaw: 13,
  hind: 14,
  guard: 16,
  tail: 17,
  palm: 18,
  ankle: 20,
  elbow: 22,
  cloak: 24,
} as const;
export const black = 0x171323,
  seam = 0x332333,
  leather = 0x663827,
  tan = 0xa96036,
  bronze = 0xcf8842,
  gold = 0xefbc6f,
  steel = 0x556277,
  edge = 0xb4c9d0,
  iron = 0x313344,
  bone = 0xf5dfab,
  ochre = 0xc99c62,
  red = 0x9d1c24,
  scarlet = 0xe95730,
  ember = 0xff4121,
  fire = 0xffaf24;

type TubePoint = [x: number, y: number, z: number, r: number, depth?: number];
type Paint = number | ((u: number, v: number, p: V) => number);
/** Curved tubular sweep with parallel transport. Preserves its profile at
 * the elbow, around a horn and through the tips of individual hair locks. */
export function sweep(
  s: Sculpt,
  path: TubePoint[],
  c: number,
  material: Material = Mat.Skin,
  count = 8,
  endColor = c,
  face: V = [0, 0, 1],
) {
  const n = s.detail ? count : max(3, Math.floor(count * 0.56));
  const points: V[] = path.map(([x, y, z]) => [x, y, z]);
  const last = path.length - 1;
  const sections = points.map((p, j) => {
    const a = j ? unit(sub(p, points[j - 1])) : undefined;
    const b = j < last ? unit(sub(points[j + 1], p)) : undefined;
    const v = a && b ? unit(lerp(a, b, 0.5)) : (a ?? b)!;
    if (abs(dot(face, v)) > 0.997) face = abs(v[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const right = unit(cross(v, face));
    face = unit(cross(right, v));
    return { x: right, z: face };
  });
  s.patch(
    n,
    last,
    (u, _, _i, j) => {
      const [x, y, z, r, d = r] = path[j];
      const frame = sections[j],
        dx = sin(u * TAU) * max(0.0003, r),
        dz = cos(u * TAU) * max(0.0003, d);
      return [
        x + frame.x[0] * dx + frame.z[0] * dz,
        y + frame.x[1] * dx + frame.z[1] * dz,
        z + frame.x[2] * dx + frame.z[2] * dz,
      ];
    },
    (u, t) => tint(blend(c, endColor, t), 0.926 + 0.074 * cos(2 * TAU * u)),
    material,
    true,
  );
}
/** A smooth body loft with non-circular sections, local displacement and
 * hand-painted ambient occlusion. Profiles deliberately differ per species. */
export function form(
  s: Sculpt,
  rings: Profile[],
  c: Paint,
  material: Material,
  count = 12,
  upper?: number,
  deform?: (p: V, angle: number, t: number, row: number) => V,
) {
  const n = s.detail ? count : max(5, Math.round(count * 0.47));
  s.patch(
    n,
    rings.length - 1,
    (u, t, _i, j) => {
      const [y, rx, rz = rx, x = 0, z = 0] = rings[j];
      const a = u * TAU;
      const p: V = [x + sin(a) * max(0.0003, rx), y, z + cos(a) * max(0.0003, rz)];
      return deform ? deform(p, a, t, j) : p;
    },
    typeof c === 'number'
      ? (u, t) => tint(upper ? blend(c, upper, t) : c, 0.91 + 0.09 * cos(u * TAU * 2))
      : c,
    material,
    true,
  );
}
/** Fitted belt over a noncircular profile. */
export function belt(
  s: Sculpt,
  p: V,
  w: number,
  d: number,
  h: number,
  c: number,
  mat: Material = Mat.Metal,
  tilt = 0,
) {
  s.group(T(...p, 0, 0, tilt), () =>
    s.lathe(
      O,
      [
        [-h / 2, w, d],
        [h / 2, w, d],
      ],
      c,
      mat,
      12,
      true,
      false,
      tint(c, 1.21),
    ),
  );
}
export function stud(s: Sculpt, p: V, r = 0.018, c = bronze) {
  if (s.detail) s.oval(p, [r, r, r * 0.75], c, Mat.Brass, 6, 4, true, tint(c, 1.32));
}
export function loop(s: Sculpt, p: V, rad = 0.045, c = gold, yaw = 0) {
  if (!s.detail) return;
  s.group(T(...p, yaw, PI * 0.5), () => s.hoop(O, rad, 0.009, c, Mat.Brass, 10, 4));
}
export function sliver(s: Sculpt, a: V, b: V, w: number, c: number, m: Material = Mat.Metal) {
  s.tri(a, [a[0] + w, a[1] + w * 0.34, a[2]], b, c, m);
}
/** Ragged cloth falling from a belt, with uneven outer edges, pierced hems,
 * pleated folds and two-tone painted border. */
export function rag(
  s: Sculpt,
  p: V,
  w: number,
  h: number,
  c: number,
  flare: number,
  slant = 0,
  turn = 0,
  mat: Material = Mat.Cloth,
) {
  const n = s.detail ? 16 : 6,
    rows = s.detail ? 8 : 3;
  s.group(T(...p, turn), () => {
    s.patch(
      n,
      rows,
      (u, t, i, j) => {
        const v = 1 - t,
          l = u * 2 - 1;
        const tear =
          j === 0 ? 0.1 + 0.078 * sin(3.57 * i + 0.93) + 0.087 * cos(i * 6.92) - 0.07 * cos(l * 3.1) : 0;
        return [
          w * (l * (0.91 + 0.135 * v) + slant * v + 0.042 * sin(PI * v)),
          -h * v * (1 - tear - 0.144 * l * l),
          v * flare +
            (0.25 + 0.75 * v) * w * (0.089 * sin(21 * u + v) + 0.094 * cos(14 * u - 0.7 * v) - l * l * 0.29),
        ];
      },
      (u, t) =>
        tint(c, (0.68 + 0.21 * t + 0.12 * sin(21 * u + t) + 0.081 * cos(14 * u + t)) * (t === 0 ? 0.73 : 1)),
      mat,
    );
  });
}
/** Smooth hooked tusk. The ivory wears from a dark base to a polished point. */
export function fang(s: Sculpt, a: V, b: V, tip: V, r: number, c = bone, base = ochre) {
  if (!s.detail) {
    s.rod(a, tip, r, c, Mat.Stone, 0, 6);
    return;
  }
  const q = lerp(b, tip, 0.53);
  sweep(
    s,
    [
      [...a, r],
      [...b, r * 0.79],
      [...q, r * 0.43],
      [...tip, 0],
    ],
    base,
    Mat.Stone,
    8,
    c,
  );
}
export function fieryEye(
  s: Sculpt,
  p: V,
  w: number,
  h: number,
  side: number,
  c = fire,
  roll = 0.25,
  yaw = 0.29,
) {
  s.group(T(...p, side * yaw, 0, side * roll), () => {
    if (!s.detail) {
      s.oval(O, [w, h, w * 0.35], c, Mat.Light, 7, 5);
      return;
    }
    const shape = (d: number, offset: number, color: number, material: Material) => {
      s.patch(
        8,
        4,
        (u, t) => {
          const x = 2 * u - 1;
          const bulge = sin(u * PI) ** 0.63;
          return [
            x * w * d,
            (2 * t - 1) * bulge * h * d + h * 0.18 * sin(u * PI),
            offset + w * 0.28 * bulge * sin(t * PI),
          ];
        },
        color,
        material,
      );
    };
    s.oval([0, 0, -0.013], [w * 1.29, h * 1.61, w * 0.4], black, Mat.Paint, 8, 4);
    shape(1.09, w * 0.128, tint(c, 0.73), Mat.Light);
    shape(0.91, w * 0.19, c, Mat.Light);
    s.oval([0, 0, 0.49 * w], [0.115 * w, h * 0.814, 0.048 * w], black, Mat.Paint, 5, 4);
    s.oval([-0.2 * w, 0.34 * h, 0.44 * w], [0.125 * w, 0.162 * h, 0.11 * w], 0xffedb5, Mat.Light, 5, 3);
  });
}
export function ironBuckle(s: Sculpt, p: V, r: number) {
  s.group(T(...p, 0, 0, 0.14, r), () => {
    s.oval(O, [1, 0.86, 0.27], black, Mat.Metal, 10, 4);
    if (!s.detail) return;
    s.group(T(0, 0, 0.13, 0, PI / 2, 0, 1, 0.9, 0.91), () =>
      s.hoop(O, 0.882, 0.137, bronze, Mat.Brass, 10, 4),
    );
    for (const d of sides)
      sliver(s, [d * 0.63, 0.58, 0.32], [d * 0.04, -0.75, 0.34], -0.31 * d, bone, Mat.Stone);
    s.rod([0, 0.28, 0.24], [0, -0.39, 0.33], 0.139, bronze, Mat.Brass, 0.095, 6);
  });
}
