import type { Estate, Holding, SiegeRecord } from '../../content/frontier/estate';
import type { Land, Site } from '../../content/frontier/land';
import type { PartKind } from '../../content/frontier/rules';
import type { HeroBuild } from '../builds';
import type { CoreGrant, Loot, Reward, Report } from '../grants';
import type { Player, Tower } from '../views';
import type { Point } from '../../content/layout';
import type { Risk, Scouting } from '../../content/frontier/siege';
import type { EnemyState, Member, Structure } from '../arena';
import type { Effect } from '../views';

/** Public facts for a battle within the viewer's interest area. */
export interface AssaultView {
  id: string;
  owner: string;
  wave: number;
  difficulty: number;
  risks: Risk[];
  scouting: Scouting;
  nextGold: number;
  destroyed: number;
  revision: number;
  channel?: { part: number; elapsed: number };
  saving?: true;
  multiplier: number;
  combat: boolean;
  remaining: number;
  grace: number;
  enemies: number;
  lastFoes?: { id: number; bearing: number }[];
  leader?: { id: number; boss: number; hp: number; maxHp: number };
  participants: { id: string; name: string; lives: number; online: boolean }[];
}
/** Areas outside this viewer's interest do not replicate. */
export interface FrontierView {
  land: Land;
  group: (Pick<Player, 'id' | 'name' | 'ready' | 'connected' | 'state' | 'active'> & {
    deck: Pick<Player['deck'][number], 'classId' | 'name' | 'level' | 'prestige'>[];
  })[];
  now: number;
  holdings: Holding[];
  sites: Site[];
  assaults: AssaultView[];
  geometry: number;
}
/** The recipient's own unspendable rewards. */
export interface Spoils {
  gold: number;
  essence: number;
  crystals: number;
  valor: number;
  shards: number;
  xp: number;
  loot: Loot[];
  /** Named boss drops remain at risk until this siege settles. */
  cores?: CoreGrant[];
  plans: PartKind[];
  waves: number;
}
/** Only the authenticated player receives this management view. */
export interface FrontierPocket {
  estate: Estate;
  stamp?: number;
  combat: number;
  caches?: Site[];
  circuit?: import('../../content/frontier/circuits').Circuit;
  active?: string;
  spoils?: Spoils;
  expenses?: { repairs: number; replacements: number; discounted: number };
  recent?: SiegeRecord & { received?: Spoils };
}
/** Timed enemy state sufficient to resume a live wave without respawning its defeated ranks. */
export type InvaderSave = Omit<EnemyState, 'lure' | 'poisoned' | 'burning' | 'chained' | 'warning'> & {
  warning?: Effect;
};
/** Frozen deck, remaining lives, activity and accrued rolls for one participant. */
export interface DefenderSave {
  hero: Player;
  build: HeroBuild[];
  lives: number;
  score: Report;
  spoils: Spoils;
  /** Already secured siege designs, frozen at admission and never sent to other players. */
  knownPlans?: PartKind[];
  joined: number;
  active: number;
  baseline: number;
  earn: Member['earn'];
  timers: Pick<Member, 'invuln' | 'hit' | 'slow' | 'boost' | 'power' | 'guard' | 'ward'>;
  petCooldown?: number;
  petCasts?: number;
  pendingCores?: CoreGrant[];
  original: number[];
  eligible: boolean;
  involved: number;
}
/** Server-only checkpoint. No random stream keys or foreign player builds enter a public frame. */
export interface BattleSave {
  format: 1;
  id: string;
  seed: number;
  owner: string;
  started: number;
  rank: number;
  risks: Risk[];
  scouting: Scouting;
  draws: number;
  cursor?: [number, number];
  shells: {
    view: import('../views').Projectile;
    damage: number;
    radius: number;
    age: number;
    duration: number;
  }[];
  ticks: number;
  lightning?: Effect;
  healing?: {
    part: number;
    elapsed: number;
    origin: Point;
    work?: ReturnType<typeof import('../../content/frontier/economy').emergencyWork>;
  };
  deaths: Record<string, number>;
  destroyedValue?: number;
  startingInvestment?: number;
  missing: Record<number, number>;
  wave: number;
  combat: boolean;
  remaining: number;
  grace: number;
  count: number;
  spawned: number;
  /** Includes previous waves, summons and dead enemies, so a restart never reuses a drop key. */
  lastSerial?: number;
  waveTicks: number;
  tick: number;
  intro: number;
  enemies: InvaderSave[];
  defenders: DefenderSave[];
  defenses: (Pick<Structure, 'due' | 'tally' | 'spunAt' | 'sparkAt' | 'stoodWave' | 'focus'> & {
    part: number;
    view: Tower;
    boost?: number;
    soaked?: [serial: number, pulses: number][];
  })[];
  zones: {
    effect: Effect;
    kind: 'portal' | 'corpse' | 'anchor' | 'tether' | 'roots';
    hp: number;
    due: number;
    lane: number;
    owner?: number;
  }[];
  kills: number;
  bosses: number;
  repairs: number;
  rebuilt: number;
}
/** One loaded estate and optional live battle in server storage. */
export interface FrontierSave {
  owner: string;
  name: string;
  estate: Estate;
  battle?: BattleSave;
}
/** Ordinary profile and cosmetic receipts settle in one transaction at cash-out. */
export interface FieldGrant {
  reward: Reward;
  plans: PartKind[];
}
