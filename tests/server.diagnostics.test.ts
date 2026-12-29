import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import Fastify from 'fastify';
import { Availability } from '../apps/server/availability';
import { registerHealth } from '../apps/server/health';
import { registerPolicy } from '../apps/server/routes/policy';
import { log } from '../apps/server/log';
import { GamePool } from '../apps/server/pool';
import { Metrics, metrics } from '../apps/server/metrics';
import { closeInOrder } from '../apps/server/shutdown';

void test('request and room diagnostics only contain generated identifiers and bounded fields', async (t) => {
  const rows: string[] = [];
  t.mock.method(console, 'error', (row: string) => rows.push(row));
  const app = Fastify({ requestIdHeader: false, genReqId: () => randomUUID() });
  registerPolicy(app, new Availability());
  app.get('/api/failure', async () => {
    throw Error('SELECT * FROM vault WHERE name=PrivateName');
  });
  t.after(() => app.close());
  const result = await app.inject({
    method: 'GET',
    url: '/api/failure?token=SecretToken',
    headers: { cookie: 'PrivateCookie', 'request-id': 'PrivateHeader' },
  });
  assert.equal(result.statusCode, 500);
  assert.equal(rows.length, 1);
  assert.match(rows[0], /"request":"[0-9a-f-]{36}"/);
  assert.match(rows[0], /"status":500/);
  const fields = {
    room: 'aB2_dC94z',
    name: 'PrivateName',
    sql: 'SELECT',
    token: 'SecretToken',
    code: 'PRIVATE',
  };
  log('delivery_error', fields);
  assert.match(rows[1], /"room":"aB2_dC94z"/);
  assert.doesNotMatch(rows.join('') + result.body, /private|secret|select/i);
});

void test('HTTP failures, limits, sign-in attempts and pool timing stay aggregate', () => {
  const counts = new Metrics();
  counts.response(200, '/api/auth/sign-in/username');
  counts.response(404, '/api/unknown');
  counts.response(429, '/api/auth/sign-in/username');
  counts.response(401, '/api/auth/passkey/verify-authentication');
  counts.response(503, '/api/session');
  counts.socketLimited++;
  for (let i = 0; i < 500; i++) counts.checkout(1000);
  for (let i = 0; i < 500; i++) counts.checkout(12);
  const stats = counts.report(0, 0);
  assert.equal(stats.http_client_errors_total, 3);
  assert.equal(stats.http_server_errors_total, 1);
  assert.equal(stats.sign_in_failures_total, 2);
  assert.equal(stats.http_rate_limits_total, 1);
  assert.equal(stats.socket_rate_limits_total, 1);
  assert.equal(stats.pool_wait_p95_ms, 12);
  assert.equal(stats.pool_checkouts_total, 1000);
});

void test('metrics stay available while draining and measure failed promise and callback checkouts', async (t) => {
  const app = Fastify();
  const state = new Availability();
  state.draining = true;
  const pool = new GamePool();
  await pool.end();
  const before = metrics.report(0, 0).pool_checkouts_total;
  await assert.rejects(pool.connect());
  await assert.rejects(pool.query('select 1'));
  assert.equal(metrics.report(0, 0).pool_checkouts_total, before + 2);
  registerHealth(app, state, pool, {
    isReady: false,
    ping: async () => assert.fail('redis should not be queried'),
  });
  t.after(() => app.close());
  const res = await app.inject({ method: 'GET', url: '/metrics' });
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /^relic_draining 1$/m);
  assert.match(res.body, /^relic_event_loop_delay_p99_ms \d+/m);
  assert.match(res.body, /^relic_pool_waiting 0$/m);
  assert.match(res.body, /^relic_disk_total_bytes [1-9]/m);
  assert.doesNotMatch(res.body, /NaN|undefined|Infinity/);
  assert.equal((await app.inject({ method: 'GET', url: '/ready' })).statusCode, 503);
});

void test('a failed room shutdown cannot prevent the final settlement flush or pool close', async () => {
  const order: string[] = [];
  await assert.rejects(
    closeInOrder([
      async () => {
        order.push('room');
        throw Error('private data');
      },
      async () => {
        order.push('settle');
      },
      async () => {
        order.push('pool');
      },
    ]),
    /Shutdown incomplete/,
  );
  assert.deepEqual(order, ['room', 'settle', 'pool']);
});

for (const [event, cause] of [
  ['uncaught_exception', "throw Error('secret')"],
  ['unhandled_rejection', "void Promise.reject(Error('secret'))"],
]) {
  void test(event + ' closes services and exits unsuccessfully without printing the exception', () => {
    const source = `
      import { installShutdown } from './apps/server/shutdown.ts';
      installShutdown(async()=>{ await new Promise(resolve=>setTimeout(resolve,10));console.log('closed'); });
      setImmediate(()=>{ ${cause}; });
    `;
    const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], {
      encoding: 'utf8',
    });
    assert.equal(child.status, 1);
    assert.equal(child.stdout.trim(), 'closed');
    assert.match(child.stderr, new RegExp('"event":"' + event + '"'));
    assert.doesNotMatch(child.stderr, /secret/);
  });
}
