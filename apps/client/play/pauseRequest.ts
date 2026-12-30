import { canPause } from '../../../packages/sim/build';
import type { Snapshot } from '../../../packages/sim/types';

/** Decide the next request, if any. The room owns the state, so a reload or a
 * lost message settles on the next snapshot instead of leaving a wave stuck. */
export function pauseRequest(s: Snapshot | undefined, away: boolean): boolean | undefined {
  if (!s) return;
  const hold = away && canPause(s);
  return hold === !!s.paused ? undefined : hold;
}
