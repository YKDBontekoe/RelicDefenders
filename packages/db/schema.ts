import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Gear, Hero, Listing, Pet, Profile, Rune, Trade } from '../progression/types';
import type { Config, Reward } from '../sim/types';

const created = () => timestamp('created_at', { withTimezone: true }).defaultNow().notNull();
/**
 * Account-wide player identity shared by both realms. The unique friend code and public name are
 * independent of sign-in credentials.
 */
export const players = pgTable(
  'players',
  {
    id: uuid('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    cosmetics: jsonb('cosmetics').$type<number[]>().notNull(),
    created: created(),
    lastPatch: integer('last_patch').default(0).notNull(),
  },
  (t) => [check('player_last_patch_nonnegative', sql`${t.lastPatch} >= 0`)],
);
/**
 * Maps authentication IDs to persistent players. Converted guests retain a link record while a
 * partial unique index permits only one active identity per player.
 */
export const identities = pgTable(
  'player_identities',
  {
    authId: text('auth_id').primaryKey(),
    player: uuid('player_id')
      .notNull()
      .references(() => players.id),
    convertedTo: text('converted_to'),
    /** Set once a registered login is confirmed. Guests stay off public rankings. */
    linked: boolean('linked').default(false).notNull(),
    created: created(),
  },
  (t) => [
    uniqueIndex('identity_active')
      .on(t.player)
      .where(sql`${t.convertedTo} is null`),
  ],
);
/**
 * Season names remain available for rollover history. The partial unique index permits at most one
 * active season.
 */
export const seasons = pgTable(
  'seasons',
  {
    name: text('name').primaryKey(),
    active: boolean('active').notNull(),
    created: created(),
  },
  (t) => [
    uniqueIndex('one_season')
      .on(t.active)
      .where(sql`${t.active}`),
  ],
);
const owner = () =>
  uuid('owner')
    .notNull()
    .references(() => players.id);
const scope = () => ({ owner: owner(), realm: text('realm').notNull() });
/**
 * Realm JSON stored alongside normalized entities. Ordered ID lists restore the display order
 * independently of database row order.
 */
export type ProgressState = Omit<
  Profile,
  | 'id'
  | 'realm'
  | 'code'
  | 'name'
  | 'revision'
  | 'heroes'
  | 'deck'
  | 'items'
  | 'runes'
  | 'money'
  | 'cosmetics'
  | 'pets'
> & {
  /** Missing on legacy saves. This version covers every realm-owned JSON payload. */
  format?: number;
  order: { heroes: string[]; items: string[]; runes: string[]; pets: string[] };
  /** Empty after rollover until the owner elects to enter another season. */
  awaitingEntry?: true;
};
/**
 * One save revision and state document per owner and realm. Entity and balance rows reference this
 * composite key.
 */
export const realms = pgTable(
  'realm_memberships',
  {
    ...scope(),
    revision: integer('revision').notNull(),
    state: jsonb('state').$type<ProgressState>().notNull(),
    created: created(),
  },
  (t) => [
    primaryKey({ columns: [t.owner, t.realm] }),
    check('realm_name', sql`${t.realm} in ('eternal','seasonal')`),
  ],
);
const fk = (fields: { owner: AnyPgColumn; realm: AnyPgColumn }) =>
  foreignKey({ columns: [fields.owner, fields.realm], foreignColumns: [realms.owner, realms.realm] });
/**
 * Hero instances with optional active deck positions. Slots zero through three are unique within each
 * player’s realm.
 */
export const heroes = pgTable(
  'heroes',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    slot: integer('deck_slot'),
    data: jsonb('data').$type<Hero>().notNull(),
  },
  (t) => [
    fk(t),
    uniqueIndex('deck_order').on(t.owner, t.realm, t.slot),
    check('deck_size', sql`${t.slot} between 0 and 3`),
  ],
);
/**
 * One row per gear or rune instance. Equipped gear and socketed runes require a unique parent and
 * slot. Escrow remains owned until a transfer commits.
 */
export const inventory = pgTable(
  'item_instances',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    kind: text('kind').notNull(),
    location: text('location').notNull(),
    parent: uuid('parent'),
    slot: integer('slot'),
    data: jsonb('data').$type<Gear | Rune>().notNull(),
  },
  (t) => [
    fk(t),
    index('inventory_owner').on(t.owner, t.realm),
    uniqueIndex('slot_occupant').on(t.parent, t.slot),
    check('item_kind', sql`${t.kind} in ('gear','rune')`),
    check(
      'item_location',
      sql`${t.location} in ('equipped','bag','vault','overflow','season','escrow','socket')`,
    ),
    check(
      'item_slot',
      sql`(${t.location} in ('equipped','socket') and ${t.parent} is not null and ${t.slot} is not null and ${t.slot} between 0 and 15) or (${t.location} not in ('equipped','socket') and ${t.parent} is null and ${t.slot} is null)`,
    ),
  ],
);
/**
 * Companion instances scoped to a save. A nullable hero reference allows at most one active companion
 * for each hero.
 */
export const companions = pgTable(
  'companions',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    hero: uuid('hero'),
    data: jsonb('data').$type<Pet>().notNull(),
  },
  (t) => [fk(t), index('companion_owner').on(t.owner, t.realm), uniqueIndex('active_pet').on(t.hero)],
);
/**
 * Current wallet and stack counts by owner, realm and currency key. Values must be nonnegative safe
 * integers.
 */
export const balances = pgTable(
  'balances',
  {
    ...scope(),
    currency: text('currency').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
  },
  (t) => [
    fk(t),
    primaryKey({ columns: [t.owner, t.realm, t.currency] }),
    check('balance_positive', sql`${t.amount} between 0 and 9007199254740991`),
  ],
);
/**
 * Signed currency changes and resulting balances. Each operation can write at most one entry per
 * owner, realm and currency.
 */
export const ledger = pgTable(
  'ledger_entries',
  {
    ...scope(),
    operation: text('operation').notNull(),
    currency: text('currency').notNull(),
    change: bigint('change', { mode: 'number' }).notNull(),
    balance: bigint('balance', { mode: 'number' }).notNull(),
    created: created(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.realm, t.operation, t.currency] })],
);
/**
 * Committed operation IDs and resulting profile revisions. Retry checks use the owner and realm as
 * part of the idempotency key.
 */
export const receipts = pgTable(
  'receipts',
  {
    ...scope(),
    operation: text('operation').notNull(),
    revision: integer('revision').notNull(),
    kind: text('kind').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull(),
    created: created(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.realm, t.operation] })],
);
/** Older manifests did not record the gameplay revision. Keep their saved
 * JSON readable without assigning them the version running during recovery. */
export type RecordedReward = Reward & { contentRevision?: string };
/**
 * Original mission configuration keyed by run ID. Settlement checks the stored realm and season
 * before accepting another checkpoint.
 */
export const runs = pgTable('runs', {
  id: uuid('id').primaryKey(),
  realm: text('realm').notNull(),
  season: text('season').notNull(),
  config: jsonb('config').$type<Config & { contentRevision?: string }>().notNull(),
  created: created(),
});
/**
 * Durable queue of original reward rolls. Sequence preserves replay order, and settlement removes the
 * row in the same transaction as the receipt.
 */
export const pendingRewards = pgTable(
  'pending_rewards',
  {
    sequence: bigint('sequence', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    ...scope(),
    season: text('season').notNull(),
    run: uuid('run_id').notNull(),
    checkpoint: text('checkpoint').notNull(),
    reward: jsonb('reward').$type<RecordedReward>().notNull(),
    created: created(),
  },
  (t) => [
    uniqueIndex('pending_reward_once').on(t.owner, t.realm, t.run, t.checkpoint),
    check('pending_reward_realm', sql`${t.realm} in ('eternal', 'seasonal')`),
  ],
);
/**
 * Committed reward manifests keyed by owner, realm, run and checkpoint. Distinct players in a party
 * settle independently.
 */
export const checkpoints = pgTable(
  'checkpoints',
  {
    ...scope(),
    run: uuid('run_id')
      .notNull()
      .references(() => runs.id),
    checkpoint: text('checkpoint').notNull(),
    reward: jsonb('reward').$type<RecordedReward>().notNull(),
    created: created(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.realm, t.run, t.checkpoint] })],
);
/**
 * Records which checkpoint consumed each drop. The key excludes the checkpoint so a later grant
 * cannot claim the same drop again in that run.
 */
export const claims = pgTable(
  'drop_claims',
  {
    ...scope(),
    run: uuid('run_id')
      .notNull()
      .references(() => runs.id),
    drop: text('drop_id').notNull(),
    checkpoint: text('checkpoint').notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.realm, t.run, t.drop] })],
);
/**
 * Directed account-wide requests, accepted friendships and blocks. Check both directions before
 * exposing information about a peer.
 */
export const relations = pgTable(
  'friend_edges',
  {
    owner: owner(),
    target: uuid('target')
      .notNull()
      .references(() => players.id),
    state: text('state').notNull(),
    created: created(),
  },
  (t) => [
    primaryKey({ columns: [t.owner, t.target] }),
    index('friends_target').on(t.target),
    check(
      'friend_state',
      sql`${t.state} in ('requested','accepted','blocked') and ${t.owner} <> ${t.target}`,
    ),
  ],
);
/**
 * Private account messages across realms. Owner is the sender. Inbox and sent indexes support
 * retrieval by participant and creation time.
 */
export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey(),
    owner: owner(),
    target: uuid('target')
      .notNull()
      .references(() => players.id),
    body: text('body').notNull(),
    created: created(),
  },
  (t) => [index('inbox').on(t.target, t.created), index('sent').on(t.owner, t.created)],
);
/**
 * Active two-player offers and their expiry times. The stored offer revision protects confirmations
 * from intervening edits.
 */
export const trades = pgTable(
  'trade_sessions',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    target: uuid('target')
      .notNull()
      .references(() => players.id),
    data: jsonb('data').$type<Trade>().notNull(),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (t) => [index('active_trade').on(t.owner, t.target, t.realm), index('trade_expiry').on(t.expires)],
);
/**
 * Live sales, auctions and buy orders by realm. The indexed expiration time lets idle polls test
 * whether settlement needs the market lock.
 */
export const listings = pgTable(
  'market_listings',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    data: jsonb('data').$type<Listing>().notNull(),
    expires: timestamp('expires', { withTimezone: true }).notNull(),
  },
  (t) => [index('market_owner').on(t.owner, t.realm), index('market_expiry').on(t.expires)],
);
/**
 * Completed market and trade history, including fees and original terms. Public price queries must
 * omit party IDs and private offer details.
 */
export const transfers = pgTable(
  'transfers',
  {
    ...scope(),
    id: uuid('id').primaryKey(),
    target: uuid('target')
      .notNull()
      .references(() => players.id),
    season: text('season').notNull(),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    fee: integer('fee').notNull(),
    details: jsonb('details').$type<Listing | Trade>().notNull(),
    created: created(),
  },
  (t) => [index('market_history').on(t.realm, t.season, t.created)],
);
/**
 * One transfer record per owner and closing season. The details retain the original home design even
 * when Eternal already has furnishings.
 */
export const rollovers = pgTable(
  'season_transfers',
  {
    owner: owner(),
    season: text('season').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull(),
    created: created(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.season] })],
);
/**
 * Profile invalidations written with operation receipts. Unpublished rows survive restart so online
 * seats can reload committed changes.
 */
export const outbox = pgTable(
  'game_outbox',
  {
    id: uuid('id').primaryKey(),
    ...scope(),
    operation: text('operation').notNull(),
    kind: text('kind').notNull(),
    created: created(),
    published: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('one_event').on(t.owner, t.realm, t.operation),
    index('pending_events').on(t.published),
  ],
);
/**
 * Each player's fastest Daily clear per UTC day, difficulty and party size. Written with the reward
 * settlement, so a replayed checkpoint cannot add or change a result.
 */
export const dailyScores = pgTable(
  'daily_scores',
  {
    ...scope(),
    season: text('season').notNull(),
    day: integer('day').notNull(),
    difficulty: integer('difficulty').notNull(),
    party: integer('party').notNull(),
    seconds: integer('seconds').notNull(),
    run: uuid('run_id')
      .notNull()
      .references(() => runs.id),
    created: created(),
  },
  (t) => [
    primaryKey({ columns: [t.owner, t.realm, t.season, t.day, t.difficulty, t.party] }),
    index('daily_board').on(t.realm, t.season, t.day, t.difficulty, t.party, t.seconds),
    index('daily_expiry').on(t.day),
    check('daily_realm', sql`${t.realm} in ('eternal','seasonal')`),
    check('daily_party', sql`${t.party} between 1 and 4`),
    check('daily_seconds', sql`${t.seconds} > 0`),
  ],
);
/**
 * Seconds a player spent in rooms, per UTC day, activity, battlefield and hero class across both
 * realms. Class −1 marks time from before classes were recorded. Lifetime totals are sums, so keep
 * every row.
 */
export const playtime = pgTable(
  'playtime',
  {
    owner: uuid('owner')
      .notNull()
      .references(() => players.id),
    day: integer('day').notNull(),
    mode: integer('mode').notNull(),
    map: integer('map').notNull(),
    hero: integer('hero').notNull(),
    seconds: integer('seconds').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.owner, t.day, t.mode, t.map, t.hero] }),
    check('playtime_seconds', sql`${t.seconds} > 0`),
  ],
);

/** One shared generator. Never reseed an existing world on process startup. */
export const frontierWorld = pgTable(
  'frontier_world',
  {
    id: integer('id').primaryKey(),
    seed: bigint('seed', { mode: 'number' }).notNull(),
    version: integer('version').notNull(),
  },
  (t) => [check('one_frontier', sql`${t.id}=1`)],
);

/** A player owns one optional claim and one resumable battle. Coordinates index dormant estates. */
export const estates = pgTable(
  'frontier_estates',
  {
    owner: uuid('owner')
      .primaryKey()
      .references(() => players.id),
    revision: integer('revision').notNull(),
    state: jsonb('state').$type<import('../content/frontier/estate').Estate>().notNull(),
    x: integer('x'),
    z: integer('z'),
    until: bigint('ruins_until', { mode: 'number' }),
    siege: uuid('siege'),
    battle: jsonb('battle').$type<import('../sim/types').BattleSave>(),
  },
  (t) => [
    index('frontier_area')
      .on(t.x, t.z)
      .where(sql`${t.x} is not null`),
    uniqueIndex('frontier_active')
      .on(t.siege)
      .where(sql`${t.siege} is not null`),
    check('frontier_location', sql`(${t.x} is null)=(${t.z} is null)`),
    check('frontier_battle', sql`(${t.siege} is null)=(${t.battle} is null)`),
  ],
);

/** Permanent architecture awards are independent of a helper's own loaded estate. */
export const frontierUnlocks = pgTable(
  'frontier_unlocks',
  {
    owner: uuid('owner')
      .notNull()
      .references(() => players.id),
    plan: text('plan').$type<import('../content/frontier/rules').PartKind>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.owner, t.plan] })],
);
