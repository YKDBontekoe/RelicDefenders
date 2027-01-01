import type { BuffKind, CueKind, PromptKind } from './cues';
import type { Appearance, GearFinish } from '../progression/types';
import type { Point } from '../content/layout';
import type { Mobility, Stats } from './builds';
import type { Config } from './schemas';
import type { Loot, Report } from './grants';

/**
 * Shared movement state for simulation and prediction. Positions use metres, velocities metres per
 * second and angles radians. Preserve held flags across steps to detect new presses.
 */
export interface Body extends Point {
  /** Mounted movement uses the same fixed-step predictor. */
  riding?: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  jumps: number;
  /** One edge per second jump. Rendering owns the animation clock and rotation. */
  flip?: {
    seq: number;
    tick: number;
    direction: 'forward' | 'backward' | 'left' | 'right';
  };
  dodges: number;
  dodgeTicks: number;
  recharge: number;
  slideTicks: number;
  skillTicks: number;
  /** Edge flags retained for held buttons. */
  held: number;
  /** A jump, dodge or slide pressed too soon, as its held flag and the ticks it can still wait. */
  early?: { press: number; ticks: number };
}
/**
 * Public deck entry. The weapon index selects matching ammo and capacity slots. Reload, fire and
 * draw are tick counters. A missing companion uses pet ID −1.
 */
export interface Hero {
  id: string;
  name: string;
  classId: number;
  level: number;
  /** Omitted before the first prestige. */
  prestige?: number;
  appearance?: Appearance;
  weapons: number[];
  skins: number[];
  /** Same slot order as weapons. Omitted when both have the standard finish. */
  finishes?: GearFinish[];
  elements: number[];
  defenses: number[];
  abilities: number[];
  ultimate: number;
  pet: number; // -1 when none
  stage: number;
  rare: boolean;
  accessory: number;
  /** Chosen form of a mature companion. */
  form?: number;
  hp: number;
  maxHp: number;
  resource: number;
  charge: number;
  /** Cooldowns in ticks, 0-3 active skills, 4 ultimate, 5 pet */
  cooldowns: number[];
  weapon: number;
  ammo: number[];
  capacity: number[];
  reload: number;
  fire: number;
  draw: number;
  /** Rank of each weapon's mastery move, in weapon slot order. Omitted while both are locked. */
  techniques?: number[];
  /** Ticks until each mastery move is ready. Present together with `techniques`. */
  rest?: number[];
  /** Ticks left to press the mastery move again for its second half. */
  again?: number;
  block: boolean;
}
/**
 * Public seat state. `active` indexes the deck and `ack` identifies the last consumed input.
 * Connection status is independent of being alive, down, dead or extracted.
 */
export interface Player extends Body {
  id: string;
  name: string;
  connected: boolean;
  ack: number;
  /** Body after ack, present only while the room is guessing late input. */
  confirmed?: Body;
  deck: Hero[];
  active: number;
  mana: number;
  ready: boolean;
  swap: number;
  state: 'alive' | 'down' | 'dead' | 'extracted';
  timer: number;
  revive: number;
  /** Status IDs and their display labels share the same order. */
  buffKinds: BuffKind[];
  buffs: string[];
  /** Where a companion works away from its hero. Omitted while it follows. */
  petPost?: PetPost;
  /** A successful movement skill. The start and end are absolute ticks.
   * A held skill has no end until released. World endpoints use XYZ order. */
  traversal?: {
    skill: Mobility;
    slot: number;
    start: number;
    end?: number;
    from?: [number, number, number];
    to?: [number, number, number];
  };
  /** Latest confirmed discharge. Charge and effective fire interval are in ticks. */
  lastShot?: {
    tick: number;
    seq: number;
    weapon: number;
    alt: boolean;
    charge: number;
    interval: number;
    /** Made by a mastery move, so it says nothing about the pace of the ordinary trigger. */
    technique?: true;
  };
  /** Latest level gain of this run. Omitted until a hero levels up. */
  rise?: Rise;
}
/** Levels that committed rewards gave to a deck, with the tick at which the party saw it. */
export interface Rise {
  tick: number;
  /** Hero IDs with the level before and after. */
  gains: { hero: string; from: number; to: number }[];
}
/** Spot held by a companion in metres, with absolute start and expiration ticks. */
export interface PetPost extends Point {
  radius: number;
  start: number;
  end: number;
  /** Bit mask of fire traps still set. */
  traps?: number;
}
/**
 * Placed defense in world metres. `owner` identifies the player and `hero` the original builder.
 * Placement yaw and live aim use radians. `spent` tracks mana for the sale refund.
 */
export interface Tower extends Point {
  /** Stable estate component reference, unique within this claim. */
  component?: number;
  id: number;
  owner: string;
  /** Stored only after the builder leaves the roster. */
  ownerName?: string;
  /** Portion of spent refundable to other contributors on sale. */
  allySpent?: number;
  hero: string;
  kind: number;
  yaw: number; // placement angle
  aim: number; // live turret angle
  /** Last server tick that started an attack, service or reflection. */
  activated?: number;
  surface: 'ground' | 'wall' | 'ceiling';
  hp: number;
  maxHp: number;
  tier: number; // 1..5
  branch: number; // -1 until tier 3
  evolution: number; // -1 until tier 5
  priority: number;
  range: number;
  /** Full targeting angle including guidance, in radians. Defaults to the catalog angle. */
  arc?: number;
  damage: number; // cumulative
  kills: number;
  disabled: number;
  element: number;
  spent: number;
  repair?: number;
  temporary: boolean;
  /** Working twist, omitted on an ordinary defense. */
  twist?: number;
  /** Charge from 0 through 100 while a core is slotted. */
  core?: number;
  /** Boss whose power its relic carries. */
  power?: number;
  /** Built with a perfect core. */
  perfect?: true;
}
/**
 * Public foe state. `kind` and `boss` select separate catalogs. `tell` counts windup ticks
 * remaining, while `hit` is a transient flash timer. Neither counter establishes damage dealt.
 */
export interface Enemy extends Point {
  id: number;
  kind: number; // -1 for bosses, 20 training dummy
  boss: number; // -1 except bosses
  lane: number;
  elite: boolean;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: number; // 0..3
  part: number; // remaining breakable part health
  maxPart: number;
  shield: boolean;
  flying: boolean;
  hidden: boolean;
  frozen: boolean;
  element: number;
  tell: number; // windup ticks left
  hit: number; // hit flash ticks left
}
/**
 * A timed visual cue in world metres. Start and end are absolute ticks. A warning can be cancelled.
 * Read victim and packed impact on confirmed contacts before showing hit feedback.
 */
export interface Effect extends Point {
  id: number;
  kind:
    | 'shot'
    | 'beam'
    | 'strike'
    | 'heal'
    | 'spark'
    | 'explosion'
    | 'warn'
    | 'wedge'
    | 'freeze'
    | 'mark'
    | 'pull'
    | 'summon'
    | 'death'
    | 'loot'
    | 'mana'
    | 'shock'
    | 'burn'
    | 'ring'
    | 'soak'
    | 'bolt'
    | 'tether'
    | 'shield'
    | 'portal'
    | 'anchor'
    | 'gas'
    | 'jump'
    | 'dash'
    | 'revive';
  to?: Point;
  radius: number;
  element: number;
  hostile: boolean;
  /** Created and expiration tick. */
  start: number;
  end: number;
  owner?: string;
  amount?: number;
  crit?: boolean;
  /** Catalog ID on the cast and its visual phases, independent of the current hero. */
  ultimate?: number;
  /** Regular skill or companion tool on the confirmed action. */
  ability?: number;
  pet?: number;
  /** Active deck slot at release, and the original summon ID on later phases. */
  casterSlot?: number;
  cast?: number;
  /** Incoming azimuth in 1/256 turns. Beam width is a half-width in metres. */
  heading?: number;
  width?: number;
  /** A landing or takeoff that belongs to a movement skill. */
  mobility?: Mobility;
  /** Weapon whose mastery move made this cue. */
  technique?: number;
  /** Boss whose power made this cue. */
  power?: number;
  /** Weapon that produced this trail. Confirmed impacts use impactOf instead. */
  weapon?: number;
  /** Direct activation only. Ricochets and secondary effects keep their own origins. */
  tower?: number;
  /** Enemy id and compact contact details on confirmed hit sparks and deaths. */
  victim?: number;
  impact?: number;
  /** Confirmed castle destruction. Debris and sound use the material, never the translated label. */
  rubble?: 'timber' | 'stone' | 'metal';
  cueKind?: CueKind;
  text?: string;
}
/** Public shell pose in metres and velocity in metres per second. The server resolves collisions. */
export interface Projectile extends Point {
  owner?: string;
  id: number;
  kind: 'rocket' | 'grenade' | 'arrow' | 'orb' | 'shell';
  vx: number;
  vy: number;
  vz: number;
  element: number;
  hostile: boolean;
  /** Weapon whose mastery move threw this. */
  technique?: number;
}
/** A Heartstone in the current region. A hit starts a flash in ticks. Zero HP ends the defense. */
export interface Objective extends Point {
  hp: number;
  maxHp: number;
  hit: number;
}
/** Party ping or drawing. Points lie on the XZ plane in metres and end is the expiration tick. */
export interface Signal {
  owner: string;
  points: { x: number; z: number }[];
  end: number;
}
/** Permanent values at the builder's stats, before temporary buffs and target mitigation. */
export type DefenseValues = Readonly<{ power: number; ticks: number; range: number; maxHp: number }>;
/** Next-tier choices follow the branch indices accepted by the upgrade command. */
export type UpgradePreview = Readonly<{
  tier: number;
  current: DefenseValues;
  choices: readonly DefenseValues[];
}>;
/** One place on the route map. Its ID is its position in `Journey.stops`. */
export interface JourneyStop {
  kind: number;
  row: number;
  lane: number;
  /** Stops reachable from here, left to right. */
  next: number[];
  /** Where a boss gate leads. Absent on the last gate. */
  map?: number;
  risky?: true;
}
/** Stops of the current region only. The next region stays unknown until the party arrives. */
export interface Journey {
  stops: JourneyStop[];
  /** Stops taken in this region. One shorter than the current row while the party is choosing. */
  path: number[];
  /** Kinds of stop taken in each earlier region. */
  log: { map: number; kinds: number[] }[];
  /** Stop chosen so far by player ID. */
  votes: Record<string, number>;
  /** Tick at which the most voted stop is taken, once somebody has voted. */
  closes?: number;
}
/** Vesper's goods or a resident's offers, private to the player they were made to. */
export interface Visit {
  wares?: { ware: number; boon?: number; price: number; sold?: true }[];
  encounter?: number;
  /** Offer taken from the encounter, and whether a wager paid off. */
  taken?: number;
  won?: boolean;
  /** Boon or burden that came of it. */
  boon?: number;
  burden?: number;
}
/**
 * Public baseline for one mission tick. `map` follows region changes and `activity`
 * resolves Daily rules. Keep private drops and account data out. Apply patches
 * without mutating earlier render samples.
 */
export interface Snapshot {
  frontier?: import('./frontier/views').FrontierView;
  previousMaps?: { map: number; state: number; heat: number[] }[];
  activity?: number;
  /** Route through the current region. Present only on an Expedition. */
  journey?: Journey;
  modifier?: number;
  bossCount?: number;
  /** Boss catalog ID when the coming boss is not the one that belongs to `map`. */
  waveBoss?: number;
  /** Public ID of the living gilded enemy while it still carries treasure. */
  carrier?: number;
  config: Config;
  tick: number;
  /** Current stage, may change in expeditions, raids. */
  map: number;
  /** Counterweight position during travel. When absent, state selects the parked end. */
  liftStep?: number;
  /** Bit mask for map switches. */
  state: number;
  phase: 'prep' | 'combat' | 'postmatch' | 'victory' | 'defeat' | 'fortress';
  wave: number; // 1-based
  waves: number; // 0 endless
  remaining: number; // readiness ticks in prep or postmatch, -1 when nobody is ready
  toSpawn: number;
  forecast: number[]; // next enemy count by kind
  bossIntro: number; // ticks left
  /** A lone defender is holding the wave. The tick does not advance until they resume. */
  paused?: true;
  objectives: Objective[];
  players: Player[];
  /** Defense Units available to all builders in this region. */
  readonly du: number;
  towers: Tower[];
  upgrades?: Record<number, UpgradePreview>;
  enemies: Enemy[];
  /** Visual status expiry in simulation ticks, keyed by visible foe ID. */
  rootedUntil?: Record<number, number>;
  markedUntil?: Record<number, number>;
  effects: Effect[];
  projectiles: Projectile[];
  signals: Signal[];
  /** Boss catalog ID when the current notice duplicates the entrance or phase hint. */
  noticeBoss?: number;
  /** The named core a boss just left behind, shown to the whole party until `end`. */
  relic?: { twist: number; finders: { id: string; name: string }[]; at: Point; start: number; end: number };
  notice: string;
  /** Counts of enemies killed in 16x16 map cells indexed by (z*16+x). */
  heat: number[];
  reports: Record<string, Report>;
}
/** An uncollected private roll at a world position in metres. Only its recipient may claim `loot.id`. */
export interface Drop extends Point {
  loot: Loot;
}
/** Describe the range in metres, full firing arc and element of an equipped defense before placement. */
export interface DefenseProfile {
  kind: number;
  range: number;
  /** Full firing angle in radians. */
  arc: number;
  element: number;
}
/** A boss power at hand. `ready` is the absolute tick at which it can trigger again. */
export interface PowerState {
  id: number;
  ready: number;
  /** Stored charges, or which half of a pair comes next. */
  stacks?: number;
  /** Weapon slot it needs in hand. */
  slot?: number;
}
/**
 * Replicate to the owning seat only. Costs and placement follow the active defense slots. `risk`
 * holds unbanked rolls. `banked` is a bounded list, so read `secured` for cumulative totals.
 */
export interface PrivateState {
  frontier?: import('./frontier/views').FrontierPocket;
  /** Authoritative totals. Unlike client receipts, these survive a socket reconnect. */
  secured?: {
    xp: number;
    gold: number;
    essence: number;
    crystals: number;
    shards?: number;
    valor: number;
    count: number;
    lost: number;
  };
  pending?: { xp: number; gold: number; essence: number; crystals: number; shards?: number; valor: number };
  stats: Stats;
  mobility: Mobility[];
  /** Additional reload percent per active hero weapon slot, excluding the hero’s own stats. */
  weaponReload?: number[];
  costs: number[];
  /** Boss powers of the active hero's weapons and armor. Omitted without any. */
  powers?: PowerState[];
  /** Active deck slots only. Other players see these properties on placed towers. */
  placement?: DefenseProfile[];
  drops: Drop[];
  /** Ordered by camera alignment and distance. Only unobstructed, reachable private drops. */
  pickupIds?: string[];
  risk: Loot[];
  banked: Loot[];
  protectedId: string;
  bonuses: string[];
  promptKind?: PromptKind;
  /** Resident index on a talk offer, distinct from an open conversation. */
  promptResident?: number;
  prompt: string;
  /** Private server-confirmed conversation. Zero denotes the Great Hall captain. */
  talkingTo?: number;
  /** What this player can still do at the current stop. Cleared when the wave starts. */
  stop?: Visit;
  /** Burden catalog IDs carried until a shrine lifts them. */
  burdens?: number[];
  /** Boon catalog IDs open to this player. Present only while a choice is owed. */
  boonOffer?: number[];
  /** Boon catalog IDs taken this run, in order. */
  boons?: number[];
  /** The core this player found and has not slotted. `at` is set while it lies on the ground. */
  core?: { kind: number; charge: number; twist?: number; at?: Point };
  report: Report;
}

/** Optional shooter-only confirmations between public snapshots. */
export type WeaponHits = {
  runId: string;
  map: number;
  tick: number;
  hits: Snapshot['effects'];
};
