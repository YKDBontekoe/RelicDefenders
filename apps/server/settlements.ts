import { log } from './log';
import { RuleError } from '../../packages/progression/loot';
import { setTimeout as delay } from 'node:timers/promises';
import type { GameStore, QueuedReward } from '../../packages/db';
import type { Profile, Realm } from '../../packages/progression';
import { metrics, type Metrics } from './metrics';

type Store = Pick<GameStore, 'pendingRewards' | 'stageRewards' | 'settle'>;
type Job = { entry: QueuedReward; saved: boolean; started: number; done?: (profile: Profile | null) => void };
type Queue = { jobs: Job[]; worker?: Promise<void>; retry?: NodeJS.Timeout; paused: boolean };
const keyOf = (id: string, realm: Realm) => id + '/' + realm;
const retryable = new Set([
  '40001',
  '40P01',
  '55P03',
  '57014',
  '57P01',
  '57P02',
  '57P03',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'EHOSTUNREACH',
  'EAI_AGAIN',
  'ENOTFOUND',
]);

// Drizzle wraps PostgreSQL errors. Never print wrapper messages or parameters,
// since a failed statement can contain the complete private reward payload.
function failure(error: unknown) {
  let retry = false;
  for (let n = 0; n < 6 && error instanceof Error; n++) {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
    if (/^[A-Z0-9]{5,16}$/.test(code))
      return { code, retry: retryable.has(code) || /^(08|53|58)/.test(code) };
    if (/connection (?:terminated|closed)|timeout exceeded when trying to connect/i.test(error.message))
      retry = true;
    error = error.cause;
  }
  return { code: retry ? 'CONNECTION' : 'REJECTED', retry };
}

/** One ordered queue per player and realm. Independent players can commit in
 * parallel. No socket callback participates in a database retry. */
export class SettlementQueue {
  private queues = new Map<string, Queue>();
  private stopping = false;
  onRecovered?: (entry: QueuedReward, profile: Profile) => void;
  constructor(
    private store: Store,
    private counters: Metrics = metrics,
    private retryMs = 15000,
  ) {}
  async recover() {
    const saved = await this.store.pendingRewards();
    await Promise.all(saved.map((entry) => this.add(entry, true)));
  }
  submit(entry: QueuedReward) {
    return this.add(entry, false);
  }
  private add(entry: QueuedReward, saved: boolean) {
    const key = keyOf(entry.reward.playerId, entry.realm);
    const queue = this.queues.get(key) ?? { jobs: [], paused: false };
    this.queues.set(key, queue);
    return new Promise<Profile | null>((done) => {
      queue.jobs.push({ entry, saved, started: performance.now(), done });
      this.counters.pending++;
      if (!saved) this.counters.unwritten++;
      this.start(key, queue);
    });
  }
  private start(key: string, queue: Queue) {
    if (queue.worker) return;
    if (queue.retry) {
      clearTimeout(queue.retry);
      queue.retry = undefined;
    }
    // Start on a microtask so consecutive rewards from one tick stage together.
    queue.worker = Promise.resolve()
      .then(() => this.flush(queue))
      .finally(() => {
        queue.worker = undefined;
        if (!queue.jobs.length && !queue.paused) this.queues.delete(key);
        else if (queue.jobs.some((job) => job.done)) this.start(key, queue);
        else if (queue.jobs.length && !this.stopping) {
          queue.retry = setTimeout(() => this.start(key, queue), this.retryMs).unref();
        }
      });
  }
  private async write<T>(operation: () => Promise<T>) {
    for (let n = 0; ; n++) {
      try {
        return await operation();
      } catch (error) {
        if (!failure(error).retry || n >= 2 || this.stopping) throw error;
        this.counters.retries++;
        await delay(150 * 2 ** n);
      }
    }
  }
  private async save(queue: Queue) {
    const batch = queue.jobs.filter((job) => !job.saved);
    if (!batch.length) return;
    await this.write(() => this.store.stageRewards(batch.map((job) => job.entry)));
    for (const job of batch) job.saved = true;
    this.counters.unwritten -= batch.length;
  }
  private async flush(queue: Queue) {
    while (queue.jobs.length) {
      let applying = false;
      try {
        await this.save(queue);
        if (queue.paused) {
          this.hold(queue);
          return;
        }
        const job = queue.jobs[0],
          { realm, reward } = job.entry;
        applying = true;
        const profile = await this.write(() => this.store.settle(reward.playerId, realm, reward));
        this.counters.written(performance.now() - job.started);
        queue.jobs.shift();
        if (job.done) {
          this.counters.pending--;
          job.done(profile);
        } else {
          this.counters.held--;
          try {
            this.onRecovered?.(job.entry, profile);
          } catch {
            // The row is committed. A disconnected recipient can reload it.
            this.counters.deliveryFailures++;
          }
        }
      } catch (error) {
        const { code, retry } = failure(error);
        this.counters.writeFailures++;
        if (applying && !retry) queue.paused = true;
        log(applying ? 'apply_deferred' : 'journal_deferred', { code });
        this.hold(queue);
        return;
      }
    }
  }
  private hold(queue: Queue) {
    for (const job of queue.jobs)
      if (job.done) {
        this.counters.pending--;
        this.counters.held++;
        job.done(null);
        job.done = undefined;
      }
    // Permanent application errors stay in PostgreSQL for inspection and
    // restart replay. Preserve any not yet staged and retry their journaling.
    if (queue.paused) queue.jobs = queue.jobs.filter((job) => !job.saved);
  }
  blocked(id: string, realm: Realm) {
    const queue = this.queues.get(keyOf(id, realm));
    return !!queue && (queue.paused || queue.jobs.some((job) => !job.done));
  }
  async wait(id: string, realm: Realm, readOnly = false) {
    const key = keyOf(id, realm);
    for (let worker = this.queues.get(key)?.worker; worker; worker = this.queues.get(key)?.worker)
      await worker;
    if (!readOnly && this.blocked(id, realm))
      throw new RuleError('Previous rewards are awaiting recovery. Try again shortly.', 503, 'RECOVERING');
  }
  async close() {
    this.stopping = true;
    await Promise.all(
      [...this.queues.keys()].map(async (key) => {
        for (let worker = this.queues.get(key)?.worker; worker; worker = this.queues.get(key)?.worker)
          await worker;
        // Entries may have arrived while a previous batch was failing.
        // Give every unjournaled reward a final write before closing the pool.
        const queue = this.queues.get(key);
        if (queue && (queue.retry || queue.jobs.some((job) => !job.saved))) {
          this.start(key, queue);
          await queue.worker;
        }
      }),
    );
    if (this.counters.unwritten) throw Error('Some rewards could not reach PostgreSQL before shutdown.');
  }
}
