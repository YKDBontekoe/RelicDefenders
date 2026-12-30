import type { WeaponHits } from '../../../packages/contracts';
import { impactOf } from '../../../packages/content/impact';
import { clamp } from '../../../packages/sim/move';
import type { Snapshot, Effect } from '../../../packages/sim/types';

const castWarnings = new Set([
  'Combat has ended.',
  'Recharging.',
  'Recover before casting.',
  'Ultimate needs full charge.',
  'Insufficient resource.',
]);

/** Rejections use plain strings. Match only transient casting errors so a delayed
 * inventory or reward warning survives the same frame as the final kill. */
export function staleCast(phase: Snapshot['phase'] | undefined, text: string) {
  return (phase === 'postmatch' || phase === 'victory' || phase === 'defeat') && castWarnings.has(text);
}

const kicks = [3.7, 9.6, 8.5, 2.3, 10.1, 6, 5, 4.7, 2.7, 5, 4, 6, 5, 4.8, 8.1];
const kinds = ['hit', 'guard', 'weak', 'critical', 'interrupt', 'break', 'kill'] as const;
export type Contact = (typeof kinds)[number];
export type Strike = {
  kind: Contact;
  at: number;
  id: number;
  victim: number;
  amount: number;
  count: number;
  point: Effect;
};
const priority = (c: Contact) => kinds.indexOf(c);
const duration = (c: Contact) => (c === 'kill' ? 340 : c === 'hit' ? 156 : 262);

export function contact(f: Effect): Contact | undefined {
  const m = impactOf(f);
  if (!m || (m.source !== 'weapon' && m.source !== 'spell')) return;
  if (f.kind === 'death') return 'kill';
  if (!f.amount || f.kind !== 'spark') return;
  if (m.lethal) return 'kill';
  if (m.broken) return 'break';
  if (m.interrupt) return 'interrupt';
  if (m.guard) return 'guard';
  return f.crit ? 'critical' : m.weak ? 'weak' : 'hit';
}

/** Separate the immediate firing animation from authoritative damage.
 * One pellet cluster, chain reaction or repeated snapshot cannot replay a kill.
 * Ignore another defender, the local pet and unattended towers. */
export class HitFeedback {
  private latest = 0;
  private early = new Set<number>();
  private room = '';
  private tick = -1;
  private energy = 0;
  private fired = -Infinity;
  private tail = 0;
  private last?: Strike;
  private combo = 0;
  private killed = -Infinity;
  readonly strikes: Strike[] = [];

  fire(weapon: number, alt: boolean, charge: number, interval: number, now: number) {
    const force = (kicks[weapon] ?? 4) * (alt ? 1.12 : 1) * (1 + Math.min(1, charge / 22) * 0.31);
    this.energy = Math.min(13, force + this.recoil(now) * 0.42);
    this.fired = now;
    this.tail = clamp(interval * 28 + 84, 145, 392);
  }
  recoil(now: number) {
    if (this.fired > now || now >= this.fired + this.tail) return 0;
    return this.energy * (1 - (now - this.fired) / this.tail) ** 2;
  }
  current(now: number) {
    const hit = this.last;
    if (!hit || now < hit.at || now - hit.at >= duration(hit.kind)) return;
    return { kind: hit.kind, age: (now - hit.at) / duration(hit.kind), combo: this.combo };
  }
  confirm(s: Snapshot, owner: string, batch: WeaponHits, now: number) {
    if (batch.runId !== s.config.runId || batch.map !== s.map || batch.tick !== s.tick + 1) return;
    // The previous snapshot may still be waiting for its first display frame.
    this.ingest(s, owner, now);
    for (const f of batch.hits) {
      if (
        this.early.size >= 32 ||
        this.early.has(f.id) ||
        f.id <= this.latest ||
        f.owner !== owner ||
        f.start !== batch.tick ||
        f.kind !== 'spark' ||
        f.hostile ||
        f.victim == null ||
        impactOf(f)?.source !== 'weapon'
      )
        continue;
      this.early.add(f.id);
      this.record(f, f.victim, now);
    }
  }
  ingest(s: Snapshot, owner: string, now: number) {
    const key = s.config.runId + '/' + owner;
    const restart = key !== this.room || s.tick < this.tick || s.tick - this.tick > 15;
    if (restart) {
      this.room = key;
      this.strikes.length = 0;
      this.early.clear();
      this.last = undefined;
      this.combo = 0;
      this.killed = this.fired = -Infinity;
      this.latest = 0;
    }
    while (this.strikes.length && now - this.strikes[0].at > 660) this.strikes.shift();
    if (!restart && s.tick === this.tick) return;
    this.tick = s.tick;
    const previous = this.latest;
    for (const f of s.effects) {
      this.latest = Math.max(f.id, this.latest);
      if (
        restart ||
        f.id <= previous ||
        this.early.has(f.id) ||
        f.owner !== owner ||
        f.hostile ||
        f.victim == null ||
        s.tick - f.start > 6
      )
        continue;
      this.record(f, f.victim, now);
    }
    this.early.clear();
  }
  private record(f: Effect, victim: number, now: number) {
    const kind = contact(f);
    if (!kind) return;
    const existing = this.strikes.find((hit) => hit.victim === victim && f.start === hit.point.start);
    if (kind === 'kill' && existing?.kind !== 'kill') {
      this.combo = now - this.killed < 1350 ? this.combo + 1 : 1;
      this.killed = now;
    }
    if (existing) {
      existing.amount += f.amount ?? 0;
      if (f.kind === 'spark') existing.count++;
      if (priority(kind) > priority(existing.kind)) existing.kind = kind;
      if (this.last && this.last.at === now && priority(existing.kind) > priority(this.last.kind))
        this.last = existing;
      return;
    }
    const hit: Strike = {
      kind,
      at: now,
      id: f.id,
      victim,
      amount: f.amount ?? 0,
      count: 1,
      point: f,
    };
    if (this.strikes.length === 32) this.strikes.shift();
    this.strikes.push(hit);
    if (!this.last || now - this.last.at > 104 || priority(kind) >= priority(this.last.kind)) this.last = hit;
  }
}

export const hitFeedback = new HitFeedback();
export function reticleShot(weapon: number, alt: boolean, charge: number, interval: number) {
  hitFeedback.fire(weapon, alt, charge, interval, performance.now());
}
