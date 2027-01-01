import { point } from '../../packages/content/layout';
import { Arena } from '../../packages/sim/arena';
import { addPlayer, raiseLevels } from '../../packages/sim/party';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

/** A level gain between waves, seen by its owner: levelup. Add ten for the golden version, ally to
 * watch a teammate, aim for the owner's sights, low or still for those settings. Tick zero is the gain. */
export function levelFrames(key: string) {
  const a = new Arena(config({ runId: 'level-' + key }));
  try {
    const grand = key.includes('ten');
    const hero = { ...basicHero(0), level: grand ? 9 : 12 };
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    const mate = addPlayer(a, 'p1', 'Sky', [basicHero(3)]);
    Object.assign(m.view, point(0.5, -9), { yaw: 0.25 });
    Object.assign(mate.view, point(3, -12.5), { yaw: 0.25 });
    const ally = key.includes('ally');
    const frames: CombatView[] = [];
    for (let t = -8; t < 90; t++) {
      a.world.tick = 200 + t;
      if (t === 0) raiseLevels(m, [{ id: hero.id, level: hero.level + 1 }], a.tick);
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: ally ? 'p1' : 'p0',
        distance: 5,
        fov: 66,
        pitch: -0.14,
        yaw: ally ? -0.55 : 0.25,
        aiming: key.includes('aim'),
        smoothing: 0,
        effectQuality: 'high',
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      });
    }
    return frames;
  } finally {
    a.dispose();
  }
}
