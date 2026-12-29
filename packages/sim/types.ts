import { RegionId, ModeId } from '../content/ids';
import { enemies, modes, facilities, priorities, modifiers } from '../content';
import type { Appearance } from '../progression/types';
import { z } from 'zod';
import type { Point } from '../content/layout';
import { indoorSiege, indoorSites } from '../content/indoor';

/** Percent modifiers, except flat counts multishot through echoes. All optional. */
export type Stat =
  | 'damage'
  | 'speed'
  | 'range'
  | 'health'
  | 'armor'
  | 'move'
  | 'jump'
  | 'crit'
  | 'critDamage'
  | 'weakpoint'
  | 'reload'
  | 'magazine'
  | 'dodge'
  | 'towerDamage'
  | 'towerSpeed'
  | 'towerRange'
  | 'towerHealth'
  | 'towerCost'
  | 'repair'
  | 'mana'
  | 'abilityDamage'
  | 'cooldown'
  | 'resource'
  | 'ultimate'
  | 'petDamage'
  | 'petCooldown'
  | 'healing'
  | 'splash'
  | 'elemental'
  | 'duration'
  | 'bossDamage'
  | 'eliteDamage'
  | 'lifesteal'
  | 'execute'
  | 'knockback'
  | 'regen'
  | 'multishot'
  | 'ricochet'
  | 'pierce'
  | 'homing'
  | 'split'
  | 'critBlast'
  | 'echoes'
  | 'chainOnCrit'
  | 'summonOnCrit';
/** Sparse modifiers from the build. A missing stat adds zero before the relevant cap or multiplier. */
export type Stats = Partial<Record<Stat, number>>;
/** Movement skill requested by a held input. The active hero must have the corresponding unlock. */
export type Mobility = 'airDash' | 'wallRun' | 'glide' | 'grapple' | 'slam' | 'teleport';
/** One slot in a combat build. Resolve `id` in the slot’s catalog and apply its own stat bonuses. */
export interface Tool {
  id: number;
  element?: number;
  stats?: Stats;
  skin?: number;
}
/**
 * Server projection of one equipped hero. The order of weapons and defenses defines command slots.
 * Keep owned item IDs and unequipped inventory outside the mission.
 */
export interface HeroBuild {
  id: string;
  name: string;
  classId: number;
  level: number;
  appearance?: Appearance;
  weapons: Tool[];
  defenses: Tool[];
  abilities: Tool[];
  ultimate: Tool;
  pet?: Tool & { stage: number; rare: boolean; accessory: number };
  stats?: Stats;
  mobility?: Mobility[];
}

/**
 * Run identity and starting rules supplied by the server. Keep the initial map and chosen mode here
 * even when travel changes the live map or a Daily selects another activity.
 */
export interface Config {
  /** UUID supplied by the authoritative server. */
  runId: string;
  seed: number;
  map: number;
  mode: number;
  difficulty: number;
  modifiers: number[];
  scaling?: 'open' | 'sync' | 'mentor';
}

/** Server-authoritative roll request. Actual item construction belongs to progression. */
export interface Loot {
  id: string;
  seed: number;
  /** -1 ordinary, 0-9 specific boss */
  boss: number;
  /** Additional rarity weight in percent. */
  bonus: number;
  wave: number;
  map: number;
  /** Eligibility for restricted trades. */
  party: string[];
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
  valor: number;
  /** Incremental credit since last bank, keyed by zero-based catalog ID. */
  weapons: Record<number, number>;
  defenses: Record<number, number>;
  kills: Record<number, number>;
  bosses: number[];
  secrets: number[];
  /** Hero IDs eligible for deck XP. */
  heroes: string[];
  /** Whole-run stats, for records at run end. */
  stats: Report;
  seconds: number;
  partySize: number;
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

const n = z.number();
const i = z.number().int().nonnegative();
const axis = n.min(-1).max(1);
const coord = n.min(-128).max(128);
const yaw = n.min(-100000).max(100000);
const slot = i.max(3);
const key = z.string().min(1).max(100);
/**
 * Parse a bounded run configuration. Reject extra fields, duplicate modifiers and incompatible map
 * and mode pairs. Party eligibility is checked separately at admission.
 */
export const configSchema = z
  .strictObject({
    runId: key,
    seed: i.max(0xffffffff),
    map: i.max(RegionId.Headquarters),
    mode: i.max(modes.length - 1),
    difficulty: i.max(10005),
    modifiers: z.array(i.max(modifiers.length - 1)).max(modifiers.length),
    scaling: z.enum(['open', 'sync', 'mentor']).optional(),
  })
  .refine(
    (c) =>
      (c.map === RegionId.Headquarters) === (c.mode === ModeId.Headquarters) &&
      (c.mode !== indoorSiege || c.map < indoorSites.length) &&
      new Set(c.modifiers).size === c.modifiers.length,
  );

/** One fixed step. Out of sequence inputs are rejected. Send at 30 Hz. */
export const inputSchema = z.strictObject({
  seq: i,
  x: axis,
  z: axis,
  yaw,
  pitch: n.min(-1.56).max(1.56),
  sprint: z.boolean().optional(),
  slide: z.boolean().optional(),
  jump: z.boolean().optional(),
  dodge: z.boolean().optional(),
  fire: z.boolean().optional(),
  alt: z.boolean().optional(),
  aim: z.boolean().optional(),
  interact: z.boolean().optional(),
  reload: z.boolean().optional(),
  /** Special mobility skill held. */
  moveSkill: z.enum(['airDash', 'wallRun', 'glide', 'grapple', 'slam', 'teleport']).optional(),
});
/** One sequenced movement sample. Axes are normalized to −1 through 1 and look angles use radians. */
export type Input = z.infer<typeof inputSchema>;
const pos = { x: coord, z: coord };
const build = { ...pos, y: coord, yaw, surface: z.enum(['ground', 'wall', 'ceiling']).optional() };
const requestId = key;
/**
 * Validate discrete commands by type. Bound slots, world coordinates in metres and the number of
 * drawing points. The mission still checks the current phase, ownership and available resources.
 */
export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('switch'), requestId, slot }),
  z.strictObject({ type: z.literal('weapon'), requestId, slot: i.max(1) }),
  z.strictObject({ type: z.literal('cast'), requestId, slot: i.max(5) }), // 4 ultimate, 5 pet
  z.strictObject({ type: z.literal('place'), requestId, slot, ...build }),
  z.strictObject({ type: z.literal('move'), requestId, id: i, ...build }),
  z.strictObject({ type: z.literal('sell'), requestId, id: i }),
  z.strictObject({ type: z.literal('repair'), requestId, id: i }),
  z.strictObject({ type: z.literal('upgrade'), requestId, id: i, tier: i.max(4), branch: slot.optional() }),
  z.strictObject({ type: z.literal('target'), requestId, id: i, priority: i.max(priorities.length - 1) }),
  z.strictObject({ type: z.literal('ready'), requestId, wave: i, choice: z.boolean() }),
  z.strictObject({ type: z.literal('route'), requestId, risk: z.boolean() }),
  z.strictObject({ type: z.literal('extract'), requestId }),
  z.strictObject({ type: z.literal('claim'), requestId, id: key }),
  z.strictObject({ type: z.literal('protect'), requestId, id: key }),
  z.strictObject({ type: z.literal('ping'), requestId, ...pos }),
  z.strictObject({ type: z.literal('draw'), requestId, points: z.array(z.strictObject(pos)).min(2).max(32) }),
  z.strictObject({ type: z.literal('skip'), requestId }),
  z.strictObject({ type: z.literal('train'), requestId, kind: i.max(enemies.length) }),
  z.strictObject({ type: z.literal('visit'), requestId, facility: i.max(facilities.length - 1) }),
  z.strictObject({ type: z.literal('dismiss'), requestId }),
]);
/** One discrete command. Reuse `requestId` on retry so the seat can replay a cached result. */
export type Action = z.infer<typeof actionSchema>;
/**
 * Shared movement state for simulation and prediction. Positions use metres, velocities metres per
 * second and angles radians. Preserve held flags across steps to detect new presses.
 */
export interface Body extends Point {
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  jumps: number;
  dodges: number;
  dodgeTicks: number;
  recharge: number;
  slideTicks: number;
  skillTicks: number;
  /** Edge flags retained for held buttons. */
  held: number;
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
  appearance?: Appearance;
  weapons: number[];
  skins: number[];
  elements: number[];
  defenses: number[];
  abilities: number[];
  ultimate: number;
  pet: number; // -1 when none
  stage: number;
  rare: boolean;
  accessory: number;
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
  deck: Hero[];
  active: number;
  mana: number;
  ready: boolean;
  swap: number;
  state: 'alive' | 'down' | 'dead' | 'extracted';
  timer: number;
  revive: number;
  buffs: string[];
  /** Latest confirmed discharge. Charge and effective fire interval are in ticks. */
  lastShot?: {
    tick: number;
    seq: number;
    weapon: number;
    alt: boolean;
    charge: number;
    interval: number;
  };
}
/**
 * Placed defense in world metres. `owner` identifies the player and `hero` the original builder.
 * Placement yaw and live aim use radians. `spent` tracks mana for the sale refund.
 */
export interface Tower extends Point {
  id: number;
  owner: string;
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
  /** Weapon that produced this trail. Confirmed impacts use impactOf instead. */
  weapon?: number;
  /** Direct activation only. Ricochets and secondary effects keep their own origins. */
  tower?: number;
  /** Enemy id and compact contact details on confirmed hit sparks and deaths. */
  victim?: number;
  impact?: number;
  text?: string;
}
/** Public shell pose in metres and velocity in metres per second. The server resolves collisions. */
export interface Projectile extends Point {
  id: number;
  kind: 'rocket' | 'grenade' | 'arrow' | 'orb' | 'shell';
  vx: number;
  vy: number;
  vz: number;
  element: number;
  hostile: boolean;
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
/**
 * Public baseline for one mission tick. `map` follows region changes and `activity`
 * resolves Daily rules. Keep private drops and account data out. Apply patches
 * without mutating earlier render samples.
 */
export interface Snapshot {
  previousMaps?: { map: number; state: number; heat: number[] }[];
  activity?: number;
  routeOptions?: number[];
  routeVotes?: number[];
  modifier?: number;
  bossCount?: number;
  config: Config;
  tick: number;
  /** Current stage, may change in expeditions, raids. */
  map: number;
  /** Counterweight position during travel. When absent, state selects the parked end. */
  liftStep?: number;
  /** Bit mask for map switches. */
  state: number;
  phase: 'prep' | 'combat' | 'victory' | 'defeat' | 'fortress';
  wave: number; // 1-based
  waves: number; // 0 endless
  remaining: number; // ticks in current prep, -1 unlimited
  toSpawn: number;
  forecast: number[]; // next enemy count by kind
  bossIntro: number; // ticks left
  objectives: Objective[];
  players: Player[];
  /** Defense Units available to all builders in this region. */
  readonly du: number;
  towers: Tower[];
  enemies: Enemy[];
  effects: Effect[];
  projectiles: Projectile[];
  signals: Signal[];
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
/**
 * Replicate to the owning seat only. Costs and placement follow the active defense slots. `risk`
 * holds unbanked rolls. `banked` is a bounded list, so read `secured` for cumulative totals.
 */
export interface PrivateState {
  /** Authoritative totals. Unlike client receipts, these survive a socket reconnect. */
  secured?: {
    xp: number;
    gold: number;
    essence: number;
    crystals: number;
    valor: number;
    count: number;
    lost: number;
  };
  pending?: { xp: number; gold: number; essence: number; crystals: number; valor: number };
  stats: Stats;
  mobility: Mobility[];
  costs: number[];
  /** Active deck slots only. Other players see these properties on placed towers. */
  placement?: DefenseProfile[];
  drops: Drop[];
  risk: Loot[];
  banked: Loot[];
  protectedId: string;
  bonuses: string[];
  prompt: string;
  /** Private server-confirmed conversation. Zero denotes the Great Hall captain. */
  talkingTo?: number;
  route?: boolean;
  report: Report;
}
