import { indoorSiege } from '../../packages/content';
import { Mission } from '../../packages/sim';
import { basicHero, config } from '../sim.fixture';
import type { CombatView } from './spells';

/** The opening sweep in 40 stills, such as arrival-map4, or arrival-room2 for an indoor siege.
 * Add frames110 for enough stills for a clip. */
export function arrivalFrames(key: string): CombatView[] {
  const room = key.match(/room(\d)/)?.[1];
  const map = Number(room ?? key.match(/map(\d)/)?.[1] ?? 0);
  const shots = Number(key.match(/frames(\d+)/)?.[1] ?? 40);
  const game = new Mission(config({ map, runId: key, ...(room && { mode: indoorSiege }) }));
  try {
    game.join('p0', 'Defender', [basicHero(2)]);
    const snapshot = structuredClone(game.snapshot());
    return Array.from({ length: 8 + shots }, (_, i) => ({
      mode: 'mission',
      snapshot,
      me: 'p0',
      yaw: 0,
      pitch: -0.12,
      distance: 4.7,
      fov: 66,
      smoothing: 0,
      lowEffects: key.includes('loweffects'),
      arrival: Math.max(0, i - 8) / (shots - 1),
    }));
  } finally {
    game.dispose();
  }
}
