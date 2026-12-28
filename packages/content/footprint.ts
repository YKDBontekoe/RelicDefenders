import type { Layout, Footprint } from './layout';

/** Positive clearance shrinks the playing field by an actor's footprint.
 * A negative value expands it for a padded camera sweep. */
export function inField(scene: Layout, x: number, z: number, clearance = 0) {
  if (Math.max(Math.abs(x), Math.abs(z)) > scene.bounds - clearance) return false;
  // Adjacent bays share an edge. A point between them is still over
  // open water. For exact edge hits keep only the quadrants on land.
  let land = 15;
  for (const q of scene.cutouts) {
    const dx = Math.abs(x - q.x) - q.w * 0.5;
    if (dx > clearance) continue;
    const dz = Math.abs(z - q.z) - q.d * 0.5;
    if (dz > clearance) continue;
    if (dx < clearance && dz < clearance) return false;
    if (clearance === 0) {
      const alongX = dx < 0 ? 15 : x < q.x ? 10 : 5;
      const alongZ = dz < 0 ? 15 : z < q.z ? 12 : 3;
      land &= ~(alongX & alongZ);
    }
  }
  if (land === 15) return true;
  if (Math.abs(x) === scene.bounds) land &= x < 0 ? 10 : 5;
  if (Math.abs(z) === scene.bounds) land &= z < 0 ? 12 : 3;
  return !!land;
}

/** Slice at every authored change of width. These non-overlapping rectangles
 * are shared by the GPU floor mesh and the authoritative Rapier ground. */
export function floorSections(scene: Layout) {
  const b = scene.bounds;
  const rows = [
    ...new Set([-b, b, ...scene.cutouts.flatMap((q) => [q.z - q.d * 0.5, q.z + q.d * 0.5])]),
  ].sort((a, b) => a - b);
  const sections: Footprint[] = [];
  for (let i = 1; i < rows.length; i++) {
    const z = (rows[i - 1] + rows[i]) / 2,
      d = rows[i] - rows[i - 1];
    let left = -b;
    function span(right: number) {
      if (right > left) sections.push({ x: (left + right) * 0.5, z, w: right - left, d });
    }
    const gaps = scene.cutouts
      .filter((q) => Math.abs(q.z - z) < q.d * 0.5)
      .sort((a, b) => a.x - a.w * 0.5 - (b.x - b.w * 0.5));
    for (const q of gaps) {
      span(q.x - q.w * 0.5);
      left = Math.max(left, q.x + q.w * 0.5);
    }
    span(b);
  }
  return sections;
}

/** Inward facing edges in world coordinates. No walls at strip seams. */
export function fieldEdges(scene: Layout) {
  const sections = floorSections(scene);
  const edges: { x: number; z: number; length: number; yaw: number }[] = [];
  for (const q of sections) {
    for (const sign of [-1, 1]) {
      const x = q.x + (sign * q.w) / 2,
        z = q.z + (sign * q.d) / 2;
      const yaw = (-sign * Math.PI) / 2;
      const previous = edges.find(
        (e) => e.x === x && e.yaw === yaw && e.z + e.length * 0.5 === q.z - q.d * 0.5,
      );
      if (previous) {
        previous.z += q.d * 0.5;
        previous.length += q.d;
      } else edges.push({ x, z: q.z, length: q.d, yaw });
      let left = q.x - q.w * 0.5;
      const end = q.x + q.w * 0.5;
      function span(right: number) {
        if (right > left)
          edges.push({ x: (left + right) * 0.5, z, length: right - left, yaw: sign < 0 ? 0 : Math.PI });
      }
      for (const next of sections) {
        if (next.z - sign * next.d * 0.5 !== z) continue;
        span(Math.min(next.x - next.w * 0.5, end));
        left = Math.max(left, next.x + next.w * 0.5);
        if (left >= end) break;
      }
      span(end);
    }
  }
  return edges;
}
