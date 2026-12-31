import { beneath, type Layout } from '../../../../packages/content/layout';

const tile = 3,
  half = 48,
  row = half * 2;
/** Callers may widen a footprint by up to this many metres. */
const reach = 0.1;
interface Grid {
  solids: Layout['solids'];
  water: Layout['water'];
  tiles: (Layout | undefined)[];
}
const grids = new WeakMap<Layout, Grid>();

/**
 * The same scene reduced to the solids and pools that can contain this point,
 * in their original order. Solids are shared, so a lift's height stays live.
 * Replacing either list starts again. Do not move a footprint or edit a list
 * in place once its layout has been sampled.
 */
export function nearby(scene: Layout, x: number, z: number): Layout {
  if (scene.land) {
    if (!scene.spatial || !scene.solids.length) return scene;
    return { ...scene, solids: scene.spatial.unique({ x, z }, reach) };
  }
  const i = Math.floor(x / tile) + half,
    j = Math.floor(z / tile) + half;
  // Written so that a missing coordinate also falls through to a full scan.
  if (!(i >= 0 && i < row && j >= 0 && j < row)) return scene;
  let grid = grids.get(scene);
  if (!grid || grid.solids !== scene.solids || grid.water !== scene.water) {
    grid = {
      solids: scene.solids,
      water: scene.water,
      tiles: Array<Layout | undefined>(row * row).fill(undefined),
    };
    grids.set(scene, grid);
  }
  return (grid.tiles[i * row + j] ??= slice(scene, (i - half + 0.5) * tile, (j - half + 0.5) * tile));
}

function slice(scene: Layout, x: number, z: number): Layout {
  const margin = tile / 2 + reach;
  return {
    ...scene,
    solids: scene.solids.filter((s) => beneath(s, x, z, margin)),
    water: scene.water.filter((w) => beneath(w, x, z, margin)),
  };
}
