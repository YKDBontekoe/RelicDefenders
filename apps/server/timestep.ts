import { HZ } from '../../packages/sim/move';

const maxCatchup = 5;

/** Drive the mission against absolute monotonic deadlines. A repeating 33 ms
 * timer and an integer millisecond accumulator can turn two ordinary callbacks
 * into zero steps followed by two steps. The simulation always advances by
 * 1/HZ, including after a late callback. Colyseus still owns its room clock. */
export function startFixedSteps(
  step: (tick: number) => void,
  dropped: (count: number) => void,
  now: () => number = () => performance.now(),
) {
  const start = now();
  let accounted = 0;
  let tick = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    const deadline = start + ((accounted + 1) * 1000) / HZ;
    timer = setTimeout(wake, Math.max(1, Math.ceil(deadline - now()))).unref();
  }
  function wake() {
    if (!timer) return;
    const due = Math.floor(((now() - start) * HZ) / 1000);
    const count = due - accounted;
    // An early wake only rearms the timer. A long stall skips excess wall
    // time without skipping logical ticks or replaying an unbounded backlog.
    if (count > 0) {
      accounted = due;
      if (count > maxCatchup) dropped(count - maxCatchup);
      for (let n = 0; timer && n < Math.min(count, maxCatchup); n++) step(tick++);
    }
    if (timer) schedule();
  }
  schedule();
  return () => {
    clearTimeout(timer);
    timer = undefined;
  };
}
