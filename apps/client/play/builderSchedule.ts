import type { Project } from '../../../packages/content/frontier/estate';

/** Mirror the queue's next-free-worker handoffs for display. Only the server starts or finishes a job. */
export function builderSchedule(jobs: readonly Project[], builders: number) {
  const finishes = new Map<number, number>();
  const ready: number[] = [];
  function assign(line: number[], duration: number, earliest: number) {
    let index = 0;
    if (line.length < builders) index = line.length;
    else for (let i = 1; i < line.length; i++) if (line[i] < line[index]) index = i;
    const finish = Math.max(earliest, line[index] ?? 0) + duration * 1000;
    line[index] = finish;
    return finish;
  }
  for (const j of jobs)
    if (j.worker) {
      ready.push(j.finish);
      finishes.set(j.id, j.finish);
    }
  // Existing queued work can have begun between snapshots. A fresh quote can never backdate an order.
  for (const j of jobs) if (!j.worker) finishes.set(j.id, assign(ready, j.seconds, 0));
  return {
    finishes,
    duration(now: number, seconds: readonly number[]) {
      let last = now;
      const line = ready.slice();
      for (const value of seconds) last = Math.max(last, assign(line, value, now));
      return Math.ceil((last - now) / 1000);
    },
  };
}
