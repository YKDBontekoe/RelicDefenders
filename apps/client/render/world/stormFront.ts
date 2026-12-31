import { indoorSiege } from '../../../../packages/content/indoor';
import { random } from '../../../../packages/content/random';
import type { Snapshot } from '../../../../packages/sim/types';
import type { Risk } from '../../../../packages/content/frontier/siege';

/** What the wind carries when the weather turns. */
export type Fall = 'rain' | 'snow' | 'dust' | 'ash' | 'stars' | 'rift';
/** By region, in catalog order. */
const falls: readonly Fall[] = [
  'rain',
  'rain',
  'rain',
  'dust',
  'snow',
  'ash',
  'rain',
  'stars',
  'rain',
  'rift',
];
/** The mill always has some rain and the Crown always some storm. */
const usual: Readonly<Record<number, number>> = { 2: 0.3, 8: 0.45 };

export interface Forecast {
  fall: Fall;
  /** From 0 for the region's own weather to 1 for a full storm. */
  front: number;
}
export const fair: Forecast = { fall: 'rain', front: 0 };
const draw = (seed: number, n: number) => random(Math.imul(seed ^ 0x5b1d, 31) + Math.imul(n, 7919));

/** Weather over a mission. It follows public state only, so a party shares one storm and a late
 * arrival finds it under way. `risks` belong to the siege around the viewer in the Open World. */
export function forecast(s: Snapshot, risks: readonly Risk[] = []): Forecast {
  if (s.frontier)
    return risks.includes('storm') || risks.includes('harsh') ? { fall: 'rain', front: 0.9 } : fair;
  const fall = falls[s.map] as Fall | undefined;
  if (!fall || s.phase === 'fortress' || (s.activity ?? s.config.mode) === indoorSiege) return fair;
  if (s.phase !== 'prep' && s.phase !== 'combat') return { fall, front: 0 };
  const floor = usual[s.map] ?? 0;
  const progress = s.waves ? (s.wave - 1) / Math.max(1, s.waves - 1) : Math.min(1, (s.wave - 1) / 20);
  const finale = s.wave === s.waves || !!s.bossCount || s.enemies.some((e) => e.boss >= 0);
  // Some waves are clearer than the one before, so the storm does not simply count waves. The first
  // one shows the region in its own light.
  const mood = s.wave > 1 ? draw(s.config.seed, s.wave)() - 0.4 : 0;
  const wave = finale ? 1 : Math.min(0.8, Math.max(0, progress * 0.8 + mood * 0.5));
  return { fall, front: Math.max(floor, s.phase === 'prep' ? wave * 0.5 : wave) };
}

export interface Strike {
  /** Simulation tick of the flash. */
  at: number;
  /** Compass direction in radians. */
  bearing: number;
  /** Seconds until the thunder arrives. */
  delay: number;
}
/** One strike at most in each window, so flashes are always more than three seconds apart. */
const spell = 330;
/** The last lightning up to this tick. Sight and sound both read it, and the party sees the same. */
export function lightning(seed: number, tick: number, { fall, front }: Forecast): Strike | undefined {
  if (fall !== 'rain' || front < 0.55) return undefined;
  const n = Math.floor(tick / spell);
  const roll = draw(seed, n + 1000);
  if (roll() > front * 0.85) return undefined;
  const at = n * spell + Math.floor(roll() * (spell - 110));
  if (at > tick) return undefined;
  return { at, bearing: roll() * Math.PI * 2, delay: 0.8 + roll() * 2 };
}
/** One soft pulse. `age` is in seconds. */
export const flashAt = (age: number) =>
  age < 0 || age > 0.9 ? 0 : Math.min(1, age / 0.07) * Math.exp(-Math.max(0, age - 0.07) * 5.5);
