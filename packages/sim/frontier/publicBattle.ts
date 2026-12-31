import type { Arena } from '../arena';
import type { Effect, Enemy, Tower, Projectile } from '../types';

/** A single detached combat projection per live tick. Only public geometry and cues enter
 * these arrays. Each socket still applies its own interest, party and block filters. */
export class PublicBattle {
  private tick = -1;
  private cues = new WeakMap<Effect, Effect>();
  private weapons = new WeakMap<Tower, Tower>();
  readonly towers: Tower[] = [];
  readonly enemies: Enemy[] = [];
  readonly effects: Effect[] = [];
  readonly shots: Projectile[] = [];

  private weapon(t: Tower) {
    const old = this.weapons.get(t);
    // Construction and prioritisation create a fresh projection. These are the only
    // mutable combat fields on a placed chassis.
    if (
      old &&
      old.hp === t.hp &&
      old.damage === t.damage &&
      old.kills === t.kills &&
      old.aim === t.aim &&
      old.disabled === t.disabled &&
      old.activated === t.activated &&
      old.repair === t.repair
    )
      return old;
    const row = { ...t, hero: '', spent: 0 };
    this.weapons.set(t, row);
    return row;
  }
  private copy(f: Effect) {
    const old = this.cues.get(f);
    // Interrupted telegraphs change end time. Tethers can follow a moving target.
    if (old && old.end === f.end && old.to?.x === f.to?.x && old.to?.y === f.to?.y && old.to?.z === f.to?.z)
      return old;
    const next = { ...f };
    if (f.to) next.to = { ...f.to };
    this.cues.set(f, next);
    return next;
  }
  sample(a: Arena) {
    if (this.tick === a.tick) return;
    this.tick = a.tick;
    this.towers.length = this.enemies.length = this.effects.length = this.shots.length = 0;
    for (const t of a.world.towers) this.towers.push(this.weapon(t));
    for (const v of a.world.enemies) this.enemies.push({ ...v });
    for (const f of a.world.effects) this.effects.push(this.copy(f));
    for (const v of a.world.projectiles) this.shots.push({ ...v });
  }
}
