import { techniques, WeaponId } from '../../packages/content';
import { point } from '../../packages/content/layout';
import type { Input } from '../../packages/sim';
import { Arena } from '../../packages/sim/arena';
import { enqueue, readInput } from '../../packages/sim/input';
import { addPlayer } from '../../packages/sim/party';
import { spawn } from '../../packages/sim/spawn';
import { projectiles } from '../../packages/sim/weapons';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

/** What the player presses besides the first press of the move, by tick. */
const scripts: Partial<Record<number, (t: number) => Partial<Input>>> = {
  [WeaponId.AssaultRifle]: (t) => ({ fire: t > 12 }),
  [WeaponId.Shotgun]: (t) => ({ technique: t === 24 }),
  [WeaponId.RocketLauncher]: (t) => ({ technique: t < 14 }),
  [WeaponId.Staff]: (t) => ({ fire: t > 6 }),
  [WeaponId.DualDaggers]: (t) => ({ technique: t === 14 || t === 40 }),
};

/** Perform a weapon's mastered move through the real input path. Tick zero is the press or the release. */
export function techniqueFrames(key: string) {
  const weapon = Number(key.match(/mastery(\d+)/)?.[1] ?? 0);
  const a = new Arena(config({ runId: 'vfx-' + key }));
  try {
    const hero = basicHero(weapon % 6);
    hero.weapons[0] = { id: weapon, technique: key.includes('basic') ? 1 : 2 };
    const m = addPlayer(a, 'p0', 'Defender', [hero]);
    Object.assign(m.view, point(2, -8.6), { yaw: 0, pitch: -0.05 });
    a.world.phase = 'combat';
    for (const [kind, x, z] of [
      [0, 1.8, -2.6],
      [1, 4, -1.6],
      [0, -0.8, -1.4],
      [1, 2.4, 0.6],
      [0, 5, -3.6],
    ]) {
      const e = spawn(a, kind, 0, -1, false, point(x, z));
      e.view.hp = e.view.maxHp = 30000;
      e.view.yaw = Math.PI;
    }
    a.world.effects.length = 0;
    const { charge = 0 } = techniques[weapon];
    const frames: CombatView[] = [];
    for (let t = -8; t < 100; t++) {
      a.world.tick = 200 + t;
      for (const entry of a.delayed) if (entry.at <= a.tick) entry.run();
      a.delayed = a.delayed.filter((d) => d.at > a.tick);
      if (weapon === WeaponId.Minigun && t >= 4 && t % 6 === 0)
        a.addShot({
          view: {
            id: a.uid(),
            kind: 'shell',
            ...point(((t * 7) % 9) - 2, 2, 1.6),
            vx: 0,
            vy: 0,
            vz: -12,
            hostile: true,
            element: 0,
          },
          damage: 5,
          radius: 1,
          age: 0,
          duration: 60,
          bounces: 0,
          remote: false,
        });
      const held = charge ? t >= -charge && t < 0 : t === 0;
      const { yaw, pitch } = m.view;
      enqueue(a, 'p0', {
        seq: t + 100,
        x: 0,
        z: 0,
        yaw,
        pitch,
        technique: held,
        ...(t >= 1 && scripts[weapon]?.(t)),
      });
      readInput(a, m);
      projectiles(a);
      a.sweep();
      frames.push({
        mode: 'mission',
        snapshot: structuredClone(a.world),
        me: 'p0',
        distance: 4.7,
        fov: 61,
        pitch: -0.14,
        yaw: 0.16,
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
