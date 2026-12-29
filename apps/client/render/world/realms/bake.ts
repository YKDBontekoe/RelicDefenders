import { Director } from '../../core/camera';
import type { DisplayHero } from '../../core/api';
import type { Stage } from '../../core/pipeline';
import { build, type Geometry } from '../../core/sculpt';
import { NIGHT } from '../regions';
import { backgrounds, type Menu } from './index';

export type Request = { id: number; index: number; low: boolean; hero?: DisplayHero };
export type Models = { id: number; index: number; meshes: Map<string, Geometry> };

/** Tessellate only the static vertex data. Poses, lighting, particles,
 * picking and all GPU resources belong to the visible frame. */
export function bake({ id, index, low, hero }: Request): Models {
  const meshes = new Map<string, Geometry>();
  const stage: Stage = {
    draw(key, model, _world, _color, _opacity, _layer, _joints, detail = 1) {
      const name = detail + key;
      if (meshes.has(name) || typeof model !== 'function') return;
      meshes.set(name, build(model, detail));
    },
    light() {},
  };
  const camera = new Director();
  const view: Menu = {
    mode: 'camp',
    heroes: [hero ?? null],
    realm: { index, slide: 0, x: 0, y: 0, seed: 0 },
    reducedMotion: true,
  };
  camera.update(view, 1280, 720, 0);
  backgrounds(stage, view, { camera, dt: 0, time: 0, low, still: true, mood: NIGHT, resolution: 1 }, camera);
  return { id, index, meshes };
}
