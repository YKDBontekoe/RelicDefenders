import { rank } from '../assault';
import { maps } from '../maps';
import { EnemyId } from '../ids';
import { random } from '../random';
import { landSeed } from './land';
import type { PartKind } from './rules';

/** North follows the positive Z axis used by the scouting fires and tactical map. */
export const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** Eight clockwise sectors relative to the castle core. */
export function siegeBearing(dx: number, dz: number) {
  return (Math.round((Math.atan2(dx, dz) * 4) / Math.PI) + 8) % 8;
}

/** Siege pressure, recovery and reward curves. Active pressure defers spawns without losing them. */
export const siegeRules = {
  interval: 90,
  grace: 120,
  lives: 3,
  respawn: 9,
  restoreEvery: 5,
  majorEvery: 10,
  checkpointSeconds: 5,
  defenders: 8,
  helperRate: 0.5,
  joinRange: 12,
  initial: 16,
  growth: 3.75,
  curve: 0.216,
  helperCount: 0.5,
  maxActive: 360,
  spawnSeconds: 17,
  spawnRamp: 0.62,
  initialPack: 4,
  eliteChance: 0.018,
  eliteGrowth: 0.008,
  eliteCeiling: 0.48,
  health: 1.35,
  damage: 1.18,
  speed: 1.26,
  elite: 0.25,
  reinforcements: 1.45,
  structures: 1.5,
  fatigue: 1.4,
  fragile: 0.62,
  healing: 0.45,
  majorHealth: 1.85,
  majorDamage: 1.35,
  threatRadius: 18,
  warning: 0.25,
  liveTargetTicks: 5,
  flankSignals: 3,
  approachSpread: 0.78,
  emergencyInterval: 1,
  repairSteps: 30,
  gold: 27,
  goldWave: 0.13,
  goldCurve: 0.0085,
  bonus: 1.7,
  majorBonus: 2.4,
  gearChance: 0.42,
  gearGrowth: 0.015,
  prizeEssence: 6,
  prizeChance: 0.025,
  prizeGrowth: 0.0025,
  personalActivity: 2,
  contribution: 18,
  prizes: ['royal', 'lion', 'victory', 'moon', 'crown', 'spire'] as PartKind[],
} as const;

const challenge = (
  name: string,
  group: 'Enemies' | 'Weather' | 'Heroes',
  percent: number,
  description: string,
) => ({ name, group, percent, description });
/** Permanent keys protect a saved battle if a display name changes. */
export const challenges = {
  reinforced: challenge('Reinforced', 'Enemies', 20, 'Enemies have 35% more health.'),
  brutality: challenge('Brutality', 'Enemies', 25, 'Enemy attacks deal 18% more damage.'),
  frenzy: challenge('Frenzy', 'Enemies', 20, 'Enemies move 26% faster.'),
  elite: challenge('Elite invasion', 'Enemies', 30, 'Elite formations are more common.'),
  overwhelming: challenge('Overwhelming forces', 'Enemies', 35, '45% more attackers.'),
  specialists: challenge('Siege specialists', 'Enemies', 30, 'Structures take 50% more damage.'),
  night: challenge('Eternal night', 'Weather', 15, 'Night falls across the battlefield.'),
  fog: challenge('Dense fog', 'Weather', 20, 'Thick mist shrouds distant enemies.'),
  storm: challenge('Thunderstorm', 'Weather', 15, 'Storms strike the ground around defenders.'),
  harsh: challenge('Harsh conditions', 'Weather', 25, 'Night, fog and thunderstorms together.'),
  fragile: challenge('Fragile heroes', 'Heroes', 20, 'Heroes retain 62% of their health.'),
  lastStand: challenge('Last stand', 'Heroes', 30, 'Start with just one life.'),
  noRepairs: challenge('No repairs', 'Heroes', 45, 'No emergency, builder or tower repairs.'),
  exhaustion: challenge('Exhaustion', 'Heroes', 25, 'Abilities take 40% longer to recharge.'),
  recovery: challenge('Limited recovery', 'Heroes', 20, 'Healing and regeneration are reduced.'),
  noBuilding: challenge('No reinforcements', 'Heroes', 35, 'No new orders, upgrades or replacements.'),
} as const;
/** Immutable siege choices, validated at admission. */
export type Risk = keyof typeof challenges;
/** Restrict weather to one preset. Combined conditions have a dedicated price. */
export function riskProblem(risks: readonly Risk[]) {
  if (new Set(risks).size !== risks.length || risks.some((k) => !Object.hasOwn(challenges, k)))
    return 'Choose each challenge once.';
  if (risks.filter((k) => challenges[k].group === 'Weather').length > 1)
    return 'Choose one weather condition.';
  return '';
}
/** Difficulty and risk scale the payout independently of castle investment and party size. */
export function siegeMultiplier(difficulty: number, risks: readonly Risk[]) {
  const reward = 1 + Math.min(difficulty, 6) * 0.34 + Math.log2(Math.max(1, difficulty - 5)) * 0.45;
  return (
    Math.round(100 * reward * (1 + risks.reduce((sum, k) => sum + challenges[k].percent, 0) / 100)) / 100
  );
}
/** Milestone payment for a single completed wave, before individual helper shares. */
export function waveGold(wave: number, multiplier: number) {
  const r = siegeRules;
  const milestone = wave % r.majorEvery === 0 ? r.majorBonus : wave % r.restoreEvery === 0 ? r.bonus : 1;
  return Math.round(
    r.gold * multiplier * (1 + r.goldWave * (wave - 1) + r.goldCurve * (wave - 1) ** 2) * milestone,
  );
}
const roster = [
  EnemyId.Grunt,
  EnemyId.AshRunner,
  EnemyId.Shieldbearer,
  EnemyId.Brute,
  EnemyId.Sapper,
  EnemyId.Shaman,
  EnemyId.Wyvern,
  EnemyId.Assassin,
  EnemyId.Saboteur,
  EnemyId.SiegeBeast,
  EnemyId.BannerCarrier,
  EnemyId.Burrower,
  EnemyId.Golem,
  EnemyId.Leech,
  EnemyId.MirrorWisp,
  EnemyId.FrostHerald,
  EnemyId.StormDrummer,
  EnemyId.Necromancer,
  EnemyId.RiftMage,
] as const;
/** Previewed categories include the most dangerous new arrivals in this rotation. */
function siegeRoster(wave: number) {
  return roster.slice(0, Math.min(roster.length, 3 + Math.floor((wave - 1) * 1.5)));
}
/** A compact scouting report, reproducible from the siege seed and the locked wave size. */
export interface Scouting {
  count: number;
  elite: number;
  boss: number;
  major: boolean;
  bearings: number[];
  types: number[];
  seconds: number;
}
/** Draw the battle formation separately from the private equipment stream so scouts can
 * report the same opening bearings before the owner confirms the siege. */
export function formationSeed(seed: number, c: { x: number; z: number }, attempt: number) {
  return landSeed(landSeed(seed, c.x, c.z), attempt, 7229);
}
/** Use player count once, at dispatch. No stat multiplier depends on helpers. */
export function scout(
  seed: number,
  wave: number,
  difficulty: number,
  risks: readonly Risk[],
  size: number,
): Scouting {
  const r = siegeRules,
    n = wave - 1,
    draw = random(landSeed(seed, wave, 157));
  const solo = ((r.initial + n * r.growth + n * n * r.curve) * rank(difficulty).count) / rank(0).count;
  const count = Math.ceil(
    Math.round(solo * (risks.includes('overwhelming') ? r.reinforcements : 1)) *
      (1 + r.helperCount * Math.max(0, size - 1)),
  );
  const elite =
    Math.min(r.eliteCeiling, r.eliteChance + n * r.eliteGrowth + 0.03 * Math.min(6, difficulty)) +
    (risks.includes('elite') ? r.elite : 0);
  const start = Math.floor(draw() * 8),
    turn = draw() < 0.5 ? -1 : 1;
  const bearings = [start, (start + 4) % 8];
  if (wave >= 3) bearings.push((start + 8 + turn * 2) % 8);
  if (wave >= 8) bearings.push((start + 8 - turn * 2) % 8);
  const boss =
    wave % r.restoreEvery === 0 ? ((seed % maps.length) + wave / r.restoreEvery - 1) % maps.length : -1;
  const major = wave % r.majorEvery === 0;
  return {
    count,
    elite,
    boss,
    major,
    bearings,
    types: siegeRoster(wave),
    seconds: r.spawnSeconds + Math.sqrt(n) * r.spawnRamp,
  };
}
