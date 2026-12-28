import type { Layout } from './layout';

/** The two prison cages run on a single counterweighted hoist. The phase
 * is sent only in transit. A late join can resolve either stop from state. */
export const liftTicks = 30;
export const upperStop = 5;
export const lowerStop = 0.45;
export const liftStop = (state: number) => (state & 1) * liftTicks;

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
