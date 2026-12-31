import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, copyFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Pool } from 'pg';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { weapons } from '../packages/content';
import { GameStore } from '../packages/db';
import { wireProfile } from '../packages/db/profiles';
import { fence, lockPlayers, readProfile } from '../packages/db/storage';
import { saveFormat, type Upgrade } from '../packages/db/upgrades';
import { SettlementQueue } from '../apps/server/settlements';
import { Metrics } from '../apps/server/metrics';
import { drop, reward } from './progress.fixture';
import { audit } from './progress.audit';

void test(
  'additive queue migration and replay after an interrupted receipt',
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.ok(url.pathname.endsWith('_test'));
    const name = 'rd_' + randomUUID().replaceAll('-', '') + '_test';
    const admin = new Pool({ connectionString: url.href });
    await admin.query('CREATE DATABASE ' + name);
    url.pathname = '/' + name;
    const connect = () => new Pool({ connectionString: url.href });
    let pool = connect();
    t.after(async () => {
      await pool.end();
      try {
        await admin.query('DROP DATABASE ' + name);
      } finally {
        await admin.end();
      }
    });

    // Exercise an actual upgrade. Start on the original schema, populate a save
    // and verify the same auth mapping and gear IDs survive the new migration.
    const source = 'packages/db/migrations';
    const original = await mkdtemp(join(tmpdir(), 'relic-migrations-'));
    let store = new GameStore(pool);
    try {
      await mkdir(join(original, 'meta'));
      await copyFile(join(source, '0000_game.sql'), join(original, '0000_game.sql'));
      const journal = JSON.parse(await readFile(join(source, 'meta', '_journal.json'), 'utf8'));
      await writeFile(
        join(original, 'meta', '_journal.json'),
        JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }),
      );
      await migrate(store.db, { migrationsFolder: original });
      await pool.query("insert into seasons(name,active) values('First Light',true)");
    } finally {
      await rm(original, { recursive: true, force: true });
    }
    // Populate the historical column set before today's player schema is available.
    const auth = randomUUID(),
      id = randomUUID();
    await pool.query("insert into players(id,code,name,cosmetics) values ($1,'ABCD012345','Scout','[0]')", [
      id,
    ]);
    await pool.query('insert into player_identities(auth_id,player_id) values ($1,$2)', [auth, id]);
    const before = await store.act(id, 'eternal', randomUUID(), {
      type: 'create',
      classId: 1,
      name: 'Juniper',
    });
    await audit(pool);
    await Promise.all([store.migrate(), store.migrate()]);
    await pool.query(await readFile(join(source, '0001_pending_rewards.sql'), 'utf8'));
    assert.equal(await store.identify(auth), id);
    assert.equal(await store.claimPatch(auth, id, 1), 0);
    assert.deepEqual((await store.profile(id, 'eternal')).items, before.items);
    const contentRevision = '81ef109b70cfd13e1c65';
    await store.act(id, 'eternal', randomUUID(), { type: 'options', salvage: 3 });
    const item = drop(before, { seed: 7 });
    const a = {
      ...reward(before, { key: 'first', gold: 21, practice: { 1: 20 }, loot: [item], protectedId: item.id }),
      contentRevision,
    };
    const b = {
      ...reward(before, { key: 'second', gold: 37, practice: { 1: 17, 3: 5 }, loot: [] }),
      contentRevision,
    };
    const record = { realm: before.realm, season: before.season, reward: a };
    await store.stageRewards([record, { ...record, reward: b }]);
    await store.stageRewards([{ ...record, reward: { ...a, gold: 9999, practice: { 1: 9999 } } }]);
    await audit(pool, {
      statement: "UPDATE pending_rewards SET reward=reward-'key'",
      error: /Inconsistent pending settlement/,
    });
    await audit(pool, {
      statement: "UPDATE pending_rewards SET reward=jsonb_set(reward,'{loot}','[]'::jsonb)",
      error: /Inconsistent pending settlement/,
    });
    assert.deepEqual(
      (await store.pendingRewards()).map((e) => e.reward.gold),
      [21, 37],
    );
    assert.equal((await store.profile(id, 'eternal')).money.gold, before.money.gold);

    // Disconnect the first process after journaling but before applying drops.
    await pool.end();
    pool = connect();
    store = new GameStore(pool);
    await store.migrate();
    assert.equal(await store.claimPatch(auth, id, 1), 1);
    const counters = new Metrics();
    const queue = new SettlementQueue(store, counters);
    await queue.recover();
    assert.equal(counters.receipts, 2);
    assert.deepEqual(await store.pendingRewards(), []);
    const after = await store.profile(id, 'eternal');
    assert.equal(after.money.gold, before.money.gold + 58);
    // This save is older than weapon practice. Both grants must land once and survive the reload.
    assert.equal(before.practice, undefined);
    const practice = weapons.map((_, id) => ({ 1: 37, 3: 5 })[id] ?? 0);
    assert.deepEqual(after.practice, practice);
    assert.deepEqual(wireProfile(after).practice, practice);
    assert.equal(after.records[0].contentRevision, contentRevision);
    assert.equal(
      (
        await pool.query("select config->>'contentRevision' as revision from runs where id=$1", [
          a.config.runId,
        ])
      ).rows[0].revision,
      contentRevision,
    );
    await assert.rejects(
      store.settle(id, 'eternal', { ...a, key: 'conflicting', contentRevision: 'different' }),
      /another content revision/,
    );
    assert.equal(after.items.length, before.items.length + 1);
    assert.equal(after.items.at(-1)?.sourceDrop, item.id);
    assert.equal(after.items.at(-1)?.tier, 0);
    assert.ok(!JSON.stringify(await store.inspect(id, 'eternal', id)).includes(a.loot[0].id));
    // A retry after losing the commit response must only clear the stale journal.
    await store.stageRewards([record]);
    await queue.recover();
    assert.deepEqual(await store.pendingRewards(), []);
    assert.deepEqual((await store.profile(id, 'eternal')).items, after.items);
    assert.deepEqual((await store.profile(id, 'eternal')).practice, practice);
    assert.equal((await pool.query('select * from checkpoints')).rowCount, 2);
    assert.equal((await pool.query('select * from drop_claims')).rowCount, 1);
    await audit(pool);
    await queue.close();

    // An invalid season is rejected without consuming the journal or applying
    // credit to a different realm. Rollover must not pass a blocked queue.
    const seasonal = await store.act(id, 'seasonal', randomUUID(), {
      type: 'create',
      classId: 2,
      name: 'Snow',
    });
    const invalid = reward(seasonal, { config: { ...a.config, runId: randomUUID() } });
    await store.stageRewards([{ reward: invalid, season: 'Unrelated', realm: 'seasonal' }]);
    await assert.rejects(store.settle(id, 'seasonal', invalid), /another season/);
    assert.equal((await store.pendingRewards()).length, 1);
    assert.equal((await store.profile(id, 'seasonal')).money.gold, seasonal.money.gold);
    assert.equal(seasonal.practice, undefined, 'each realm trains its own weapons');
    await assert.rejects(store.rollover(seasonal.season, 'Next'), /Settle all seasonal rewards/);
    await t.test('archived timelines stay private and are loaded without modifying the save', async () => {
      const original = await store.profile(id, 'eternal');
      const run = reward(original, { config: { ...a.config, runId: randomUUID() }, loot: [] });
      const updated = await store.settle(id, 'eternal', run);
      const projected = wireProfile(updated);
      assert.deepEqual(projected.records[0], updated.records[0]);
      assert.ok(updated.records[1].stats.timeline.length > 0);
      assert.deepEqual(projected.records[1].stats.timeline, []);
      const previous = await store.report(id, 'eternal', updated.records[1].runId);
      assert.deepEqual(previous, updated.records[1]);
      const other = await store.identify(randomUUID());
      await store.profile(other, 'eternal');
      await assert.rejects(store.report(other, 'eternal', run.config.runId), /Report unavailable/);
      await assert.rejects(store.report(id, 'seasonal', run.config.runId), /Report unavailable/);
      await assert.rejects(store.report(id, 'eternal', randomUUID()), /Report unavailable/);
      assert.deepEqual((await store.profile(id, 'eternal')).records, updated.records);
    });

    await t.test(
      'legacy formats upgrade every row once, roll back atomically and reject older builds',
      async () => {
        const legacy = await store.act(await store.identify(randomUUID()), 'eternal', randomUUID(), {
          type: 'create',
          classId: 0,
          name: 'Willow',
        });
        const owner = legacy.id;
        const readState = async () =>
          (
            await pool.query(
              "select state,revision from realm_memberships where owner=$1 and realm='eternal'",
              [owner],
            )
          ).rows[0];
        const rowVersions = async () =>
          (
            await pool.query(
              `
         select id,xmin::text as version from heroes where owner=$1
         union all select id,xmin::text from item_instances where owner=$1
         union all select id,xmin::text from companions where owner=$1 order by id`,
              [owner],
            )
          ).rows;
        assert.equal((await readState()).state.format, 1);
        await pool.query("update realm_memberships set state=state-'format' where owner=$1", [owner]);
        const original = await readState(),
          oldRows = await rowVersions();
        assert.equal(
          oldRows.length,
          legacy.heroes.length + legacy.items.length + legacy.runes.length + legacy.pets.length,
        );
        assert.deepEqual((await store.profile(owner, 'eternal')).heroes, legacy.heroes);
        const steps: readonly Upgrade[] = [
          (p) => ({
            ...p,
            shop: p.shop + 'first',
            heroes: p.heroes.map((h) => ({ ...h, name: h.name + ' II' })),
          }),
          (p) => ({ ...p, shop: p.shop + ' second' }),
        ];
        const load = (fail = false) =>
          store.db.transaction(async (tx) => {
            await fence(tx);
            const [player] = await lockPlayers(tx, [owner]);
            const p = await readProfile(tx, player, 'eternal', Date.now(), true, steps);
            if (fail) throw Error('Interrupted after migration.');
            return p;
          });
        await assert.rejects(load(true), /Interrupted/);
        assert.deepEqual(await readState(), original);
        assert.deepEqual(await rowVersions(), oldRows);
        const [one, two] = await Promise.all([load(), load()]);
        assert.equal(one.shop, 'first second');
        assert.equal(two.shop, one.shop);
        assert.equal(two.heroes[0].name, 'Willow II');
        assert.equal(two.revision, legacy.revision + 1);
        const current = await readState(),
          rewritten = await rowVersions();
        assert.equal(current.state.format, 3);
        assert.deepEqual(
          rewritten.map((r) => r.id),
          oldRows.map((r) => r.id),
        );
        for (const [index, row] of rewritten.entries()) assert.notEqual(row.version, oldRows[index].version);
        assert.equal((await load()).revision, one.revision);
        assert.deepEqual(await rowVersions(), rewritten);
        await assert.rejects(
          store.act(owner, 'eternal', randomUUID(), { type: 'name', name: 'Older' }),
          /newer than/,
        );
        await assert.rejects(store.profile(owner, 'seasonal'), /newer than/);
        assert.deepEqual(await readState(), current);
        for (const bad of [0, null, '1', 1.25, -1])
          assert.throws(() => saveFormat({ ...current.state, format: bad }), /Malformed/);
      },
    );
  },
);
