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
  { count: 3, health: 0.43, damage: 0.42, pressure: 1, packBonus: 0 },
  { count: 3.55, health: 0.56, damage: 0.51, pressure: 1.36, packBonus: 1 },
  { count: 4.2, health: 0.71, damage: 0.61, pressure: 1.89, packBonus: 2 },
  { count: 4.9, health: 0.9, damage: 0.72, pressure: 2.52, packBonus: 3 },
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

/** Higher numbered Rifts grow in strength without inflating the active enemy budget. */
export function rank(difficulty: number) {
  return ranks[Math.min(ranks.length - 1, difficulty)];
}

/**
 * Regular troop forecast and dispatch duration in seconds for a resolved activity.
 * Party size is the number of participants at wave start. The simulation separately
 * schedules bosses and summons, which are excluded from the briefing.
 */
export function wavePlan(mode: number, map: number, wave: number, difficulty: number, size: number) {
  const { rules } = modes[mode];
  const duration = rules.duration(wave, battlefield(map, mode).waves);
  const pace = duration * rules.pace(wave, map);
  const base = Math.max(8, Math.round(pace * (1 + (size - 1) * assault.additionalSeat)));
  return { count: Math.round(base * rank(difficulty).count), dispatch: duration - rules.dispatchLead };
}
