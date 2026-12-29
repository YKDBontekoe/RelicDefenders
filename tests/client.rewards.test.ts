import assert from 'node:assert/strict';
import test from 'node:test';
import { runRewards } from '../apps/client/ui/results/rewards';
import { applyReward, RoomId, salvageAmounts } from '../packages/progression';
import { drop, fixture, reward } from './progress.fixture';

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
  assert.deepEqual(summary.gear, [items[2], items[1], items[0]]);
  assert.deepEqual(
    p.items.filter((i) => i.sourceDrop),
    items,
  );
});
