import {
  biomes,
  biomeAt,
  field,
  cellsAround,
  cellKey,
  terrainSeed,
} from '../../../../packages/content/frontier/land';
import { grove } from './fieldGrove';
import { floor, groundCover, undergrowth } from './fieldSurface';
import type { FrontierView } from '../../../../packages/sim/types';
import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import { T } from '../core/sculpt';
import { regionStyle } from './regions';
import { alpineRange } from './landscape';
import type { TrailView } from '../core/api';
import { trailLights } from './trailLights';
import { drawLandmarks } from './landmarks';
import { nearbyWaysides } from './waysides';
import { drawWaysides } from './waysideScenes';

const size = field.chunk;
// Grain (0.079 cycles/m) and strokes (0.25) share a 1 km period. Bake
// the remainder into the brush coordinates and place the whole kilometres
// on the instance, keeping local vertices small even in distant districts.
const period = 1000;
/** Draw the visible, seeded terrain ring only. Expired squares age out of the ordinary mesh cache. */
export function drawFrontier(
  stage: Stage,
  camera: Director,
  world: FrontierView,
  e: Environment,
  way?: TrailView,
) {
  const eye = { x: camera.eye[0], z: camera.eye[2] },
    seed = terrainSeed(world.land);
  const biome = biomes[biomeAt(seed, eye.x, eye.z)];
  const style = regionStyle(biome.region);
  stage.draw(
    'frontier/range/' + biome.region,
    (s) => alpineRange(s, style, biome.region, 151),
    T(eye.x, -5, eye.z),
  );
  const reach = field.view;
  const f = camera.forward;
  const dirs = cellsAround(eye, reach);
  const waysides = nearbyWaysides(world, eye, way?.hideCrossroads && !way.home ? way.origin : undefined);
  const cover = groundCover(camera.layout, world, waysides);
  for (const cell of dirs) {
    const x = cell.x * size,
      z = cell.z * size,
      dx = x + size / 2 - eye.x,
      dz = z + size / 2 - eye.z;
    const distance = Math.hypot(dx, dz);
    if (distance > reach + size * 0.71 || dx * f[0] + dz * f[2] < -size * 0.73) continue;
    const id = seed + '/' + cellKey(cell);
    const cut = distance < (e.low ? 44 : 65) ? cover(cell) : undefined;
    const u = x % period,
      v = z % period;
    stage.draw(
      cut === undefined ? 'land/' + id : 'meadow/' + id + '/' + cut,
      (s) =>
        s.group(T(u, 0, v), () => {
          floor(s, seed, cell);
          if (cut !== undefined) undergrowth(s, seed, cell, cut);
        }),
      T(x - u, 0, z - v),
    );
    grove(stage, world, cell, camera, e, waysides);
  }
  drawWaysides(stage, camera, e, seed, waysides, way?.origin);
  drawLandmarks(stage, camera, world, e, way);
  if (way) trailLights(stage, camera, e, world, way);
}
