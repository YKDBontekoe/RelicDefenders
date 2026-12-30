import { exerciseEconomy } from './economy/database';
import { marketLock } from '../packages/db/storage';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { GameStore } from '../packages/db';
import type { Action, Realm, SocialAction } from '../packages/progression';
import { marketFee, previewLoot, resale, sealQuote } from '../packages/progression';
import { drop, reward } from './progress.fixture';
import { audit } from './progress.audit';

/** Real PostgreSQL, separate from both production and the caller's fixture DB.
 * Only the random database created by this invocation can be dropped. */
void test(
  'PostgreSQL progression, escrow, friend boundaries and season transfer',
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.ok(url.pathname.endsWith('_test'), 'Refuse to run on a non-test database');
    const admin = new Pool({ connectionString: url.href });
    const name = 'rd_' + randomUUID().replaceAll('-', '') + '_test';
    await admin.query('CREATE DATABASE ' + name);
    url.pathname = '/' + name;
    const factory = () => new Pool({ connectionString: url.href, max: 14 });
    let pool = factory();
    t.after(async () => {
      await pool.end();
      try {
        await admin.query('DROP DATABASE ' + name);
      } finally {
        await admin.end();
      }
    });
    let s = new GameStore(pool);
    await Promise.all([s.migrate(), s.migrate()]);
    const one = 'guest-' + randomUUID(),
      auth = 'email-' + randomUUID();
    const a = await s.identify(one, 'Mira'),
      b = await s.identify('guest-' + randomUUID(), 'Bram'),
      c = await s.identify('guest-' + randomUUID(), 'Iris');
    await t.test('a status poll without expiries does not wait behind market writers', async () => {
      const writer = await pool.connect();
      try {
        await writer.query('BEGIN');
        await writer.query('select pg_advisory_xact_lock($1)', [marketLock]);
        const timer = setTimeout(() => void writer.query('ROLLBACK'), 5000);
        try {
          await s.status(a, 'eternal');
          const held = await writer.query(
            "SELECT 1 FROM pg_locks WHERE locktype='advisory' AND pid=pg_backend_pid() AND objid=$1",
            [marketLock],
          );
          assert.equal(held.rowCount, 1);
        } finally {
          clearTimeout(timer);
        }
      } finally {
        await writer.query('ROLLBACK');
        writer.release();
      }
    });
    const act = (id: string, action: Action, realm: Realm = 'eternal') =>
      s.act(id, realm, randomUUID(), action);
    const interact = (id: string, action: SocialAction, realm: Realm = 'eternal') =>
      s.interact(id, realm, randomUUID(), action);
    const self = (id = a, realm: Realm = 'eternal') => s.profile(id, realm);
    const clear = async (id: string, realm: Realm = 'eternal') => {
      const p = await self(id, realm);
      const win = reward(p, {
        config: { ...reward(p).config, runId: randomUUID() },
        loot: [],
        xp: 0,
        gold: 0,
        essence: 0,
        crystals: 0,
        valor: 0,
        shards: 0,
        bosses: [],
        secrets: [],
        kills: {},
        weapons: {},
        defenses: {},
      });
      await s.settle(id, realm, win);
    };
    await t.test('simultaneous profile creation, account linking and conflict rollback', async () => {
      assert.deepEqual(
        new Set(await Promise.all(Array.from({ length: 16 }, () => s.identify(one)))),
        new Set([a]),
      );
      const profiles = await Promise.all(Array.from({ length: 8 }, () => self()));
      assert.equal(new Set(profiles.map((p) => p.revision)).size, 1);
      const request = randomUUID();
      await Promise.all(
        Array.from({ length: 8 }, () =>
          s.act(a, 'eternal', request, { type: 'create', classId: 2, name: 'Mira' }),
        ),
      );
      const p = await self();
      assert.equal(p.heroes.length, 1);
      assert.equal(p.items.length, 2);
      assert.equal(await s.link(one, auth), a);
      assert.equal(await s.link(one, auth), a);
      assert.equal(await s.identify(auth), a);
      await assert.rejects(s.identify(one), /Guest upgraded/);
      const other = 'other-' + randomUUID();
      const old = await s.identify(other);
      await assert.rejects(s.link(other, auth), /already has progress/);
      assert.equal(await s.identify(other), old);
      assert.deepEqual((await self()).heroes, p.heroes);
      await act(b, { type: 'create', classId: 3, name: 'Bram' });
      await act(c, { type: 'create', classId: 4, name: 'Iris' });
      const inspected = await s.inspect(b, 'eternal', a);
      assert.equal(inspected.name, 'Mira');
      assert.ok(!JSON.stringify(inspected).includes(p.items[0].id));
      assert.ok(!('money' in inspected) && !('runes' in inspected) && !('items' in inspected));
    });
    await t.test('replayed victory, duplicate drop key, owner checks and server restart', async () => {
      const initial = await self();
      const run = reward(initial);
      const results = await Promise.all(Array.from({ length: 10 }, () => s.settle(a, 'eternal', run)));
      assert.equal(new Set(results.map((p) => p.revision)).size, 1);
      const p = results[0];
      assert.equal(p.items.length, initial.items.length + 1);
      assert.equal(p.money.gold, initial.money.gold + 100);
      assert.equal(p.items.at(-1)?.name, previewLoot(initial, run.loot[0], run.config.difficulty).name);
      assert.equal(p.items.at(-1)?.sourceDrop, run.loot[0].id);
      assert.deepEqual(p.records[0].modifiers, run.config.modifiers);
      assert.equal(p.records[0].scaling, run.config.scaling ?? 'open');
      await assert.rejects(s.settle(b, 'eternal', run), /owner/);
      const duplicate = reward(p, {
        key: 'bonus',
        result: 'pickup',
        gold: 0,
        xp: 0,
        valor: 0,
        crystals: 0,
        essence: 0,
        bosses: [],
        secrets: [],
        kills: {},
        weapons: {},
        defenses: {},
      });
      assert.equal((await s.settle(a, 'eternal', duplicate)).items.length, p.items.length);
      await pool.end();
      pool = factory();
      s = new GameStore(pool);
      await s.migrate();
      const replay = await s.settle(a, 'eternal', run);
      assert.deepEqual(replay.items, p.items);
      assert.equal(replay.money.gold, p.money.gold);
      assert.equal((await pool.query('select * from drop_claims where owner=$1', [a])).rowCount, 1);
      assert.equal(
        (await pool.query('select * from checkpoints where owner=$1 and checkpoint=$2', [a, run.key]))
          .rowCount,
        1,
      );
      await assert.rejects(act(b, { type: 'favorite', item: p.items.at(-1)!.id }), /Unknown/);
      await assert.rejects(s.settle(a, 'seasonal', run), /another realm/);
    });
    await t.test(
      'simultaneous spending, duplicate claims, gear slots and transactional failure',
      async () => {
        const p = await self();
        const tries = Math.floor(p.money.gold / 90);
        const attempts = await Promise.allSettled(
          Array.from({ length: tries + 4 }, () => act(a, { type: 'buy', kind: 'egg', id: 7 })),
        );
        assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, tries);
        assert.equal((await self()).money.gold, p.money.gold - 90 * tries);
        const r = reward(p, { key: 'fund', gold: 2000, loot: [], result: 'checkpoint' });
        const q = await s.settle(a, 'eternal', r);
        const v = await act(a, { type: 'buy', kind: 'armor', id: 3 });
        const id = v.items.at(-1)!.id;
        const saved = await act(a, { type: 'equip', hero: q.heroes[0].id, slot: 3, item: id });
        const socket = await act(a, { type: 'socket', item: id, slot: 0, rune: saved.runes[1].id });
        assert.equal(socket.items.at(-1)!.sockets[0], saved.runes[1].id);
        const row = (
          await pool.query('select location,parent,slot from item_instances where id=$1', [saved.runes[1].id])
        ).rows[0];
        assert.deepEqual(row, { location: 'socket', parent: id, slot: 0 });
        const before = await self();
        await assert.rejects(act(a, { type: 'craft', item: id, op: 'salvage' }), /Unequip/);
        assert.deepEqual(await self(), before);
        const ready = before.challenges.find((x) => x.metric === 'heroes')!;
        const claims = await Promise.allSettled([
          act(a, { type: 'challenge', op: 'claim', id: ready.id }),
          act(a, { type: 'challenge', op: 'claim', id: ready.id }),
        ]);
        assert.equal(claims.filter((x) => x.status === 'fulfilled').length, 1);
      },
    );
    await t.test('friends, message privacy, blocking and invitations', async () => {
      const p = await self(),
        q = await self(b);
      await assert.rejects(interact(a, { type: 'message', player: b, body: 'hello' }), /friends/);
      await interact(a, { type: 'request', code: q.code.toLowerCase() });
      assert.equal((await s.social(b, 'eternal')).incoming[0].code, p.code);
      await interact(b, { type: 'accept', player: a });
      assert.equal((await s.social(a, 'eternal')).friends[0].id, b);
      await interact(a, { type: 'message', player: b, body: 'https://example.test/?room=example' });
      assert.equal((await s.social(b, 'eternal')).messages[0].from.id, a);
      assert.equal((await s.social(c, 'eternal')).messages.length, 0);
      await pool.query(
        "insert into messages(id,owner,target,body) select gen_random_uuid(), $1, $2, 'Recent' from generate_series(1,29)",
        [a, b],
      );
      await assert.rejects(
        interact(a, { type: 'message', player: b, body: 'Over the limit' }),
        /Too many messages/,
      );
      await pool.query("update messages set created_at=now()-interval '31 days' where owner=$1", [a]);
      assert.equal((await s.social(b, 'eternal')).messages.length, 0);
      await s.maintenance();
      assert.equal((await pool.query('select 1 from messages where owner=$1', [a])).rowCount, 0);
      await interact(a, { type: 'message', player: b, body: 'Again' });
      await interact(b, { type: 'block', player: a });
      assert.equal((await s.social(a, 'eternal')).friends.length, 0);
      assert.equal((await s.social(a, 'eternal')).messages.length, 0);
      await assert.rejects(s.inspect(a, 'eternal', b), /unavailable/);
      await assert.rejects(interact(a, { type: 'trade', player: b }), /unavailable/);
      await interact(b, { type: 'unblock', player: a });
    });
    await t.test('fresh guests cannot transfer their starting grant in either direction', async () => {
      await assert.rejects(interact(b, { type: 'trade', player: a }), /Campaign/);
      await assert.rejects(interact(a, { type: 'trade', player: b }), /Campaign/);
      await assert.rejects(
        interact(b, { type: 'order', order: { kind: 'rune', id: 0 }, price: 400 }),
        /Campaign/,
      );
      await assert.rejects(
        interact(b, { type: 'list', offer: { rune: (await self(b)).runes[0].id }, price: 1 }),
        /Campaign/,
      );
      const listing = (
        await interact(a, { type: 'list', offer: { material: 0, quantity: 1 }, price: 400, reserve: 1 })
      ).listings[0];
      await assert.rejects(interact(b, { type: 'bid', listing: listing.id, amount: 300 }), /Campaign/);
      await assert.rejects(interact(b, { type: 'purchase', listing: listing.id }), /Campaign/);
      assert.equal((await self(b)).money.gold, 400);
      await interact(a, { type: 'withdraw', listing: listing.id });
      await clear(b);
      await clear(c);
    });
    await t.test(
      'two-sided revisions invalidate stale confirmations, settle once and preserve ownership',
      async () => {
        const p = await act(a, { type: 'buy', kind: 'weapon', id: 3 });
        const item = p.items.at(-1)!.id;
        const before = await self(b);
        const opened = (await interact(a, { type: 'trade', player: b })).trades[0];
        let trade = (
          await interact(a, {
            type: 'offer',
            trade: opened.id,
            revision: 0,
            offer: { item, material: 0, quantity: 1 },
          })
        ).trades[0];
        assert.equal(trade.preview[0].length, 2);
        assert.equal((await self()).items.at(-1)?.location, 'escrow');
        await audit(pool, {
          statement: "UPDATE trade_sessions SET data=jsonb_set(data,'{offers}','[{},{}]'::jsonb)",
          error: /escrow item/,
        });
        await assert.rejects(act(a, { type: 'craft', item, op: 'salvage' }), /Withdraw/);
        await interact(a, { type: 'confirm', trade: opened.id, revision: trade.revision });
        trade = (
          await interact(b, {
            type: 'offer',
            trade: opened.id,
            revision: trade.revision,
            offer: { gold: 45 },
          })
        ).trades[0];
        assert.deepEqual(trade.confirmed, [false, false]);
        await assert.rejects(
          interact(a, { type: 'confirm', trade: opened.id, revision: 1 }),
          /Offer changed/,
        );
        await interact(b, { type: 'confirm', trade: opened.id, revision: trade.revision });
        const key = randomUUID();
        const confirm = () =>
          s.interact(a, 'eternal', key, { type: 'confirm', trade: opened.id, revision: trade.revision });
        await Promise.all([confirm(), confirm(), confirm()]);
        assert.equal((await self()).money.gold, p.money.gold + 45);
        assert.equal((await self(b)).money.gold, before.money.gold - 45);
        assert.equal((await self(b)).items.at(-1)!.id, item);
        assert.equal((await self(b)).materials[0], before.materials[0] + 1);
        assert.equal(
          (await self()).items.some((i) => i.id === item),
          false,
        );
        assert.equal((await pool.query('select * from transfers where id=$1', [trade.id])).rowCount, 1);
      },
    );
    await t.test(
      'sale versus salvage, competing buyers, buy orders, fees, expiration, shops and realm boundary',
      async () => {
        const v = await act(a, { type: 'buy', kind: 'weapon', id: 11 }),
          id = v.items.at(-1)!.id;
        const contested = await Promise.allSettled([
          interact(a, { type: 'list', offer: { item: id }, price: 95 }),
          act(a, { type: 'craft', item: id, op: 'salvage' }),
        ]);
        assert.equal(contested.filter((x) => x.status === 'fulfilled').length, 1);
        for (const listing of (await s.social(a, 'eternal')).listings)
          await interact(a, { type: 'withdraw', listing: listing.id });
        await act(a, { type: 'shop', name: 'Forge twenty' });
        const p = await act(a, { type: 'buy', kind: 'weapon', id: 4 });
        const loot = p.items.at(-1)!.id;
        const listing = (await interact(a, { type: 'list', offer: { item: loot }, price: 100 })).listings[0];
        assert.equal(listing.shop, 'Forge twenty');
        await audit(pool, { statement: "UPDATE market_listings SET data=data-'sale'", error: /escrow item/ });
        await act(a, { type: 'shop', name: 'Satellite Forge' });
        assert.equal((await s.social(b, 'eternal')).listings[0].shop, 'Satellite Forge');
        assert.equal((await s.social(a, 'seasonal')).listings.length, 0);
        const attempts = await Promise.allSettled([
          interact(b, { type: 'purchase', listing: listing.id }),
          interact(c, { type: 'purchase', listing: listing.id }),
        ]);
        assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1);
        assert.equal((await self()).money.gold, p.money.gold + 100 - marketFee(p, 100));
        assert.equal((await pool.query('select * from item_instances where id=$1', [loot])).rowCount, 1);
        assert.equal((await s.social(a, 'eternal')).history.length, 1);
        const order = (await interact(a, { type: 'order', order: { kind: 'rune', id: 5 }, price: 22 }))
          .listings[0];
        const seller = await self(b);
        await assert.rejects(
          interact(b, { type: 'purchase', listing: order.id, offer: { rune: seller.runes[0].id } }),
          /match/,
        );
        await interact(b, { type: 'purchase', listing: order.id, offer: { rune: seller.runes[1].id } });
        assert.ok((await self()).runes.find((r) => r.id === seller.runes[1].id));
        const before = await self();
        const expires = (
          await interact(a, { type: 'order', order: { kind: 'material', id: 0, quantity: 3 }, price: 115 })
        ).listings[0];
        await pool.query("update market_listings set expires=now()-interval '1 second' where id=$1", [
          expires.id,
        ]);
        assert.equal((await s.social(b, 'eternal')).listings.length, 0);
        assert.equal((await self()).money.gold, before.money.gold);
      },
    );
    await t.test('timed auction reserves and refunds bids, blocks cancellation and closes once', async () => {
      const p = await act(a, { type: 'buy', kind: 'weapon', id: 10 });
      const item = p.items.at(-1)!.id;
      const bob = await self(b),
        chris = await self(c);
      const listing = (
        await interact(a, { type: 'list', offer: { item }, price: 180, reserve: 75, hours: 6 })
      ).listings[0].id;
      await assert.rejects(interact(a, { type: 'bid', listing, amount: 80 }), /another player/);
      await assert.rejects(interact(b, { type: 'bid', listing, amount: 72 }), /higher bid/);
      await interact(b, { type: 'bid', listing, amount: 81 });
      const leading = await self(b);
      assert.equal(leading.money.gold, bob.money.gold - 81);
      assert.equal((await s.status(b, 'eternal', leading.revision)).profile, undefined);
      await interact(c, { type: 'bid', listing, amount: 94 });
      const refreshed = (await s.status(b, 'eternal', leading.revision)).profile;
      assert.equal(refreshed?.id, b);
      assert.equal(refreshed?.money.gold, bob.money.gold);
      assert.equal((await self(b)).money.gold, bob.money.gold);
      assert.equal((await self(c)).money.gold, chris.money.gold - 94);
      await assert.rejects(interact(a, { type: 'withdraw', listing }), /completion/);
      await assert.rejects(interact(c, { type: 'bid', listing, amount: 99 }), /lead/);
      await pool.query("update market_listings set expires=now()-interval '1 second' where id=$1", [listing]);
      await Promise.all([s.maintenance(), s.social(a, 'eternal'), s.social(c, 'eternal')]);
      assert.equal((await self(c)).items.at(-1)!.id, item);
      assert.equal((await self()).money.gold, p.money.gold + 94 - marketFee(p, 94));
      const v = await act(a, { type: 'buy', kind: 'weapon', id: 4 });
      const second = (
        await interact(a, {
          type: 'list',
          offer: { item: v.items.at(-1)!.id },
          price: 70,
          reserve: 20,
          hours: 1,
        })
      ).listings[0].id;
      await interact(b, { type: 'bid', listing: second, amount: 55 });
      await interact(b, { type: 'purchase', listing: second });
      assert.equal((await self(b)).money.gold, bob.money.gold - 70);
    });
    await t.test(
      'Divine and boss drops keep their eligibility across direct trades and hide the roster from outsiders',
      async () => {
        const owner = await self();
        const run = reward(owner, {
          result: 'checkpoint',
          config: { ...reward(owner).config, runId: randomUUID(), difficulty: 5 },
          loot: [43, 6, 2].map((seed) =>
            drop(owner, { seed, bonus: 100, id: randomUUID(), boss: seed === 6 ? 0 : -1, party: [a, b] }),
          ),
        });
        const withDrops = await s.settle(a, 'eternal', run);
        const [divine, boss, regular] = run.loot.map((l) =>
          withDrops.items.find((i) => i.sourceDrop === l.id)!,
        );
        assert.equal(divine.tier, 7);
        assert.equal(boss.unique, 0);
        assert.equal(regular.tier, 3);
        const gift = async (seller: string, buyer: string, item: string, eligible: boolean) => {
          const trade = (await interact(seller, { type: 'trade', player: buyer })).trades[0].id;
          const offer = () => interact(seller, { type: 'offer', trade, revision: 0, offer: { item } });
          if (!eligible) {
            await assert.rejects(offer(), /party restriction/);
            await interact(seller, { type: 'cancel', revision: 0, trade });
            return;
          }
          await offer();
          const detail = (await s.social(buyer, 'eternal')).trades[0];
          const preview = detail.preview[0][0];
          assert.ok(preview.kind === 'gear');
          assert.deepEqual(preview.gear.party, []);
          assert.ok(!('sourceDrop' in preview.gear));
          await interact(seller, { type: 'confirm', trade, revision: detail.revision });
          await interact(buyer, { type: 'confirm', trade, revision: detail.revision });
          assert.ok(!(await self(seller)).items.some((i) => i.id === item));
          const received = (await self(buyer)).items.find((i) => i.id === item);
          assert.ok(received && !('sourceDrop' in received));
          return received;
        };
        for (const { id } of [divine, boss]) {
          await assert.rejects(
            interact(a, { type: 'list', offer: { item: id }, price: 99 }),
            /party restriction/,
          );
          await gift(a, c, id, false);
          assert.deepEqual((await gift(a, b, id, true))?.party, [a, b]);
          await gift(b, c, id, false);
          assert.deepEqual((await gift(b, a, id, true))?.party, [a, b]);
        }
        assert.deepEqual((await gift(a, c, regular.id, true))?.party, []);
      },
    );
    await t.test('fortress save, hidden room and multiple guest inspections', async () => {
      await act(a, { type: 'home', theme: 2, weather: 3, music: 10 });
      await act(a, { type: 'room', room: 0 });
      await act(a, { type: 'decorate', decor: { kind: 1, x: 4, z: 0, y: 0, yaw: 1.75, variant: 1 } });
      await assert.rejects(
        act(a, { type: 'decorate', decor: { kind: 0, x: 0, z: -9, y: 0, yaw: 0, variant: 0 } }),
        /clear/,
      );
      const p = await self();
      const r = reward(p, {
        config: { runId: randomUUID(), seed: 0, map: 10, difficulty: 1, mode: 7, modifiers: [] },
        result: 'pickup',
        secrets: [1],
      });
      const hq = await s.settle(a, 'eternal', r);
      assert.equal(hq.money.gold, p.money.gold);
      assert.deepEqual(hq.home.secrets, [1]);
      const ids = await Promise.all(Array.from({ length: 7 }, () => s.identify(randomUUID())));
      for (const home of await Promise.all(
        [a, ...ids].map(async (id) => (await s.inspect(id, 'eternal', a)).home),
      ))
        assert.deepEqual(home, hq.home);
    });
    await t.test(
      'seasonal rollover refunds escrow, migrates roster and inbox once, and audits all balances',
      async () => {
        const initial = await self();
        const season = await s.season();
        const temp = await act(a, { type: 'create', name: 'Rill', classId: 4 }, 'seasonal');
        assert.equal(temp.heroes.length, 1);
        assert.equal(
          temp.items.some((i) => initial.items.some((v) => v.id === i.id)),
          false,
        );
        assert.ok(temp.cosmetics.includes(1));
        assert.ok(temp.collection?.includes('Bosses-0'));
        assert.ok(!temp.discovered.includes('Bosses-0'));
        assert.equal(temp.stats.bossesSeen, 0);
        await clear(a, 'seasonal');
        await s.settle(
          a,
          'seasonal',
          reward(temp, {
            key: 'crown',
            result: 'checkpoint',
            config: { ...reward(temp).config, difficulty: 5, runId: randomUUID() },
            shards: 2,
            loot: [],
            gold: 0,
          }),
        );
        const v = await act(a, { type: 'buy', kind: 'armor', id: 8 }, 'seasonal');
        const item = v.items.at(-1)!;
        await interact(a, { type: 'list', offer: { item: item.id }, price: 100 }, 'seasonal');
        await assert.rejects(interact(a, { type: 'trade', player: b }, 'seasonal'), /not entered/);
        await self(b, 'seasonal');
        await assert.rejects(interact(a, { type: 'trade', player: b }, 'seasonal'), /Campaign/);
        await clear(b, 'seasonal');
        const trade = (await interact(a, { type: 'trade', player: b }, 'seasonal')).trades[0];
        await interact(
          a,
          { type: 'offer', trade: trade.id, revision: 0, offer: { gold: 75, rune: v.runes[0].id } },
          'seasonal',
        );
        await audit(pool, {
          statement: `UPDATE realm_memberships SET state=state||'{"awaitingEntry":true}' WHERE realm='seasonal'`,
          error: /untransferred progress/,
        });
        assert.ok((await s.rollover(season, 'Storm tide')) >= 1);
        assert.equal(await s.rollover(season, 'Storm tide'), 0);
        await audit(pool);
        const after = await self();
        assert.equal(after.money.gold, initial.money.gold + v.money.gold);
        assert.equal(after.money.shards, (initial.money.shards ?? 0) + 2);
        assert.equal(after.items.find((i) => i.id === item.id)!.location, 'season');
        assert.equal(after.heroes.length, initial.heroes.length + 1);
        assert.equal(after.runes.find((r) => r.id === v.runes[0].id)!.escrow, false);
        const reset = await self(a, 'seasonal');
        assert.equal(reset.items.length, 0);
        assert.equal(reset.money.shards, 0);
        assert.equal(reset.heroes.length, 0);
        assert.equal(reset.season, 'Storm tide');
        assert.ok(reset.cosmetics.includes(1));
        assert.equal((await s.social(a, 'seasonal')).trades.length, 0);
        assert.equal((await s.social(a, 'seasonal')).listings.length, 0);
        const mismatch = await pool.query(
          'select owner,realm,currency,sum(change) as net,amount from ledger_entries join balances using(owner,realm,currency) group by owner,realm,currency,amount having sum(change)<>amount',
        );
        assert.equal(mismatch.rowCount, 0);
        assert.equal((await pool.query('select * from season_transfers where owner=$1', [a])).rowCount, 1);
      },
    );
    await t.test(
      'skipped seasons neither grant another starter balance nor permit involuntary entry',
      async () => {
        const idle = await self(b);
        await assert.rejects(s.inspect(a, 'seasonal', b), /not entered/);
        await assert.rejects(interact(a, { type: 'trade', player: b }, 'seasonal'), /not entered/);
        assert.equal((await s.status(b, 'seasonal', 0)).profile, undefined);
        // Only the owner who explicitly opened the reset profile entered this season.
        assert.equal(await s.rollover('Storm tide', 'Quiet sky'), 1);
        assert.equal(await s.rollover('Quiet sky', 'Daybreak'), 0);
        assert.deepEqual((await self(b)).money, idle.money);
        const rows = await pool.query('select * from season_transfers where owner=$1', [b]);
        assert.equal(rows.rowCount, 1);
        const returns = await Promise.all(Array.from({ length: 5 }, () => self(b, 'seasonal')));
        assert.equal(new Set(returns.map((p) => p.revision)).size, 1);
        assert.equal(returns[0].season, 'Daybreak');
        assert.equal(returns[0].heroes.length, 0);
        assert.equal(returns[0].money.gold, 400);
        assert.ok(!('awaitingEntry' in returns[0]));
        assert.equal((await s.inspect(a, 'seasonal', b)).id, b);
        assert.equal(await s.rollover('Daybreak', 'Moonrise'), 1);
        assert.equal((await self(b)).money.gold, idle.money.gold + 400);
        assert.equal(await s.rollover('Daybreak', 'Moonrise'), 0);
        const mismatch = await pool.query(
          'select owner,realm,currency,sum(change) as net,amount from ledger_entries join balances using(owner,realm,currency) group by owner,realm,currency,amount having sum(change)<>amount',
        );
        assert.equal(mismatch.rowCount, 0);
      },
    );
    await t.test('a seal survives a lost response and restart, even with concurrent requests', async () => {
      const observed: string[] = [];
      const tracked = () =>
        new GameStore(pool, (_before, _after, kind) => {
          if (kind === 'unseal' || kind === 'vend') observed.push(kind);
        });
      s = tracked();
      const prior = await s.merchantTotals();
      async function verifyTotals(issued: number, sold: number) {
        assert.deepEqual(await s.merchantTotals(), {
          merchant_issued: prior.merchant_issued + issued,
          merchant_sold: prior.merchant_sold + sold,
          merchant_held: prior.merchant_held + issued - sold,
        });
      }
      const buyer = await s.identify('guest-' + randomUUID(), 'Violet');
      const start = await act(buyer, { type: 'create', classId: 2, name: 'Garnet' });
      const { request: quote } = sealQuote(start, 1, 0);
      const request = randomUUID();
      const buy = () => s.act(buyer, 'eternal', request, quote);
      const tries = await Promise.all(Array.from({ length: 6 }, buy));
      const first = tries[0];
      assert.equal(first.revision, start.revision + 1);
      assert.equal(first.money.gold, start.money.gold - quote.price);
      const item = first.items.find((i) => i.id === first.lastUnseal)!;
      assert.ok(item.merchant && item.bound);
      for (const result of tries) assert.deepEqual(result.items, first.items);
      const extra = await Promise.allSettled(Array.from({ length: 3 }, () => act(buyer, quote)));
      assert.ok(extra.every((r) => r.status === 'rejected'));
      assert.deepEqual(observed, ['unseal']);
      await verifyTotals(1, 0);
      await pool.end();
      pool = factory();
      s = tracked();
      const restored = await self(buyer);
      assert.equal(restored.lastUnseal, item.id);
      assert.deepEqual(restored.items, first.items);
      assert.deepEqual((await buy()).money, first.money);
      await assert.rejects(act(a, { type: 'vend', item: item.id }), /Unknown/);
      const sale = { type: 'vend', item: item.id } as const;
      const sold = await Promise.allSettled([act(buyer, sale), act(buyer, sale)]);
      assert.equal(sold.filter((r) => r.status === 'fulfilled').length, 1);
      const after = await self(buyer);
      assert.equal(after.money.gold, first.money.gold + resale(item));
      assert.equal(after.lastUnseal, undefined);
      assert.deepEqual(after.items, start.items);
      assert.deepEqual((await buy()).items, after.items, 'replayed purchase cannot restore a sold item');
      assert.deepEqual(observed, ['unseal', 'vend']);
      await verifyTotals(1, 1);
      const twice = sealQuote(after, 2, 0).request;
      const race = await Promise.allSettled([act(buyer, twice), act(buyer, twice)]);
      assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
      const balance = await self(buyer);
      assert.equal(balance.money.gold, after.money.gold - twice.price);
      const invalid = sealQuote(balance, 1, 2).request;
      await assert.rejects(act(buyer, invalid), /Requires/);
      assert.deepEqual((await self(buyer)).items, balance.items);
      assert.equal((await self(buyer)).money.gold, balance.money.gold);
      assert.deepEqual(observed, ['unseal', 'vend', 'unseal']);
      await verifyTotals(2, 1);
      await audit(pool);
    });
    await t.test('private shop, automatic salvage, bulk actions and reward storage', () =>
      exerciseEconomy(s, pool),
    );
    await t.test('patch notes are claimed once across tabs, realms and a guest upgrade', async () => {
      const guest = randomUUID(),
        linked = randomUUID(),
        second = randomUUID();
      const player = await s.identify(guest),
        other = await s.identify(second);
      const bothRealms = () => Promise.all([self(player), self(player, 'seasonal')]);
      const before = await bothRealms();
      const events = await s.pendingEvents(1000);
      for (const sequence of [0, -1, 1.5, 2_147_483_648])
        await assert.rejects(s.claimPatch(guest, player, sequence), /Invalid patch/);
      const claims = await Promise.all(Array.from({ length: 8 }, () => s.claimPatch(guest, player, 7)));
      assert.deepEqual(
        claims.sort((x, y) => x - y),
        [0, 7, 7, 7, 7, 7, 7, 7],
      );
      assert.equal(await s.claimPatch(guest, player, 3), 7);
      await assert.rejects(s.claimPatch(guest, other, 9), /account has changed/);
      assert.equal(await s.claimPatch(second, other, 7), 0);
      assert.equal(await s.link(guest, linked), player);
      await assert.rejects(s.claimPatch(guest, player, 9), /account has changed/);
      assert.equal(await s.claimPatch(linked, player, 7), 7);
      assert.equal(await s.claimPatch(linked, player, 9), 7);
      assert.equal(await s.claimPatch(linked, player, 8), 9);
      assert.deepEqual(await bothRealms(), before);
      assert.deepEqual(await s.pendingEvents(1000), events);
      await assert.rejects(
        pool.query('update players set last_patch = -1 where id = $1', [player]),
        /player_last_patch_nonnegative/,
      );
    });
    await t.test(
      'the outbox publishes revision hints and cleans expired hints without removing receipts',
      async () => {
        const events = await s.pendingEvents(1000);
        assert.ok(events.length > 2);
        for (const row of events) {
          assert.deepEqual(Object.keys(row).sort(), ['created', 'id', 'owner', 'realm', 'revision']);
          assert.ok(row.revision > 0);
        }
        const first = events[0],
          last = events.at(-1)!;
        assert.equal((await s.pendingEvents(1, 1))[0].id, events[1].id);
        await s.published([first.id, last.id]);
        await s.published([first.id]);
        assert.equal((await s.pendingEvents(1000)).length, events.length - 2);
        await pool.query("update game_outbox set published_at=now()-interval '8 days' where id=$1", [
          first.id,
        ]);
        const before = (await pool.query('select count(*) as count from receipts')).rows[0].count;
        await s.maintenance();
        assert.equal((await pool.query('select id from game_outbox where id=$1', [first.id])).rowCount, 0);
        assert.equal((await pool.query('select id from game_outbox where id=$1', [last.id])).rowCount, 1);
        assert.equal((await s.pendingEvents(1000)).length, events.length - 2);
        assert.equal((await pool.query('select count(*) as count from receipts')).rows[0].count, before);
      },
    );
  },
);
