import type { GameStore } from '../../packages/db';
import type { Profile, Realm } from '../../packages/progression';
import { metrics, type Metrics } from './metrics';

type Store = Pick<GameStore, 'pendingEvents' | 'published' | 'maintenance' | 'profile'>;
type Recipient = {
  revision(id: string, realm: Realm): number | undefined;
  refresh(profile: Profile): void;
};
type Group = { owner: string; realm: Realm; revision: number; ids: string[] };

/** The single room process consumes committed profile invalidations. Only the
 * affected seat can receive the profile. A restarted or offline client loads
 * current state on sign-in, and HTTP-only clients reconcile on their next poll.
 * The outbox is acknowledged after handoff to the per-seat delivery queue.
 * Replaying after an interrupted acknowledgment is safe by profile revision. */
export class Outbox {
  private worker?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private maintainAt = 0;
  constructor(
    private store: Store,
    private recipient: Recipient,
    private counters: Metrics = metrics,
  ) {}
  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.flush(), 500).unref();
    void this.flush();
  }
  async close() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.worker;
  }
  flush() {
    if (!this.worker)
      this.worker = this.drain()
        .catch(() => {
          // Do not log a Drizzle wrapper, SQL text or account identifiers.
          this.counters.outboxFailures++;
        })
        .finally(() => {
          this.worker = undefined;
        });
    return this.worker;
  }
  private async drain() {
    const now = Date.now();
    if (this.maintainAt <= now) {
      this.maintainAt = now + 60000;
      try {
        await this.store.maintenance(now);
      } catch {
        this.counters.maintenanceFailures++;
      }
    }
    // Bound a single pass so startup backlogs do not monopolize the pool.
    const size = 128;
    let failed = 0;
    for (let page = 0; page < 8; page++) {
      const rows = await this.store.pendingEvents(size, failed);
      if (!failed)
        this.counters.outboxLagMs = rows.length ? Math.max(0, Date.now() - rows[0].created.getTime()) : 0;
      if (!rows.length) return;
      const groups = new Map<string, Group>();
      for (const row of rows) {
        const { owner, realm, revision } = row;
        const key = owner + '/' + realm;
        let group = groups.get(key);
        if (!group) {
          group = { owner, realm, revision, ids: [] };
          groups.set(key, group);
        }
        group.ids.push(row.id);
        group.revision = Math.max(group.revision, revision);
      }
      const delivered: string[] = [];
      const post = async ({ owner, realm, revision, ids }: Group) => {
        try {
          const current = this.recipient.revision(owner, realm);
          if (current !== undefined && current < revision) {
            const profile = await this.store.profile(owner, realm);
            if (profile.id !== owner || profile.realm !== realm || profile.revision < revision)
              throw Error('Stale profile');
            this.recipient.refresh(profile);
          }
          delivered.push(...ids);
        } catch {
          this.counters.outboxFailures++;
        }
      };
      const pending = [...groups.values()];
      for (let i = 0; i < pending.length; i += 4) await Promise.all(pending.slice(i, i + 4).map(post));
      if (delivered.length) {
        await this.store.published(delivered);
        this.counters.eventsPublished += delivered.length;
      }
      // Revisit failed recipients on the next pass. Skip them in this one
      // so an invalid save cannot stall every subsequent account.
      failed += rows.length - delivered.length;
      if (rows.length < size) {
        if (!failed) this.counters.outboxLagMs = 0;
        return;
      }
    }
  }
}
