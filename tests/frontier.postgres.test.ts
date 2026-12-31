import { anchor, landProblem, metres } from '../packages/content/frontier/placement';
import { field, terrainSeed, siteAt } from '../packages/content/frontier/land';
import { castleRules } from '../packages/content/frontier/rules';
import { FrontierHost } from '../apps/server/frontier';
import { estateAccount } from '../packages/progression/estate';
import test, { type TestContext } from 'node:test';
import { ClassId, DefenseId, ModeId, RegionId } from '../packages/content';
import { hit, originAttack, hostileArea } from '../packages/sim/damage';
import { finishSiege } from '../packages/sim/frontier/stakes';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { GameStore } from '../packages/db';
import type { EstateChange } from '../packages/db/frontier';
import { buildHero } from '../packages/progression/build';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { initPhysics } from '../packages/sim';
import type { FrontierIntent } from '../packages/sim/types';
import { workUntil } from '../packages/sim/frontier/work';
import { found, piece } from './frontier.fixture';
import { audit } from './progress.audit';

const local = { skip: !process.env.TEST_DATABASE_URL };
async function isolated(t: TestContext) {
  await initPhysics();
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.ok(url.pathname.endsWith('_test') && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  const admin = new Pool({ connectionString: url.href });
  const name = 'rd_' + randomUUID().replaceAll('-', '') + '_test';
  await admin.query('CREATE DATABASE ' + name);
  url.pathname = '/' + name;
  const open = () => new Pool({ connectionString: url.href, max: 14 });
  let pool = open();
  t.after(async () => {
    await pool.end();
    try {
      await admin.query('DROP DATABASE ' + name);
    } finally {
      await admin.end();
    }
  });
  return {
    get pool() {
      return pool;
    },
    async reopen() {
      await pool.end();
      pool = open();
      return new GameStore(pool);
    },
  };
}
void test(
  'a stored version one frontier keeps its original generator and seed across restarts',
  local,
  async (t) => {
    const db = await isolated(t);
    let store = new GameStore(db.pool);
    await store.migrate();
    const original = { version: 1, seed: 47213 };
    await db.pool.query('INSERT INTO frontier_world (id, version, seed) VALUES (1,$1,$2)', [
      original.version,
      original.seed,
    ]);
    for (let n = 0; n < 2; n++) {
      const land = await store.frontier.land();
      assert.deepEqual(land, original);
      assert.equal(siteAt(terrainSeed(land), { x: 20, z: -4 })?.name, 'Thornmere');
      if (!n) store = await db.reopen();
    }
  },
);

void test(
  'persistent frontier arbitration, receipts, failed relocation and restoration',
  local,
  async (t) => {
    const db = await isolated(t);
    let store = new GameStore(db.pool);
    await store.migrate();
    const worlds = await Promise.all(Array.from({ length: 6 }, () => store.frontier.land()));
    const land = worlds[0];
    assert.equal(land.version, field.version);
    for (const entry of worlds) assert.deepEqual(entry, land);
    const a = await store.identify('guest-' + randomUUID(), 'Alder');
    const b = await store.identify('guest-' + randomUUID(), 'Pine');
    const party = randomUUID();
    const live = new FrontierWorld(land, party);
    t.after(() => live.dispose());
    live.now = Date.now();
    for (const owner of [a, b]) {
      await store.act(owner, 'eternal', randomUUID(), { type: 'create', classId: 0, name: 'Builder' });
      const p = await store.profile(owner, 'eternal');
      live.load(await store.frontier.personal(owner));
      live.join(party, owner, p.name, [buildHero(p, p.heroes[0])], []);
    }
    function change(owner: string, revision: number, action: FrontierIntent): EstateChange {
      const request = randomUUID();
      return {
        owner,
        revision,
        request,
        kind: action.type,
        territory: action.type === 'claim' || action.type === 'relocate',
        apply: (profile, now) =>
          live.change(party, owner, { request, revision, action }, estateAccount(profile), now).save,
      };
    }
    const requests = [change(a, 0, found), change(b, 0, { ...found, x: 4 })];
    const attempts = await Promise.allSettled(requests.map((c) => store.frontier.change(c)));
    assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
    const index = attempts.findIndex((result) => result.status === 'fulfilled');
    const failed = attempts[1 - index];
    assert.ok(failed.status === 'rejected' && /reserved/.test(String(failed.reason)));
    const winner = requests[index],
      owner = winner.owner,
      loser = requests[1 - index].owner;
    assert.equal((await store.profile(loser, 'eternal')).money.gold, 400);
    const first = await store.frontier.personal(owner);
    live.load(first);
    assert.equal((await store.profile(owner, 'eternal')).money.gold, 320);
    assert.equal((await store.frontier.nearby(found, 5)).length, 1);
    const duplicate = await store.frontier.change(winner);
    assert.ok(duplicate.duplicate);
    assert.equal(duplicate.profiles[0].money.gold, 320);
    await assert.rejects(store.frontier.change(change(owner, 0, { type: 'hire' })), /changed/);
    const c = first.estate.castle!;
    const purchase = change(owner, 1, {
      type: 'order',
      pieces: [piece('gate', 0, 5), piece('wall', 4, 5), piece('wall', -4, 5)],
    });
    const orders = await Promise.all([store.frontier.change(purchase), store.frontier.change(purchase)]);
    assert.equal(orders.filter((o) => o.duplicate).length, 1);
    const save = orders.find((o) => !o.duplicate)!.save;
    live.load(save);
    store = await db.reopen();
    await store.migrate();
    assert.deepEqual(await store.frontier.land(), land);
    const reloaded = await store.frontier.personal(owner);
    assert.deepEqual(
      reloaded.estate.castle!.jobs.map((j) => j.worker),
      [1, 2, 0],
    );
    workUntil(land.seed, reloaded.estate, Date.now() + 65000);
    assert.equal(reloaded.estate.castle!.jobs.length, 0);
    assert.ok(reloaded.estate.castle!.parts.every((p) => !p.unfinished));
    const preMove = await store.profile(owner, 'eternal');
    assert.equal(preMove.money.gold, 211);
    const at = live.explorers.get(owner)!.member.view;
    at.x = 22;
    const move = change(owner, 2, { type: 'relocate', x: 22, z: 0, confirm: true });
    await assert.rejects(
      store.frontier.change({
        ...move,
        apply: (profile, now, source) => {
          const candidate = move.apply(profile, now, source);
          profile.money.gold = -1;
          return candidate;
        },
      }),
      /balance/,
    );
    assert.equal((await store.frontier.personal(owner)).estate.castle!.x, c.x);
    assert.equal((await store.profile(owner, 'eternal')).money.gold, 211);
    assert.equal((await store.frontier.change(move)).save.estate.castle!.x, 22);
    assert.equal((await store.frontier.nearby(c, 3)).length, 0);
    assert.equal((await store.frontier.nearby({ x: 22, z: 0 }, 3)).length, 1);
    await store.frontier.position(owner, { x: 60.5, z: -2.3 });
    const after = await store.frontier.personal(owner);
    assert.equal(after.estate.position?.x, 60.5);
    assert.equal(after.estate.revision, 3);
    assert.equal(after.estate.castle!.parts.length, 3);
    const host = await FrontierHost.open(store);
    try {
      const p = await store.profile(loser, 'eternal');
      await host.prepare(loser);
      host.world.join(party, loser, p.name, [buildHero(p, p.heroes[0])], []);
      const traveler = host.world.explorers.get(loser)!.member.view;
      Object.assign(traveler, { x: 1.75, z: 5.25 });
      const survey = () =>
        host.execute(party, loser, { action: { type: 'survey' }, revision: 0, request: randomUUID() });
      const result = await survey();
      assert.ok(result.plot);
      assert.equal(result.profiles.length, 0);
      assert.equal(result.revision, 0);
      await assert.rejects(survey(), /Wait a moment/);
      const plot = anchor(land.seed, result.plot);
      assert.equal((await store.frontier.nearby({ x: 22.25, z: -0.75 }, 0.75)).length, 1);
      assert.equal((await store.frontier.nearby({ x: 22.25, z: -0.76 }, 0.75)).length, 0);
      assert.ok(metres(plot, after.estate.castle!) > castleRules.reserve * 2);
      assert.equal(landProblem(land.seed, plot, [after.estate.castle!]), '');
      const foundPlot = () =>
        host.execute(party, loser, {
          request: randomUUID(),
          revision: 0,
          action: { type: 'claim', x: plot.x, z: plot.z },
        });
      await assert.rejects(foundPlot(), /steps/);
      assert.equal((await store.profile(loser, 'eternal')).money.gold, 400);
      assert.equal((await store.frontier.nearby(plot, 5)).length, 0);
      Object.assign(traveler, plot, { z: plot.z - 6 });
      await foundPlot();
      assert.equal((await store.profile(loser, 'eternal')).money.gold, 320);
      assert.equal((await store.frontier.nearby(plot, 5))[0].owner, loser);
      assert.equal((await store.frontier.nearby(after.estate.castle!, 5))[0].owner, owner);
    } finally {
      await host.close();
    }
    await audit(db.pool);
  },
);

void test(
  'siege recovery and atomic group cash-out survive rollback, duplicate delivery, old checkpoints and defeat',
  local,
  async (t) => {
    const db = await isolated(t);
    let game = new GameStore(db.pool);
    await game.migrate();
    let store = game.frontier;
    const land = await store.land();
    const owner = await game.identify('guest-' + randomUUID(), 'Watchtower');
    const helper = await game.identify('guest-' + randomUUID(), 'Pebble');
    const party = randomUUID();
    const fresh = () =>
      new FrontierWorld(land, party, {
        draw: (event) => (event.includes('quantity') ? 0xffffffff : event.includes('prize') ? 0 : 111031),
      });
    let world = fresh();
    t.after(() => world.dispose());
    world.now = Date.now();
    async function join(id: string) {
      const profile = await game.profile(id, 'eternal');
      world.load(await store.personal(id));
      world.join(party, id, profile.name, [buildHero(profile, profile.heroes[0])], []);
      return profile;
    }
    for (const id of [owner, helper])
      await game.act(id, 'eternal', randomUUID(), {
        type: 'create',
        classId: ClassId.Engineer,
        name: 'Sentry',
      });
    const before = await join(owner),
      companion = await join(helper);
    const act = async (action: FrontierIntent, id = owner) => {
      const revision = world.estates.get(owner)!.estate.revision;
      const request = randomUUID();
      const input = { request, revision, action };
      const result = await store.change({
        owner,
        request,
        revision,
        kind: action.type,
        territory: action.type === 'claim',
        apply: (profile, now) => world.change(party, id, input, estateAccount(profile), now).save,
      });
      world.load(result.save);
      world.step(world.now);
      return result.save;
    };
    const tick = () => world.step(world.now + 1000 / 30);
    await act(found);
    const defense = { kind: DefenseId.BoltTurret, hero: before.heroes[0].id, surface: 'ground' as const };
    await act({ type: 'order', pieces: [-4, 4].map((x) => ({ ...piece('defense', x, 0), defense })) });
    world.step(world.now + 40001);
    const start = { type: 'siege', confirm: true, difficulty: 0, risks: [] } as const;
    await act({ ...start, risks: [] });
    const first = world.sieges.owners.get(owner)!;
    const run = first.b.id;
    await act({ type: 'reinforce', siege: run }, helper);
    for (let seq = 1; seq <= 100; seq++) {
      world.input(helper, { seq, x: seq % 2 ? -0.5 : 0.5, z: 0, pitch: 0, yaw: 0 });
      tick();
    }
    const m = first.a.members.get(helper)!;
    hit(first.a, originAttack(m, 'weapon', { id: 0 }, 0, m.view), first.a.foes[0], 250);
    hostileArea(first.a, first.c, 0.2, 110);
    tick();
    const old = first.capture();
    assert.equal(await store.checkpoint(old), true);
    assert.ok(old.battle!.enemies.length > 0);
    const damaged = first.c.hp;
    assert.ok(damaged < first.c.maxHp);
    world.dispose();
    await t.test('the estate migration can run over an earlier world with a live siege', async () => {
      const day = Math.floor(Date.now() / 86400000);
      await game.addPlaytime([
        {
          owner,
          day,
          mode: ModeId.Frontier,
          map: RegionId.EmberfallKeep,
          hero: ClassId.Engineer,
          seconds: 37,
        },
      ]);
      const saved = await store.battles();
      const url = new URL('../packages/db/migrations/0005_frontier.sql', import.meta.url);
      await db.pool.query(await readFile(url, 'utf8'));
      assert.deepEqual(await store.land(), land);
      assert.deepEqual(await store.battles(), saved);
      assert.equal((await game.ownPlaytime(owner, day)).seconds, 37);
    });
    game = await db.reopen();
    store = game.frontier;
    world = fresh();
    world.now = Date.now();
    // Exercise the real boot path before resuming with deterministic draws.
    const host = await FrontierHost.open(game);
    try {
      const loaded = host.world.sieges.owners.get(owner)!;
      assert.equal(loaded.b.id, run);
      assert.equal(loaded.c.hp, damaged);
      for (const profile of [before, companion]) {
        const seat = loaded.a.members.get(profile.id)!;
        assert.equal(seat.view.connected, false);
        assert.equal(seat.lootContext!().target, profile.target);
        assert.equal(seat.lootContext!().level, profile.heroes[0].level);
      }
    } finally {
      await host.close();
    }
    const [battle] = await store.battles();
    assert.equal(battle.battle!.defenders.length, 2);
    world.load(battle);
    const siege = world.sieges.owners.get(owner)!;
    assert.equal(siege.c.hp, damaged);
    assert.equal(siege.a.foes.length, old.battle!.enemies.length);
    assert.ok(siege.b.defenders.every((d) => !d.hero.connected));
    await join(owner);
    await join(helper);
    assert.ok(siege.b.defenders.every((d) => d.hero.connected));
    for (let n = 0; n < 3600 && siege.b.combat && !siege.lost; n++) tick();
    assert.equal(siege.b.combat, false);
    assert.equal(await store.checkpoint(siege.capture()), true);
    const revision = battle.estate.revision;
    world.connect(owner, false);
    assert.throws(() => world.sieges.secure(party, owner, revision, 1, world.now), /Only the owner/);
    world.connect(owner, true);
    const state = world.sieges.secure(party, owner, revision, 1, world.now);
    const grants = state.grants;
    assert.deepEqual(
      grants.map((g) => g.reward.gold),
      [27, 13],
    );
    assert.ok(grants.every((g) => g.plans.length === 1 && g.reward.loot.length > 0));
    const cost = before.money.gold - 80 - 2 * 35;
    const request = randomUUID();
    const change: EstateChange = {
      owner,
      kind: 'secure',
      run,
      revision,
      request,
      grants,
      apply: () => structuredClone(state.save),
    };
    const broken = structuredClone(grants);
    broken[1].reward.config.runId = randomUUID();
    await assert.rejects(store.change({ ...change, grants: broken }), /recipient/);
    assert.equal((await game.profile(owner, 'eternal')).money.gold, cost);
    assert.equal((await store.battles()).length, 1);
    assert.equal((await db.pool.query('SELECT count(*)::int as n FROM checkpoints')).rows[0].n, 0);
    assert.equal((await db.pool.query('SELECT count(*)::int as n FROM frontier_unlocks')).rows[0].n, 0);
    // Drop the owner's room seat and interrupt the helper's transport after the
    // valid cash-out has locked both profiles but before either grant is written.
    let commits = 0;
    const inFlight: EstateChange = {
      ...change,
      apply: (...args) => {
        commits++;
        world.leave(party, owner);
        world.connect(helper, false);
        return change.apply(...args);
      },
    };
    const responses = await Promise.all([store.change(inFlight), store.change(inFlight)]);
    assert.equal(commits, 1);
    assert.equal(responses.filter((r) => r.duplicate).length, 1);
    await assert.rejects(store.change({ ...change, request: randomUUID() }), /changed/);
    assert.equal(await store.checkpoint(old), false);
    assert.equal((await store.battles()).length, 0);
    for (const { reward } of grants) await game.settle(reward.playerId, 'eternal', reward);
    assert.equal((await game.profile(owner, 'eternal')).money.gold, cost + 27);
    assert.equal((await game.profile(helper, 'eternal')).money.gold, companion.money.gold + 13);
    for (const id of [owner, helper]) {
      const personal = await store.personal(id);
      assert.equal(personal.estate.rewards.length, 1);
      const p = await game.profile(id, 'eternal');
      assert.ok(p.items.length > before.items.length);
    }
    const earned = await store.personal(owner);
    assert.ok(earned.estate.castle?.discount);
    world.load(earned);
    assert.equal(world.sieges.byMember.size, 0);
    assert.equal(world.explorers.has(owner), false);
    assert.equal(world.explorers.get(helper)?.member.view.connected, false);
    await join(owner);
    await join(helper);
    assert.equal(world.privateState(owner).frontier?.active, undefined);
    assert.equal(world.privateState(helper).frontier?.recent?.gold, 13);
    assert.equal(world.estates.get(owner)!.estate.history.secured, 1);
    world.explorers.get(owner)!.member.view.z = -4;
    await act({ ...start, risks: [] });
    const second = world.sieges.owners.get(owner)!;
    await act({ type: 'reinforce', siege: second.b.id }, helper);
    // A checkpoint from before the personal design list still has the full unlock ledger.
    const legacy = second.capture();
    for (const entry of legacy.battle!.defenders) delete entry.knownPlans;
    assert.equal(await store.checkpoint(legacy), true);
    const recovered = await FrontierHost.open(game);
    try {
      const active = recovered.world.sieges.owners.get(owner)!;
      for (const { reward, plans } of grants) {
        const seat = active.seat.get(reward.playerId)!;
        assert.deepEqual(seat.knownPlans, plans);
        assert.equal(seat.hero.connected, false);
      }
    } finally {
      await recovered.close();
    }
    hostileArea(second.a, second.c, 1, 100000);
    tick();
    assert.ok(second.lost);
    const end = finishSiege(land.seed, second.capture(), world.now, true);
    const lose: EstateChange = {
      owner,
      kind: 'defeat',
      run: second.b.id,
      revision: end.save.estate.revision,
      request: randomUUID(),
      apply: () => structuredClone(end.save),
    };
    await store.change(lose);
    assert.equal((await store.change(lose)).duplicate, true);
    assert.equal(await store.checkpoint(second.capture()), false);
    const after = await store.personal(owner);
    assert.equal(after.estate.castle, undefined);
    assert.ok(after.estate.ruins);
    assert.equal(after.estate.beforeSiege?.pieces.length, 2);
    assert.equal(after.estate.history.earnings, 27);
    assert.equal(after.estate.history.defeats, 1);
    assert.equal((await game.profile(owner, 'eternal')).money.gold, cost + 27);
    await t.test('a new claim at expired ruins beats a stale reclaim at the original anchor', async (t) => {
      const expiry = after.estate.ruins!.ruinsUntil!;
      let now = expiry - 1;
      t.mock.method(Date, 'now', () => now);
      world.load(after);
      const claim = (id: string) => {
        const request = randomUUID();
        const revision = world.estates.get(id)!.estate.revision;
        const input = { request, revision, action: found };
        return store.change({
          owner: id,
          request,
          revision,
          kind: 'claim',
          territory: true,
          apply: (profile, at) => world.change(party, id, input, estateAccount(profile), at).save,
        });
      };
      for (const id of [owner, helper]) Object.assign(world.explorers.get(id)!.member.view, field.spawn);
      assert.equal((await store.nearby(found, 1))[0].owner, owner);
      await assert.rejects(claim(helper), /reserved/);
      now = expiry;
      world.step(now);
      assert.equal((await store.nearby(found, 1)).length, 0);
      // The first payment commits before the field publishes its new castle to the old owner.
      await claim(helper);
      await assert.rejects(claim(owner), /reserved/);
      assert.deepEqual(
        (await store.nearby(found, 1)).map((s) => s.owner),
        [helper],
      );
      assert.equal((await game.profile(owner, 'eternal')).money.gold, cost + 27);
      assert.equal((await store.personal(owner)).estate.beforeSiege?.pieces.length, 2);
    });
    await audit(db.pool);
  },
);
