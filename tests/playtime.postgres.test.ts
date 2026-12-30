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
    assert.deepEqual(
      [own.seconds, own.days.length, own.first, own.streak, own.classes.length],
      [0, 84, undefined, 0, 6],
    );
    assert.equal((await s.sharedPlaytime(today)).players, 0);
  });
  await t.test('adds concurrent batches and sums them by day, place and hero', async () => {
    const row = (owner: string, seconds: number, change = {}) => ({
      owner,
      day: today,
      mode: 0,
      map: 0,
      hero: 2,
      seconds,
      ...change,
    });
    await Promise.all([
      s.addPlaytime([row(mira, 60), row(mira, 5, { mode: 7, map: 10 }), row(bram, 30)]),
      s.addPlaytime([row(bram, 30), row(mira, 40)]),
    ]);
    await s.addPlaytime([
      row(mira, 1000, { day: today - 200, hero: -1 }),
      row(mira, 7, { day: today - 1, mode: 2, map: 4, hero: 0 }),
      row(bram, 9, { day: today - 30, hero: 0 }),
    ]);
    const own = await s.ownPlaytime(mira, today);
    assert.deepEqual([own.seconds, own.first, own.activeDays, own.streak], [1112, today - 200, 3, 2]);
    assert.deepEqual(own.longest, { day: today - 200, seconds: 1000 });
    assert.deepEqual(own.days.slice(-3), [0, 7, 105]);
    assert.deepEqual(own.classes, [7, 0, 105, 0, 0, 0]);
    assert.deepEqual(own.places, [
      { mode: 0, map: 0, seconds: 1100 },
      { mode: 2, map: 4, seconds: 7 },
      { mode: 7, map: 10, seconds: 5 },
    ]);
    // A streak survives until a whole day has passed without playing.
    assert.equal((await s.ownPlaytime(mira, today + 1)).streak, 2);
    assert.equal((await s.ownPlaytime(mira, today + 2)).streak, 0);
    const shared = await s.sharedPlaytime(today);
    assert.deepEqual([shared.seconds, shared.players, shared.activeThisWeek], [1181, 2, 2]);
    assert.equal(shared.days.at(-1), 165);
    assert.equal((await s.sharedPlaytime(today + 7)).activeThisWeek, 0);
    assert.equal(JSON.stringify(shared).includes(mira), false);
  });
  await t.test('the migration credits each earlier run once with its longest combat time', async () => {
    const profile = await s.profile(bram, 'eternal');
    const config = { ...reward(profile).config, runId: randomUUID(), mode: 0, map: 1 };
    const settle = (key: string, seconds: number, change = {}) =>
      s.settle(
        bram,
        'eternal',
        reward(profile, { key, seconds, loot: [], config: { ...config, ...change } }),
      );
    await settle('wave-1', 100);
    await settle('wave-2', 250);
    await settle('victory', 40, { runId: randomUUID(), map: 3 });
    await pool.query('truncate playtime');
    const sql = await readFile(
      new URL('../packages/db/migrations/0004_playtime.sql', import.meta.url),
      'utf8',
    );
    await pool.query(sql.split('--> statement-breakpoint').at(-1)!);
    const own = await s.ownPlaytime(bram, today);
    assert.deepEqual(own.places, [
      { mode: 0, map: 1, seconds: 250 },
      { mode: 0, map: 3, seconds: 40 },
    ]);
    assert.deepEqual([own.seconds, own.days.at(-1), Math.max(...own.classes)], [290, 290, 0]);
  });
});
