import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { SettlementQueue } from '../apps/server/settlements';
import { Metrics } from '../apps/server/metrics';
import type { QueuedReward } from '../packages/db';
import { fixture, reward } from './progress.fixture';

function task(key: string): QueuedReward {
  const { p } = fixture();
  return { realm: p.realm, season: p.season, reward: reward(p, { key }) };
}

void test('one account waits for its ordered writes while other defenders can still collect', async () => {
  const counters = new Metrics();
  const a = task('one'),
    b = task('two'),
    other = task('other');
  other.reward.playerId = '00000000-0000-4000-8000-000000000022';
  const staged: string[] = [],
    applied: string[] = [];
  let release!: () => void;
  const slow = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async (batch) => {
        staged.push(...batch.map((e) => e.reward.key));
      },
      settle: async (id, realm, r) => {
        if (r.key === 'one') await slow;
        applied.push(r.key);
        return { ...fixture().p, id, realm };
      },
    },
    counters,
  );
  const first = queue.submit(a),
    second = queue.submit(b),
    third = queue.submit(other);
  let ready = false;
  const barrier = queue.wait(a.reward.playerId, a.realm).then(() => {
    ready = true;
  });
  assert.equal((await third)?.id, other.reward.playerId);
  assert.equal(ready, false);
  assert.deepEqual(applied, ['other']);
  assert.deepEqual(staged, ['one', 'two', 'other']);
  release();
  await Promise.all([first, second, barrier]);
  assert.equal(ready, true);
  assert.deepEqual(applied, ['other', 'one', 'two']);
  assert.equal(counters.pending, 0);
  assert.equal(counters.receipts, 3);
  assert.equal(counters.unwritten, 0);
  await queue.close();
});

void test('transient storage failure retries the same checkpoint exactly once', async () => {
  const record = task('retry');
  const counters = new Metrics();
  let attempts = 0,
    stages = 0;
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async () => {
        stages++;
      },
      settle: async (id, realm, r) => {
        assert.equal(r, record.reward);
        if (!attempts++)
          throw new Error('transaction interrupted', { cause: Object.assign(Error(), { code: '40001' }) });
        return { ...fixture().p, id, realm };
      },
    },
    counters,
  );
  const p = await queue.submit(record);
  assert.equal(p?.id, record.reward.playerId);
  assert.equal(stages, 1);
  assert.equal(attempts, 2);
  assert.equal(counters.retries, 1);
  assert.equal(counters.receipts, 1);
  await queue.close();
});

void test('failed application retains the ordered journal and keeps private data out of logs', async (t) => {
  const records: QueuedReward[] = [];
  const logs: unknown[][] = [];
  t.mock.method(console, 'error', (...values: unknown[]) => {
    logs.push(values);
  });
  const a = task('a'),
    b = task('b');
  const counters = new Metrics();
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async (batch) => {
        records.push(...batch);
      },
      settle: async () => {
        throw new Error(JSON.stringify(a.reward), {
          cause: Object.assign(new Error('private data'), { code: '23514' }),
        });
      },
    },
    counters,
  );
  assert.deepEqual(await Promise.all([queue.submit(a), queue.submit(b)]), [null, null]);
  assert.equal(logs.length, 1);
  assert.match(JSON.stringify(logs), /23514/);
  assert.ok(!JSON.stringify(logs).includes('private data'));
  assert.ok(!JSON.stringify(logs).includes(a.reward.playerId));
  assert.ok(!JSON.stringify(logs).includes(a.reward.loot[0].id));
  assert.equal(counters.receipts, 0);
  assert.equal(counters.retries, 0);
  assert.equal(counters.held, 2);
  await queue.wait(a.reward.playerId, a.realm, true);
  await assert.rejects(queue.wait(a.reward.playerId, a.realm), /awaiting recovery/);
  await queue.wait(a.reward.playerId, 'seasonal');
  await queue.close();
  const recovered: string[] = [];
  const restart = new SettlementQueue(
    {
      pendingRewards: async () => records,
      stageRewards: async () => assert.fail('Previously queued rewards must not be restaged'),
      settle: async (id, realm, r) => {
        recovered.push(r.key);
        return { ...fixture().p, id, realm };
      },
    },
    new Metrics(),
  );
  await restart.recover();
  await restart.close();
  assert.deepEqual(recovered, ['a', 'b']);
});

void test('shutdown flushes a failed journal write before releasing the database', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const a = task('interrupted');
  let attempts = 0;
  const counters = new Metrics();
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async () => {
        if (!attempts++) throw Error('temporarily unavailable');
      },
      settle: async () => fixture().p,
    },
    counters,
  );
  assert.equal(await queue.submit(a), null);
  await turn();
  assert.equal(counters.unwritten, 1);
  assert.equal(counters.held, 1);
  await queue.close();
  assert.equal(attempts, 2);
  assert.equal(counters.unwritten, 0);
  assert.equal(counters.held, 0);
  assert.equal(counters.receipts, 1);
});

void test('recovered receipts are delivered once and a failed notification cannot retry storage', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const first = task('offline'),
    next = task('online');
  const applied: string[] = [],
    recovered: string[] = [];
  let online = false;
  const counters = new Metrics();
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async () => {
        if (!online) throw Error('offline');
      },
      settle: async (id, realm, r) => {
        applied.push(r.key);
        return { ...fixture().p, id, realm };
      },
    },
    counters,
  );
  queue.onRecovered = ({ reward }) => {
    recovered.push(reward.key);
    throw Error('recipient disconnected');
  };
  assert.equal(await queue.submit(first), null);
  await queue.wait(first.reward.playerId, first.realm, true);
  assert.ok(queue.blocked(first.reward.playerId, first.realm));
  online = true;
  assert.equal((await queue.submit(next))?.id, next.reward.playerId);
  await queue.wait(next.reward.playerId, next.realm);
  assert.deepEqual(applied, ['offline', 'online']);
  assert.deepEqual(recovered, ['offline']);
  assert.equal(counters.receipts, 2);
  assert.equal(counters.deliveryFailures, 1);
  assert.equal(counters.pending, 0);
  assert.equal(counters.held, 0);
  assert.equal(counters.unwritten, 0);
  await queue.close();
});

void test('a checkpoint arriving during an interrupted write is included in the shutdown flush', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  let interrupt!: () => void;
  const failure = new Promise<void>((resolve) => {
    interrupt = resolve;
  });
  const staged: string[][] = [],
    committed: string[] = [];
  const counters = new Metrics();
  const queue = new SettlementQueue(
    {
      pendingRewards: async () => [],
      stageRewards: async (entries) => {
        staged.push(entries.map((entry) => entry.reward.key));
        if (staged.length === 1) {
          await failure;
          throw Error('write interrupted');
        }
      },
      settle: async (id, realm, r) => {
        committed.push(r.key);
        return { ...fixture().p, id, realm };
      },
    },
    counters,
  );
  const first = queue.submit(task('checkpoint'));
  await turn();
  const second = queue.submit(task('leave'));
  const stopping = queue.close();
  interrupt();
  await Promise.all([first, second, stopping]);
  assert.deepEqual(staged, [['checkpoint'], ['checkpoint', 'leave']]);
  assert.deepEqual(committed, ['checkpoint', 'leave']);
  assert.equal(counters.unwritten, 0);
  assert.equal(counters.held, 0);
  assert.equal(counters.receipts, 2);
});
