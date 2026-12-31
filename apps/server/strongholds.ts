import { estateAccount } from '../../packages/progression/estate';
import { randomUUID } from 'node:crypto';
import type { FrontierStore } from '../../packages/db/frontier';
import { siegeRules } from '../../packages/content/frontier/siege';
import { requireRule, RuleError } from '../../packages/progression/loot';
import { HZ } from '../../packages/sim/move';
import type { FrontierWorld } from '../../packages/sim/frontier/world';
import { restoreStep } from '../../packages/sim/frontier/emergency';
import { finishSiege } from '../../packages/sim/frontier/stakes';
import type { Siege } from '../../packages/sim/frontier/siege';
import { active } from './registry';
import { settledCastle } from './observability/castles';
import { log } from './log';

/** Scheduled checkpoints can overlap simulation. Economic operations freeze only the affected
 * encounter while committing. A failure at the final hit leaves the battle pending for retry. */
export class Strongholds {
  private readonly writing = new Map<string, Promise<void>>();
  private readonly nextAttempt = new Map<string, number>();
  private readonly defeatRequests = new WeakMap<Siege, string>();
  constructor(
    private store: Pick<FrontierStore, 'change' | 'checkpoint' | 'personal'>,
    private world: FrontierWorld,
    private changing: Set<string>,
  ) {}
  /** A defeat may have committed even if the connection failed before its reply arrived. */
  private defeatRequest(siege: Siege) {
    const request = this.defeatRequests.get(siege) ?? randomUUID();
    this.defeatRequests.set(siege, request);
    return request;
  }
  /** Leave a failed write dirty if the read also fails. Do not retry rejected commands. */
  async afterFailure(siege: Siege, revision: number, error: unknown) {
    if (error instanceof RuleError) return;
    siege.dirty = true;
    return this.reconcile(siege, revision).catch(() => undefined);
  }
  /** Resolve a lost reply from durable state. A scan may already have loaded a newer copy. */
  private async reconcile(siege: Siege, revision: number) {
    const owner = siege.b.owner;
    const save = await this.store.personal(owner);
    const record = save.estate.history.records[0];
    if (save.owner !== owner || save.estate.revision <= revision) return;
    if ((save.battle?.id ?? record?.id) !== siege.b.id) return;
    // The profile outbox carries currency and items. A helper's unlocked designs
    // are stored separately and may have advanced without an estate revision.
    const helpers =
      !save.battle && !record.lost
        ? siege.b.defenders.filter(
            (d) => d.hero.id !== owner && d.spoils.plans.length && this.world.estates.has(d.hero.id),
          )
        : [];
    const current = this.world.estates.get(owner);
    if (!current || current.estate.revision > save.estate.revision) return;
    if (current.estate.revision < save.estate.revision) {
      if (this.world.sieges.owners.get(owner) !== siege) return;
      if (!save.battle) settledCastle(siege, record);
      this.world.load(save);
    }
    // Missing a helper's refresh cannot reopen a settled battle. Their next
    // visit also loads the permanent unlock ledger.
    const unlocks = await Promise.allSettled(helpers.map((d) => this.store.personal(d.hero.id)));
    for (const result of unlocks) {
      if (result.status === 'rejected') log('frontier_load_error', { error: result.reason });
      else this.world.sieges.unlock(result.value.owner, result.value.estate.rewards, this.world.estates);
    }
    return save;
  }
  private async write(owner: string, siege: Siege) {
    const b = siege.b;
    if (!siege.lost && !siege.instalment) {
      siege.dirty = false;
      try {
        const save = siege.capture();
        if (!(await this.store.checkpoint(save))) await this.reconcile(siege, save.estate.revision);
      } catch (error) {
        siege.dirty = true;
        throw error;
      }
      return;
    }
    siege.pending = true;
    this.changing.add(owner);
    const revision = this.world.estates.get(owner)!.estate.revision;
    try {
      const save = siege.capture();
      const lost = siege.lost;
      const change = await this.store.change({
        owner,
        request: lost ? this.defeatRequest(siege) : randomUUID(),
        revision: save.estate.revision,
        kind: lost ? 'defeat' : 'emergency',
        run: b.id,
        apply: (profile, now) => {
          if (lost) return finishSiege(this.world.terrain, save, now, true).save;
          restoreStep(save, siege.a.members.get(owner)!, estateAccount(profile));
          return save;
        },
      });
      if (lost && !change.duplicate) settledCastle(siege, change.save.estate.history.records[0]);
      this.world.load(change.save);
      for (const profile of change.profiles) active.get(profile.id)?.refresh(profile, true);
    } catch (error) {
      if (!siege.lost) {
        if (await this.afterFailure(siege, revision, error)) return;
        delete b.healing;
        siege.a.announce('Emergency repair stopped. Check your gold and position.');
        return;
      }
      throw error;
    } finally {
      siege.instalment = false;
      siege.pending = false;
      this.changing.delete(owner);
    }
  }
  step(tick: number) {
    for (const [owner, siege] of this.world.sieges.owners) {
      if (this.changing.has(owner) || this.writing.has(owner) || (this.nextAttempt.get(owner) ?? 0) > tick)
        continue;
      if (!siege.lost && !siege.instalment && !siege.dirty && tick % (HZ * siegeRules.checkpointSeconds))
        continue;
      this.nextAttempt.delete(owner);
      const job = this.write(owner, siege)
        .catch((error: unknown) => {
          log('frontier_save_error', { error, match: siege.b.id });
          this.nextAttempt.set(owner, tick + HZ);
        })
        .finally(() => this.writing.delete(owner));
      this.writing.set(owner, job);
    }
  }
  async wait(owner: string) {
    await this.writing.get(owner);
    requireRule(!this.changing.has(owner), 'Wait for the last order to finish.');
  }
  async close() {
    await Promise.allSettled(this.writing.values());
    for (const siege of this.world.sieges.owners.values()) await this.store.checkpoint(siege.capture());
  }
}
