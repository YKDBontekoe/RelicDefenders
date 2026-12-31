import type { AssaultView, Snapshot } from '../../../../packages/sim/types';
import type { Mood } from '../core/pipeline';
import { clamp, lerp, mix, scale, type V } from '../core/sculpt';
import { battleHeat } from './battleHeat';
import { fair, type Fall, forecast } from './stormFront';

/** What the fight asks of the sky. Weights run from 0 to 1. */
export interface Battle {
  /** Rises with the waves and with the pressure on the defenders. */
  gloom: number;
  /** Boss catalog ID, or -1. */
  boss: number;
  fury: number;
  outcome?: 'victory' | 'defeat';
  /** How far the weather has closed the sky, and with what. */
  storm: number;
  fall: Fall;
}
interface Tone {
  horizon: V;
  zenith: V;
  key: V;
  clouds: number;
  stars: number;
}
const calm: Battle = { gloom: 0, boss: -1, fury: 0, storm: 0, fall: 'rain' };
/** Hue of the overcast. Stars and rift showers fall from an open sky. */
const overcast: Partial<Record<Fall, V>> = {
  rain: [0.3, 0.38, 0.5],
  snow: [0.5, 0.58, 0.7],
  dust: [0.62, 0.44, 0.33],
  ash: [0.55, 0.27, 0.2],
};
const tone = (horizon: V, zenith: V, key: V, clouds = 1, stars = 0): Tone => ({
  horizon,
  zenith,
  key,
  clouds,
  stars,
});
/** One sky per boss, in catalog order. */
export const bossSkies: readonly Tone[] = [
  tone([1.3, 0.42, 0.14], [0.09, 0.03, 0.05], [1.35, 0.66, 0.36]),
  tone([0.55, 0.85, 0.28], [0.02, 0.1, 0.06], [0.95, 1.1, 0.5]),
  tone([0.85, 0.55, 0.3], [0.05, 0.08, 0.12], [1.15, 0.8, 0.5]),
  tone([1, 0.35, 0.75], [0.08, 0.03, 0.2], [1.1, 0.7, 1.05], 0.7),
  tone([0.35, 0.75, 1.05], [0.01, 0.05, 0.18], [0.7, 1, 1.3], 0.5, 0.9),
  tone([1.6, 0.36, 0.06], [0.12, 0.02, 0.02], [1.4, 0.55, 0.28]),
  tone([0.4, 0.62, 0.68], [0.03, 0.08, 0.13], [0.75, 0.95, 1.1]),
  tone([0.3, 0.32, 0.6], [0.01, 0.01, 0.05], [0.95, 0.95, 1.2], 0.05, 1.4),
  tone([0.95, 0.2, 0.19], [0.07, 0.015, 0.04], [1.25, 0.72, 0.66]),
  tone([0.75, 0.2, 1.1], [0.05, 0.004, 0.14], [1, 0.6, 1.3], 0.1, 1.3),
];
/** The share of a region's light that always reaches the ground, so foes stay readable. */
export const lightFloor = 0.76;

const luminance = (c: V) => c[0] * 0.24 + c[1] * 0.68 + c[2] * 0.08;
/** Light on level ground away from local lamps. */
export const daylight = (m: Mood) =>
  luminance(m.ambient) + (luminance(m.key) * m.strength * Math.max(0, m.sun[1])) / Math.hypot(...m.sun);
/** Take the hue of `c` at the brightness of `like`. */
const tinted = (c: V, like: V, level = 1) => scale(c, (luminance(like) * level) / luminance(c));

/** Read the battle around this viewer. A siege is the one near them in the Open World. */
export function readBattle(s: Snapshot, siege?: AssaultView): Battle {
  if (s.phase === 'fortress' || (s.frontier && !siege?.combat)) return calm;
  if (s.phase === 'victory' || s.phase === 'postmatch') return { ...calm, outcome: 'victory' };
  if (s.phase === 'defeat') return { ...calm, gloom: 1, outcome: 'defeat' };
  const wave = siege?.wave ?? s.wave;
  const last = siege ? 0 : s.waves;
  const progress = clamp((wave - 1) / (last > 1 ? last - 1 : 20));
  // Siege weather is already part of the Open World style.
  const { fall, front } = siege ? fair : forecast(s);
  const weather = { fall, storm: overcast[fall] ? front : 0 };
  if (s.phase === 'prep') return { ...calm, ...weather, gloom: progress * 0.12 };
  const foe = siege ? siege.leader : s.enemies.find((e) => e.boss >= 0);
  const boss = foe?.boss ?? (s.bossIntro > 0 ? (s.waveBoss ?? s.map) : -1);
  const phase = s.enemies.find((e) => e.boss >= 0)?.phase ?? 0;
  return {
    gloom: clamp(0.2 + progress * 0.35 + battleHeat(s) * 0.15),
    boss,
    fury: boss < 0 ? 0 : 0.7 + 0.1 * Math.min(3, phase),
    ...weather,
  };
}

/** Repaint a region for the battle. Only colors, clouds and stars change: fog distance and density
 * decide how far a player can see, and the sun's direction would drag every shadow along. */
export function battleMood(base: Mood, { gloom, boss, fury, outcome, storm, fall }: Battle): Mood {
  if (outcome === 'victory')
    return {
      ...base,
      // The menu sun replaces the disc above 1.3 where light shafts are drawn.
      strength: base.shafts
        ? Math.max(base.strength, Math.min(1.3, base.strength * 1.3))
        : base.strength * 1.3,
      key: lerp(base.key, tinted([1.4, 0.95, 0.52], base.key), 0.6),
      horizon: lerp(base.horizon, [1.75, 1.02, 0.42], 0.7),
      zenith: lerp(base.zenith, [0.22, 0.36, 0.7], 0.65),
      fog: lerp(base.fog, tinted([0.6, 0.44, 0.36], base.fog, 1.1), 0.5),
      clouds: base.clouds * 0.7,
      stars: base.stars * 0.3,
    };
  const sky = bossSkies[boss] as Tone | undefined;
  if (!gloom && !sky && !storm) return base;
  const defeat = outcome === 'defeat';
  const mood: Mood = {
    ...base,
    strength: base.strength * (1 - 0.3 * gloom),
    ambient: lerp(base.ambient, tinted([0.3, 0.31, 0.5], base.ambient, 0.94), gloom * 0.6),
    key: lerp(base.key, tinted(defeat ? [1.2, 0.5, 0.42] : [1.2, 0.8, 0.62], base.key), gloom * 0.5),
    horizon: lerp(
      base.horizon,
      tinted(defeat ? [0.95, 0.22, 0.16] : [1, 0.5, 0.36], base.horizon, 0.6),
      gloom * 0.85,
    ),
    zenith: lerp(base.zenith, tinted([0.1, 0.11, 0.2], base.zenith, 0.3), gloom * 0.85),
    fog: lerp(base.fog, tinted([0.3, 0.24, 0.32], base.fog, 0.7), gloom * 0.7),
    clouds: mix(base.clouds, Math.max(base.clouds, 0.95), gloom),
    stars: base.stars * (1 - 0.6 * gloom),
  };
  const hue = overcast[fall];
  if (storm && hue) {
    mood.strength *= 1 - 0.22 * storm;
    mood.horizon = lerp(mood.horizon, tinted(hue, base.horizon, 0.36), storm * 0.75);
    mood.zenith = lerp(mood.zenith, tinted(hue, base.zenith, 0.4), storm * 0.75);
    mood.fog = lerp(mood.fog, tinted(hue, base.fog, 0.85), storm * 0.5);
    mood.clouds = mix(mood.clouds, 1, storm);
    mood.stars *= 1 - storm;
  }
  if (sky) {
    mood.horizon = lerp(mood.horizon, sky.horizon, fury);
    mood.zenith = lerp(mood.zenith, sky.zenith, fury);
    mood.key = lerp(mood.key, tinted(sky.key, base.key), fury * 0.8);
    mood.fog = lerp(mood.fog, scale(sky.horizon, 0.3), fury * 0.7);
    mood.ambient = lerp(mood.ambient, tinted(sky.key, mood.ambient), fury * 0.3);
    mood.clouds = mix(mood.clouds, sky.clouds, fury);
    mood.stars = mix(mood.stars, sky.stars, fury);
  }
  const missing = daylight(base) * lightFloor - daylight(mood);
  if (missing > 0) mood.ambient = scale(mood.ambient, 1 + missing / luminance(mood.ambient));
  return mood;
}

const colors = ['ambient', 'key', 'horizon', 'zenith', 'fog'] as const;
const levels = ['strength', 'exposure', 'near', 'density', 'stars', 'clouds'] as const;
function blend(a: Mood, b: Mood, t: number): Mood {
  const mood: Mood = { ...b };
  for (const k of colors) mood[k] = lerp(a[k], b[k], t);
  for (const k of levels) mood[k] = mix(a[k], b[k], t);
  if (a.shafts || b.shafts) mood.shafts = mix(a.shafts ?? 0, b.shafts ?? 0, t);
  return mood;
}

/** Moves the sky towards the battle over a few seconds. The cost is a handful of numbers a frame:
 * the shaders already read all of them. */
export class BattleSky {
  private place = '';
  private base?: Mood;
  private battle = calm;
  private target?: Mood;
  private mood?: Mood;
  /** Seconds since the target last changed. */
  private settled = 0;

  update(base: Mood, s: Snapshot, dt: number, siege?: AssaultView): Mood {
    const battle = readBattle(s, siege);
    const { gloom, boss, fury, outcome, storm, fall } = this.battle;
    if (
      base !== this.base ||
      battle.gloom !== gloom ||
      battle.boss !== boss ||
      battle.fury !== fury ||
      battle.outcome !== outcome ||
      battle.storm !== storm ||
      battle.fall !== fall
    ) {
      this.base = base;
      this.battle = battle;
      this.target = battleMood(base, battle);
      this.settled = 0;
    }
    // Arriving, joining late and changing the Headquarters light all show the right sky at once.
    const place = s.config.runId + '/' + s.map;
    if (!this.mood || place !== this.place || s.phase === 'fortress') {
      this.place = place;
      return (this.mood = this.target!);
    }
    if (this.mood === this.target) return this.mood;
    const seconds = battle.boss >= 0 || battle.outcome ? 1.2 : 2.6;
    this.settled += dt;
    this.mood =
      this.settled > seconds * 6 ? this.target! : blend(this.mood, this.target!, 1 - Math.exp(-dt / seconds));
    return this.mood;
  }
}
