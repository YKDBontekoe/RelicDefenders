import { DefenseId } from '../../packages/content/ids';
import { point } from '../../packages/content/layout';
import { runEnemies } from '../../packages/sim/ai';
import { Arena, toward } from '../../packages/sim/arena';
import { build, runDefenses } from '../../packages/sim/defenses';
import { addPlayer } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

const kinds: Readonly<Record<string, number>> = {
  cannon: DefenseId.SiegeCannon,
  mortar: DefenseId.Mortar,
  ballista: DefenseId.Ballista,
  turret: DefenseId.BoltTurret,
};

/** One defense firing down the first gate at foes that keep walking, seen from the side of the lane.
 * Tick zero is the first shot. */
export function flightFrames(key: string) {
  const name = Object.keys(kinds).find((k) => key.startsWith('flight' + k));
  if (!name) throw Error('Unknown defense in ' + key);
  const a = new Arena(config({ runId: 'flight-' + key }));
  try {
    const hero = basicHero(2);
    hero.defenses[0] = { id: kinds[name] };
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    m.view.mana = 1000;
    const site = point(0, -7);
    Object.assign(m.view, point(1, -7));
    const reason = build(a, m, { type: 'place', requestId: 'tower', slot: 0, ...site, yaw: Math.PI });
    if (reason) throw Error(reason);
    a.world.phase = 'combat';
    a.structures[0].due = 0;
    const foes = [16, 17.5, 19].map((d) => spawn(a, 0, 0, -1, false, point(0, site.z - d)));
    for (const e of foes) {
      e.view.hp = e.view.maxHp = 30000;
      while (e.waypoint < a.scene.lanes[0].length - 1 && a.scene.lanes[0][e.waypoint].z < e.view.z)
        e.waypoint++;
    }
    a.world.effects.length = 0;
    const seat = point(-4.2, -8.5);
    Object.assign(m.view, seat);
    const yaw = toward(seat, point(0.6, -15.5));
    const frames: CombatView[] = [];
    for (let t = -8; t < 60; t++) {
      a.world.tick = 200 + t;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      if (t >= 0) runDefenses(a);
      projectiles(a);
      runEnemies(a);
      a.sweep();
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: 'p0',
        distance: 5,
        fov: 66,
        pitch: -0.1,
        yaw,
        smoothing: 0,
        effectQuality: key.includes('med') ? 'medium' : 'high',
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    return frames;
  } finally {
    a.dispose();
  }
}
