import type { HeroBuild, Mobility, Stat, Stats, Report } from '../sim/types';

export type Realm = 'eternal' | 'seasonal';
export type Money = { gold: number; essence: number; crystals: number; valor: number };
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
export interface Decoration {
  id: string;
  kind: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  variant: number;
}
export interface Home {
  theme: number;
  light: number;
  weather: number;
  music: number;
  decor: Decoration[];
  rooms: number[];
  secrets: number[];
}
export interface Pet {
  id: string;
  kind: number;
  stage: 0 | 1 | 2;
  xp: number;
  skills: number[];
  gear: number;
  accessory: number;
  rare: boolean;
}
export interface Loadout {
  name: string;
  gear: (string | null)[];
  pet: string | null;
  skills: number[];
  abilities: number[];
  defenses: number[];
  ultimate: number;
}
export interface Hero extends Loadout {
  id: string;
  classId: number;
  appearance: Appearance;
  level: number;
  /** Within current level. */
  xp: number;
  prestige: number;
  loadouts: Loadout[];
}
export interface Affix {
  stat: Stat;
  value: number;
  min: number;
  max: number;
  locked: boolean;
  masterwork: number;
}
export type Location = 'equipped' | 'bag' | 'vault' | 'overflow' | 'season' | 'escrow';
export interface Gear {
  id: string;
  sourceDrop?: string;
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
export interface Cost extends Partial<Money> {
  material?: number;
  quantity?: number;
  consume?: string;
  /** Index into effects, consumed from extracted essences. */
  effect?: number;
}
export interface Skill {
  id: number;
  tree: 'shared' | 'class' | 'ability' | 'defense';
  /** Subtree by class, ability or defense ID, -1 if shared. */
  subject: number;
  branch: string;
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
export interface CampaignAccess {
  /** Intersection of victories and enterable chapters for the party. */
  cleared: number[];
  available: number[];
}
export interface Profile {
  id: string;
  code: string;
  name: string;
  realm: Realm;
  season: string;
  revision: number;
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
  /** -1 disables auto-salvage, otherwise lowest tiers up to this tier inclusive. */
  salvage: number;
  /** Rarity threshold for automatic item pickup, 8 disables. */
  pickup: number;
  /** Desired slot for targeted drops, -1 is any. */
  target: number;
  shop: string;
}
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
export type CraftAction = {
  type: 'craft';
  item: string;
  op: CraftOperation;
  /** Affix index, element, effect ID (imprint), effect index (extract) or appearance. */
  option?: number;
  /** Imprint replacement index. */
  replace?: number;
  /** Infusion sacrifice. */
  sacrifice?: string;
};
export type Action =
  | { type: 'name'; name: string }
  | { type: 'create'; classId: number; name: string; appearance?: Partial<Appearance> }
  | { type: 'appearance'; hero: string; appearance: Partial<Appearance>; name?: string }
  | { type: 'deck'; deck: string[] }
  | { type: 'equip'; hero: string; slot: number; item: string | null }
  | { type: 'loadout'; hero: string; op: 'save' | 'apply' | 'delete'; index: number; name?: string }
  | { type: 'skills'; hero: string; skills: number[] }
  | { type: 'tool'; hero: string; kind: 'ability' | 'defense' | 'ultimate'; slot: number; id: number }
  | { type: 'prestige'; hero: string; confirm: true }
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
  | { type: 'petGear'; pet: string; gear?: number; accessory?: number }
  | { type: 'buy'; kind: 'egg' | 'weapon' | 'cosmetic' | 'armor'; id: number }
  | { type: 'home'; theme?: number; light?: number; weather?: number; music?: number }
  | { type: 'room'; room: number }
  | { type: 'decorate'; decor: Omit<Decoration, 'id'> & { id?: string } }
  | { type: 'remove'; id: string }
  | { type: 'map'; map: number }
  | { type: 'track'; id: string }
  | { type: 'challenge'; op: 'claim' | 'pin' | 'reroll'; id: string }
  | { type: 'options'; salvage?: number; pickup?: number; target?: number }
  | { type: 'shop'; name: string };
export interface Person {
  id: string;
  name: string;
  code: string;
}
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
  pets: Pick<Pet, 'kind' | 'stage' | 'rare' | 'accessory'>[];
  display: HeroBuild[];
  shop: string;
}
export interface Offer {
  gold?: number;
  item?: string;
  rune?: string;
  material?: number;
  quantity?: number;
}
export type Tradable =
  | { kind: 'gear'; gear: Gear }
  | { kind: 'rune'; rune: Rune }
  | { kind: 'material'; material: number; quantity: number };
export interface Trade {
  id: string;
  parties: [Person, Person];
  revision: number;
  offers: [Offer, Offer];
  preview: [Tradable[], Tradable[]];
  confirmed: [boolean, boolean];
  expires: number;
}
export type Order = {
  kind: 'weapon' | 'armor' | 'rune' | 'material';
  id: number;
  tier?: number;
  quantity?: number;
};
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
export interface Social {
  friends: Person[];
  incoming: Person[];
  outgoing: Person[];
  blocked: Person[];
  messages: { from: Person; to: Person; body: string; time: number }[];
  trades: Trade[];
  listings: Listing[];
  history: { name: string; price: number; time: number }[];
}
export type SocialAction =
  | { type: 'request'; code: string }
  | { type: 'accept' | 'remove' | 'block' | 'unblock'; player: string }
  | { type: 'message'; player: string; body: string }
  | { type: 'trade'; player: string }
  | { type: 'offer'; trade: string; revision: number; offer: Offer }
  | { type: 'confirm' | 'cancel'; trade: string; revision: number }
  | { type: 'list'; offer: Offer; price: number; reserve?: number; hours?: number }
  | { type: 'bid'; listing: string; amount: number }
  | { type: 'order'; order: Order; price: number }
  | { type: 'purchase'; listing: string; offer?: Offer }
  | { type: 'withdraw'; listing: string };
