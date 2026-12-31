import { exhibitEnemy, exhibitTower } from '../../apps/client/render/world/exhibits';
import { approachHeight, layout } from '../../packages/content/layout';
import { Mission } from '../../packages/sim';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

const number = (key: string, name: string, otherwise: number) =>
  Number(key.match(new RegExp(name + '(\\d+)'))?.[1] ?? otherwise);

/** One still per battle state, such as sky-map0-wave5-foes40-boss. `calm` shows the same crowd under
 * the region's own light. A new run starts on its target sky, so no easing is involved. */
export function skyFrames(key: string): CombatView[] {
  const map = number(key, 'map', 0);
  const game = new Mission(config({ map, runId: key }));
  try {
    game.join('p0', 'Defender', [basicHero(2)]);
    const s = game.snapshot();
    const arena = layout(map, s.config.seed, s.state, s.config.mode);
    const place = (e: { x: number; y: number; z: number; flying?: boolean }, x: number, z: number) =>
      Object.assign(e, { x, z, y: approachHeight(arena, x, z) + (e.flying ? 1.39 : 0) });
    for (let i = 0; i < number(key, 'foes', 0); i++) {
      const foe = exhibitEnemy(i % 20, false, Math.PI);
      foe.id = 200 + i;
      place(foe, ((i % 11) - 5) * 1.5 + Math.cos(i * 2.7) * 0.4, -2 + Math.floor(i / 11) * 1.8);
      s.enemies.push(foe);
    }
    for (let i = 0; i < 4; i++) {
      const tower = exhibitTower([2, 8, 6, 12][i], 0, 3, 0);
      tower.id = 100 + i;
      place(tower, (i < 2 ? -1 : 1) * (3 + (i % 2) * 2), -4.5);
      s.towers.push(tower);
    }
    if (key.includes('boss')) {
      const boss = exhibitEnemy(map, true, Math.PI);
      boss.id = 133;
      boss.phase = number(key, 'boss', 1);
      place(boss, 1.4, 1);
      s.enemies.push(boss);
    }
    s.wave = number(key, 'wave', 1);
    s.phase = key.includes('victory')
      ? 'victory'
      : key.includes('defeat')
        ? 'defeat'
        : key.includes('calm')
          ? 'prep'
          : 'combat';
    if (key.includes('danger')) for (const o of s.objectives) o.hp = o.maxHp * 0.3;
    if (key.includes('fallen')) s.enemies = [];
    s.tick = number(key, 'tick', 83);
    const view: CombatView = {
      mode: 'mission',
      snapshot: structuredClone(s),
      me: 'p0',
      yaw: 0,
      pitch: key.includes('low') ? -0.145 : 0.02,
      distance: 4.7,
      fov: 66,
      smoothing: 0,
      lowEffects: key.includes('loweffects'),
    };
    return Array.from({ length: number(key, 'frames', 4) }, () => view);
  } finally {
    game.dispose();
  }
}
