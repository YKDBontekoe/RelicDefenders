import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { GameStore } from '../packages/db';
import { registerGameRoutes } from '../apps/server/routes/game';
import { registerPolicy } from '../apps/server/routes/policy';
import { Availability } from '../apps/server/availability';
import { GamePool } from '../apps/server/pool';
import { SettlementQueue } from '../apps/server/settlements';
import { fixture } from './progress.fixture';

// The client store reads the DOM on import. Node isolates this file in its own process.
Object.assign(globalThis, {
  document: {
    getElementById: () => null,
    documentElement: { classList: { toggle() {} }, style: { setProperty() {} } },
  },
  matchMedia: () => ({ matches: false }),
  window: { setTimeout() {} },
});
const { boardQuery, ordinal, placing } = await import('../apps/client/ui/rankings/data');

void test('ranking requests use the session and accept only bounded boards', async (t) => {
  const { p, ctx } = fixture();
  const pool = new GamePool();
  const store = new GameStore(pool);
  await pool.end();
  const logins: unknown[] = [];
  const calls: unknown[][] = [];
  t.mock.method(store, 'identify', async (_id: string, _name?: string, registered?: boolean) => {
    logins.push(registered);
    return p.id;
  });
  t.mock.method(store, 'dailyRankings', async (...args: unknown[]) => {
    calls.push(args);
    return {};
  });
  const app = Fastify();
  t.after(() => app.close());
  await app.register(rateLimit, { global: false });
  const state = new Availability();
  registerPolicy(app, state);
  let signed = false;
  const user = { id: 'local', name: p.name, isAnonymous: true };
  registerGameRoutes(app, {
    store,
    state,
    redis: { set: async () => undefined, mGet: async () => [] },
    session: async () => (signed ? { user } : null),
    game: {
      store,
      settlements: new SettlementQueue(store),
      authenticate: async () => undefined,
      draining: () => false,
    },
  });
  const url = '/api/daily?realm=eternal';
  const status = async (query = '') => (await app.inject({ url: url + query })).statusCode;
  assert.equal(await status(), 401);
  signed = true;
  const run = ctx.uuid();
  for (const query of [
    '&player=' + run,
    '&party=0',
    '&party=5',
    '&party=',
    '&difficulty=10006',
    '&difficulty=-1',
    '&day=1.5',
    '&run=bad',
    '&run=' + run + '&party=2',
  ])
    assert.equal(await status(query), 400, query);
  assert.equal(calls.length, 0);
  assert.equal(await status('&day=20817&difficulty=2&party=3'), 200);
  user.isAnonymous = false;
  assert.equal(await status('&run=' + run), 200);
  assert.deepEqual(calls, [
    [p.id, 'eternal', { day: 20817, difficulty: 2, party: 3 }],
    [p.id, 'eternal', { run }],
  ]);
  assert.equal(logins[0], false);
  assert.equal(logins.at(-1), true);
});

void test('places read naturally and appear only with someone to compare', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(ordinal), [
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '102nd',
    '111th',
  ]);
  const mine = { rank: 3, name: 'Mira', seconds: 280, you: true };
  assert.equal(placing({ total: 1200, places: [], mine }, 'overall'), '3rd of 1,200 overall');
  assert.equal(placing({ total: 1, places: [mine], mine }, 'overall'), '');
  assert.equal(placing({ total: 5, places: [] }, 'overall'), '');
  assert.equal(boardQuery('eternal', { day: 0, party: undefined }), 'realm=eternal&day=0');
});
