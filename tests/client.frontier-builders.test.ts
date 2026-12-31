import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { workUntil } from '../packages/sim/frontier/work';
import { repairQuote, repairPriority } from '../packages/content/frontier/economy';
import { builderSchedule } from '../apps/client/play/builderSchedule';
import { homestead, land, found, piece } from './frontier.fixture';

await initPhysics();

void test('the construction estimate follows the next free builder after a queue change and a hire', (t) => {
  const { p, world, castle, estate, action, order, seconds } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 10000;
  action(found);
  order(
    piece('gate', 0, 5),
    piece('wall', 4, 5),
    piece('wall', -4, 5),
    piece('pillar', 7, 5),
    piece('light', -7, 5),
  );
  seconds(1.37);
  const [, , left, pillar] = castle().jobs;
  function check() {
    const e = structuredClone(estate());
    const now = world.now;
    const plan = builderSchedule(castle().jobs, e.builders);
    const jobs = structuredClone(castle().jobs);
    let at = now;
    while (e.castle!.jobs.length) {
      at = workUntil(land.seed, e, at);
      if (!Number.isFinite(at)) break;
      for (const q of e.castle!.jobs.filter((q) => q.worker)) assert.equal(plan.finishes.get(q.id), q.finish);
    }
    assert.deepEqual(castle().jobs, jobs);
    return plan;
  }
  const promised = check().finishes.get(left.id)!;
  action({ type: 'queue', id: pillar.id, move: 'first' });
  assert.ok(check().finishes.get(left.id)! > promised);
  action({ type: 'hire' });
  assert.ok(check().finishes.get(left.id)! <= promised);
});

void test('the repair estimate counts remaining construction time and parallel work to the last selected repair', (t) => {
  const { p, world, estate, castle, seconds, order, action } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 10000;
  action(found);
  order(piece('wall', -4, 5), piece('wall', 4, 5));
  seconds(8);
  order(piece('gate', 0, 5), piece('pillar', 7, 5), piece('light', -7, 5));
  seconds(1.48);
  const damaged = castle().parts.slice(0, 2);
  for (const q of damaged) q.hp = Math.ceil(q.maxHp * 0.18);
  const durations = damaged.sort(repairPriority).map((q) => repairQuote(q).duration);
  const plan = builderSchedule(castle().jobs, estate().builders);
  const before = structuredClone(castle().jobs);
  assert.equal(plan.duration(world.now, []), 0);
  const wait = plan.duration(world.now, durations);
  assert.deepEqual(castle().jobs, before);
  const idle = builderSchedule([], 2);
  assert.equal(idle.duration(world.now, durations), Math.max(...durations));
  assert.ok(wait > idle.duration(world.now, durations));
  assert.equal(plan.duration(world.now, durations), wait);
  action({ type: 'repair', ids: 'affordable', confirm: true });
  assert.equal(castle().jobs.filter((q) => q.task === 'repair').length, 2);
  seconds(wait - 1);
  assert.ok(castle().jobs.some((q) => q.task === 'repair'));
  seconds(1);
  assert.ok(!castle().jobs.some((q) => q.task === 'repair'));
});
