import { weapons, defenses, pets as species } from '../content';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql, type AnyColumn } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool, PoolClient } from 'pg';
import { currencies, fits, effects, regions } from '../progression/catalog';
import { freshProfile, type Source } from '../progression/profile';
import { requireRule } from '../progression/loot';
import { refreshChallenges, updateCollection } from '../progression/collection';
import type { Gear, Profile, Realm, Rune } from '../progression/types';
import * as db from './schema';
import { saveFormat, upgradeProfile, upgrades } from './upgrades';
import { parseId, parseRealm, displayName } from './validation';

/**
 * Bind Drizzle to a PostgreSQL pool or a checked-out client. The caller retains responsibility for
 * closing or releasing the supplied resource.
 */
export const connect = (pool: Pool | PoolClient) => drizzle(pool);
/**
 * Drizzle handle for operations that can open a transaction. Pass the transaction handle down through
 * all writes in a single operation.
 */
export type Database = ReturnType<typeof connect>;
/** Transaction-scoped database handle. Queries using it share locks and commit or roll back together. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
const secureRoll = () => randomInt(0x100000000) / 0x100000000;
/**
 * Capture Unix time in milliseconds once per progression operation and provide fresh UUIDs and random
 * draws in the half-open interval [0, 1).
 */
export const context = (): Source => ({
  now: Date.now(),
  uuid: randomUUID,
  rand: secureRoll,
  merchant: secureRoll,
  crafting: secureRoll,
  cores: secureRoll,
});
/** Project a profile to the player ID, public display name and friend code used in social responses. */
export const person = (p: Pick<Profile, 'id' | 'name' | 'code'>) => ({
  id: p.id,
  name: p.name,
  code: p.code,
});
/**
 * PostgreSQL advisory key shared by ordinary profile transactions and held exclusively through season
 * rollover.
 */
export const seasonLock = 530011;
/**
 * Exclusive advisory key for escrow and social mutations. Acquire it after the season fence and
 * before locking player rows.
 */
export const marketLock = 530012;
/** Transaction advisory key serializing identity creation with guest conversion. */
export const authLock = 530013;
/**
 * Session advisory key held across migration transactions. Release it before returning the client to
 * the pool.
 */
export const schemaLock = 530014;
const newCode = () => randomBytes(5).toString('hex').toUpperCase();
/** Return the active season name or reject the operation if no season is open. */
export async function activeSeason(tx: Tx) {
  const [row] = await tx.select().from(db.seasons).where(eq(db.seasons.active, true));
  requireRule(row, 'No active season.');
  return row.name;
}
/** Operations take the season fence, then market lock when needed, then player
 * rows in stable ID order. No transaction commits before every debit, transfer,
 * receipt and outbox event has been written. */
export async function fence(tx: Tx, market = false) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock_shared(${seasonLock})`);
  if (market) await tx.execute(sql`SELECT pg_advisory_xact_lock(${marketLock})`);
}
/**
 * Validate and deduplicate player UUIDs, then lock rows in stable ID order to prevent opposing trades
 * from deadlocking. Reject missing players.
 */
export async function lockPlayers(tx: Tx, ids: string[]) {
  const keys = [...new Set(ids.map(parseId))];
  const { id, code, name, cosmetics } = db.players;
  const rows = await tx
    .select({ id, code, name, cosmetics })
    .from(db.players)
    .where(inArray(db.players.id, keys))
    .orderBy(asc(db.players.id))
    .for('update');
  requireRule(rows.length === keys.length, 'Player not found.');
  return rows;
}
/**
 * Under the identity lock, resolve an active sign-in or create its player and mapping atomically.
 * Reject converted guests to protect the linked save.
 */
export async function ensureIdentity(tx: Tx, authId: string, name?: string) {
  requireRule(typeof authId === 'string' && authId.length > 0 && authId.length <= 256, 'Invalid identity.');
  const [row] = await tx.select().from(db.identities).where(eq(db.identities.authId, authId));
  if (row) {
    requireRule(!row.convertedTo, 'Guest upgraded. Sign in with the linked account.');
    return row.player;
  }
  const id = randomUUID();
  await tx.insert(db.players).values({ id, code: newCode(), name: displayName(name), cosmetics: [0] });
  await tx.insert(db.identities).values({ player: id, authId });
  return id;
}
/** Match both owner and realm when selecting or updating a player’s private rows. */
export const scope = (table: { owner: AnyColumn; realm: AnyColumn }, owner: string, realm: Realm) =>
  and(eq(table.owner, owner), eq(table.realm, realm));
/**
 * SQL predicate for active membership. Legacy rows count as entered. A closed Seasonal save waits for
 * explicit re-entry before receiving a starter allowance.
 */
export const enteredRealm = sql`coalesce(${db.realms.state}->>'awaitingEntry','false') <> 'true'`;
/**
 * Check a scoped operation receipt inside the transaction that guards the change. A positive result
 * means the mutation already committed.
 */
export async function seen(tx: Tx, owner: string, realm: Realm, operation: string) {
  const [row] = await tx
    .select({ revision: db.receipts.revision })
    .from(db.receipts)
    .where(and(scope(db.receipts, owner, realm), eq(db.receipts.operation, operation)));
  return !!row;
}
/**
 * Write a receipt at the resulting profile revision and enqueue its invalidation in the same
 * transaction. The operation must be unique for this player and realm.
 */
export async function journal(
  tx: Tx,
  p: Profile,
  operation: string,
  kind: string,
  details: Record<string, unknown> = {},
) {
  const common = { owner: p.id, realm: p.realm, operation, kind };
  await tx.insert(db.receipts).values({ ...common, revision: p.revision, details });
  await tx.insert(db.outbox).values({ ...common, id: randomUUID() });
}
type Player = Awaited<ReturnType<typeof lockPlayers>>[number];
type Indexed = { id: string };
const byOrder = <T extends Indexed>(values: T[], ids: string[]) => {
  const lookup = new Map(values.map((v) => [v.id, v]));
  requireRule(
    values.length === ids.length && ids.every((id) => lookup.has(id)),
    'Incomplete ownership records.',
  );
  return ids.map((id) => lookup.get(id)!);
};
function balances(p: Profile) {
  const result: Record<string, number> = { ...p.money };
  for (const field of ['eggs', 'materials', 'effects'] as const)
    p[field].forEach((value, i) => (result[field + '-' + i] = value));
  return result;
}
function snapshot(p: Profile) {
  const {
    id,
    realm,
    code,
    name,
    revision,
    heroes,
    deck,
    items,
    runes,
    money,
    cosmetics,
    pets,
    collection,
    ...state
  } = p;
  return {
    ...state,
    order: {
      heroes: heroes.map((v) => v.id),
      items: items.map((v) => v.id),
      runes: runes.map((v) => v.id),
      pets: pets.map((v) => v.id),
    },
  };
}
function checkBalances(p: Profile, index: Map<string, number>) {
  for (const [key, value] of Object.entries(balances(p)))
    requireRule((index.get(key) ?? 0) === value, 'Inventory and ledger disagree.');
  // A pre-expansion save has no counters for the newly appended IDs.
  // Never truncate an existing balance or infer an unlock from a missing row.
  const counters = { weapons, defenses, effects, eggs: species, materials: regions, pity: regions };
  for (const field of Object.keys(counters) as (keyof typeof counters)[])
    while (p[field].length < counters[field].length) p[field].push(0);
}

/**
 * Reassemble a locked player’s realm in saved order and check balances. Time is Unix milliseconds.
 * Disable initialization for inspection so missing or closed saves fail without creating progress.
 */
export async function readProfile(
  tx: Tx,
  player: Player,
  realm: Realm,
  now: number,
  init = true,
  steps = upgrades,
): Promise<Profile> {
  const { id, name, code, cosmetics } = player;
  parseRealm(realm);
  const rows = await tx.select().from(db.realms).where(eq(db.realms.owner, id));
  // Cosmetics and discoveries span realms. Refuse an incompatible peer
  // before creating, upgrading or modifying either side of the account.
  for (const entry of rows) saveFormat(entry.state, steps);
  const row = rows.find((r) => r.realm === realm);
  const collection = rows.find((r) => r.realm !== realm)?.state.discovered ?? [];
  if (!row) {
    requireRule(init, 'This player has not entered this realm.');
    const season = realm === 'eternal' ? 'eternal' : await activeSeason(tx);
    const p = freshProfile(id, code, name, realm, season, now);
    p.cosmetics = [...cosmetics];
    p.collection = collection;
    updateCollection(p);
    const operation = 'create:' + season;
    await writeProfiles(tx, [{ after: p }], operation, 'create');
    return p;
  }
  const { order, awaitingEntry, format = 1, ...state } = row.state;
  requireRule(!awaitingEntry || init, 'This player has not entered this realm.');
  const heroRows = await tx
    .select()
    .from(db.heroes)
    .where(scope(db.heroes, id, realm));
  const items = await tx
    .select()
    .from(db.inventory)
    .where(scope(db.inventory, id, realm));
  const pets = await tx
    .select()
    .from(db.companions)
    .where(scope(db.companions, id, realm));
  const money = await tx
    .select()
    .from(db.balances)
    .where(scope(db.balances, id, realm));
  const wallet: Profile['money'] = { gold: 0, essence: 0, crystals: 0, valor: 0 };
  const index = new Map(money.map((v) => [v.currency, v.amount]));
  for (const key of currencies) {
    // Existing realms have no shard row. The first grant creates its balance and
    // ledger entry together. Other missing balances still indicate corruption.
    if (key === 'shards' && !index.has(key)) continue;
    requireRule(index.has(key), 'Missing account balance.');
    wallet[key] = index.get(key)!;
  }
  let p: Profile = {
    ...state,
    id,
    realm,
    name,
    code,
    cosmetics: [...cosmetics],
    revision: row.revision,
    collection,
    heroes: byOrder(
      heroRows.map((v) => v.data),
      order.heroes,
    ),
    deck: heroRows
      .filter((v) => v.slot !== null)
      .sort((a, b) => a.slot! - b.slot!)
      .map((v) => v.id),
    items: byOrder(
      items.filter((v) => v.kind === 'gear').map((v) => v.data as Gear),
      order.items,
    ),
    runes: byOrder(
      items.filter((v) => v.kind === 'rune').map((v) => v.data as Rune),
      order.runes,
    ),
    pets: byOrder(
      pets.map((v) => v.data),
      order.pets,
    ),
    money: wallet,
  };
  const latest = steps.length + 1;
  if (format < latest) {
    const before = p;
    p = upgradeProfile(p, format, steps);
    await writeProfiles(
      tx,
      [{ before, after: p, awaitingEntry, upgradeTo: latest }],
      'upgrade:' + p.season + ':' + latest,
      'upgrade',
      { from: format, to: latest },
    );
  }
  checkBalances(p, index);
  if (awaitingEntry) {
    requireRule(
      realm === 'seasonal' &&
        !p.heroes.length &&
        !p.items.length &&
        !p.pets.length &&
        !p.runes.length &&
        Object.values(balances(p)).every((value) => value === 0),
      'Closed season still has untransferred progress.',
    );
    const season = await activeSeason(tx);
    const next = freshProfile(id, code, name, realm, season, now);
    next.cosmetics = [...cosmetics];
    next.collection = collection;
    await writeProfiles(tx, [{ before: p, after: next }], 'create:' + season, 'create');
    return next;
  }
  refreshChallenges(p, now);
  updateCollection(p);
  return p;
}
/**
 * Lock distinct players in stable order, then load or initialize their realm saves at one Unix time
 * in milliseconds. Results follow caller order and repeated IDs share a profile.
 */
export async function openProfiles(tx: Tx, ids: string[], realm: Realm, now: number) {
  const players = await lockPlayers(tx, ids);
  const profiles = new Map<string, Profile>();
  for (const player of players) profiles.set(player.id, await readProfile(tx, player, realm, now));
  return ids.map((id) => profiles.get(id)!);
}
interface Change {
  before?: Profile;
  after: Profile;
  awaitingEntry?: true;
  upgradeTo?: number;
}
type RowSet = {
  heroes: (typeof db.heroes.$inferInsert)[];
  inventory: (typeof db.inventory.$inferInsert)[];
  companions: (typeof db.companions.$inferInsert)[];
};
function normalise(p: Profile): RowSet {
  const key = { owner: p.id, realm: p.realm };
  const ids = new Set<string>();
  const parents = new Map<string, { parent: string; slot: number }>();
  const petOwners = new Map<string, string>();
  const register = (id: string) => {
    requireRule(!ids.has(id), 'Duplicate instance.');
    ids.add(id);
  };
  const attach = (id: string, parent: string, slot: number) => {
    requireRule(!parents.has(id), 'Equipment is already in use.');
    parents.set(id, { parent, slot });
  };
  const gear = new Map(p.items.map((i) => [i.id, i]));
  const rune = new Map(p.runes.map((i) => [i.id, i]));
  requireRule(
    p.deck.length <= 4 &&
      new Set(p.deck).size === p.deck.length &&
      p.deck.every((id) => p.heroes.some((h) => h.id === id)),
    'Invalid deck.',
  );
  const heroes = p.heroes.map((h) => {
    register(h.id);
    requireRule(h.gear.length === 16, 'Invalid equipment layout.');
    h.gear.forEach((id, slot) => {
      if (!id) return;
      const g = gear.get(id);
      requireRule(g && fits(g, slot) && g.location === 'equipped', 'Missing equipped item.');
      attach(id, h.id, slot);
    });
    if (h.pet) {
      requireRule(
        p.pets.some((pet) => pet.id === h.pet) && !petOwners.has(h.pet),
        'Missing or duplicate companion.',
      );
      petOwners.set(h.pet, h.id);
    }
    const slot = p.deck.indexOf(h.id);
    return { ...key, id: h.id, slot: slot < 0 ? null : slot, data: h };
  });
  const inventory: RowSet['inventory'] = p.items.map((i) => {
    register(i.id);
    const location = parents.get(i.id);
    requireRule(!!location === (i.location === 'equipped'), 'Equipped item has no owner.');
    i.sockets.forEach((id, slot) => {
      if (!id) return;
      requireRule(rune.has(id) && !rune.get(id)!.escrow && i.location !== 'escrow', 'Missing socketed rune.');
      attach(id, i.id, slot);
    });
    return { ...key, id: i.id, kind: 'gear', location: i.location, ...location, data: i };
  });
  for (const r of p.runes) {
    register(r.id);
    const link = parents.get(r.id);
    inventory.push({
      ...key,
      id: r.id,
      kind: 'rune',
      location: r.escrow ? 'escrow' : link ? 'socket' : 'bag',
      ...link,
      data: r,
    });
  }
  const companions = p.pets.map((pet) => {
    register(pet.id);
    return { ...key, id: pet.id, hero: petOwners.get(pet.id) ?? null, data: pet };
  });
  return { heroes, inventory, companions };
}
// Full upgrades and rollovers can exceed PostgreSQL's parameter count
// limit. The widest instance row binds eight values.
function* batches<T>(rows: T[]) {
  const size = 1000;
  for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}

function diff<T extends Indexed>(previous: Indexed[], next: T[], rewrite = false) {
  if (rewrite) return { remove: previous.map((v) => v.id), insert: next };
  const before = new Map(previous.map((v) => [v.id, JSON.stringify(v)]));
  const insert = next.filter((v) => {
    if (before.get(v.id) === JSON.stringify(v)) {
      before.delete(v.id);
      return false;
    }
    return true;
  });
  return { remove: [...before.keys()], insert };
}
async function collectInstances(
  tx: Tx,
  pending: RowSet,
  p: Profile,
  before: Profile | undefined,
  rewrite: boolean,
) {
  // Older payloads may lack fields that current equipment validation
  // needs. For a full rewrite only their original IDs are needed.
  const prev = !before
    ? { heroes: [], inventory: [], companions: [] }
    : rewrite
      ? { heroes: before.heroes, inventory: [...before.items, ...before.runes], companions: before.pets }
      : normalise(before);
  const next = normalise(p);
  const hero = diff(prev.heroes, next.heroes, rewrite);
  const inventory = diff(prev.inventory, next.inventory, rewrite);
  const pets = diff(prev.companions, next.companions, rewrite);
  const owner = p.id,
    realm = p.realm;
  for (const removed of batches(hero.remove))
    await tx.delete(db.heroes).where(and(scope(db.heroes, owner, realm), inArray(db.heroes.id, removed)));
  for (const removed of batches(inventory.remove))
    await tx
      .delete(db.inventory)
      .where(and(scope(db.inventory, owner, realm), inArray(db.inventory.id, removed)));
  for (const removed of batches(pets.remove))
    await tx
      .delete(db.companions)
      .where(and(scope(db.companions, owner, realm), inArray(db.companions.id, removed)));
  for (const row of hero.insert) pending.heroes.push(row);
  for (const row of inventory.insert) pending.inventory.push(row);
  for (const row of pets.insert) pending.companions.push(row);
}

/** Delete changed locations on both sides before inserting either side. Each
 * row retains its UUID. Ordinary saves skip unchanged payloads. Format
 * changes rewrite every owned JSON row before the transaction commits. */
export async function writeProfiles(
  tx: Tx,
  changes: Change[],
  operation: string,
  kind: string,
  details: Record<string, unknown> = {},
) {
  const pending: RowSet = { heroes: [], inventory: [], companions: [] };
  for (const { before, after: p, awaitingEntry, upgradeTo } of changes) {
    updateCollection(p);
    await collectInstances(tx, pending, p, before, upgradeTo !== undefined);
    const owner = p.id,
      realm = p.realm;
    p.revision = (before?.revision ?? 0) + 1;
    const state: db.ProgressState = { ...snapshot(p), format: upgradeTo ?? upgrades.length + 1 };
    if (awaitingEntry) state.awaitingEntry = true;
    await tx
      .insert(db.realms)
      .values({ owner, realm, state, revision: p.revision })
      .onConflictDoUpdate({
        target: [db.realms.owner, db.realms.realm],
        set: { state, revision: p.revision },
      });
    if (!before || p.name !== before.name || p.cosmetics.length !== before.cosmetics.length) {
      await tx
        .update(db.players)
        .set({ name: p.name, cosmetics: p.cosmetics })
        .where(eq(db.players.id, owner));
    }
    const old = before ? balances(before) : {};
    const changed = Object.entries(balances(p)).filter(
      ([currency, n]) =>
        n !== (old[currency] ?? 0) || (!before && currencies.includes(currency as keyof Profile['money'])),
    );
    if (changed.length) {
      const amounts = changed.map(([currency, amount]) => {
        requireRule(Number.isSafeInteger(amount) && amount >= 0, 'Invalid permanent balance.');
        return { owner, realm, currency, amount };
      });
      await tx
        .insert(db.balances)
        .values(amounts)
        .onConflictDoUpdate({
          target: [db.balances.owner, db.balances.realm, db.balances.currency],
          set: { amount: sql`excluded.amount` },
        });
      await tx.insert(db.ledger).values(
        amounts.map(({ currency, amount }) => ({
          owner,
          realm,
          currency,
          operation,
          change: amount - (old[currency] ?? 0),
          balance: amount,
        })),
      );
    }
    await journal(tx, p, operation, kind, details);
  }
  for (const rows of batches(pending.heroes)) await tx.insert(db.heroes).values(rows);
  for (const rows of batches(pending.inventory)) await tx.insert(db.inventory).values(rows);
  for (const rows of batches(pending.companions)) await tx.insert(db.companions).values(rows);
}
