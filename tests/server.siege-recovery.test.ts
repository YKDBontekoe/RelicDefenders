import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { randomUUID } from 'node:crypto';
import { FrontierHost } from '../apps/server/frontier';
import { Strongholds } from '../apps/server/strongholds';
import { emptyEstate } from '../packages/content/frontier/estate';
import { RuleError } from '../packages/content/rule';
import { FrontierStore, type EstateChange } from '../packages/db/frontier';
import { buildHero } from '../packages/progression/build';
import { estateAccount } from '../packages/progression/estate';
import { HZ, initPhysics, type FrontierSave } from '../packages/sim';
import { hostileArea } from '../packages/sim/damage';
import { cleared, finishSiege } from '../packages/sim/frontier/stakes';
import { fieldConfig, found, homestead, land } from './frontier.fixture';

await initPhysics();

function battle(t: TestContext) {
  const h = homestead();
  t.after(() => h.world.dispose());
  h.action(found);
  h.action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
  return { ...h, siege: h.world.sieges.owners.get(h.id)! };
}

void test('a paid repair survives a lost reply and does not charge the first instalment twice', async (t) => {
  const { world, siege, p, id, action, ctx } = battle(t);
  const m = siege.a.members.get(id)!;
  m.view.z = -3;
  hostileArea(siege.a, siege.c, 0.4, 500);
  action({ type: 'emergency', part: 0 });
  for (let i = 0; i < HZ; i++) world.step(world.now + 1000 / HZ);
  assert.ok(siege.instalment);
  const hp = siege.c.hp;
  const gold = p.money.gold;
  let charges = 0;
  let stored = siege.capture();
  const store = {
    checkpoint: async () => true,
    personal: async () => structuredClone(stored),
    async change(order: EstateChange) {
      charges++;
      stored = { owner: id, name: p.name, ...order.apply(p, world.now, ctx) };
      stored.estate.revision++;
      throw Error('Connection lost after commit.');
    },
  };
  const writer = new Strongholds(store, world, new Set());
  writer.step(1);
  await writer.wait(id);
  assert.ok(stored.estate.castle!.hp > hp);
  assert.ok(p.money.gold < gold);
  assert.equal(siege.c.hp, stored.estate.castle!.hp);
  assert.equal(siege.b.repairs, gold - p.money.gold);
  assert.equal(siege.b.healing?.work?.done, stored.battle?.healing?.work?.done);
  assert.equal(siege.pending, false);
  writer.step(2);
  await writer.wait(id);
  assert.equal(charges, 1);
});

for (const offline of [false, true]) {
  const reason = offline ? 'a helper read fails' : 'a helper earns a new design';
  void test('a rejected checkpoint closes a paid siege once even when ' + reason, async (t) => {
    if (offline) t.mock.method(console, 'error', () => undefined);
    const { id, siege, p, world, estate } = battle(t);
    const helper = randomUUID();
    const party = randomUUID();
    const visitor = { owner: helper, name: 'Birch', estate: emptyEstate() };
    world.load(visitor);
    world.join(party, helper, visitor.name, [buildHero(p, p.heroes[0])], []);
    const { save } = world.change(
      party,
      helper,
      {
        revision: estate().revision,
        request: randomUUID(),
        action: { type: 'reinforce', siege: siege.b.id },
      },
      estateAccount(p),
      world.now,
    );
    save.estate.revision++;
    world.load(save);
    cleared(siege.a, siege.b);
    const spoils = siege.seat.get(helper)!.spoils;
    Object.assign(spoils, { gold: 13, waves: 1, plans: ['moon'] });
    const result = finishSiege(land.seed, siege.capture(), world.now, false);
    result.save.estate.revision++;
    const helperSave = structuredClone(visitor);
    helperSave.estate.rewards.push('moon');
    const reads: string[] = [];
    const store = {
      checkpoint: async () => false,
      change: async () => assert.fail('A paid siege must never pay again.'),
      personal: async (owner: string) => {
        reads.push(owner);
        if (offline && owner === helper) throw Error('Helper unavailable.');
        return structuredClone(owner === id ? result.save : helperSave);
      },
    };
    const writer = new Strongholds(store, world, new Set());
    writer.step(0);
    await writer.wait(id);
    writer.step(1);
    await writer.wait(id);
    assert.equal(world.sieges.owners.size, 0);
    assert.equal(world.sieges.byMember.size, 0);
    assert.equal(world.explorers.get(helper)?.recent?.gold, 13);
    assert.equal(world.estates.get(helper)?.estate.rewards.includes('moon'), !offline);
    assert.equal(estate().history.secured, 1);
    assert.deepEqual(reads, [id, helper]);
  });
}

void test('a commit with no cash-out reply closes the pending order without repeating it', async (t) => {
  const { world, id, siege, p, ctx } = battle(t);
  cleared(siege.a, siege.b);
  let stored: FrontierSave = siege.capture();
  let writes = 0;
  let reads = 0;
  const failed = Error('Connection lost after commit.');
  const rejected = new RuleError('The castle changed.');
  const store = Object.assign(Object.create(FrontierStore.prototype) as FrontierStore, {
    land: async () => land,
    battles: async () => [structuredClone(stored)],
    checkpoint: async () => true,
    personal: async () => {
      reads++;
      return structuredClone(stored);
    },
    async change(order: EstateChange) {
      writes++;
      if (writes === 1) throw rejected;
      if (writes === 2) throw failed;
      stored = { owner: id, name: p.name, ...order.apply(p, world.now, ctx) };
      stored.estate.revision++;
      throw failed;
    },
  });
  const host = await FrontierHost.open({ frontier: store, profile: async () => p });
  t.after(() => host.close());
  const party = fieldConfig.runId;
  host.world.join(party, id, p.name, [buildHero(p, p.heroes[0])], []);
  const revision = stored.estate.revision;
  const secure = () =>
    host.execute(party, id, {
      revision,
      request: randomUUID(),
      action: { type: 'secure', wave: 1, confirm: true },
    });
  await assert.rejects(secure(), rejected);
  assert.equal(reads, 0);
  await assert.rejects(secure(), failed);
  assert.equal(host.world.sieges.owners.get(id)?.pending, false);
  const reply = await secure();
  assert.equal(reply.revision, revision + 1);
  assert.match(reply.message, /Secured wave 1/);
  assert.equal(host.world.sieges.owners.size, 0);
  assert.equal(host.world.explorers.get(id)?.recent?.gold, siege.seat.get(id)?.spoils.gold);
  assert.equal(writes, 3);
  assert.equal(reads, 2);
});

void test('a delayed checkpoint read cannot displace a later scan or settle another run', async (t) => {
  const { world, siege, id, estate } = battle(t);
  cleared(siege.a, siege.b);
  const result = finishSiege(land.seed, siege.capture(), world.now, false);
  result.save.estate.revision++;
  const newer = siege.capture();
  newer.estate.revision += 2;
  const unrelated = structuredClone(result.save);
  unrelated.estate.history.records[0].id = randomUUID();
  let reads = 0;
  const store = {
    checkpoint: async () => false,
    change: async () => assert.fail('A checkpoint must never charge a player.'),
    personal: async () => {
      if (++reads === 1) return unrelated;
      world.load(newer);
      return result.save;
    },
  };
  const writer = new Strongholds(store, world, new Set());
  for (const tick of [1, 2]) {
    siege.dirty = true;
    writer.step(tick);
    await writer.wait(id);
    assert.equal(world.sieges.owners.get(id), siege);
    assert.equal(estate().history.secured, 0);
    assert.equal(world.explorers.get(id)?.recent, undefined);
  }
  assert.equal(estate().revision, newer.estate.revision);
  assert.equal(reads, 2);
});
