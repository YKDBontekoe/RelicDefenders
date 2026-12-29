import { point } from '../../packages/content/layout';
import { cast } from '../../packages/sim/abilities';
import { active, Arena } from '../../packages/sim/arena';
import { addPlayer } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { basicHero, config } from '../sim.fixture';

/** Exercise the real cast and its delayed callbacks against a stationary pack. */
export function ultimateScene(id: number, age: number, remote = false) {
  const arena = new Arena(config({ seed: 714 }));
  try {
    const caster = addPlayer(arena, 'caster', 'Caster', [basicHero(id - 24)]);
    Object.assign(caster.view, point(5, -11), { yaw: 0, pitch: -0.085 });
    if (remote) {
      const peer = addPlayer(arena, 'peer', 'Peer', [basicHero()]);
      Object.assign(peer.view, point(6.7, -15), { yaw: 0 });
    }
    arena.world.phase = 'combat';
    active(caster).charge = 100;
    for (const [i, x] of [0, -2.5, 2.4, -4.2, 4.6, -1.2, 1.3].entries()) {
      const foe = spawn(arena, i % 3, 0, -1, false, point(x + 5, -4 + (i % 3) * 1.5));
      foe.view.hp = foe.view.maxHp = 20000;
    }
    // Let entry portals expire so the only new effects are from the cast.
    arena.world.tick = 60;
    arena.sweep();
    const error = cast(arena, caster, 4);
    if (error) throw Error(error);
    for (let i = 0; i < age; i++) {
      arena.world.tick++;
      for (const entry of arena.delayed) if (entry.at === arena.tick) entry.run();
      arena.sweep();
    }
    return arena.world;
  } finally {
    arena.dispose();
  }
}
