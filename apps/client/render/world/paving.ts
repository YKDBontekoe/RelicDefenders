import { RegionId } from '../../../../packages/content/ids';
import { castle } from '../../../../packages/content/castle';
import { floorAt, type Layout, type Point } from '../../../../packages/content/layout';
import { clipRoad, isTerrace, type Surface } from './terraces';
import type { Region } from './regions';
import { type V, type Sculpt, Mat, UP, min, max, abs, clamp, tint, blend } from '../core/sculpt';

type Span = { x: number; z: number; dx: number; dz: number; inv: number };
type Sample = { x: number; z: number; d: number };
function crossings(scene: Layout) {
  const spans: Span[] = [];
  const segment = (a: Point, b: Point) => {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const length = dx * dx + dz * dz;
    if (length < 0.0001) return;
    spans.push({ x: a.x, z: a.z, dx, dz, inv: 1 / length });
  };
  for (const path of scene.lanes)
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      segment(a, b);
    }
  for (const p of scene.facilities) {
    if (p.z >= castle.hall) continue;
    const x = p.x,
      z = p.z;
    segment({ x: abs(x) > abs(z) ? 0 : x, y: 0, z: abs(z) > abs(x) ? 0 : z }, p);
  }
  return spans;
}
function distance(spans: Span[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < spans.length; i++) {
    const l = spans[i];
    const a = x - l.x,
      b = z - l.z;
    const t = clamp((l.dx * a + l.dz * b) * l.inv);
    const u = a - l.dx * t,
      v = b - l.dz * t;
    best = min(best, u * u + v * v);
  }
  return Math.sqrt(best);
}
/** Clip a planar triangle at an isodistance. The split edge is shared by
 * both materials so no curb can protrude through the centre of a junction. */
function split(poly: Sample[], d: number) {
  const a: Sample[] = [],
    b: Sample[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    if (p.d <= d) a.push(p);
    if (p.d >= d) b.push(p);
    if ((p.d - d) * (q.d - d) < 0) {
      const t = (d - p.d) / (q.d - p.d);
      const v = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, d };
      a.push(v);
      b.push(v);
    }
  }
  return [a, b];
}
export function roadDistance(scene: Layout, map: number) {
  const spans = crossings(scene);
  const width = map === RegionId.EmberfallKeep ? 1.812 : map > RegionId.GalehookIsles ? 1.422 : 1.602;
  const submerged = [...scene.water, ...scene.solids.filter((s) => s.approach && !isTerrace(s))];
  return (x: number, z: number) => {
    let d = distance(spans, x, z) - width;
    for (let i = 0; i < submerged.length; i++) {
      const q = submerged[i];
      // Let the paving end just inside the sill, covered by the first tread.
      const exclusion = min(q.w * 0.5 - abs(x - q.x), q.d * 0.5 - abs(z - q.z));
      d = max(d, exclusion - 0.026);
    }
    return d;
  };
}
export function paving(s: Sculpt, scene: Layout, r: Region, map: number) {
  const distanceAt = roadDistance(scene, map);
  const triangle = s.indexedTriangles();
  const band = 0.239;
  const shadow = tint(r.road, 0.613);
  const border = blend(r.road, r.trim, 0.71);
  const inside = 0.012;
  const b = map === RegionId.Headquarters ? castle.court : scene.bounds;
  function poly(
    points: Sample[],
    c: number,
    material: typeof Mat.Ground | typeof Mat.Curb | typeof Mat.Stone,
    surface?: Surface,
  ) {
    if (points.length < 3) return;
    const at = (p: Sample): V => [
      p.x,
      (surface ? floorAt(surface.solid, p.x, p.z) : 0) +
        inside +
        0.015 * clamp((p.d - 0.002) / 0.036) * clamp((band + 0.052 - p.d) / 0.052),
      p.z,
    ];
    const start = at(points[0]);
    for (let i = 2; i < points.length; i++) {
      const a = at(points[i - 1]),
        v = at(points[i]);
      if (abs((a[0] - start[0]) * (v[2] - start[2]) - (v[0] - start[0]) * (a[2] - start[2])) > 1e-8)
        triangle(start, a, v, c, material, surface?.normal ?? UP);
    }
  }
  function paint(a: Sample, q: Sample, c: Sample, surface?: Surface) {
    let rest = [a, q, c];
    if (max(a.d, q.d, c.d) <= 0) {
      poly(rest, r.road, Mat.Ground, surface);
      return;
    }
    if (min(a.d, q.d, c.d) >= band + 0.052) return;
    for (const [d, color, material] of [
      [0, r.road, Mat.Ground],
      [0.031, shadow, Mat.Stone],
      [band, border, Mat.Curb],
      [band + 0.052, shadow, Mat.Stone],
    ] as const) {
      const [src, out] = split(rest, d);
      poly(src, color, material, surface);
      if (out.length < 3) return;
      rest = out;
    }
  }
  // Quadrants far from a material boundary collapse into a single quad.
  // At boundary cells share corner samples across all adjacent polygons.
  const limit = s.detail ? 0.252 : 0.503;
  function walk(x: number, z: number, size: number): void {
    const h = size * 0.5,
      midX = x + h,
      midZ = z + h;
    const d = distanceAt(midX, midZ),
      diagonal = h * 1.415;
    if (d - diagonal >= band + 0.052) return;
    const x2 = x + size,
      z2 = z + size;
    if (d + diagonal <= 0 || size <= limit) return cell(x, z, x2, z2, d + diagonal <= 0);
    walk(x, z, h);
    walk(x + h, z, h);
    walk(x, z + h, h);
    walk(x + h, z + h, h);
  }
  const cell = clipRoad(scene, (x, z, x2, z2, full, surface) => {
    if (full) {
      const at = (u: number, v: number): V => [u, inside + (surface ? floorAt(surface.solid, u, v) : 0), v];
      s.quad(at(x, z), at(x, z2), at(x2, z2), at(x2, z), r.road, Mat.Ground, surface?.normal ?? UP);
      return;
    }
    const a = { x, z, d: distanceAt(x, z) },
      q = { x, z: z2, d: distanceAt(x, z2) };
    const c = { x: x2, z: z2, d: distanceAt(x2, z2) },
      v = { x: x2, z, d: distanceAt(x2, z) };
    paint(a, q, c, surface);
    paint(a, c, v, surface);
  });
  walk(-b, -b, b * 2);
  return (x: number, z: number) => distanceAt(x, z) < band + 0.08;
}
