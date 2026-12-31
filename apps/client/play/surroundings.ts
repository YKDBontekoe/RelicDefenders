import { RegionId } from '../../../packages/content/ids';
import { biomeAt, shore, terrainSeed } from '../../../packages/content/frontier/land';
import { cores } from '../../../packages/content/frontier/rules';
import { siegeRules, type Risk } from '../../../packages/content/frontier/siege';
import type { FrontierView, Player, Snapshot } from '../../../packages/sim/types';
import { forecast } from '../render/world/stormFront';
import type { Cue } from './audioEffects';

/** Looped stereo recordings, one per kind of place. */
export const beds = [
  'meadow',
  'forest',
  'river',
  'marsh',
  'cave',
  'frost',
  'foundry',
  'isles',
  'highland',
  'observatory',
  'rift',
  'night',
  'siegefield',
  'storm',
  'rain',
  'courtyard',
] as const;
export type Bed = (typeof beds)[number];

/** Short distant sounds with the number of recorded takes. */
export const calls = {
  bird: 5,
  owl: 3,
  wolf: 2,
  marsh: 3,
  drip: 4,
  gust: 3,
  ice: 3,
  thunder: 3,
  creak: 3,
  chain: 3,
  bell: 2,
  forge: 3,
  rumble: 2,
  cannon: 4,
  rift: 3,
} as const;
export type Call = keyof typeof calls;

export interface Surroundings {
  beds: Partial<Record<Bed, number>>;
  calls: readonly Call[];
  /** Mean seconds between calls. */
  every: number;
}
type Place = readonly [bed: Bed, every: number, ...calls: Call[]];

const regions: Record<number, Place> = {
  [RegionId.EmberfallKeep]: ['meadow', 9, 'bird', 'bird', 'forge', 'bell'],
  [RegionId.VerdantRuins]: ['forest', 7, 'bird', 'bird', 'bird', 'creak'],
  [RegionId.BrasswaterMill]: ['river', 9, 'creak', 'creak', 'marsh', 'bird'],
  [RegionId.LanternQuarry]: ['cave', 5, 'drip', 'drip', 'drip', 'rumble'],
  [RegionId.FrostveilPass]: ['frost', 10, 'gust', 'ice', 'ice', 'wolf'],
  [RegionId.AshenFoundry]: ['foundry', 8, 'forge', 'forge', 'rumble', 'chain'],
  [RegionId.GalehookIsles]: ['isles', 8, 'gust', 'creak', 'creak', 'chain'],
  [RegionId.HollowObservatory]: ['observatory', 11, 'bell', 'creak', 'gust'],
  [RegionId.CrownOfChains]: ['storm', 9, 'chain', 'chain', 'thunder', 'creak'],
  [RegionId.RiftNexus]: ['rift', 9, 'rift', 'rift', 'rumble'],
};
/** The menu landscapes, in the order of the realm list. */
const landscapes: readonly Place[] = [
  ['meadow', 8, 'bird', 'bird', 'bird', 'bell'],
  ['foundry', 8, 'forge', 'rumble', 'chain'],
  ['frost', 9, 'gust', 'ice', 'wolf'],
  ['night', 8, 'owl', 'owl', 'marsh'],
  ['rift', 8, 'rift', 'rift', 'rumble'],
  ['siegefield', 6, 'cannon', 'cannon', 'cannon', 'thunder'],
];
/** What answers when you touch the landmark in each landscape. */
export const landmarkCues: readonly Cue[] = ['bell', 'fissure', 'shatter', 'restore', 'magic', 'heavy'];
/** Open World biomes, in the order of the biome list. */
const wilds: readonly Place[] = [
  ['meadow', 8, 'bird', 'bird', 'bird'],
  regions[RegionId.VerdantRuins],
  ['frost', 10, 'gust', 'ice', 'wolf'],
  ['foundry', 10, 'rumble', 'gust'],
  ['highland', 9, 'gust', 'gust', 'bird'],
  ['marsh', 7, 'marsh', 'marsh', 'bird'],
];
/** Fortress weather, in the order of the setting. */
const courtyards: readonly Place[] = [
  ['courtyard', 11, 'bird', 'bird', 'bell'],
  ['rain', 16, 'thunder', 'bell'],
  ['frost', 13, 'gust', 'bell'],
  ['night', 10, 'owl', 'owl', 'bell'],
];

const at = ([bed, every, ...list]: Place, level: number): Surroundings => ({
  beds: { [bed]: level },
  calls: list,
  every,
});

export function landscape(realm: number) {
  return at(landscapes[realm], 0.8);
}

/** Weather follows a siege for its defenders and for everyone near the castle, as in the sky. */
export function siegeWeather(world: FrontierView, p: Player): readonly Risk[] {
  const siege =
    world.assaults.find((b) => b.participants.some((d) => d.id === p.id)) ??
    world.assaults.find((b) => {
      const castle = world.holdings.find((q) => q.owner === b.owner);
      if (!castle) return false;
      const reach = cores[castle.level - 1].radius + siegeRules.threatRadius;
      return Math.hypot(castle.x - p.x, castle.z - p.z) < reach;
    });
  return siege?.risks ?? [];
}

function wild(world: FrontierView, p: Player) {
  const risks = siegeWeather(world, p);
  if (risks.includes('storm') || risks.includes('harsh'))
    return at(['storm', 9, 'thunder', 'thunder', 'gust'], 0.8);
  if (risks.includes('night')) return at(['night', 9, 'owl', 'owl', 'wolf'], 0.75);
  const seed = terrainSeed(world.land);
  const biome = biomeAt(seed, p.x, p.z);
  const place = at(wilds[biome], 0.75);
  if (biome === 5) {
    // Steps of a tenth keep a walk along the bank from changing the mix on every tick.
    const near = Math.round(10 * Math.min(1, Math.max(0, 1 - shore(seed, p.x, p.z, biome) / 24))) / 10;
    if (near > 0) place.beds.river = near * 0.7;
  }
  return place;
}

/** The place around the player, before anyone fights in it. */
function place(s: Snapshot, listener: Player | undefined, weather: number) {
  if (s.phase === 'fortress') return at(courtyards[weather] ?? courtyards[0], 0.7);
  if (s.frontier && listener) return wild(s.frontier, listener);
  const known = regions[s.map];
  if (!known) return undefined;
  const result = at(known, 0.75);
  const { fall, front } = forecast(s);
  // Steps of a tenth, so an approaching storm changes the mix only a few times.
  const rain = fall === 'rain' ? Math.round(front * 7) / 10 : 0;
  if (rain > 0) result.beds.rain = rain;
  // It always rains at the mill.
  if (s.map === RegionId.BrasswaterMill) result.beds.rain = Math.max(0.35, rain);
  return result;
}

/** Fighting pushes the place back and silences distant calls, so warnings stay clear. */
export function surroundings(s: Snapshot, listener: Player | undefined, weather = 0): Surroundings {
  const result = place(s, listener, weather) ?? { beds: {}, calls: [], every: 0 };
  const siege = s.frontier?.assaults.some(
    (b) => b.combat && b.participants.some((d) => d.id === listener?.id),
  );
  const calm = s.phase === 'prep' || s.phase === 'fortress';
  if (calm && !siege) return result;
  const back = s.phase === 'combat' || siege ? 0.4 : 0.6;
  for (const bed of Object.keys(result.beds) as Bed[]) result.beds[bed]! *= back;
  return { ...result, calls: [] };
}
