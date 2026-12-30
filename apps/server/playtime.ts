import type { GameStore, PlayedTime } from '../../packages/db';
import type { PlaytimeReport } from '../../packages/progression';
import type { Input } from '../../packages/sim/types';
import { log } from './log';

const dayMs = 86400000;
const minute = 60_000;
/** A seat stops earning time after this long without a new input or command. */
export const idleAfterMs = 5 * minute;
/** Clients keep sending the same frame while a player is away. Only held controls show activity. */
export const stirs = (input: Input) =>
  !!(input.x || input.z || input.jump || input.dodge || input.fire || input.alt || input.interact);

type Store = Pick<GameStore, 'addPlaytime' | 'ownPlaytime' | 'sharedPlaytime'>;

/**
 * Collects milliseconds from every room and writes whole seconds once a minute in a single
 * statement. A crash loses at most the last minute. A failed write is kept for the next attempt, so
 * a commit whose reply was lost can count that minute twice. No reward depends on these totals.
 */
export class PlaytimeLog {
  /** Milliseconds not yet written, by owner and UTC day. */
  private entries = new Map<string, PlayedTime>();
  private worker?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private shared?: { at: number; day: number; value: Promise<PlaytimeReport['everyone']> };
  constructor(private store: Store) {}
  start() {
    this.timer ??= setInterval(() => void this.flush(), minute).unref();
  }
  async close() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.worker;
    await this.flush();
  }
  /** A stalled loop may report a long gap. Credit only a few seconds of it. */
  add(owner: string, place: 'missions' | 'headquarters', ms: number, now = Date.now()) {
    if (!(ms > 0)) return;
    const day = Math.floor(now / dayMs);
    const key = owner + '/' + day;
    let entry = this.entries.get(key);
    if (!entry) this.entries.set(key, (entry = { owner, day, missions: 0, headquarters: 0 }));
    entry[place] += Math.min(ms, 5000);
  }
  flush() {
    this.worker ??= this.write().finally(() => {
      this.worker = undefined;
    });
    return this.worker;
  }
  private async write() {
    const taken = this.entries;
    this.entries = new Map();
    const batch: PlayedTime[] = [];
    for (const entry of taken.values()) {
      const missions = Math.floor(entry.missions / 1000),
        headquarters = Math.floor(entry.headquarters / 1000);
      if (missions || headquarters) batch.push({ ...entry, missions, headquarters });
    }
    let saved = true;
    try {
      if (batch.length) await this.store.addPlaytime(batch);
    } catch (error) {
      saved = false;
      log('playtime_error', { error });
    }
    const today = Math.floor(Date.now() / dayMs);
    for (const [key, entry] of taken) {
      const rest = saved
        ? { missions: entry.missions % 1000, headquarters: entry.headquarters % 1000 }
        : { missions: entry.missions, headquarters: entry.headquarters };
      // Rooms may have added more while the statement ran.
      const current = this.entries.get(key);
      if (current) {
        current.missions += rest.missions;
        current.headquarters += rest.headquarters;
      } else if (!saved || entry.day === today) this.entries.set(key, { ...entry, ...rest });
    }
  }
  /** The shared scan runs at most once a minute, however many players open the screen. */
  async report(id: string, now = Date.now()): Promise<PlaytimeReport> {
    const today = Math.floor(now / dayMs);
    if (!this.shared || this.shared.day !== today || now - this.shared.at >= minute) {
      const value = this.store.sharedPlaytime(today);
      const entry = { at: now, day: today, value };
      this.shared = entry;
      value.catch(() => {
        if (this.shared === entry) this.shared = undefined;
      });
    }
    const [mine, everyone] = await Promise.all([this.store.ownPlaytime(id, today), this.shared.value]);
    return { today, mine, everyone };
  }
}
