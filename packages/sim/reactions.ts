import type { Arena, Attack, EnemyState, Member } from './arena';
import type { Point } from '../content/layout';

/**
 * Moments a companion can answer. Damage and recovery announce them here without depending on the
 * companion rules, which themselves deal damage and heal.
 */
export interface PetReactions {
  /** A hero's own weapon hit. Sharp means critical or on a weak point. */
  hit(a: Arena, m: Member, e: EnemyState, amount: number, sharp: boolean): void;
  kill(a: Arena, m: Member, e: EnemyState): void;
  /** Damage dealt by anyone while a companion works away from its hero. */
  damage(a: Arena, attack: Attack, e: EnemyState, amount: number): void;
  hurt(a: Arena, m: Member, origin: Point): void;
  /** Return true to cancel the whole blow. */
  guard(a: Arena, m: Member, damage: number): boolean;
  /** Return true when the falling hero is back on their feet. */
  fall(a: Arena, m: Member): boolean;
  recall(a: Arena, m: Member): void;
}
/** The companion rules fill these in when the simulation loads. */
export const petReactions: PetReactions = {
  hit() {},
  kill() {},
  damage() {},
  hurt() {},
  guard: () => false,
  fall: () => false,
  recall() {},
};
