import type { FormId } from '../content/forms';
import type { HeroBuild, Mobility, Stat, Stats, Report } from '../sim/types';

/** Saved choice of one deck-wide treasure speciality. */
export type Sense = 'keen' | 'seeker' | 'artisan' | 'prospector';
/** Independent progression scopes for one account. Exchange participants must share a realm. */
export type Realm = 'eternal' | 'seasonal';
/** Cosmetic metalwork, derived from rarity. Independent of skin and combat element. */
export type GearFinish = 0 | 1 | 2 | 3 | 4;
/** Whole spendable currency balances for one realm. Reserved gold has already been deducted. */
export type Money = { gold: number; essence: number; crystals: number; valor: number; shards?: number };
/**
 * Saved visual and voice selections. Palette fields use color strings, while model and effect fields
 * use catalog IDs.
 */
export interface Appearance {
  species: number;
  body: number;
  face: number;
  hair: number;
  skin: string;
  hairColor: string;
  eyes: string;
  dye: string;
  trim: string;
  mark: number;
  voice: number;
  idle: number;
  celebration: number;
  aura: number;
  trail: number;
  armor: number;
  /** Legacy appearance field retained for saved heroes. */
  cape: number;
}
/**
 * One persistent headquarters placement in world metres with yaw in radians. The variant depends on
 * the model.
 */
export interface Decoration {
  id: string;
  kind: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  variant: number;
}
/** Headquarters settings and placements for one realm. Room levels are stored in facility order. */
export interface Home {
  theme: number;
  light: number;
  weather: number;
  music: number;
  decor: Decoration[];
  rooms: number[];
  secrets: number[];
}
/** Owned companion with lifetime XP and a derived growth stage. Its kind indexes the pet catalog. */
export interface Pet {
  id: string;
  kind: number;
  stage: 0 | 1 | 2;
  xp: number;
  skills: number[];
  gear: number;
  accessory: number;
  rare: boolean;
  /** Form chosen once mature. Omitted before the first choice. */
  form?: FormId;
}
/**
 * Reusable build of item and companion references plus catalog IDs. Restoring it requires current
 * ownership and skill eligibility.
 */
export interface Loadout {
  name: string;
  gear: (string | null)[];
  pet: string | null;
  skills: number[];
  abilities: number[];
  defenses: number[];
  ultimate: number;
}
/**
 * Roster entry with an active build and saved presets. The deck refers to its instance ID, so
 * duplicate classes are distinct.
 */
export interface Hero extends Loadout {
  id: string;
  classId: number;
  appearance: Appearance;
  level: number;
  /** Within current level. */
  xp: number;
  prestige: number;
  /** Attribute chosen at each prestige, oldest first. Omitted before the first choice. */
  attributes?: number[];
  loadouts: Loadout[];
}
/**
 * One rolled stat and its original bounds. Locking protects it from rerolls and masterwork increases
 * its effective magnitude.
 */
export interface Affix {
  stat: Stat;
  value: number;
  min: number;
  max: number;
  locked: boolean;
  masterwork: number;
}
type Location = 'equipped' | 'bag' | 'vault' | 'overflow' | 'season' | 'escrow';
/**
 * Owned equipment with one location, a canonical slot and optional drop provenance. Sockets reference
 * rune instances by ID.
 */
export interface Gear {
  id: string;
  sourceDrop?: string;
  /** Historical contribution of the frozen Treasure Sense, independent of subsequent forge work. */
  discovery?: string;
  /** Server-issued seal receipt. Stored with the item and never supplied by a buyer. */
  merchant?: {
    outcome: number;
    price: number;
    category: number;
    band: number;
    curses: number[];
    baseFactor: number;
  };
  name: string;
  /** Canonical slot. Weapons=0, rings=8, defense relics=12. */
  slot: number;
  /** Weapon category, or -1. */
  weapon: number;
  tier: number;
  level: number;
  /** -1 indicates standalone. */
  set: number;
  /** -1 unless boss unique. */
  unique: number;
  element: number;
  affixes: Affix[];
  effects: number[];
  sockets: (string | null)[];
  skin: number;
  favorite: boolean;
  starter?: boolean;
  bound: boolean;
  party: string[];
  location: Location;
  region: number;
}
/**
 * Owned rune with XP toward its next level. Gear sockets hold references to this instance, and escrow
 * prevents reassignment.
 */
export interface Rune {
  id: string;
  kind: number;
  level: number;
  xp: number;
  /** -1 if not specialized. */
  spec: number;
  favorite: boolean;
  escrow: boolean;
}
/**
 * Sparse quote in whole currency and material units. A material defaults to one unit. An optional
 * sacrifice names a gear instance.
 */
export interface Cost extends Partial<Money> {
  material?: number;
  quantity?: number;
  consume?: string;
  /** Index into effects, consumed from extracted essences. */
  effect?: number;
}
/**
 * A node in a progression branch. Saved selections reference its numeric ID. Parent alternatives and
 * exclusions constrain valid builds.
 */
export interface Skill {
  id: number;
  tree: 'shared' | 'class' | 'ability' | 'defense';
  /** Subtree by class, ability or defense ID, -1 if shared. */
  subject: number;
  /** Stable skill ID of this branch's root. The branch label can change independently. */
  branchId: number;
  branch: string;
  icon?: 'sun' | 'moon' | 'focus' | 'balance' | 'blood' | 'vantage' | 'medicine' | 'sharpshooter';
  name: string;
  description: string;
  /** Any parent opens this node. */
  parents: number[];
  cost: number;
  stats: Stats;
  mobility?: Mobility;
  /** Exclusive with sibling choice on this branch. */
  excludes?: number[];
  /** Investment grants access to the matching class, ability or defense. */
  unlock?: boolean;
  /** Weapon-specific bonus in shared tree. */
  weapon?: number;
  element?: number;
}
/**
 * One realm objective with a metric, capped progress and a separately claimed payout. Daily expiry
 * uses a UTC date.
 */
export interface Challenge {
  id: string;
  name: string;
  category:
    | 'daily'
    | 'weekly'
    | 'career'
    | 'weapon'
    | 'defense'
    | 'exploration'
    | 'cooperative'
    | 'hardcore'
    | 'experimental'
    | 'hidden';
  description: string;
  metric: string;
  goal: number;
  reward: Partial<Money>;
  progress: number;
  claimed: boolean;
  expires?: string;
}
/**
 * Terminal run summary with elapsed seconds and an ISO settlement timestamp. Older entries may lack
 * the shared content revision.
 */
export interface RecordEntry {
  runId: string;
  contentRevision?: string;
  map: number;
  mode: number;
  difficulty: number;
  modifiers?: number[];
  scaling?: 'open' | 'sync' | 'mentor';
  wave: number;
  seconds: number;
  result: string;
  date: string;
  stats: Report;
}
/**
 * Codex entry keyed by category and catalog index. Its source is a display hint for where players can
 * find it.
 */
export interface Discovery {
  id: string;
  category:
    | 'Weapons'
    | 'Armor'
    | 'Runes'
    | 'Pets'
    | 'Bestiary'
    | 'Bosses'
    | 'Maps'
    | 'Cosmetics'
    | 'Achievements'
    | 'Recipes'
    | 'Uniques'
    | 'Defenses';
  kind: number;
  name: string;
  source: string;
  map: number;
}
/**
 * Chapters cleared by all participants and chapters each can enter. Gaps in older saves can make these
 * sets noncontiguous.
 */
export interface CampaignAccess {
  /** Intersection of victories and enterable chapters for the party. */
  cleared: number[];
  available: number[];
}
/** All enabled filters intersect. Slot IDs use the canonical equipment categories. */
export interface LootRules {
  tiers: number[];
  slots?: number[];
  minLevel?: number;
  maxLevel?: number;
  minQuality?: number;
  maxQuality?: number;
}
/** Personal receipt for one automatic salvage. It never contains an item or seed. */
export interface Recycled {
  name: string;
  level: number;
  tier: number;
  region: number;
  reason: string;
  count: number;
}

/**
 * One player's mutable realm state. Revisions order refreshes. The deck references owned heroes and
 * each gear ID has one location.
 */
export interface Profile {
  id: string;
  code: string;
  name: string;
  realm: Realm;
  season: string;
  revision: number;
  /** The latest seal result remains retrievable after a disconnect. */
  lastUnseal?: string;
  sense?: Sense;
  lootRules?: LootRules;
  /** Current personal stock. The private seed is stripped at every delivery boundary. */
  mira?: { seed?: number; stock: Gear[]; refreshed?: number };
  display?: { item: Gear; price: Cost; pinned: boolean };
  caseDay?: number;
  recycled?: { run: string; items: Recycled[] };
  heroes: Hero[];
  /** Ordered, no holes. */
  deck: string[];
  items: Gear[];
  runes: Rune[];
  pets: Pet[];
  /** Counts by companion index. */
  eggs: number[];
  /** Counts by region index. */
  materials: number[];
  /** Counts by special effect index. */
  effects: number[];
  money: Money;
  home: Home;
  mastery: number;
  masteryXp: number;
  /** Arrays contain experience. See proficiency(xp). */
  weapons: number[];
  defenses: number[];
  /** Mastery practice by weapon ID. Omitted before the first wave fought with one. */
  practice?: number[];
  pity: number[];
  /** Shared account cosmetic IDs, armor indices. */
  cosmetics: number[];
  favorites: number[];
  challenges: Challenge[];
  pinned: string[];
  rerolls: number;
  discovered: string[];
  /** Discoveries across both realms. Never used to advance realm challenges. */
  collection?: string[];
  tracked: string[];
  achievements: string[];
  stats: Record<string, number>;
  records: RecordEntry[];
  bests: Record<string, number>;
  /** Legacy auto-salvage threshold, interpreted only when lootRules is absent. */
  salvage: number;
  /** Legacy threshold retained for save compatibility. All equipment pickups are now explicit. */
  pickup: number;
  /** Desired slot for targeted drops, -1 is any. */
  target: number;
  shop: string;
  /** Defense cores. Absent until the first one comes home. */
  cores?: CoreVault;
}
/** One saved defense core. It has no bonuses until it is opened at the Defense Workshop. */
export interface Core {
  id: string;
  twist: number;
  /** Grade from one through five. */
  grade: number;
  /** Bonus kind and quality in percent of its best value. */
  rolls?: { kind: number; quality: number }[];
}
/** Account-wide cores. `fitted` names the core each defense ID uses. */
export interface CoreVault {
  list: Core[];
  fitted: Record<number, string>;
  shards: number;
}
/**
 * Supported forge verbs. Keep request validation, recipes, quotes and mutations aligned when adding
 * one.
 */
export type CraftOperation =
  | 'upgrade'
  | 'reforge'
  | 'ascend'
  | 'enchant'
  | 'extract'
  | 'imprint'
  | 'unlock'
  | 'masterwork'
  | 'transmog'
  | 'salvage'
  | 'infuse';
/**
 * Forge request for an owned item. Option meanings depend on the operation, and indices refer to the
 * current item state.
 */
export type CraftAction = {
  type: 'craft';
  item: string;
  op: CraftOperation;
  /** Affix index, element, effect ID (imprint), effect index (extract) or appearance. */
  option?: number;
  /** Imprint replacement index. */
  replace?: number;
  /** Explicit single-item confirmation for Legendary or better salvage. */
  confirmTier?: number;
  /** Infusion sacrifice. */
  sacrifice?: string;
};
/**
 * Requested change to one player's profile. The server validates the payload and authorizes station
 * access before applying it.
 */
export type Action =
  | { type: 'unseal'; category: number; band: number; price: number; revision: number }
  | { type: 'vend'; item: string }
  | { type: 'name'; name: string }
  | { type: 'create'; classId: number; name: string; appearance?: Partial<Appearance> }
  | { type: 'appearance'; hero: string; appearance: Partial<Appearance>; name?: string }
  | { type: 'deck'; deck: string[] }
  | { type: 'equip'; hero: string; slot: number; item: string | null }
  | { type: 'loadout'; hero: string; op: 'save' | 'apply' | 'delete'; index: number; name?: string }
  | { type: 'skills'; hero: string; skills: number[] }
  | { type: 'tool'; hero: string; kind: 'ability' | 'defense' | 'ultimate'; slot: number; id: number }
  | { type: 'prestige'; hero: string; confirm: true; attribute?: number }
  | { type: 'attribute'; hero: string; attribute: number }
  | { type: 'favorite'; item: string }
  | { type: 'store'; item: string; location: 'bag' | 'vault' }
  | { type: 'lock'; item: string; affix: number }
  | CraftAction
  | { type: 'socket'; item: string; slot: number; rune: string | null }
  | { type: 'rune'; kind: number }
  | { type: 'fuse'; rune: string; consume: string }
  | { type: 'specialize'; rune: string; spec: number }
  | { type: 'hatch'; kind: number }
  | { type: 'pet'; hero: string; pet: string | null }
  | { type: 'petSkill'; pet: string; skills: number[] }
  | { type: 'petForm'; pet: string; form: FormId }
  | { type: 'petGear'; pet: string; gear?: number; accessory?: number }
  | { type: 'buy'; kind: 'egg' | 'weapon' | 'cosmetic' | 'armor'; id: number }
  | { type: 'home'; theme?: number; light?: number; weather?: number; music?: number }
  | { type: 'room'; room: number }
  | { type: 'decorate'; decor: Omit<Decoration, 'id'> & { id?: string } }
  | { type: 'remove'; id: string }
  | { type: 'map'; map: number }
  | { type: 'track'; id: string }
  | { type: 'challenge'; op: 'claim' | 'pin' | 'reroll'; id: string }
  | { type: 'options'; salvage?: number; target?: number; sense?: Sense }
  | { type: 'restock'; revision: number }
  | { type: 'display'; tier: number; slot: number; weapon?: number; level: number; revision: number }
  | { type: 'pin'; item: string; pinned: boolean }
  | { type: 'purchase'; item: string; revision: number }
  | { type: 'exchange'; from: number; to: number; quantity: number; revision: number }
  | { type: 'lootRules'; rules: LootRules; confirmTier?: number }
  | { type: 'salvage'; items: string[]; revision: number }
  | { type: 'sell'; items: string[]; revision: number; confirmTier?: number }
  | { type: 'shop'; name: string }
  | { type: 'openCore'; id: string }
  | { type: 'breakCores'; ids: string[] }
  | { type: 'rerollCore'; id: string; roll: number }
  | { type: 'fitCore'; defense: number; id: string | null };
/**
 * Public social identity. The player ID, display name and friend code are independent of sign-in
 * credentials.
 */
export interface Person {
  id: string;
  name: string;
  code: string;
}
/**
 * Public roster and headquarters projection. Equipped gear omits private instance references and party
 * restrictions.
 */
export interface Inspection extends Person {
  realm: Realm;
  deck: HeroBuild[];
  /** Equipped items only, private IDs and party restrictions removed. */
  gear: Pick<
    Gear,
    | 'name'
    | 'tier'
    | 'level'
    | 'slot'
    | 'weapon'
    | 'element'
    | 'set'
    | 'unique'
    | 'affixes'
    | 'effects'
    | 'skin'
  >[][];
  home: Home;
  /** For roaming inactive companions. */
  pets: Pick<Pet, 'kind' | 'stage' | 'rare' | 'accessory' | 'form'>[];
  display: HeroBuild[];
  shop: string;
}
/**
 * Proposed gold, gear, rune and material transfers. Instance IDs are resolved against the offering
 * player's inventory.
 */
export interface Offer {
  gold?: number;
  item?: string;
  rune?: string;
  material?: number;
  quantity?: number;
}
/** Preview of one escrow asset. Gold is handled separately and transferred as a balance. */
export type Tradable =
  | { kind: 'gear'; gear: Gear }
  | { kind: 'rune'; rune: Rune }
  | { kind: 'material'; material: number; quantity: number };
/**
 * Two-party escrow with offers and confirmations in party order. Changes invalidate prior
 * confirmations. Expiry is Unix milliseconds.
 */
export interface Trade {
  id: string;
  parties: [Person, Person];
  revision: number;
  offers: [Offer, Offer];
  preview: [Tradable[], Tradable[]];
  confirmed: [boolean, boolean];
  expires: number;
}
/** Buy criteria use catalog IDs. Gear tiers are minimums and material quantities are exact. */
export type Order = {
  kind: 'weapon' | 'armor' | 'rune' | 'material';
  id: number;
  tier?: number;
  quantity?: number;
};
/**
 * A sale or funded buy order in whole gold. Timed sales also carry auction terms. Expiry is Unix
 * milliseconds.
 */
export interface Listing {
  id: string;
  owner: Person;
  price: number;
  sale?: Tradable;
  order?: Order;
  auction?: { reserve: number; bid: number; bidder?: Person };
  shop: string;
  expires: number;
}
/** Anonymous market summary, scoped to one slot, weapon family, tier and level band. */
export interface PriceHint {
  category: string;
  pairs: number;
  median: number;
}
/**
 * Viewer-specific friends, messages, escrow and marketplace data. Message and sale times are Unix
 * milliseconds.
 */
export interface Social {
  friends: Person[];
  incoming: Person[];
  outgoing: Person[];
  blocked: Person[];
  messages: { from: Person; to: Person; body: string; time: number }[];
  trades: Trade[];
  listings: Listing[];
  hints?: PriceHint[];
  history: { name: string; price: number; time: number }[];
}
/**
 * Request involving other players or the market. Offer edits and confirmations carry the expected
 * trade revision.
 */
export type SocialAction =
  | { type: 'request'; code: string }
  | { type: 'accept'; player: string }
  | { type: 'remove'; player: string }
  | { type: 'block'; player: string }
  | { type: 'unblock'; player: string }
  | { type: 'message'; player: string; body: string }
  | { type: 'trade'; player: string }
  | { type: 'offer'; trade: string; revision: number; offer: Offer }
  | { type: 'confirm'; trade: string; revision: number }
  | { type: 'cancel'; trade: string; revision: number }
  | { type: 'list'; offer: Offer; price: number; reserve?: number; hours?: number }
  | { type: 'bid'; listing: string; amount: number }
  | { type: 'order'; order: Order; price: number }
  | { type: 'purchase'; listing: string; offer?: Offer }
  | { type: 'withdraw'; listing: string };
/** One place on a Daily board. Equal times share a rank. It exposes a public name and never an ID. */
export interface DailyPlace {
  rank: number;
  name: string;
  seconds: number;
  you: boolean;
}
/** The fastest places in one audience, plus the viewer's own place even when it falls below them. */
export interface DailyStandings {
  total: number;
  places: DailyPlace[];
  mine?: DailyPlace;
}
/** A Daily board for one UTC day, difficulty and party size, filtered for the viewer. */
export interface DailyRankings {
  day: number;
  difficulty: number;
  party: number;
  /** False for guests, whose results appear only to friends. */
  listed: boolean;
  /** Boards where the viewer already has a time that day, most recent first. */
  played: { difficulty: number; party: number }[];
  friends: DailyStandings;
  everyone: DailyStandings;
}
/** Seconds spent in play, for one player or for everyone together. */
export interface Playtime {
  seconds: number;
  /** One total per UTC day, from oldest to today. */
  days: number[];
  /** UTC day of the first recorded time, absent before any. */
  first?: number;
  /** Days with any time at all. */
  activeDays: number;
  /** Consecutive days up to today, or up to yesterday while today is still empty. */
  streak: number;
  longest?: { day: number; seconds: number };
  /** Longest first. The map is a biome in Open World or an indoor map index in Indoor siege. */
  places: { mode: number; map: number; seconds: number }[];
  /** Indexed by hero class. Earlier missions have no class, so these can add up to less. */
  classes: number[];
}
/** One player's time across both realms beside the anonymous total for every player. */
export interface PlaytimeReport {
  /** UTC day of the last entry in each `days` list. */
  today: number;
  mine: Playtime;
  everyone: Playtime & { players: number; activeThisWeek: number };
}

/** Operations available to a frontier transaction. Simulation supplies validated amounts and
 * the progression implementation resolves them against the locked Eternal profile. */
export interface EstateAccount {
  id: string;
  realm: Realm;
  gold: number;
  regions: number;
  spend(gold: number): void;
  credit(value: {
    gold?: number;
    essence?: number;
    crystals?: number;
    region?: number;
    quantity?: number;
  }): void;
  tool(owner: string, defense: number): { source: HeroBuild; tool: HeroBuild['defenses'][number] };
  trade(region: number, buy: boolean, caravan: boolean): string;
  trophy(boss: number): boolean;
  material(region: number): string;
  use(revision: number, action: Extract<Action, { type: 'store' | 'rune' }>): string;
}
