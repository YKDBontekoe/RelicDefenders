import type { Point } from '../../content/layout';
import { detour } from '../../content/frontier/footpath';
import type { Arena, EnemyState } from '../arena';
import { distance2 } from '../move';

/** Patrols walk around tents, pillars and fort walls. Breachable castle walls have their own siege orders. */
export class Pursuit {
  private paths = new WeakMap<EnemyState, { path: Point[]; to: Point; until: number }>();
  next(a: Arena, enemy: EnemyState, dest: Point) {
    const from = enemy.view;
    if (from.flying) return dest;
    const saved = this.paths.get(enemy);
    if (saved && saved.until > a.tick && distance2(saved.to, dest) < 6.25) {
      while (saved.path.length && distance2(from, saved.path.at(-1)!) < 0.0289) saved.path.pop();
      const turn = saved.path.at(-1);
      if (turn && !a.nav.blocked(turn.x, turn.z)) return turn;
      if (!turn && saved.until - a.tick < 10 && !enemy.disengage) return dest;
    }
    const to = a.nav.nearest(dest);
    const mid = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    const radius = Math.min(38, Math.sqrt(distance2(from, to)) / 2 + 9);
    const walls = (a.scene.spatial?.unique(mid, radius) ?? []).filter((q) => {
      const y = a.nav.height(q.x, q.z);
      return q.y < y + 1.65 && q.y + q.h > y + 0.5;
    });
    const path =
      detour(from, to, walls, (x, z) => (a.nav.blocked(x, z) ? undefined : a.nav.height(x, z))) ?? [];
    enemy.disengage = 0;
    this.paths.set(enemy, { path, to, until: a.tick + (path.length ? 41 : 7) });
    return path.at(-1) ?? to;
  }
}
