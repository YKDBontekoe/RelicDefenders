import {
  type V,
  type Sculpt,
  type Material,
  Mat,
  O,
  UP,
  sin,
  cos,
  TAU,
  PI,
  unit,
  sum,
  scale,
  sub,
  mix,
  cross,
  dot,
  tint,
  abs,
  max,
  min,
  clamp,
} from '../core/sculpt';

type Shade = number | ((u: number, v: number, p: V) => number);
/** Smooth interpolation of artist-authored seam and profile points. */
export function curve(points: V[], t: number): V {
  const n = points.length - 1,
    k = clamp(t) * n,
    i = Math.floor(k),
    f = k - i;
  const a = points[max(0, i - 1)],
    b = points[i],
    c = points[min(n, i + 1)],
    d = points[min(n, i + 2)];
  const w0 = f * (-0.5 + f * (1 - 0.5 * f)),
    w1 = 1 + f * f * (-2.5 + 1.5 * f),
    w2 = f * (0.5 + f * (2 - 1.5 * f)),
    w3 = f * f * (-0.5 + 0.5 * f);
  return [
    a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3,
    a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3,
    a[2] * w0 + b[2] * w1 + c[2] * w2 + d[2] * w3,
  ];
}
export type Cut = [height: number, width: number, depth: number, z?: number, x?: number];
export function seam(profile: Cut[], v: number): [number, number, number, number, number] {
  const k = clamp(v) * (profile.length - 1),
    i = Math.floor(k),
    j = min(profile.length - 1, i + 1);
  const a = profile[i],
    b = profile[j],
    t = k - i;
  return [
    mix(a[0], b[0], t),
    mix(a[1], b[1], t),
    mix(a[2], b[2], t),
    mix(a[3] ?? 0, b[3] ?? 0, t),
    mix(a[4] ?? 0, b[4] ?? 0, t),
  ];
}
export function shape(
  s: Sculpt,
  profile: Cut[],
  c: Shade,
  mat: Material,
  n = 20,
  f?: (p: V, a: number, v: number) => V,
) {
  s.patch(
    s.detail ? n : max(8, n >> 1),
    profile.length - 1,
    (u, v) => {
      const [y, w, d, z, x] = seam(profile, v);
      const a = u * TAU,
        p: V = [x + sin(a) * w, y, z + cos(a) * d];
      return f ? f(p, a, v) : p;
    },
    c,
    mat,
    true,
  );
}
/** Parallel transported elliptical sweep for seams, braids and self-supporting trim. */
export function flute(
  s: Sculpt,
  path: V[],
  w: number | ((v: number) => number),
  c: Shade,
  mat: Material = Mat.Brass,
  aspect = 1,
  axis: V = [0, 0, 1],
  n = 6,
  steps = 2,
  ridge = 0,
) {
  const count = (path.length - 1) * (s.detail ? steps : 1);
  let crossAxis: V = axis;
  let h: V = UP,
    v: V = UP,
    a: V = O;
  s.patch(
    s.detail ? n : max(4, n >> 1),
    count,
    (u, t, i) => {
      if (i === 0) {
        a = curve(path, t);
        const d = unit(sub(curve(path, t + 0.002), curve(path, t - 0.002)));
        if (abs(dot(d, crossAxis)) > 0.997) crossAxis = abs(d[1]) > 0.93 ? [1, 0, 0] : UP;
        h = unit(cross(crossAxis, d));
        v = unit(cross(d, h));
        crossAxis = v;
      }
      const phi = u * TAU,
        r =
          (typeof w === 'number' ? w : w(t)) *
          (1 + ridge * (0.54 * sin(6 * phi + 2 * t) + 0.46 * sin(11 * phi - 4 * t)));
      return sum(a, sum(scale(h, cos(phi) * r), scale(v, sin(phi) * r * aspect)));
    },
    c,
    mat,
    true,
  );
}
export function strand(
  s: Sculpt,
  path: V[],
  w: number,
  c: number,
  axis: V = [0, 0, 1],
  aspect = 0.43,
  mat: Material = Mat.Fur,
) {
  flute(
    s,
    path,
    (t) => w * (0.025 + sin(PI * (0.214 + 0.786 * t)) ** 0.81),
    (u, v) =>
      tint(
        c,
        0.73 +
          0.27 * sin(v * PI * 1.14) +
          0.13 * sin(u * TAU * 4 + 0.5 * v) +
          0.095 * sin(u * TAU * 7) +
          0.07 * sin(u * TAU),
      ),
    mat,
    aspect,
    axis,
    s.detail > 1 ? 14 : 10,
    s.detail > 1 ? 4 : 2,
    0.091,
  );
}
export function piping(
  s: Sculpt,
  n: number,
  f: (t: number) => V,
  r: number,
  c: number,
  mat: Material = Mat.Brass,
) {
  // Extra rings on a millimetre-wide cord collapse to the same pixel
  // outside a portrait. Retain the endpoints and full roundover up close.
  const cuts = s.detail === 2 ? n : max(4, Math.ceil(n * (s.detail ? 0.811 : 0.584)));
  const path = Array.from({ length: cuts + 1 }, (_, i) => f(i / cuts));
  flute(s, path, r, c, mat, 1, [0, 0, 1], s.detail === 2 ? 5 : 4, 1);
}
export function tab(s: Sculpt, path: V[], w: number, c: number, trim: number, hide = false) {
  const center = (t: number) => curve(path, t);
  const line = (u: number, t: number): V => {
    const axis = unit(sub(center(t + 0.001), center(t - 0.001)));
    const side = unit(cross(axis, [0, 0, 1]));
    return sum(sum(center(t), scale(side, w * (u - 0.5))), [0, 0, 0.005 * sin(PI * u)]);
  };
  s.patch(
    5,
    path.length * 3,
    line,
    (u, _v) => tint(c, 0.75 + 0.27 * sin(PI * u)),
    hide ? Mat.Leather : Mat.Cloth,
  );
  if (!s.detail) return;
  for (const edge of [0, 1]) {
    piping(s, path.length * 2, (t) => line(edge, t), hide ? 0.002 : 0.003, trim);
    if (!hide || s.detail < 2) continue;
    // Two facets catch the thread highlight. The strap closes the hidden
    // underside so there is no need to tessellate a cylinder at each stitch.
    const inset = mix(edge, 0.5, 0.25);
    const thread = 0.00155 / w;
    const crown = (t: number) => sum(line(inset, t), [0, 0, 0.0018]);
    for (let i = 0; i < 17; i++) {
      const t = (i + 0.2) / 17;
      const end = t + 0.034;
      const a = crown(t),
        b = crown(end);
      s.quad(line(inset - thread, t), a, b, line(inset - thread, end), tint(trim, 1.4), Mat.Cloth);
      s.quad(a, line(inset + thread, t), line(inset + thread, end), b, trim, Mat.Cloth);
    }
  }
}
