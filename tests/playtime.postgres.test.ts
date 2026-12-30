import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { GameStore } from '../packages/db';
import { reward } from './progress.fixture';

/** Uses its own disposable database, like the other PostgreSQL suites. */
void test('playtime in PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(url.pathname.endsWith('_test'), 'Refuse to run on a non-test database');
  const admin = new Pool({ connectionString: url.href });
  const name = 'rd_' + randomUUID().replaceAll('-', '') + '_test';
  await admin.query('CREATE DATABASE ' + name);
  url.pathname = '/' + name;
  const pool = new Pool({ connectionString: url.href, max: 12 });
  t.after(async () => {
    await pool.end();
    try {
      await admin.query('DROP DATABASE ' + name);
    } finally {
      await admin.end();
    }
  });
  const s = new GameStore(pool);
  await s.migrate();
  const today = Math.floor(Date.now() / 86400000);
  const player = async (label: string) => {
    const id = await s.identify(randomUUID(), label);
    await s.act(id, 'eternal', randomUUID(), { type: 'create', classId: 2, name: label });
    return id;
  };
  const mira = await player('Mira'),
    bram = await player('Bram');

  await t.test('starts empty', async () => {
    const own = await s.ownPlaytime(mira, today);
    assert.deepEqual([own.missions, own.headquarters, own.days.length], [0, 0, 14]);
    assert.equal((await s.sharedPlaytime(today)).players, 0);
  });
  await t.test('adds concurrent batches and keeps lifetime totals beyond the chart', async () => {
    const row = (owner: string, missions: number, headquarters = 0, day = today) => ({
      owner,
      day,
      missions,
      headquarters,
    });
    await Promise.all([
      s.addPlaytime([row(mira, 60, 5), row(bram, 30)]),
      s.addPlaytime([row(bram, 30), row(mira, 40)]),
    ]);
    await s.addPlaytime([row(mira, 1000, 0, today - 20), row(mira, 7, 0, today - 13)]);
    const own = await s.ownPlaytime(mira, today);
    assert.deepEqual([own.missions, own.headquarters], [1107, 5]);
    assert.deepEqual([own.days[0], own.days[13]], [7, 105]);
    const shared = await s.sharedPlaytime(today);
    assert.deepEqual([shared.missions, shared.headquarters, shared.players], [1167, 5, 2]);
    assert.equal(shared.days[13], 165);
    assert.equal(JSON.stringify(shared).includes(mira), false);
  });
  await t.test('the migration credits each earlier run once with its longest combat time', async () => {
    const profile = await s.profile(bram, 'eternal');
    const config = { ...reward(profile).config, runId: randomUUID() };
    const settle = (key: string, seconds: number, change = {}) =>
      s.settle(
        bram,
        'eternal',
        reward(profile, { key, seconds, loot: [], config: { ...config, ...change } }),
      );
    await settle('wave-1', 100);
    await settle('wave-2', 250);
    await settle('victory', 40, { runId: randomUUID() });
    await pool.query('truncate playtime');
    const sql = await readFile(
      new URL('../packages/db/migrations/0004_playtime.sql', import.meta.url),
      'utf8',
    );
    await pool.query(sql.split('--> statement-breakpoint').at(-1)!);
    const own = await s.ownPlaytime(bram, today);
    assert.deepEqual([own.missions, own.headquarters, own.days[13]], [290, 0, 290]);
  });
});
