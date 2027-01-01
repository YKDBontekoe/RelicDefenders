import type { Point } from '../layout';
import type { FittedTwist } from '../twists';
import { castleRules, type Design, type PartKind, type DefenseLink } from './rules';
import type { Site, Cell } from './land';

/** IDs are monotonic within each estate, including across destruction. Zero denotes the core. */
export interface Component extends Design {
  id: number;
  hp: number;
  maxHp: number;
  cost: number;
  imprint?: { stats: Partial<Record<string, number>>; element: number; twist?: FittedTwist; power?: number };
  unfinished?: true;
  open?: true;
  discount?: number;
  /** Time already converted to income. Fractions stay in the treasury. */
  producedAt?: number;
}
/** Timestamps in server milliseconds. A zero start denotes work waiting for a builder. */
export interface Project {
  id: number;
  part: number;
  task: 'build' | 'upgrade' | 'core' | 'repair';
  paid: number;
  seconds: number;
  start: number;
  finish: number;
  worker: number;
  branch?: number;
  restore?: number;
  restoreDiscount?: number;
}
/** An intact claim never expires. Destroyed territory has only an anchor and a deadline. */
export interface Territory extends Point {
  id: string;
  owner: string;
  level: number;
  ruinsUntil?: number;
}
/** Uncollected production, including fractional units. No timed expiry or offline cap. */
export interface Produce {
  gold: number;
  essence: number;
  crystals: number;
  materials: number[];
}
/** Physical investment at a single occupied territory. */
export interface Castle extends Territory {
  hp: number;
  maxHp: number;
  cost: number;
  discount?: number;
  parts: Component[];
  jobs: Project[];
  lost: Design[];
  stock: Produce;
}
/** Layout only. No paid value, hit points or timer can be restored by a plan. */
export interface Blueprint {
  id: number;
  name: string;
  level: number;
  radius: number;
  height: number;
  pieces: Design[];
}
/** Owner-only summary. No teammate inventory or pending rolls are retained here. */
export interface SiegeRecord {
  id: string;
  date: number;
  wave: number;
  rank: number;
  risks: string[];
  multiplier: number;
  gold: number;
  lost: boolean;
  defeated: number;
  bosses: number;
  repairs: number;
  rebuilt: number;
  destroyed: number;
  /** Original value of pieces lost during the siege. Already paid, never a second debit. */
  destroyedValue?: number;
  teammates: string[];
}
/** Lifetime totals survive even as detailed records leave recent history. */
interface Chronicle {
  started: number;
  secured: number;
  defeats: number;
  best: number;
  earnings: number;
  repairs: number;
  rebuilt: number;
  kills: number;
  bosses: number;
  multiplier: number;
  profit: number;
  records: SiegeRecord[];
}
/** Private, account-owned data stored separately from the format 1 inventory. */
export interface Estate {
  format: 1;
  revision: number;
  next: number;
  builders: number;
  knowledge: number;
  rewards: PartKind[];
  /** A six-bit, per-player record of first finds. */
  seals?: number;
  relocated: number;
  castle?: Castle;
  ruins?: Territory;
  auto?: Blueprint;
  beforeSiege?: Blueprint;
  plans: Blueprint[];
  history: Chronicle;
  waypoints: Site[];
  /** A single circuit of a shrine and at most one unfinished story per biome. */
  lights?: { site: string; lit: number };
  errands?: { village: Site; shrine: boolean; hunt: boolean }[];
  /** One personal best per biome. No location history or public rankings. */
  rides?: ({ ticks: number; mount: number } | null)[];
  searched: Record<string, number>;
  position?: Cell;
}
/** First visit carries no claim and charges no gold. */
export function emptyEstate(): Estate {
  return {
    format: 1,
    revision: 0,
    next: 1,
    builders: castleRules.builderBase,
    knowledge: 1,
    rewards: [],
    relocated: 0,
    plans: [],
    waypoints: [],
    searched: {},
    history: {
      started: 0,
      secured: 0,
      defeats: 0,
      best: 0,
      earnings: 0,
      repairs: 0,
      rebuilt: 0,
      kills: 0,
      bosses: 0,
      multiplier: 0,
      profit: 0,
      records: [],
    },
  };
}

/** World-visible component. Owner-only source hero IDs and currencies never enter this projection. */
export type VisiblePart = Omit<Component, 'defense' | 'cost' | 'producedAt' | 'discount' | 'imprint'> & {
  defenseKind?: number;
  surface?: DefenseLink['surface'];
  start?: number;
  finish?: number;
  worker?: number;
};
/** Compact castle interest with sparse component details when in range. */
export interface Holding extends Territory {
  name: string;
  hp: number;
  maxHp: number;
  geometry: number;
  parts: VisiblePart[];
}
