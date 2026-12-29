import assert from 'node:assert/strict';
import test from 'node:test';
import { runRewards } from '../apps/client/ui/results/rewards';
import { applyReward, RoomId, salvageAmounts } from '../packages/progression';
import { drop, fixture, reward } from './progress.fixture';

void test('Mid-mission bag salvage and unrelated deposits never count as mission rewards', () => {
  const { p, ctx, act } = fixture();
  p.home.rooms[RoomId.PortalChamber] = 2;
  const old = drop(p, { id: ctx.uuid(), minimum: 2, source: 'enemy' });
  applyReward(p, reward(p, { result: 'pickup', loot: [old] }), ctx);
  const before = structuredClone(p);
  const item = p.items.find((i) => i.sourceDrop === old.id)!;
  act({ type: 'salvage', items: [item.id], revision: p.revision });
  assert.ok(p.money.essence > before.money.essence);
  assert.ok(p.materials[0] > before.materials[0]);
  p.money.gold += 500;
  p.eggs[0]++;
  const first = reward(p, { result: 'checkpoint', key: 'first', gold: 30, loot: [] });
  const last = reward(p, { result: 'defeat', gold: 30, loot: [] });
  applyReward(p, first, ctx);
  applyReward(p, last, ctx);
  const receipts = [first, last].map((r) => ({ ...r, count: 0 }));
  const secured = { gold: 60, essence: 30, crystals: 4, valor: 6, xp: 700, count: 0, lost: 0 };
  const summary = runRewards(last.config.runId, p, before, p, { banked: [], secured }, receipts);
  assert.equal(summary.money.find((m) => m.key === 'gold')?.amount, 62);
  assert.equal(summary.money.find((m) => m.key === 'essence')?.amount, secured.essence);
  assert.deepEqual(summary.materials, []);
  assert.deepEqual(summary.eggs, []);
  const resumed = runRewards(last.config.runId, p, null, p, { banked: [], secured }, receipts.slice(1));
  assert.ok(resumed.partialGold);
  assert.equal(resumed.money.find((m) => m.key === 'gold')?.amount, 61);
});

void test('Reports retain the saved award after spending, clearing and receiving unrelated inventory', () => {
  const { p, ctx } = fixture();
  p.home.rooms[RoomId.PortalChamber] = 2;
  const before = structuredClone(p);
  const grant = reward(p, {
    loot: [drop(p, { source: 'boss', boss: 0 }), drop(p, { id: ctx.uuid(), minimum: 4 })],
  });
  applyReward(p, grant, ctx);
  const end = structuredClone(p);
  const run = grant.config.runId;
  // A later trade, clear-out, or balance change must not rewrite this settlement.
  const sold = p.items.findIndex((g) => g.sourceDrop === grant.loot[0].id);
  assert.ok(sold >= 0);
  p.items.splice(sold, 1);
  p.items.push({ ...p.items[0], id: ctx.uuid(), sourceDrop: ctx.uuid() });
  p.money.gold += 900;
  p.materials[0] += 40;
  p.eggs[0]++;
  const secured = { ...grant, count: 2, lost: 1 };
  const summary = runRewards(run, p, before, end, { banked: grant.loot, secured }, [secured]);
  assert.equal(summary.count, 2);
  assert.equal(summary.gear.length, 1);
  assert.equal(summary.gear[0].sourceDrop, grant.loot[1].id);
  assert.equal(summary.xp, grant.xp);
  assert.equal(summary.lost, 1);
  assert.deepEqual(summary.bosses, [0]);
  assert.ok(end.money.gold - before.money.gold > grant.gold);
  assert.equal(summary.money.find((m) => m.key === 'gold')?.amount, end.money.gold - before.money.gold);
  assert.equal(summary.materials[0].amount, end.materials[0] - before.materials[0]);
  assert.equal(summary.eggs.find((e) => e.id === 0)?.amount ?? 0, end.eggs[0] - before.eggs[0]);
});

void test('A reconnect only attributes confirmed private drops and this run’s automatic salvage', () => {
  const { p, ctx } = fixture();
  const prior = structuredClone(p);
  const r = reward(p, { loot: [drop(p), drop(p, { id: ctx.uuid() })] });
  applyReward(p, r, ctx);
  const run = r.config.runId;
  p.recycled = {
    run,
    items: [{ name: 'Additional gear', tier: 4, count: 3, region: 0, level: 0, reason: 'Legendary' }],
  };
  const secured = { ...r, count: 5, lost: 0 };
  const banked = r.loot.slice(1);
  for (const start of [null, { ...prior, id: 'different' }, { ...prior, season: 'previous' }, p]) {
    const summary = runRewards(run, p, start, null, { secured, banked }, []);
    assert.equal(summary.prior, undefined);
    assert.deepEqual(
      summary.gear.map((i) => i.sourceDrop),
      [banked[0].id],
    );
    assert.deepEqual(summary.runes, []);
    assert.deepEqual(summary.materials, []);
    assert.equal(summary.salvaged, 3);
    assert.equal(
      summary.money.find((m) => m.key === 'essence')?.amount,
      r.essence + 3 * salvageAmounts(4).essence,
    );
  }
  const pending = runRewards('other-run', p, null, null, undefined, []);
  assert.equal(pending.entry, undefined);
  assert.equal(pending.count, 0);
  assert.deepEqual(pending.gear, []);
  assert.equal(pending.recycled, undefined);
});

void test('The gear list includes older checkpoint drops and orders signatures before ordinary peers', () => {
  const { p, ctx } = fixture();
  const before = structuredClone(p);
  const r = reward(p, { loot: [drop(p), drop(p, { id: ctx.uuid() }), drop(p, { id: ctx.uuid() })] });
  applyReward(p, r, ctx);
  const items = p.items.filter((i) => i.sourceDrop);
  for (const item of items) item.tier = 3;
  items[1].unique = 1;
  items[2].tier = 4;
  items[2].location = 'overflow';
  const receipts = [
    { ...r, count: 3 },
    { ...r, key: 'more', xp: 50, count: 0 },
  ];
  const summary = runRewards(r.config.runId, p, before, p, { banked: r.loot.slice(2) }, receipts);
  assert.equal(summary.xp, r.xp + 50);
  assert.ok(summary.partialDrops);
  assert.deepEqual(summary.gear, [items[2], items[1], items[0]]);
  assert.deepEqual(
    p.items.filter((i) => i.sourceDrop),
    items,
  );
});
