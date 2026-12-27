import assert from 'node:assert/strict';
import test from 'node:test';
import { Outbox } from '../apps/server/outbox';
import { Metrics } from '../apps/server/metrics';
import { fixture } from './progress.fixture';
import type { Realm } from '../packages/progression';

const event = (id: string, owner: string, revision: number, realm: Realm = 'eternal') => ({
  id,
  owner,
  realm,
  revision,
  created: new Date(Date.now() - 2500),
});

void test('the outbox coalesces versions and never republishes a profile after an interrupted acknowledgment', async () => {
  const { p } = fixture();
  const counters = new Metrics();
  let events = [
    event('1', p.id, 3),
    event('2', p.id, 4),
    event('3', p.id, 3, 'seasonal'),
    event('4', 'offline', 1),
  ];
  let attempts = 0,
    loads = 0,
    maintenance = 0,
    current = 1;
  const delivered: number[] = [];
  const pump = new Outbox(
    {
      pendingEvents: async () => events,
      published: async (ids) => {
        if (!attempts++) throw Error('interrupted');
        events = events.filter((e) => !ids.includes(e.id));
      },
      maintenance: async () => {
        maintenance++;
      },
      profile: async (id, realm) => {
        loads++;
        return { ...p, id, realm, revision: 5 };
      },
    },
    {
      revision: (id, realm) => (id === p.id && realm === p.realm ? current : undefined),
      refresh: (profile) => {
        current = profile.revision;
        delivered.push(current);
      },
    },
    counters,
  );
  const first = pump.flush();
  assert.equal(first, pump.flush());
  await first;
  assert.equal(events.length, 4);
  assert.equal(counters.outboxFailures, 1);
  assert.ok(counters.outboxLagMs >= 2500);
  await pump.flush();
  assert.equal(events.length, 0);
  assert.deepEqual(delivered, [5]);
  assert.equal(loads, 1);
  assert.equal(counters.eventsPublished, 4);
  assert.equal(counters.outboxLagMs, 0);
  assert.equal(maintenance, 1);
  await pump.close();
});

void test('an unavailable recipient cannot leak a different account or stall the next page of events', async () => {
  const { p } = fixture();
  const counters = new Metrics();
  let events = Array.from({ length: 128 }, (_, i) => event('a' + i, 'a', 1));
  events.push(event('b1', 'b', 3));
  const delivered: string[] = [];
  let repaired = false;
  const pump = new Outbox(
    {
      pendingEvents: async (limit, offset = 0) => events.slice(offset, offset + limit!),
      published: async (ids) => {
        events = events.filter((e) => !ids.includes(e.id));
      },
      maintenance: async () => {
        throw Error('temporarily unavailable');
      },
      profile: async (id, realm) => ({
        ...p,
        id: id === 'a' && !repaired ? 'someone-else' : id,
        realm,
        revision: 4,
      }),
    },
    {
      revision: () => 0,
      refresh: (profile) => delivered.push(profile.id),
    },
    counters,
  );
  await pump.flush();
  assert.deepEqual(delivered, ['b']);
  assert.equal(events.length, 128);
  assert.equal(counters.outboxFailures, 1);
  assert.equal(counters.maintenanceFailures, 1);
  assert.ok(counters.outboxLagMs >= 2500);
  repaired = true;
  await pump.flush();
  assert.equal(events.length, 0);
  assert.deepEqual(delivered, ['b', 'a']);
  assert.equal(counters.eventsPublished, 129);
  assert.equal(counters.outboxLagMs, 0);
  await pump.close();
});
