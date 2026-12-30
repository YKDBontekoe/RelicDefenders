import type { Layout } from '../../../../packages/content/layout';
import type { Stage } from '../core/pipeline';
import type { Region } from './regions';
import { boundary, structures } from './architecture';
import { banks } from './crossings';
import { horizon } from './landscape';
import { courtyard } from './roads';
import { hasVista, vistas } from './vistas';

/** Everything that decides the static terrain of a mission. Plain data, so a
 * worker can receive the exact layout and palette that the frame will use. */
export interface GroundPlan {
  run: string;
  /** Layout identity and roof color. */
  key: string;
  map: number;
  scene: Layout;
  region: Region;
  low: boolean;
  overhead: boolean;
}

/** Draw the paving, buildings, field edge, banks and distant land. These are
 * by far the largest meshes in a mission. None depends on a pose or camera. */
export function drawGround(stage: Stage, { key, map, scene, region: r, low, overhead }: GroundPlan) {
  const detail = low ? 0 : 1;
  stage.draw(
    'court/' + key,
    (s) => s.terrain(() => courtyard(s, r, scene, map)),
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  banks(stage, scene, r, map, low);
  if (scene.indoor) return;
  stage.draw(
    'walls/' + key + '/' + overhead,
    (s) => s.terrain(() => structures(s, scene, r, map, overhead)),
    undefined,
    0xffffff,
    1,
    'opaque',
    undefined,
    detail,
  );
  boundary(stage, r, scene, map, low, overhead);
  if (overhead) return;
  if (hasVista(map)) vistas(stage, r, map, scene.bounds);
  else horizon(stage, r, map, scene.bounds);
}
