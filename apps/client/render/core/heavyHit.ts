import { weapons } from '../../../../packages/content';
import { impactOf } from '../../../../packages/content/impact';
import type { Effect, Snapshot } from '../../../../packages/sim/types';
import { clamp, max } from './sculpt';

/** Weight above which a hit briefly stops the hero's swing and the enemy it struck. */
export const heavy = 0.35;
/** Simulation ticks before the same swing or enemy can stop again. */
const rest = 10;

/**
 * How hard one confirmed hit of this player should feel, from zero to one. Slow weapons carry most of
 * the weight, so a rapid weapon never stutters, even with critical hits. A direct kill arrives with
 * its own contact. A kill by fire or poison has none and weighs nothing. Presentation only.
 */
export function hitWeight(fx: Effect, me: string) {
  if (fx.owner !== me || fx.hostile || fx.victim == null || fx.kind !== 'spark') return 0;
  const hit = impactOf(fx);
  if (!hit || (hit.source !== 'weapon' && hit.source !== 'spell')) return 0;
  if (hit.boss >= 0 && hit.lethal) return 1;
  if (hit.broken || hit.interrupt) return 0.9;
  const heft = hit.source === 'spell' ? 0.45 : clamp(((weapons[hit.weapon]?.interval ?? 0) - 10) / 16);
  const accent = Number(!!fx.crit) * 0.28 + Number(hit.weak) * 0.12 + Number(hit.lethal) * 0.18;
  return clamp((0.5 * heft + accent * (0.25 + 0.75 * heft)) * (hit.guard ? 0.55 : 1));
}

/** Length of the freeze in simulation ticks, about 65 to 115 milliseconds. */
export const holdTicks = (weight: number) => (weight < heavy ? 0 : 1.2 + 2.2 * weight);

/** The heaviest hit that has not been read before. The first sample after a join, a travel or a gap
 * only sets a baseline, so old hits are never replayed. */
export class HitReader {
  private highest = -1;
  private run = '';
  private tick = -1;
  read(s: Snapshot, me: string) {
    const run = s.config.runId + '/' + s.map;
    const baseline = run !== this.run || s.tick < this.tick || s.tick - this.tick > 15;
    this.run = run;
    if (s.tick === this.tick && !baseline) return 0;
    this.tick = s.tick;
    const after = baseline ? Infinity : this.highest;
    if (baseline) this.highest = -1;
    let weight = 0;
    for (const fx of s.effects) {
      this.highest = max(this.highest, fx.id);
      if (fx.id > after && s.tick - fx.start <= 6) weight = max(weight, hitWeight(fx, me));
    }
    return weight;
  }
}

/** Slow the hero's own swing for an instant when a heavy hit lands. The camera, aim, input and
 * movement never wait. */
export class HitStop {
  private readonly hits = new HitReader();
  private left = 0;
  private wait = 0;
  /** Return how much of this frame's time the swing may use, in seconds. */
  sample(s: Snapshot, me: string, dt: number, still: boolean) {
    const hold = holdTicks(this.hits.read(s, me)) / 30;
    this.wait = max(0, this.wait - dt);
    if (hold && !this.wait && !still) {
      this.left = hold;
      this.wait = hold + rest / 30;
    }
    const held = Math.min(this.left, dt);
    this.left -= held;
    return dt - held;
  }
}

/** The moment an enemy was struck, with the place it was drawn at. */
interface Hold {
  start: number;
  length: number;
  x: number;
  y: number;
  z: number;
}
/** Ticks an enemy takes to rejoin its real position, and the longest gap worth closing in metres. */
const rejoin = 4;
const reach = 3.2;

/** Hold struck enemies in place for the freeze, then let them snap away. */
export class EnemyHolds {
  private readonly rows = new Map<number, Hold>();
  strike(id: number, weight: number, tick: number, p: { x: number; y: number; z: number }) {
    const length = holdTicks(weight);
    const old = this.rows.get(id);
    if (!length || (old && tick - old.start < old.length + rest)) return;
    this.rows.set(id, { start: tick, length, x: p.x, y: p.y, z: p.z });
  }
  /** Ticks to subtract from the age of the reaction, so it plays out after the freeze. */
  delay(id: number, tick: number) {
    const row = this.rows.get(id);
    return row ? clamp(tick - row.start, 0, row.length) : 0;
  }
  /** Whether the enemy is frozen by a hit right now. */
  frozen(id: number, tick: number) {
    const row = this.rows.get(id);
    return !!row && tick - row.start < row.length;
  }
  place<T extends { id: number; x: number; y: number; z: number }>(mob: T, tick: number): T {
    const row = this.rows.get(mob.id);
    if (!row) return mob;
    const u = clamp((tick - row.start - row.length) / rejoin);
    const dx = row.x - mob.x,
      dy = row.y - mob.y,
      dz = row.z - mob.z;
    if (u >= 1 || Math.hypot(dx, dy, dz) > reach) return mob;
    const k = (1 - u) ** 2;
    return { ...mob, x: mob.x + dx * k, y: mob.y + dy * k, z: mob.z + dz * k };
  }
  prune(tick: number) {
    for (const [id, row] of this.rows) if (tick - row.start > 30) this.rows.delete(id);
  }
}
