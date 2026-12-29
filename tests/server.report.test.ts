import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { GameStore } from '../packages/db';
import { applyReward, type Profile } from '../packages/progression';
import { registerGameRoutes } from '../apps/server/routes/game';
import { registerPolicy } from '../apps/server/routes/policy';
import { Availability } from '../apps/server/availability';
import { GamePool } from '../apps/server/pool';
import { SettlementQueue } from '../apps/server/settlements';
import { fixture, reward } from './progress.fixture';

void test('archive requests require the current session, strict run and realm, and never accept another player ID', async (t) => {
  const { p, ctx } = fixture();
  applyReward(p, reward(p), ctx);
  const old = structuredClone(p.records[0]);
  p.records.push({ ...old, runId: ctx.uuid() });
  const run = p.records[1].runId;
  const pool = new GamePool();
  const store = new GameStore(pool);
  await pool.end();
  t.mock.method(store, 'identify', async () => p.id);
  t.mock.method(store, 'profile', async () => p);
  const calls: string[][] = [];
  t.mock.method(store, 'report', async (id: string, realm: string, runId: string) => {
    calls.push([id, realm, runId]);
    return p.records[1];
  });
  const app = Fastify();
  t.after(() => app.close());
  await app.register(rateLimit, { global: false });
  const state = new Availability();
  registerPolicy(app, state);
  let signed = false;
  registerGameRoutes(app, {
    store,
    state,
    redis: { set: async () => undefined, mGet: async () => [] },
    session: async () => (signed ? { user: { id: 'local', name: p.name } } : null),
    game: {
      store,
      settlements: new SettlementQueue(store),
      authenticate: async () => undefined,
      draining: () => false,
    },
  });
  const url = '/api/report?realm=eternal&run=' + run;
  assert.equal((await app.inject({ url })).statusCode, 401);
  signed = true;
  for (const query of [
    url + '&player=' + ctx.uuid(),
    url.replace('eternal', 'other'),
    url.replace(run, 'bad'),
  ])
    assert.equal((await app.inject({ url: query })).statusCode, 400);
  assert.equal(calls.length, 0);
  const session = await app.inject({ method: 'POST', url: '/api/session', payload: { realm: 'eternal' } });
  assert.equal(session.statusCode, 200);
  const { profile } = session.json<{ profile: Profile }>();
  assert.deepEqual(profile.records[0].stats.timeline, old.stats.timeline);
  assert.deepEqual(profile.records[1].stats.timeline, []);
  assert.ok(p.records[1].stats.timeline.length > 0);
  const result = await app.inject({ url });
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.deepEqual(result.json<{ stats: { timeline: number[][] } }>().stats.timeline, old.stats.timeline);
  assert.deepEqual(calls, [[p.id, 'eternal', run]]);
});
