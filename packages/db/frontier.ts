import { randomInt } from 'node:crypto';
import { and, between, eq, gt, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { checkLand, field, type Cell } from '../content/frontier/land';
import { openLand, surveyRules } from '../content/frontier/survey';
import { ModeId } from '../content/ids';
import { castleRules } from '../content/frontier/rules';
import { emptyEstate, type Estate } from '../content/frontier/estate';
import type { FrontierSave, BattleSave, FieldGrant } from '../sim/types';
import type { Profile } from '../progression/types';
import { requireRule } from '../progression/loot';
import {
  context,
  fence,
  journal,
  openProfiles,
  seen,
  writeProfiles,
  type Database,
  type Tx,
} from './storage';
import { committed, type EconomyObserver } from './economy';
import { estates, frontierUnlocks, frontierWorld, players } from './schema';
import { parseId } from './validation';
import { recordGrant } from './settlement';

/** A validated server action, never a browser request. Only the server can supply the mutation. */
export interface EstateChange {
  owner: string;
  request: string;
  revision: number;
  kind: string;
  territory?: boolean;
  run?: string;
  grants?: FieldGrant[];
  apply: (
    profile: Profile,
    now: number,
    source: ReturnType<typeof context>,
  ) => { estate: Estate; battle?: BattleSave };
}

const territoryLock = 530015;
const live = (now: number) => or(isNull(estates.until), gt(estates.until, now));
// Travelers move continuously. Territory centers and the indexed columns are
// integers, so retain every whole metre inside the requested closed interval.
function within(at: Cell, radius: number, now: number) {
  return and(
    live(now),
    between(estates.x, Math.ceil(at.x - radius), Math.floor(at.x + radius)),
    between(estates.z, Math.ceil(at.z - radius), Math.floor(at.z + radius)),
  );
}
function envelope(row: typeof estates.$inferSelect, name: string): FrontierSave {
  const { state: estate, owner, battle } = row;
  requireRule(estate.format === 1 && estate.revision === row.revision, 'Unsupported castle save.');
  requireRule(
    !battle || (battle.format === 1 && battle.id === row.siege && battle.owner === owner && estate.castle),
    'Unsupported battle checkpoint.',
  );
  requireRule(!estate.castle || estate.castle.owner === owner, 'Castle owner mismatch.');
  return { owner, name, estate, ...(battle ? { battle } : {}) };
}

function columns({ estate, battle }: Pick<FrontierSave, 'estate' | 'battle'>) {
  const at = estate.castle ?? estate.ruins;
  return {
    revision: estate.revision,
    state: estate,
    x: at?.x ?? null,
    z: at?.z ?? null,
    until: at?.ruinsUntil ?? null,
    siege: battle?.id ?? null,
    battle: battle ?? null,
  };
}

async function clearTerritory(tx: Tx, owner: string, at: Cell, now: number) {
  const radius = castleRules.reserve * 2;
  const rows = await tx
    .select({ x: estates.x, z: estates.z })
    .from(estates)
    .where(and(ne(estates.owner, owner), within(at, radius, now)));
  requireRule(
    !rows.some((row) => Math.hypot(row.x! - at.x, row.z! - at.z) < radius),
    'This land is already reserved.',
  );
}

function validateRecipients(
  { kind, owner, run }: EstateChange,
  grants: FieldGrant[],
  ids: string[],
  stored: typeof estates.$inferSelect | undefined,
  estate: Estate,
  battle?: BattleSave,
) {
  requireRule(
    kind === 'secure' &&
      !battle &&
      estate.castle &&
      stored &&
      stored.siege === run &&
      run &&
      grants.length === ids.length &&
      grants[0].reward.playerId === owner &&
      new Set(grants.map((g) => g.reward.playerId)).size === grants.length,
    'Invalid siege settlement.',
  );
  const admitted = new Set(stored.battle!.defenders.map((d) => d.hero.id));
  requireRule(
    ids.every((id) => admitted.has(id)),
    'Unregistered defender.',
  );
}
async function pay(
  tx: Tx,
  profiles: Profile[],
  grants: FieldGrant[],
  ctx: ReturnType<typeof context>,
  run?: string,
) {
  for (const { reward, plans } of grants) {
    const recipient = profiles.find((p) => p.id === reward.playerId);
    requireRule(
      recipient &&
        reward.config.mode === ModeId.Frontier &&
        reward.config.runId === run &&
        reward.key === 'castle' &&
        reward.result === 'checkpoint',
      'Invalid settlement recipient.',
    );
    await recordGrant(tx, recipient, reward, ctx);
    if (plans.length)
      await tx
        .insert(frontierUnlocks)
        .values(plans.map((plan) => ({ owner: recipient.id, plan })))
        .onConflictDoNothing();
  }
}

/** Durable world index and transactions. The Node game process owns active copies between writes. */
export class FrontierStore {
  constructor(
    private readonly db: Database,
    private readonly observe?: EconomyObserver,
  ) {}
  async land() {
    await this.db
      .insert(frontierWorld)
      .values({ id: 1, version: field.version, seed: randomInt(0x100000000) })
      .onConflictDoNothing();
    const [row] = await this.db.select().from(frontierWorld).where(eq(frontierWorld.id, 1));
    return checkLand({ seed: row.seed, version: row.version });
  }
  async personal(owner: string) {
    const [row] = await this.db
      .select({ entry: estates, name: players.name })
      .from(players)
      .leftJoin(estates, eq(players.id, estates.owner))
      .where(eq(players.id, parseId(owner)));
    requireRule(row, 'Player unavailable.');
    const save: FrontierSave = row.entry
      ? envelope(row.entry, row.name)
      : { owner, name: row.name, estate: emptyEstate() };
    const awards = await this.db.select().from(frontierUnlocks).where(eq(frontierUnlocks.owner, owner));
    save.estate.rewards = [...new Set([...save.estate.rewards, ...awards.map((x) => x.plan)])];
    return save;
  }
  /** Only the suggested anchor leaves this query. It does not expose a neighborhood
   * directory, load castles into memory, write an estate or reserve a plot. */
  async survey(seed: number, from: Cell, now = Date.now()) {
    const reach = surveyRules.range + castleRules.reserve * 2 + surveyRules.margin + 1;
    const occupied = await this.db
      .select({ x: estates.x, z: estates.z })
      .from(estates)
      .where(within(from, reach, now));
    return openLand(
      seed,
      from,
      occupied.map((q) => ({ x: q.x!, z: q.z! })),
    );
  }
  /** Range queries load just occupied territory. No global castle scan when someone travels. */
  async nearby(at: Cell, radius: number, now = Date.now()) {
    const rows = await this.db
      .select({ entry: estates, name: players.name })
      .from(estates)
      .innerJoin(players, eq(players.id, estates.owner))
      .where(within(at, radius, now));
    return rows.map(({ entry, name }) => envelope(entry, name));
  }
  async battles() {
    const rows = await this.db
      .select({ entry: estates, name: players.name })
      .from(estates)
      .innerJoin(players, eq(players.id, estates.owner))
      .where(isNotNull(estates.siege));
    return rows.map(({ entry, name }) => envelope(entry, name));
  }
  /** Checkpoints do not advance purchase quotes. An older copy cannot resurrect a settled battle. */
  async checkpoint(save: FrontierSave) {
    requireRule(save.battle, 'A siege checkpoint needs a live siege.');
    const rows = await this.db
      .update(estates)
      .set(columns(save))
      .where(
        and(
          eq(estates.owner, save.owner),
          eq(estates.revision, save.estate.revision),
          eq(estates.siege, save.battle.id),
        ),
      )
      .returning({ id: estates.owner });
    return rows.length === 1;
  }
  /** Store only the last safe position. Never overwrite an economic transaction or a live battle. */
  async position(owner: string, pos: Cell) {
    const state = emptyEstate();
    state.position = pos;
    await this.db
      .insert(estates)
      .values({ owner, ...columns({ estate: state }) })
      .onConflictDoUpdate({
        target: estates.owner,
        set: { state: sql`jsonb_set(${estates.state},'{position}',${JSON.stringify(pos)}::jsonb)` },
        setWhere: isNull(estates.siege),
      });
  }
  async change(change: EstateChange) {
    const { owner, request, kind, territory, grants = [], revision, run } = change;
    const operation = 'frontier:' + parseId(request);
    const ids = [...new Set([owner, ...grants.map((g) => g.reward.playerId)])];
    const results = await this.db.transaction(async (tx) => {
      await fence(tx);
      if (territory) await tx.execute(sql`SELECT pg_advisory_xact_lock(${territoryLock})`);
      const ctx = context(),
        profiles = await openProfiles(tx, ids, 'eternal', ctx.now);
      const [stored] = await tx.select().from(estates).where(eq(estates.owner, owner)).for('update');
      if (await seen(tx, owner, 'eternal', operation)) {
        requireRule(stored, 'Missing castle receipt.');
        return { duplicate: true, profiles, save: envelope(stored, profiles[0].name) };
      }
      requireRule((stored?.revision ?? 0) === revision, 'The castle changed. Check the latest cost.');
      if (stored) envelope(stored, profiles[0].name);
      const before = profiles.map((p) => structuredClone(p));
      const { estate, battle } = change.apply(profiles[0], ctx.now, ctx);
      requireRule(estate.revision === revision, 'Stale castle revision.');
      requireRule(!battle || (battle.owner === owner && estate.castle), 'Missing battle owner.');
      const at = estate.castle ?? estate.ruins;
      if (at)
        requireRule(
          at.owner === owner && Number.isInteger(at.x) && Number.isInteger(at.z),
          'Invalid castle anchor.',
        );
      // Reclaiming a plot can leave its coordinates unchanged. The reservation may
      // have expired and another player may have won the land since the last scan.
      if (at && (territory || at.x !== stored?.x || at.z !== stored.z)) {
        requireRule(territory, 'Territory must be reserved first.');
        await clearTerritory(tx, owner, at, ctx.now);
      }
      if (stored?.siege && stored.siege !== battle?.id)
        requireRule(!battle && run === stored.siege, 'This siege is still in progress.');
      if (grants.length) {
        validateRecipients(change, grants, ids, stored, estate, battle);
        await pay(tx, profiles, grants, ctx, run);
      }
      estate.revision++;
      const save: FrontierSave = { owner, name: profiles[0].name, estate, battle };
      const next = columns(save);
      await tx
        .insert(estates)
        .values({ owner, ...next })
        .onConflictDoUpdate({ target: estates.owner, set: next });
      // Monetary rows and drop claims use the canonical reward receipt, including on the
      // normal recovery path. The owner's independent request receipt fences a lost reply.
      const identity = grants.length ? 'reward:' + run + ':castle' : operation;
      const details = { run, revision: estate.revision };
      await writeProfiles(
        tx,
        profiles.map((after, i) => ({ after, before: before[i] })),
        identity,
        'castle.' + kind,
        details,
      );
      if (grants.length) await journal(tx, profiles[0], operation, 'castle.' + kind, details);
      return { duplicate: false, save, profiles, before };
    });
    if (results.before)
      results.profiles.forEach((p, i) => committed(this.observe, results.before?.[i], p, 'castle.' + kind));
    return { duplicate: results.duplicate, save: results.save, profiles: results.profiles };
  }
}
