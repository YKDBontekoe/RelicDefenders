import type { Drop, Player, PrivateState, Snapshot } from '../packages/sim/types';
import { layout } from '../packages/content/layout';
import { mapProps } from '../packages/content/props';
import { Navigation } from '../packages/sim/navigation';
import { dist2 } from '../packages/sim/move';

/** Drive the same private prompt and movement path used by a human player. */
export function nextDrop(p: Player, info: PrivateState, bossOnly = true) {
  return info.drops.filter((d) => !bossOnly || d.loot.boss >= 0).sort((a, b) => dist2(a, p) - dist2(b, p))[0];
}

/** Use the authored lane grid for long detours and jump over nearby defenses. */
export class LootRoute {
  private readonly nav: Navigation;
  readonly start: number;
  constructor(s: Snapshot) {
    const scene = layout(s.map, s.config.seed, s.state, s.config.mode);
    this.nav = new Navigation({ ...scene, solids: [...scene.solids, ...mapProps(scene)] });
    this.start = s.tick;
  }
  approach(p: Player, target: Drop, tick: number) {
    const elapsed = tick - this.start;
    const interval = Math.floor(elapsed / 120);
    // The enemy grid allows narrower gaps than a hero. Step around a tight
    // cliff edge using the drop bearing, then rejoin the path on the other side.
    const detour = interval && elapsed % 120 < 24 ? (interval % 2 ? Math.PI / 2 : -Math.PI / 2) : 0;
    const step = detour ? target : this.nav.steer({ view: p, disengage: 1 }, target);
    const yaw = Math.atan2(step.x - p.x, step.z - p.z);
    // Some ledges behind a terrace are too high for one jump. After a while use the
    // second at the top of the first and hold it to climb the edge, as a player would.
    const climb = p.grounded ? !(p.held & 1) : p.jumps === 2 || p.vy < 2;
    const jump = interval > 0 ? climb : elapsed % 36 < 8;
    return { x: 0, z: 1, yaw: yaw + detour, pitch: 0, sprint: true, jump };
  }
}
