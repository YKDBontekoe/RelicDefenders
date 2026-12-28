import type { Layout } from '../../../packages/content/layout';
import { fieldEdges, floorSections } from '../../../packages/content/footprint';

/** World metres, north up. The fill has one subpath per floor strip. Only
 * actual shorelines and drop-offs belong in the stroke, never strip seams. */
export function fieldDrawing(scene: Layout) {
  const floor = floorSections(scene)
    .map(({ x, z, w, d }) => `M${x - w / 2} ${-z - d / 2}h${w}v${d}h${-w}Z`)
    .join('');
  const edge = fieldEdges(scene)
    .map(({ x, z, length, yaw }) => {
      const dx = (Math.round(Math.cos(yaw)) * length) / 2;
      const dy = (Math.round(Math.sin(yaw)) * length) / 2;
      return `M${x - dx} ${-z - dy}L${x + dx} ${-z + dy}`;
    })
    .join('');
  return { floor, edge };
}

const paths = new WeakMap<Layout, { floor: Path2D; edge: Path2D }>();
/** Use the same mask on the rotating minimap and optional battle heatmap. */
export function fieldPaths(scene: Layout) {
  let drawing = paths.get(scene);
  if (!drawing) {
    const { floor, edge } = fieldDrawing(scene);
    drawing = { floor: new Path2D(floor), edge: new Path2D(edge) };
    paths.set(scene, drawing);
  }
  return drawing;
}
