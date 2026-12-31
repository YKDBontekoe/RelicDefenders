import type { Sense } from '../progression/types';
import type { Config } from './schemas';

/** Server-authoritative roll request. Actual item construction belongs to progression. */
export interface Loot {
  id: string;
  seed: number;
  /** Independent per-item sample, absent on pre-split grants. */
  secondarySeed?: number;
  /** Absent on legacy pending rewards, which retain their original tables. */
  source?: 'enemy' | 'boss' | 'carrier' | 'wave' | 'victory' | 'cache';
  minimum?: number;
  /** 0 Bronze, 1 Silver, 2 Gold. */
  grade?: number;
  /** Fixed when gear hits the ground. Older queued grants resolve against the saved profile. */
  roll?: { level: number; target: number; pity: number; sense?: Sense; strength?: number; signature?: true };
  /** -1 ordinary, 0-9 specific boss */
  boss: number;
  /** Additional rarity weight in percent. */
  bonus: number;
  wave: number;
  map: number;
  /** Eligibility for restricted trades. */
  party: string[];
}
/** A core that came home. Its bonuses are rolled when it is opened. */
export interface CoreGrant {
  twist: number;
  /** Grade from one through five. */
  grade: number;
}
/**
 * One player’s grant for an idempotent settlement. Keep the key and original rolls on retry.
 * Currency and XP are incremental. The report spans the run. `seconds` is combat time rounded up.
 */
export interface Reward {
  /** Unique settlement key within player and run. */
  key: string;
  playerId: string;
  config: Config;
  wave: number;
  result: 'pickup' | 'checkpoint' | 'extract' | 'defeat' | 'victory' | 'leave';
  loot: Loot[];
  /** Explicitly retained by the player. Preserve the item through auto-salvage. */
  protectedId?: string;
  xp: number;
  gold: number;
  essence: number;
  crystals: number;
  /** Optional for existing grants and ranks below Chaos. */
  shards?: number;
  valor: number;
  /** Incremental credit since last bank, keyed by zero-based catalog ID. */
  weapons: Record<number, number>;
  defenses: Record<number, number>;
  /** Mastery earned per weapon. Follows waves fought and not damage. Absent from older grants. */
  practice?: Record<number, number>;
  kills: Record<number, number>;
  bosses: number[];
  secrets: number[];
  /** Cores sealed since the last bank. */
  cores?: CoreGrant[];
  /** Grades of the cores that shattered since the last bank. */
  shattered?: number[];
  /** Hero IDs eligible for deck XP. */
  heroes: string[];
  /** Whole-run stats, for records at run end. */
  stats: Report;
  seconds: number;
  partySize: number;
  /** Largest group seen in combat. Present only when it exceeds the final party size. */
  peakParty?: number;
}
/** One builder’s totals by defense kind. `spent` tracks mana and `control` counts ticks. */
export interface DefenseReport {
  kind: number;
  placed: number;
  spent: number;
  damage: number;
  kills: number;
  repairs: number;
  healing: number;
  /** Damage added or prevented for teammates and allied defenses. */
  assists?: number;
  /** Newly applied crowd control in ticks. */
  control?: number;
}
/**
 * Run totals for one player. Direct and defense damage occupy separate timeline columns. Boss damage
 * can overlap either column, so adding it again would double count hits.
 */
export interface Report {
  /** All deployed defenses, including those sold, destroyed or left in an earlier region. */
  deployments?: DefenseReport[];
  damage: number;
  defenseDamage: number;
  bossDamage: number;
  support: number;
  control: number;
  repairs: number;
  crits: number;
  kills: number;
  deaths: number;
  revives: number;
  /** 10-second buckets with personal and defense damage. */
  timeline: [number, number][];
}
