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
export const players = pgTable('players', {
  id: uuid('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  cosmetics: jsonb('cosmetics').$type<number[]>().notNull(),
  created: created(),
});
export const identities = pgTable(
  'player_identities',
  {
    authId: text('auth_id').primaryKey(),
    player: uuid('player_id')
      .notNull()
      .references(() => players.id),
    convertedTo: text('converted_to'),
    created: created(),
  },
  (t) => [
    uniqueIndex('identity_active')
      .on(t.player)
      .where(sql`${t.convertedTo} is null`),
  ],
);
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
  order: { heroes: string[]; items: string[]; runes: string[]; pets: string[] };
  /** Empty after rollover until the owner elects to enter another season. */
  awaitingEntry?: true;
};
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
export const runs = pgTable('runs', {
  id: uuid('id').primaryKey(),
  realm: text('realm').notNull(),
  season: text('season').notNull(),
  config: jsonb('config').$type<Config & { contentRevision?: string }>().notNull(),
  created: created(),
});
// Queued before attempting a settlement, then removed in the same transaction
// as its receipt. A sequence preserves the order of rolls across restarts.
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
