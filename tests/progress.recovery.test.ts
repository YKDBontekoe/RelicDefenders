import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, copyFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Pool } from 'pg';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { GameStore } from '../packages/db';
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
    const auth = randomUUID(),
      id = await store.identify(auth, 'Scout');
    const before = await store.act(id, 'eternal', randomUUID(), {
      type: 'create',
      classId: 1,
      name: 'Juniper',
    });
    await audit(pool);
    await Promise.all([store.migrate(), store.migrate()]);
    await pool.query(await readFile(join(source, '0001_pending_rewards.sql'), 'utf8'));
    assert.equal(await store.identify(auth), id);
    assert.deepEqual((await store.profile(id, 'eternal')).items, before.items);
    const contentRevision = '81ef109b70cfd13e1c65';
    await store.act(id, 'eternal', randomUUID(), { type: 'options', salvage: 3 });
    const item = drop(before, { seed: 7 });
    const a = {
      ...reward(before, { key: 'first', gold: 21, loot: [item], protectedId: item.id }),
      contentRevision,
    };
    const b = { ...reward(before, { key: 'second', gold: 37, loot: [] }), contentRevision };
    const record = { realm: before.realm, season: before.season, reward: a };
    await store.stageRewards([record, { ...record, reward: b }]);
    await store.stageRewards([{ ...record, reward: { ...a, gold: 9999 } }]);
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
    const counters = new Metrics();
    const queue = new SettlementQueue(store, counters);
    await queue.recover();
    assert.equal(counters.receipts, 2);
    assert.deepEqual(await store.pendingRewards(), []);
    const after = await store.profile(id, 'eternal');
    assert.equal(after.money.gold, before.money.gold + 58);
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
    await assert.rejects(store.rollover(seasonal.season, 'Next'), /Settle all seasonal rewards/);
  },
);
