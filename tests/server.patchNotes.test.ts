import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { GameStore } from '../packages/db';
import { registerGameRoutes } from '../apps/server/routes/game';
import { registerPolicy } from '../apps/server/routes/policy';
import { Availability } from '../apps/server/availability';
import { GamePool } from '../apps/server/pool';
import { SettlementQueue } from '../apps/server/settlements';

void test('patch claims require the current build, a signed-in player and a server-issued sequence', async (t) => {
  const player = randomUUID(),
    build = 'a'.repeat(40);
  const previous = process.env;
  process.env = { ...previous, RELIC_BUILD: build, RELIC_PATCH: '11' };
  t.after(() => {
    process.env = previous;
  });
  const state = new Availability();
  const pool = new GamePool();
  const store = new GameStore(pool);
  await pool.end();
  const calls: [string, string, number][] = [];
  t.mock.method(store, 'claimPatch', async (authId: string, id: string, sequence: number) => {
    assert.equal(state.writes, 1);
    calls.push([authId, id, sequence]);
    return 7;
  });
  const app = Fastify();
  t.after(() => app.close());
  await app.register(rateLimit, { global: false });
  registerPolicy(app, state);
  let signed = false;
  registerGameRoutes(app, {
    store,
    state,
    redis: { set: async () => undefined, mGet: async () => [] },
    session: async () => (signed ? { user: { id: 'guest-login', name: 'Juniper' } } : null),
    game: {
      store,
      settlements: new SettlementQueue(store),
      authenticate: async () => undefined,
      draining: () => false,
    },
  });
  const post = (payload: Record<string, unknown> = { player, build }, headers = {}) =>
    app.inject({ method: 'POST', url: '/api/patch-notes', payload, headers });
  assert.equal((await post()).statusCode, 401);
  signed = true;
  assert.equal((await post(undefined, { origin: 'https://other.invalid' })).statusCode, 403);
  for (const payload of [
    { player },
    { player: 'wrong', build },
    { player, build: build.toUpperCase() },
    { player, build: build.slice(1) },
    { player, build, sequence: 999 },
  ])
    assert.equal((await post(payload)).statusCode, 400);
  assert.equal((await post({ player, build: 'b'.repeat(40) })).statusCode, 409);
  for (const value of ['0', '-1', '1.9', '1e2', ' 4', '2147483648']) {
    process.env.RELIC_PATCH = value;
    assert.equal((await post()).statusCode, 503);
  }
  delete process.env.RELIC_PATCH;
  assert.equal((await post()).statusCode, 503);
  process.env.RELIC_PATCH = '11';
  delete process.env.RELIC_BUILD;
  assert.equal((await post()).statusCode, 503);
  process.env.RELIC_BUILD = build;
  state.draining = true;
  assert.equal((await post()).statusCode, 503);
  state.draining = false;
  assert.deepEqual(calls, []);
  const response = await post();
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.deepEqual(response.json(), { seen: 7 });
  assert.deepEqual(calls, [['guest-login', player, 11]]);
  assert.equal(state.writes, 0);
});
