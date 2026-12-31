import type { Director } from '../core/camera';
import type { Environment, Stage } from '../core/pipeline';
import type { Wayside } from './waysides';
import { flyover, graziers } from './waysideFlocks';
import { waysideGarden } from './waysideGardens';
import { countryfolk } from './waysidePeople';
import { craft } from './waysideCrafts';
import { wildlife } from './waysideWildlife';
import type { Cell } from '../../../../packages/content/frontier/land';

export function drawWaysides(
  stage: Stage,
  lens: Director,
  e: Environment,
  seed: number,
  places: readonly Wayside[],
  player?: Cell,
) {
  const time = e.still ? 0 : e.time;
  for (const q of places) {
    const dx = q.x - lens.eye[0],
      dz = q.z - lens.eye[2];
    const range = Math.hypot(dx, dz);
    const v = { stage, lens, e, seed, time, range, q, player };
    if (q.kind === 'fold' || q.kind === 'trade' || q.kind === 'pasture') flyover(v);
    if (range > (e.low ? 68 : 94) || dx * lens.forward[0] + dz * lens.forward[2] < -q.radius - 2) continue;
    if (q.kind === 'fold' || q.kind === 'pasture') graziers(v);
    if (q.kind === 'fold' || q.kind === 'trade') countryfolk(v);
    if (q.kind === 'trade') craft(v);
    if (q.kind === 'wildlife') wildlife(v);
    waysideGarden(v);
  }
}
