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
  !!(
    input.x ||
    input.z ||
    input.jump ||
    input.dodge ||
    input.fire ||
    input.alt ||
    input.technique ||
    input.interact
  );

type Place = Pick<PlayedTime, 'mode' | 'map' | 'hero'>;
type Store = Pick<GameStore, 'addPlaytime' | 'ownPlaytime' | 'sharedPlaytime'>;
type Cache = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options: { EX: number }): Promise<unknown>;
};
/** Change the number whenever the stored shape changes. */
const sharedKey = 'playtime:everyone:1';
const sharedHours = 3;

/**
 * Collects time from every room and writes whole seconds once a minute in a single
 * statement. A crash loses at most the last minute. A failed write is kept for the next attempt, so
 * a commit whose reply was lost can count that minute twice. No reward depends on these totals.
 */
export class PlaytimeLog {
  /** Fractional seconds not yet written, by owner, UTC day and place. */
  private entries = new Map<string, PlayedTime>();
  private worker?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private scanning?: Promise<PlaytimeReport['everyone']>;
  constructor(
    private store: Store,
    private cache: Cache,
  ) {}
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
  add(owner: string, place: Place, ms: number, now = Date.now()) {
    if (!(ms > 0)) return;
    const { mode, map, hero } = place;
    const day = Math.floor(now / dayMs);
    const key = [owner, day, mode, map, hero].join('/');
    let entry = this.entries.get(key);
    if (!entry) this.entries.set(key, (entry = { owner, day, mode, map, hero, seconds: 0 }));
    entry.seconds += Math.min(ms, 5000) / 1000;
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
      const seconds = Math.floor(entry.seconds);
      if (seconds) batch.push({ ...entry, seconds });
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
      const seconds = saved ? entry.seconds % 1 : entry.seconds;
      // Rooms may have added more while the statement ran.
      const current = this.entries.get(key);
      if (current) current.seconds += seconds;
      else if (!saved || entry.day === today) this.entries.set(key, { ...entry, seconds });
    }
  }
  /**
   * The shared scan reads every row, so its result lives in Redis for hours. It runs early on a new
   * UTC day, and when one player has more time than the stored total, which proves the total is old.
   */
  async report(id: string, now = Date.now()): Promise<PlaytimeReport> {
    const today = Math.floor(now / dayMs);
    const [mine, stored] = await Promise.all([this.store.ownPlaytime(id, today), this.stored()]);
    const usable = stored?.today === today && stored.everyone.seconds >= mine.seconds;
    return { today, mine, everyone: usable ? stored.everyone : await this.scan(today) };
  }
  /** Redis problems are logged by its client. The scan still answers. */
  private async stored() {
    const text = await this.cache.get(sharedKey).catch(() => null);
    return text ? (JSON.parse(text) as Pick<PlaytimeReport, 'today' | 'everyone'>) : undefined;
  }
  /** Readers who arrive during a scan wait for the same one. */
  private scan(today: number) {
    this.scanning ??= this.store
      .sharedPlaytime(today)
      .then(async (everyone) => {
        const text = JSON.stringify({ today, everyone });
        await this.cache.set(sharedKey, text, { EX: sharedHours * 3600 }).catch(() => {});
        return everyone;
      })
      .finally(() => {
        this.scanning = undefined;
      });
    return this.scanning;
  }
}
