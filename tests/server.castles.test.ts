import assert from 'node:assert/strict';
import test from 'node:test';
import { currentField, settledCastle, stepField } from '../apps/server/observability/castles';
import { economy } from '../apps/server/observability/economy';
import { exposition, measure } from '../apps/server/observability/measurements';
import { committed } from '../packages/db/economy';
import { Strongholds } from '../apps/server/strongholds';
import type { FrontierSave } from '../packages/sim/types';
import { initPhysics, HZ } from '../packages/sim';
import { keepBattle } from './frontier.fort';
import { fixture } from './progress.fixture';

await initPhysics();

void test('a lost defeat acknowledgement replays the receipt and releases the defenders once', async (t) => {
  const { world, battle, me } = keepBattle();
  t.after(() => world.dispose());
  t.mock.method(console, 'error', () => undefined);
  const { ctx, p } = fixture();
  p.id = me;
  const before = structuredClone(p);
  const requests: string[] = [];
  const changing = new Set<string>();
  let saved: FrontierSave | undefined;
  const holds = new Strongholds(
    {
      checkpoint: async () => assert.fail('A lost battle must be settled.'),
      personal: async () => assert.fail('A terminal retry must reuse the defeat receipt.'),
      async change(order) {
        requests.push(order.request);
        // The store checks the receipt before the estate revision.
        if (saved && order.request === requests[0]) return { duplicate: true, save: saved, profiles: [p] };
        if (saved) throw Error('The castle changed.');
        const { estate } = order.apply(p, world.now, ctx);
        estate.revision++;
        saved = { owner: me, name: p.name, estate };
        throw Error('Connection lost after commit.');
      },
    },
    world,
    changing,
  );
  battle.c.hp = 0;
  const step = async (tick: number) => {
    holds.step(tick);
    await holds.wait(me);
    assert.equal(changing.size, 0);
    assert.equal(battle.pending, false);
  };
  await step(1);
  await step(HZ);
  assert.equal(requests.length, 1);
  assert.equal(world.sieges.owners.get(me), battle);
  await step(1 + HZ);
  await step(1 + 2 * HZ);
  assert.deepEqual(requests, [requests[0], requests[0]]);
  assert.equal(world.sieges.owners.size, 0);
  assert.equal(world.sieges.byMember.size, 0);
  assert.equal(world.explorers.get(me)?.arena, world.field);
  assert.equal(world.explorers.get(me)?.recent?.lost, true);
  const { estate } = world.estates.get(me)!;
  assert.ok(estate.ruins);
  assert.equal(estate.castle, undefined);
  assert.equal(estate.history.defeats, 1);
  assert.equal(estate.history.records.length, 1);
  assert.deepEqual(p, before);
  await holds.close();
});

void test('the field sample covers an active battle and its results contain no private labels', (t) => {
  const { world, battle, me, settings } = keepBattle(47213, true);
  t.after(() => world.dispose());
  stepField(world, HZ, world.now + 1000 / HZ);
  const census = currentField();
  assert.equal(census.open_world_explorers, 1);
  assert.equal(census.open_world_castles, 1);
  assert.equal(census.open_world_sieges, 1);
  assert.equal(census.open_world_defenses, 20);
  assert.ok(census.open_world_chunks > 0);
  assert.equal(world.field.timing, undefined);
  assert.equal(battle.a.timing, undefined);
  const start = world.tick;
  while (battle.b.combat && world.tick - start < 180 * HZ) world.step(world.now + 1000 / HZ);
  const result = world.sieges.secure(
    settings.runId,
    me,
    world.estates.get(me)!.estate.revision,
    1,
    world.now,
  );
  settledCastle(battle, result.record);
  const report = exposition();
  assert.match(report, /relic_open_world_tick_ms_count 1\n/);
  assert.match(report, /relic_open_world_navigation_ms_count 1\n/);
  assert.match(report, /relic_castle_results_total\{result="cash_out",owner="present"\} 1\n/);
  assert.match(report, /relic_castle_completed_waves_sum\{result="cash_out"\} 1\n/);
  assert.match(report, /relic_castle_defenders_sum 1\n/);
  assert.match(report, /relic_castle_modifier_total\{risk="night"\} 1\n/);
  assert.match(report, /relic_castle_defense_total\{kind="[^"]+",effect="damage"\} [1-9]/);
  assert.ok(report.includes('relic_castle_gold_sum{kind="gross"} ' + result.record.gold + '\n'));
  assert.ok(
    report.includes('relic_castle_gold_sum{kind="investment"} ' + battle.b.startingInvestment + '\n'),
  );
  assert.doesNotMatch(report, /Hazel|cartographer|undefined|NaN/);
  assert.ok(!report.includes(result.record.id));
  t.mock.method(measure.castleResult, 'record', () => {
    throw Error('offline');
  });
  assert.doesNotThrow(() => settledCastle(battle, result.record));
});

void test('castle balances use committed deltas, omit replayed charges and group regional materials', () => {
  const { p } = fixture();
  const before = structuredClone(p);
  p.money.gold -= 80;
  committed(economy, before, p, 'castle.claim');
  committed(economy, undefined, p, 'castle.claim');
  const bought = structuredClone(p);
  p.money.gold += 17;
  p.materials[0] = (p.materials[0] ?? 0) + 3;
  committed(economy, bought, p, 'castle.collect');
  const restored = structuredClone(p);
  p.money.gold -= 91;
  committed(economy, restored, p, 'castle.rebuild');
  committed(economy, restored, p, 'castle.private input');
  const report = exposition();
  assert.match(
    report,
    /relic_castle_currency_total\{flow="construction",currency="gold",direction="spent"\} 80\n/,
  );
  assert.match(
    report,
    /relic_castle_currency_total\{flow="production",currency="gold",direction="earned"\} 17\n/,
  );
  assert.match(
    report,
    /relic_castle_currency_total\{flow="production",currency="materials",direction="earned"\} 3\n/,
  );
  assert.match(report, /relic_castle_gold_sum\{kind="rebuild"\} 91\n/);
  assert.doesNotMatch(report, /private input/);
});
