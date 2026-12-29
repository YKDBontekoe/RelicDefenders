import type { Layout } from './layout';

/** The two prison cages run on a single counterweighted hoist. The phase
 * is sent only in transit. A late join can resolve either stop from state. */
export const liftTicks = 30;
/** Top elevation of a raised prison cage in world metres. */
export const upperStop = 5;
/** Top elevation of a lowered prison cage in world metres. */
export const lowerStop = 0.45;
/** Convert the mechanism’s low state bit to the resting phase in simulation ticks. */
export const liftStop = (state: number) => (state & 1) * liftTicks;

/**
 * Sample the cage deck elevation in metres at a transit phase in ticks. The sign of X selects the
 * counterweight, and phases beyond the trip clamp to a stop.
 */
export function liftHeight(x: number, step: number) {
  const u = (x > 0 ? step : liftTicks - step) / liftTicks;
  if (u <= 0) return lowerStop;
  if (u >= 1) return upperStop;
  return lowerStop + (upperStop - lowerStop) * u * u * (3 - 2 * u);
}

/** Apply only to an owned layout. The rest of the map stays static. */
export function positionLifts(scene: Layout, step: number) {
  for (const q of scene.solids) if (q.kind === 'lift') q.h = liftHeight(q.x, step);
}
