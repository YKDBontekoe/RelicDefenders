import { RegionId } from '../../../../packages/content/ids';
import {
  beneath,
  floorAt,
  gradient,
  type Footprint,
  type Layout,
  type Solid,
} from '../../../../packages/content/layout';
import {
  type V,
  type M,
  type Sculpt,
  Mat,
  T,
  UP,
  PI,
  TAU,
  sin,
  cos,
  abs,
  min,
  max,
  unit,
  type Material,
} from '../core/sculpt';
import type { Region } from './regions';
import { escarpment } from './escarpment';

const epsilon = 1e-6;
export const isTerrace = (q: Solid) => q.approach === 'shelf' || q.approach === 'slope';

export function terraceAt(scene: Layout, x: number, z: number) {
  return scene.solids.find((q) => isTerrace(q) && beneath(q, x, z));
}

export function terraceNormal(q: Solid): V {
  if (!q.grade) return UP;
  const down = -gradient(q);
  return unit(q.grade.axis === 'x' ? [down, 1, 0] : [0, 1, down]);
}

/** A chevron keeps its XZ bearing even when a lane cuts diagonally across
 * the fall line. Shear only the two axes that lie on the road. */
export function gradeMarker(matrix: M, q: Solid) {
  const offset = q.grade?.axis === 'x' ? 0 : 8;
  const rise = gradient(q);
  matrix[4] = matrix[offset] * rise;
  matrix[6] = matrix[offset + 2] * rise;
}

export type Surface = { solid: Solid; normal: V };
type Cell = (x0: number, z0: number, x1: number, z1: number, full: boolean, surface?: Surface) => void;

/** Bisect only cells touching a change of grade. The shelf and the road
 * use the same edge coordinates, even on a diagonal lane or a hairpin. */
export function clipRoad(scene: Layout, paint: Cell) {
  const bounds = (q: Footprint, surface?: Surface) => ({
    west: q.x - q.w / 2,
    east: q.x + q.w / 2,
    south: q.z - q.d / 2,
    north: q.z + q.d / 2,
    surface,
  });
  const panels = [
    ...scene.cutouts.map((q) => bounds(q)),
    ...scene.solids.filter(isTerrace).map((solid) => bounds(solid, { solid, normal: terraceNormal(solid) })),
  ];
  if (!panels.length) return paint;
  return function visit(x0: number, z0: number, x1: number, z1: number, full: boolean): void {
    for (const q of panels) {
      if (
        x0 >= q.east - epsilon ||
        x1 <= q.west + epsilon ||
        z0 >= q.north - epsilon ||
        z1 <= q.south + epsilon
      )
        continue;
      const x = x0 < q.west - epsilon ? q.west : q.east;
      if (x < x1 - epsilon) {
        visit(x0, z0, x, z1, full);
        visit(x, z0, x1, z1, full);
        return;
      }
      const z = z0 < q.south - epsilon ? q.south : q.north;
      if (z < z1 - epsilon) {
        visit(x0, z0, x1, z, full);
        visit(x0, z, x1, z1, full);
        return;
      }
      // A cutout consumes its road cell without placing any paving.
      if (q.surface) paint(x0, z0, x1, z1, full, q.surface);
      return;
    }
    paint(x0, z0, x1, z1, full);
  };
}

export interface TerraceEdge {
  x: number;
  z: number;
  yaw: number;
  length: number;
  top: [number, number];
  foot: [number, number];
}

/** Find exactly the exposed parts of a ledge. Shared edges disappear
 * completely. If two grades cross along a join, switch at their intersection. */
export function terraceEdges(scene: Layout) {
  const terraces = scene.solids.filter(isTerrace);
  const edges: TerraceEdge[] = [];
  for (const q of terraces)
    for (const vertical of [true, false])
      for (const direction of [-1, 1]) {
        const axis = vertical ? 'x' : 'z';
        const along = vertical ? 'z' : 'x';
        const across = vertical ? 'w' : 'd';
        const span = vertical ? 'd' : 'w';
        const edge = q[axis] + (direction * q[across]) / 2;
        const start = q[along] - q[span] / 2;
        const end = start + q[span];
        const neighbors = terraces.filter(
          (t) =>
            t !== q &&
            abs(t[axis] - (direction * t[across]) / 2 - edge) < epsilon &&
            t[along] - t[span] / 2 < end - epsilon &&
            t[along] + t[span] / 2 > start + epsilon,
        );
        const cuts = [start, end];
        for (const t of neighbors) {
          cuts.push(max(start, t[along] - t[span] / 2), min(end, t[along] + t[span] / 2));
        }
        cuts.sort((a, b) => a - b);
        const yaw = vertical ? (direction * PI) / 2 : direction > 0 ? 0 : PI;
        const reverse = vertical ? direction === 1 : direction === -1;
        const height = (t: Solid | undefined, u: number) =>
          t ? floorAt(t, vertical ? edge : u, vertical ? u : edge) : 0;
        for (let i = 1; i < cuts.length; i++) {
          const left = cuts[i - 1],
            right = cuts[i];
          if (right - left <= epsilon) continue;
          const other = neighbors.find((t) => abs(t[along] - (left + right) / 2) < t[span] / 2 + epsilon);
          const a = height(q, left) - height(other, left);
          const b = height(q, right) - height(other, right);
          if (max(a, b) <= epsilon) continue;
          const crossing = a * b < 0 ? left + ((right - left) * a) / (a - b) : left;
          const lo = a < -epsilon ? crossing : left;
          const hi = b < -epsilon ? crossing : right;
          if (hi - lo <= epsilon) continue;
          const middle = (lo + hi) / 2;
          const heights = (s: Solid | undefined): [number, number] => [
            height(s, reverse ? hi : lo),
            height(s, reverse ? lo : hi),
          ];
          edges.push({
            x: vertical ? edge : middle,
            z: vertical ? middle : edge,
            yaw,
            length: hi - lo,
            top: heights(q),
            foot: heights(other),
          });
        }
      }
  return edges;
}

function astrolabe(s: Sculpt, q: Solid, r: Region) {
  const x = 0,
    z = 11;
  const radius = min(q.w / 2 - abs(q.x - x), q.d / 2 - abs(q.z - z), 5.41);
  if (q.grade || radius < 5) return;
  const y = floorAt(q, x, z) + 0.034;
  for (const delta of [0, 0.291, 0.483]) {
    s.ring([x, y, z], radius - delta, delta === 0 ? 0.077 : 0.036, r.metal, Mat.Brass, 96);
  }
  for (let i = 0; i < 32; i++) {
    const a = (TAU * i) / 32;
    const mark = i % 4 === 0 ? 0.616 : 0.247;
    const inner = radius - mark;
    const outer = radius + 0.013;
    s.tri(
      [x + sin(a) * inner, y + 0.003, z + cos(a) * inner],
      [x + sin(a + 0.015) * outer, y + 0.003, z + cos(a + 0.015) * outer],
      [x + sin(a - 0.015) * outer, y + 0.003, z + cos(a - 0.015) * outer],
      r.trim,
      Mat.Brass,
      UP,
    );
  }
}

export function terraces(
  s: Sculpt,
  scene: Layout,
  r: Region,
  map: number,
  mat: Material,
  weathering: (u: number, v: number, p: V) => number,
) {
  for (const q of scene.solids) {
    if (!isTerrace(q)) continue;
    const cols = Math.ceil(q.w / 1.53),
      rows = Math.ceil(q.d / 1.53);
    s.patch(
      cols,
      rows,
      (u, v) => {
        const x = q.x + q.w * (u - 0.5),
          z = q.z + q.d * (0.5 - v);
        return [x, floorAt(q, x, z) + 0.001, z];
      },
      weathering,
      mat,
    );
    if (map === RegionId.HollowObservatory) astrolabe(s, q, r);
  }
  for (const edge of terraceEdges(scene)) {
    s.group(T(edge.x, 0, edge.z, edge.yaw), () => escarpment(s, edge, r, map));
  }
}
