import { terrainSeed } from '../../../packages/content/frontier/land';
import type { FrontierView, Player } from '../../../packages/sim/types';
import type { Estate } from '../../../packages/content/frontier/estate';
import {
  circuitRules as r,
  circuitPost,
  mountAvailable,
  type Circuit,
} from '../../../packages/content/frontier/circuits';
import { HZ } from '../../../packages/sim/move';
import type { FieldFocus } from './fieldKit';

/** A track record can be entered only at the return flag. The final time is always the
 * one supplied in the private field frame, never a stopwatch supplied by a browser. */
export function ridingFocus(
  w: FrontierView,
  p: Player,
  e: Estate,
  run?: Circuit,
  mount = 0,
): FieldFocus | undefined {
  if (run && run.finish == null) return;
  for (const q of w.sites) {
    if (q.kind !== 'settlement') continue;
    const post = circuitPost(terrainSeed(w.land), q);
    if (Math.hypot(p.x - post.x, p.y - post.y, p.z - post.z) > r.reach) continue;
    const best = e.rides?.[q.biome]?.ticks;
    const name = post.name + (best ? ' · Best ' + (best / HZ).toFixed(2) + ' s' : ' · Riding trial');
    const id = 'circuit/' + q.id;
    if (
      run?.village.id === q.id &&
      run.finish != null &&
      run.start != null &&
      (!best || best > run.finish - run.start)
    ) {
      return {
        id,
        name,
        list: [
          {
            text: best ? 'Save faster time' : 'Claim first ride',
            action: { type: 'finishCircuit', site: q.id },
          },
        ],
      };
    }
    return {
      id,
      name,
      list: [
        {
          text: best ? 'Ride again' : 'Ride the course',
          action: {
            type: 'circuit',
            site: q.id,
            mount: p.riding ?? (mountAvailable(e, mount) ? mount : 0),
          },
        },
      ],
    };
  }
}
