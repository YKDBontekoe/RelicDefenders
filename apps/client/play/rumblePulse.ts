import { clamp } from '../../../packages/sim/move';
import type { Snapshot } from '../../../packages/sim/types';
import { heavy, HitReader } from '../render/core/heavyHit';

/** Motor strengths from zero to one. The strong motor is the deep one. */
export interface Pulse {
  strong: number;
  weak: number;
  /** Length in milliseconds. */
  length: number;
}

/** Choose at most one pulse per snapshot from the player's own heavy hits and the damage they took. */
export class RumbleReader {
  private readonly hits = new HitReader();
  private hero = '';
  private hp = 0;
  private risen = -1;
  read(s: Snapshot, me: string): Pulse | undefined {
    const weight = this.hits.read(s, me);
    const p = s.players.find((q) => q.id === me);
    const hero = p?.deck[p.active];
    const same = !!hero && this.hero === s.config.runId + '/' + hero.id;
    const lost = same && p?.state !== 'dead' ? (this.hp - hero.hp) / Math.max(1, hero.maxHp) : 0;
    this.hero = hero ? s.config.runId + '/' + hero.id : '';
    this.hp = hero?.hp ?? 0;
    // Ignore scratches, so standing in poison does not buzz without end.
    const hurt = lost > 0.03 ? clamp(0.25 + lost * 2.2, 0, 1) : 0;
    const rise = p?.rise?.tick ?? -1;
    const raised = rise !== this.risen && s.tick - rise < 30;
    this.risen = rise;
    if (raised) return { strong: 0.45, weak: 0.8, length: 420 };
    if (weight < heavy && !hurt) return;
    if (hurt > weight) return { strong: 0.35 * hurt, weak: 0.9 * hurt, length: 90 + 130 * hurt };
    return { strong: weight, weak: 0.25 + 0.4 * weight, length: 55 + 110 * weight };
  }
}
