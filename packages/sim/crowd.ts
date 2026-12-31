import { EnemyId } from '../content/ids';
import type { Point } from '../content/layout';
import { type Arena, type EnemyState, type Member, type Structure, at } from './arena';
import { controlWindow, creditControl } from './damage';

/**
 * Pull an eligible ground enemy partway toward a point when the path is clear. Bosses, flying
 * targets and training dummies ignore the displacement.
 */
export function attract(a: Arena, e: EnemyState, dest: Point, fraction = 0.6) {
  if (e.view.boss >= 0 || e.view.flying || e.view.kind === EnemyId.TrainingDummy) return;
  const to = {
    x: e.view.x + (dest.x - e.view.x) * fraction,
    y: e.view.y,
    z: e.view.z + (dest.z - e.view.z) * fraction,
  };
  if (!a.physics.clear(at(e.view, 0.7), at(to, 0.7))) return;
  a.nav.displace(e.view, to.x, to.z);
  e.pulls = 25;
}
/** Taunt for the given ticks and credit extra control time. The same lure can only extend a taunt. */
export function provoke(a: Arena, enemy: EnemyState, lure: Member | Structure, ticks: number) {
  const previous = controlWindow(enemy);
  if (enemy.lure === lure) ticks = Math.max(enemy.taunt, ticks);
  enemy.lure = lure;
  enemy.taunt = ticks;
  creditControl(a, lure, enemy, previous);
}
/** Clear concealment immediately and replace the reveal countdown with the supplied tick count. */
export function reveal(e: EnemyState, ticks: number) {
  e.reveal = ticks;
  e.view.hidden = false;
}
