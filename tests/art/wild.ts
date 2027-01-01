import { WildGround } from '../../apps/client/render/world/wildGround';
import { Herds } from '../../apps/client/render/world/wildHerds';
import { groundAt, layout } from '../../packages/content/layout';
import { Mission } from '../../packages/sim';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

const number = (key: string, name: string, otherwise: number) =>
  Number(key.match(new RegExp(name + '(\\d+)'))?.[1] ?? otherwise);

/** Look at the animals of a mission, such as wild-map0-group1. The wave starts at tick 0 and is over
 * at tick 120. `shot` fires a weapon at tick 0 instead. One rendered frame moves the animals by at most
 * two ticks, so list every second tick up to the moment you want. */
export function wildFrames(key: string): CombatView[] {
  const map = number(key, 'map', 0);
  const game = new Mission(config({ map, runId: key }));
  try {
    game.join('p0', 'Defender', [basicHero(2)]);
    const s = structuredClone(game.snapshot());
    const arena = layout(map, s.config.seed, s.state, s.config.mode);
    // The herds arrive with the first frame, before the hero walks over to them.
    const herds = new Herds();
    herds.update(s, arena, 1 / 30);
    const [home] = herds.animals[number(key, 'group', 0)];
    if (!home) throw Error('Nobody lives here');
    const away = number(key, 'away', 9) + 0.5;
    const spots = Array.from({ length: 24 }, (_, i) => {
      const a = (i * Math.PI) / 12;
      const x = home.x + Math.sin(a) * away,
        z = home.z + Math.cos(a) * away;
      return { x, z, a, y: groundAt(arena, x, z) };
    });
    // Stand where nothing blocks the view, from behind the hero to the animals.
    const ground = new WildGround(arena);
    const hidden = (p: (typeof spots)[number]) => {
      let over = ground.open(p.x, p.z, false) ? Math.abs(p.y - home.y) : 9;
      for (let d = 1.5; d < away + 5; d += 0.6)
        over = Math.max(over, ground.top(home.x + Math.sin(p.a) * d, home.z + Math.cos(p.a) * d) - home.y);
      return over;
    };
    const spot = spots.reduce((a, b) => (hidden(a) <= hidden(b) ? a : b));
    const yaw = spot.a + Math.PI;
    return Array.from({ length: number(key, 'frames', 300) }, (_, i) => {
      const t = i - 8;
      const world = structuredClone(s);
      world.tick = s.tick + i;
      const [hero] = world.players;
      // A close look leaves the hero out of the picture.
      if (key.includes('close')) hero.state = 'extracted';
      if (i) Object.assign(hero, { x: spot.x, y: spot.y, z: spot.z, yaw, grounded: true });
      const shot = key.includes('shot');
      if (shot && t >= 0)
        hero.lastShot = { tick: s.tick + 8, seq: 1, weapon: 0, alt: false, charge: 1, interval: 6 };
      world.phase = !shot && t >= 0 && t < 120 ? 'combat' : 'prep';
      return {
        mode: 'mission',
        snapshot: world,
        me: 'p0',
        yaw: yaw + (key.includes('close') ? 0.05 : 0.2),
        pitch: -0.1,
        distance: 4.2,
        fov: number(key, 'fov', key.includes('close') ? 20 : 50),
        smoothing: 0,
        lowEffects: key.includes('low'),
        reducedMotion: key.includes('still'),
      } satisfies CombatView;
    });
  } finally {
    game.dispose();
  }
}
