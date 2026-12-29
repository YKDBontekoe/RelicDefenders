import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { GameStore } from '../../packages/db';
import { wireProfile } from '../../packages/db/profiles';
import {
  economy,
  overflowLock,
  previewLoot,
  offerPrice,
  type Action,
  type Profile,
} from '../../packages/progression';
import { drop, reward } from '../progress.fixture';
import { audit } from '../progress.audit';

function checkpoint(p: Profile, quantity: number) {
  return reward(p, {
    result: 'checkpoint',
    key: 'test-' + randomUUID(),
    config: { ...reward(p).config, runId: randomUUID(), difficulty: 0 },
    xp: 0,
    gold: 0,
    crystals: 0,
    essence: 0,
    valor: 0,
    shards: 0,
    kills: {},
    bosses: [],
    secrets: [],
    weapons: {},
    defenses: {},
    loot: Array.from({ length: quantity }, (_, i) =>
      drop(p, {
        id: randomUUID(),
        seed: i + 56,
        secondarySeed: 5000 + i,
        source: 'enemy',
        bonus: 0,
        roll: { sense: 'keen', strength: 1, pity: 0, target: -1, level: 1 },
      }),
    ),
  });
}

async function race(s: GameStore, p: Profile, action: Action) {
  // Two tabs submit the same reviewed inventory with different request
  // IDs. Each tab also retries twice while the profile lock is contended.
  const keys = [randomUUID(), randomUUID()];
  const act = (request: string) => s.act(p.id, p.realm, request, action);
  const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => act(keys[i % 2])));
  const won = results.findIndex((r) => r.status === 'fulfilled');
  assert.ok(won === 0 || won === 1);
  const winner = results[won];
  assert.equal(winner.status, 'fulfilled');
  const after = winner.value;
  assert.equal(after.revision, p.revision + 1);
  for (const [i, result] of results.entries()) {
    if (i % 2 === won) assert.deepEqual(result, winner);
    else {
      assert.equal(result.status, 'rejected');
      assert.match(String(result.reason), /changed/);
    }
  }
  // Replay after losing the HTTP response, then try a second purchase with a fresh request ID.
  assert.deepEqual(await act(keys[won]), after);
  await assert.rejects(act(randomUUID()), /changed/);
  assert.deepEqual(await s.profile(p.id, p.realm), after);
  return after;
}
async function shop(s: GameStore, p: Profile) {
  const change = (action: Action) => s.act(p.id, p.realm, randomUUID(), action);
  const before = await change({ type: 'display', tier: 7, slot: 2, level: 1, revision: p.revision });
  assert.ok(before.display);
  assert.deepEqual((await s.profile(p.id, p.realm)).display, before.display);
  await assert.rejects(
    change({ type: 'purchase', item: before.display.item.id, revision: before.revision }),
    /Crown Shards/,
  );
  const funds = checkpoint(before, 0);
  funds.config.difficulty = 5;
  funds.shards = economy.forge.divineShards;
  funds.gold = 500000;
  const funded = await s.settle(p.id, p.realm, funds);
  const withItem = await race(s, funded, {
    type: 'purchase',
    item: before.display.item.id,
    revision: funded.revision,
  });
  assert.equal(withItem.money.shards, 0);
  assert.equal(withItem.money.gold, funded.money.gold - before.display.price.gold!);
  assert.deepEqual(withItem.items.at(-1), before.display.item);
  assert.equal(withItem.display, undefined);
  assert.equal(withItem.mira!.stock.length, economy.mira.stock);
  assert.ok(withItem.mira?.seed !== undefined);
  assert.ok(!('seed' in wireProfile(withItem).mira!));
  const stock = withItem.mira.stock.find((i) => i.tier < 4)!;
  const sold = await race(s, withItem, { type: 'purchase', item: stock.id, revision: withItem.revision });
  const after = await race(s, sold, { type: 'sell', items: [stock.id], revision: sold.revision });
  assert.equal(after.money.gold, sold.money.gold + offerPrice(stock));
  const swapped = await race(s, after, {
    type: 'exchange',
    from: 0,
    to: 1,
    quantity: 1,
    revision: after.revision,
  });
  assert.equal(swapped.materials[0], after.materials[0] - 3);
  assert.equal(swapped.materials[1], after.materials[1] + 1);
  return swapped;
}

async function delivery(s: GameStore, p: Profile, pool: Pool) {
  const roll = checkpoint(p, 1);
  const sample = roll.loot[0];
  sample.roll!.target = 0;
  let found = false;
  for (let n = 1; n < 1000; n++) {
    sample.seed = n;
    const item = previewLoot(p, sample, 0);
    if (item.tier === 0 && item.level === 1 && item.slot === 0) {
      found = true;
      break;
    }
  }
  assert.ok(found);
  await s.stageRewards([{ reward: roll, realm: p.realm, season: p.season }]);
  // Use the save-time rules, even across a process restart. A claim replay
  // with a different key cannot apply the return twice either.
  const enabled = await s.act(p.id, p.realm, randomUUID(), { type: 'lootRules', rules: { tiers: [0] } });
  const restarted = new GameStore(pool);
  const jobs = await Promise.all(Array.from({ length: 5 }, () => restarted.settle(p.id, p.realm, roll)));
  for (const q of jobs) {
    assert.equal(q.recycled?.items.length, 1);
    assert.equal(q.recycled?.items[0].reason, 'Common');
    assert.equal(q.money.essence, enabled.money.essence + 1);
    assert.equal(q.items.length, enabled.items.length);
  }
  const unique = await restarted.settle(p.id, p.realm, { ...roll, key: 'another-key' });
  assert.equal(unique.money.essence, jobs[0].money.essence);
  assert.deepEqual(unique.recycled, jobs[0].recycled);
  return s.act(p.id, p.realm, randomUUID(), { type: 'lootRules', rules: { tiers: [] } });
}
async function load(s: GameStore, p: Profile) {
  const times: number[] = [];
  const batch = checkpoint(p, economy.storage.bag + economy.storage.overflow - 1);
  const start = performance.now();
  const full = await s.settle(p.id, p.realm, batch);
  const insert = performance.now() - start;
  assert.equal(full.items.filter((i) => i.location === 'bag').length, 120);
  assert.equal(full.items.filter((i) => i.location === 'overflow').length, 400);
  assert.match(overflowLock(full), /overflow/);
  assert.equal(overflowLock(full, 7), '');
  let current = full;
  for (let i = 0; i < 10; i++) {
    const grant = checkpoint(current, 1);
    const before = performance.now();
    current = await s.settle(p.id, p.realm, grant);
    times.push(performance.now() - before);
  }
  assert.equal(current.items.length, full.items.length + 10);
  assert.equal(current.items.at(-1)?.location, 'overflow');
  const bytes = Buffer.byteLength(JSON.stringify(wireProfile(current)));
  console.log('Economy storage probe', JSON.stringify({ insert, items: current.items.length, bytes, times }));
  const selected = current.items.filter((i) => i.location === 'overflow' && i.tier < 4).slice(0, 200);
  assert.equal(selected.length, 200);
  const ids = selected.map((x) => x.id);
  const invalid = {
    type: 'salvage',
    items: [...ids.slice(0, 199), current.items[0].id],
    revision: current.revision,
  } as const;
  await assert.rejects(s.act(p.id, p.realm, randomUUID(), { ...invalid, items: [...invalid.items] }));
  assert.deepEqual(await s.profile(p.id, p.realm), current);
  const after = await race(s, current, { type: 'salvage', items: ids, revision: current.revision });
  assert.equal(after.items.length, current.items.length - 200);
  assert.equal(after.money.gold, current.money.gold);
  assert.equal(overflowLock(after), '');
}

export async function exerciseEconomy(s: GameStore, pool: Pool) {
  const id = await s.identify(randomUUID(), 'Rook');
  const p = await s.act(id, 'eternal', randomUUID(), { type: 'create', classId: 2, name: 'Peach' });
  // Reproduce a save without the optional wallet row or any prior shard entries.
  for (const table of ['ledger_entries', 'balances'])
    await pool.query('DELETE FROM ' + table + " WHERE owner=$1 AND currency='shards'", [id]);
  const old = await s.profile(id, p.realm);
  assert.equal(old.money.shards ?? 0, 0);
  assert.deepEqual(old.items, p.items);
  const account = await shop(s, old);
  const clean = await delivery(s, account, pool);
  await load(s, clean);
  await audit(pool);
}
