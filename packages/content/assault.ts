import { battlefield } from './maps';
import { modes } from './modes';

interface Rank {
  count: number;
  health: number;
  damage: number;
  pressure: number;
  packBonus: number;
}
// The first playable difficulty is Normal. Scale the marching troops, leaving
// bosses, their phase thresholds and their guaranteed loot untouched.
const ranks: readonly Rank[] = [
  { count: 3, health: 0.5, damage: 0.48, pressure: 1, packBonus: 0 },
  { count: 3.55, health: 0.74, damage: 0.62, pressure: 1.36, packBonus: 2 },
  { count: 4.2, health: 0.94, damage: 0.73, pressure: 1.89, packBonus: 3 },
  { count: 4.9, health: 1.07, damage: 0.8, pressure: 2.52, packBonus: 4 },
  { count: 5.75, health: 1.14, damage: 0.83, pressure: 3.38, packBonus: 4 },
  { count: 6.5, health: 1.4, damage: 0.94, pressure: 4.35, packBonus: 4 },
  { count: 7.5, health: 1.7, damage: 1.05, pressure: 5, packBonus: 5 },
];

/** Wave balance in simulation ticks, party fractions and probabilities. Duration and
 * baseline pace remain activity rules. Leave capacity for echoes and boss summons. */
export const assault = {
  maxActive: 240,
  reserves: 20,
  opening: 8,
  tailSeconds: 8,
  pack: 5,
  packGrowth: 4,
  spacing: 8,
  artilleryAdvance: 1.5,
  artilleryMinReach: 6,
  rushEvery: 6,
  rushLead: 0.55,
  additionalSeat: 0.23,
  extraHealth: 0.22,
  extraBossHealth: 0.72,
  regionGrowth: 0.043,
  waveGrowth: 0.042,
  dangerGrowth: 0.18,
  endlessGrowth: 0.11,
  eliteChance: 0.055,
  eliteLimit: 0.4,
  vanguardChance: 0.19,
  dangerChance: 0.045,
  eliteHealth: 1.85,
  eliteDamage: 1.4,
  reward: 1,
} as const;

/** Every third wave ends in a crowd. A vanguard share of its troops arrives over the usual time and
 * the rest within the last dispatch seconds, so the wave takes as long as an ordinary one. Its health and damage are shares of what the same wave would bring as an ordinary one, because
 * a crowd arrives together. Its gold and loot add up to those of the ordinary wave,
 * and its XP to a multiple of it, because there is more to kill. */
export const horde = {
  every: 3,
  troops: 540,
  vanguard: 0.22,
  maxActive: 420,
  dispatch: 24,
  health: 0.4,
  damage: 0.3,
  xp: 2,
} as const;

/** Whether this wave is a horde. One that would meet a boss comes a wave earlier. */
export function hordeWave(mode: number, wave: number, waves: number) {
  const { hordes, bossEvery } = modes[mode].rules;
  const boss = (n: number) => n === waves || (bossEvery > 0 && n % bossEvery === 0);
  const turn = (n: number) => n % horde.every === 0;
  return hordes && !boss(wave) && (turn(wave) || (turn(wave + 1) && boss(wave + 1)));
}

/** Higher numbered Rifts grow in strength without inflating the active enemy budget. */
export function rank(difficulty: number) {
  return ranks[Math.min(ranks.length - 1, difficulty)];
}

/** One troop of a horde wave. The larger count divides its kill rewards. */
export function hordeRank(difficulty: number, worth: number): Rank {
  const troop = rank(difficulty);
  return {
    ...troop,
    count: troop.count / worth,
    health: troop.health * worth * horde.health,
    damage: troop.damage * worth * horde.damage,
  };
}

/** Difficulty component of regular and elite toughness, used by scouting and live spawning. */
export function enemyPressure(d: number, scheduled: boolean) {
  const rift = d >= 6 ? Math.pow(d - 5, 0.82) * 0.45 : 0;
  const base = rank(d).pressure;
  return scheduled ? 1 + rift / base : base + rift;
}

/**
 * Regular troop forecast and dispatch duration in seconds for a resolved activity.
 * Party size is the number of participants at wave start. The simulation separately
 * schedules bosses and summons, which are excluded from the briefing. Worth is the share of an
 * ordinary troop's health and rewards that each one carries.
 */
export function wavePlan(mode: number, map: number, wave: number, difficulty: number, size: number) {
  const { rules } = modes[mode];
  const duration = rules.duration(wave, battlefield(map, mode).waves);
  const pace = duration * rules.pace(wave, map);
  const base = Math.max(8, Math.round(pace * (1 + (size - 1) * assault.additionalSeat)));
  const regular = Math.round(base * rank(difficulty).count);
  const dispatch = duration - rules.dispatchLead;
  if (!hordeWave(mode, wave, rules.waves ?? battlefield(map, mode).waves))
    return { count: regular, dispatch, worth: 1 };
  const count = Math.max(regular, horde.troops);
  return { count, dispatch, worth: regular / count };
}
