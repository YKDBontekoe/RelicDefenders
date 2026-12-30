import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GameStore } from '../packages/db';
import { ModeId } from '../packages/content/ids';
import type { Realm, SocialAction } from '../packages/progression';
import type { Reward } from '../packages/sim/types';
import { reward } from './progress.fixture';

/** Uses its own disposable database, like the other PostgreSQL suites. */
void test('Daily rankings in PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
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
  const board = { day: today, difficulty: 1, party: 2 };
  async function player(label: string, registered: boolean) {
    const auth = randomUUID();
    const id = await s.identify(auth, label, registered);
    await s.act(id, 'eternal', randomUUID(), { type: 'create', classId: 2, name: label });
    return { id, auth };
  }
  const mira = await player('Mira', true),
    bram = await player('Bram', true),
    iris = await player('Iris', false),
    rook = await player('Rook', true);
  async function clear(
    id: string,
    seconds: number,
    {
      seed = today,
      mode = ModeId.DailyChallenge,
      realm = 'eternal',
      run = randomUUID(),
      ...rest
    }: Partial<Reward> & { seed?: number; mode?: number; realm?: Realm; run?: string } = {},
  ) {
    const p = await s.profile(id, realm);
    const config = { ...reward(p).config, runId: run, seed, mode };
    const grant = reward(p, { config, seconds, loot: [], ...rest });
    await s.settle(id, realm, grant);
    return grant;
  }
  const names = (places: { name: string }[]) => places.map((place) => place.name);
  const interact = (id: string, action: SocialAction) => s.interact(id, 'eternal', randomUUID(), action);
  async function befriend(a: string, b: string) {
    const { code } = await s.profile(b, 'eternal');
    await interact(a, { type: 'request', code });
    await interact(b, { type: 'accept', player: a });
  }

  await t.test('keeps the fastest victory once per checkpoint', async () => {
    const first = await clear(mira.id, 300);
    await s.settle(mira.id, 'eternal', { ...first, seconds: 1 });
    await clear(mira.id, 340);
    const best = async () => (await s.dailyRankings(mira.id, 'eternal', board)).friends.mine?.seconds;
    assert.equal(await best(), 300);
    await Promise.all([clear(mira.id, 280), clear(mira.id, 260), clear(mira.id, 290)]);
    assert.equal(await best(), 260);
    assert.equal((await pool.query('select 1 from daily_scores')).rowCount, 1);
  });
  await t.test('ignores defeats, other activities and days that have not started', async () => {
    await clear(rook.id, 100, { result: 'defeat' });
    await clear(rook.id, 100, { mode: ModeId.Campaign });
    await clear(rook.id, 100, { seed: today + 1 });
    await clear(rook.id, 100, { seed: 4_000_000_000 });
    const { everyone, played } = await s.dailyRankings(rook.id, 'eternal', board);
    assert.equal(everyone.mine, undefined);
    assert.deepEqual(played, []);
  });
  await t.test('separates days, party sizes, difficulties and realms', async () => {
    await clear(mira.id, 200, { seed: today - 1 });
    const early = await clear(mira.id, 150, { partySize: 1, peakParty: 4 });
    const at = async (change: Partial<typeof board>, realm: Realm = 'eternal') =>
      (await s.dailyRankings(mira.id, realm, { ...board, ...change })).everyone.mine?.seconds;
    assert.equal(await at({ day: today - 1 }), 200);
    assert.equal(await at({ party: 1 }), undefined);
    assert.equal(await at({ party: 4 }), 150);
    assert.equal(await at({ difficulty: 2 }), undefined);
    assert.equal(await at({}, 'seasonal'), undefined);
    await clear(mira.id, 410, { realm: 'seasonal' });
    assert.equal(await at({}, 'seasonal'), 410);
    assert.equal(await at({}), 260);
    // A run finds its board, and an open visit starts on the latest improvement.
    const own = await s.dailyRankings(mira.id, 'eternal', { run: early.config.runId });
    assert.deepEqual([own.day, own.difficulty, own.party], [today, 1, 4]);
    assert.equal((await s.dailyRankings(mira.id, 'eternal', {})).party, 4);
    await assert.rejects(
      s.dailyRankings(bram.id, 'eternal', { run: early.config.runId }),
      /Daily result unavailable/,
    );
    for (const day of [today + 1, today - 2])
      await assert.rejects(s.dailyRankings(mira.id, 'eternal', { day }), /today or yesterday/);
  });
  await t.test('shares ranks on equal times and hides guests from strangers', async () => {
    await clear(bram.id, 260);
    await clear(rook.id, 500);
    await clear(iris.id, 90);
    const seen = await s.dailyRankings(mira.id, 'eternal', board);
    assert.deepEqual(names(seen.everyone.places), ['Mira', 'Bram', 'Rook']);
    assert.deepEqual(
      seen.everyone.places.map((place) => place.rank),
      [1, 1, 3],
    );
    assert.deepEqual(names(seen.friends.places), ['Mira']);
    assert.deepEqual(Object.keys(seen.everyone.places[0]).sort(), ['name', 'rank', 'seconds', 'you']);
    const guest = await s.dailyRankings(iris.id, 'eternal', board);
    assert.equal(guest.listed, false);
    assert.equal(guest.everyone.mine, undefined);
    assert.equal(guest.friends.mine?.rank, 1);
  });
  await t.test('friends see guests, and linking lists the same result publicly', async () => {
    await befriend(mira.id, iris.id);
    const before = await s.dailyRankings(mira.id, 'eternal', board);
    assert.deepEqual(names(before.friends.places), ['Iris', 'Mira']);
    assert.equal(before.everyone.total, 3);
    assert.equal(await s.link(iris.auth, randomUUID()), iris.id);
    const after = await s.dailyRankings(iris.id, 'eternal', board);
    assert.equal(after.listed, true);
    assert.equal(after.everyone.mine?.rank, 1);
  });
  await t.test('a registered login from before the flag is listed on its next visit', async () => {
    await pool.query('update player_identities set linked=false where auth_id=$1', [rook.auth]);
    assert.equal((await s.dailyRankings(mira.id, 'eternal', board)).everyone.total, 3);
    assert.equal(await s.identify(rook.auth), rook.id);
    assert.equal((await s.dailyRankings(rook.id, 'eternal', board)).listed, false);
    assert.equal(await s.identify(rook.auth, 'Rook', true), rook.id);
    assert.equal((await s.dailyRankings(mira.id, 'eternal', board)).everyone.total, 4);
  });
  await t.test('blocks hide both players from each other', async () => {
    await interact(bram.id, { type: 'block', player: mira.id });
    for (const [viewer, hidden] of [
      [mira.id, 'Bram'],
      [bram.id, 'Mira'],
    ]) {
      const { everyone } = await s.dailyRankings(viewer, 'eternal', board);
      assert.ok(!names(everyone.places).includes(hidden));
      assert.equal(everyone.total, 3);
    }
  });
  await t.test('returns fifty places plus the viewer, then expires old days', async () => {
    await pool.query(
      `with peers as (insert into players (id, code, name, cosmetics)
         select gen_random_uuid(), 'PEER' || n, 'Peer', '[0]' from generate_series(1, 60) n returning id),
       logins as (insert into player_identities (auth_id, player_id, linked) select id::text, id, true from peers)
       insert into daily_scores (owner, realm, season, day, difficulty, party, seconds, run_id)
         select id, 'eternal', 'eternal', $1, 1, 2, 30, (select id from runs limit 1) from peers`,
      [today],
    );
    const { everyone } = await s.dailyRankings(rook.id, 'eternal', board);
    assert.equal(everyone.places.length, 50);
    assert.ok(!everyone.places.some((place) => place.you));
    assert.equal(everyone.mine?.rank, 64);
    assert.equal(everyone.total, 64);
    await pool.query(
      "update daily_scores set day=$1 where owner in (select id from players where name='Peer')",
      [today - 31],
    );
    await s.maintenance();
    assert.equal((await pool.query('select 1 from daily_scores where day<$1', [today - 30])).rowCount, 0);
    assert.equal((await s.dailyRankings(rook.id, 'eternal', board)).everyone.total, 4);
  });
  await t.test('a failed settlement leaves no ranking behind', async () => {
    const p = await s.profile(bram.id, 'eternal');
    const config = { ...reward(p).config, runId: randomUUID(), seed: today, mode: ModeId.DailyChallenge };
    await pool.query(
      'alter table receipts add constraint fail_reward check (operation not like $$reward:' +
        config.runId +
        '%$$)',
    );
    await assert.rejects(s.settle(bram.id, 'eternal', reward(p, { config, seconds: 5, loot: [] })));
    assert.equal((await s.dailyRankings(bram.id, 'eternal', board)).everyone.mine?.seconds, 260);
  });
});
