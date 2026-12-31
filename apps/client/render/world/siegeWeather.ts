import { terrainSeed, biomeAt, biomes } from '../../../../packages/content/frontier/land';
import { cores } from '../../../../packages/content/frontier/rules';
import { siegeRules, type Risk } from '../../../../packages/content/frontier/siege';
import type { AssaultView, FrontierView } from '../../../../packages/sim/types';
import type { Mood } from '../core/pipeline';
import type { V } from '../core/sculpt';
import { NIGHT, regionStyle, type Region } from './regions';

const overrides = new WeakMap<Region, Map<string, Region>>();

function weather(style: Region, risks: Risk[]) {
  const harsh = risks.includes('harsh');
  const night = harsh || risks.includes('night');
  const fog = harsh || risks.includes('fog');
  const storm = harsh || risks.includes('storm');
  if (!night && !fog && !storm) return style;
  const variants = overrides.get(style) ?? new Map<string, Region>();
  const key = night ? (harsh ? 'harsh' : 'night') : fog ? 'fog' : 'storm';
  const existing = variants.get(key);
  if (existing) return existing;
  const mood: Mood = { ...(night ? NIGHT : style.mood) };
  if (storm) {
    mood.stars = 0;
    mood.clouds = 1;
    mood.shafts = 0;
    mood.strength *= 0.57;
    mood.key = [0.35, 0.44, 0.8];
    mood.zenith = [0.033, 0.07, 0.15];
    if (!night) {
      mood.horizon = [0.26, 0.35, 0.48];
      mood.fog = [0.2, 0.28, 0.46];
      mood.ambient = [0.27, 0.345, 0.5];
    }
  }
  if (fog) {
    mood.near = 3.5;
    mood.density = 0.084;
    mood.shafts = 0;
    mood.fog = night ? [0.097, 0.13, 0.224] : [0.47, 0.58, 0.6];
    mood.horizon = mood.fog;
  }
  const result = { ...style, mood, weather: storm ? 'storm' : style.weather };
  variants.set(key, result);
  overrides.set(style, variants);
  return result;
}

/** The siege around this viewer: their own first, then one at a castle they stand near. */
export function siegeNear(world: FrontierView, id: string, eye: V) {
  return (
    world.assaults.find((b) => b.participants.some((d) => d.id === id)) ??
    world.assaults.find((b) => {
      const c = world.holdings.find((q) => q.owner === b.owner);
      return (
        !!c && Math.hypot(c.x - eye[0], c.z - eye[2]) < cores[c.level - 1].radius + siegeRules.threatRadius
      );
    })
  );
}

/** Keep weather local to the siege, including while spectating from within the battleground.
 * Never mutate the authored region or give a quality setting control over visibility. */
export function frontierStyle(world: FrontierView, eye: V, siege: AssaultView | undefined) {
  const style = regionStyle(biomes[biomeAt(terrainSeed(world.land), eye[0], eye[2])].region);
  return siege ? weather(style, siege.risks) : style;
}
