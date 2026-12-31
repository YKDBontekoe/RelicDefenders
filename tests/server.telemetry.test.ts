import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncResource } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import Fastify from 'fastify';
import limit from '@fastify/rate-limit';
import type { Client } from '@colyseus/core';
import { BrowserTelemetry } from '../apps/client/telemetry';
import { registerTelemetry } from '../apps/server/routes/telemetry';
import { registerPolicy } from '../apps/server/routes/policy';
import { Availability } from '../apps/server/availability';
import { content, origin } from '../apps/server/config';
import { Battle } from '../apps/server/observability/battle';
import { Exporter } from '../apps/server/observability/exporter';
import { economy } from '../apps/server/observability/economy';
import { exposition } from '../apps/server/observability/measurements';
import { correlation, identifyRequest, participants, pseudonym } from '../apps/server/observability/tracing';
import { committed } from '../packages/db/economy';
import { sealQuote } from '../packages/progression';
import { initPhysics, Mission, type Snapshot } from '../packages/sim';
import { fixture } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

const report = () => ({
  version: content,
  browser: 'Firefox',
  quality: 'standard_msaa',
  width: 1920,
  height: 1080,
  scale: 1,
  fps: 60,
  draws: 128,
  frameTime: 16.67,
  heapMiB: 123,
  frames: [14, 21, 52],
  latency: [31, 40, 33],
  assets: [133],
  events: { spikes: 1 },
  errors: [],
  requests: [],
});
async function server() {
  const app = Fastify({ requestIdHeader: false, genReqId: () => randomUUID() });
  await app.register(limit, { global: false });
  registerPolicy(app, new Availability());
  registerTelemetry(app, async () => ({ user: { id: 'private-auth-id' } }));
  app.post('/api/failure', async () => {
    throw Error('private-error');
  });
  const post = (body: object, url = '/api/telemetry') =>
    app.inject({
      method: 'POST',
      url,
      headers: { origin, 'content-type': 'application/json' },
      payload: body,
    });
  return { app, post };
}
void test('browser batches bound frame, asset, ping and stack samples, excluding background time and messages', () => {
  const browser = new BrowserTelemetry();
  browser.frame(10);
  browser.frame(30);
  browser.frame(130);
  browser.resetClock();
  browser.frame(90_000);
  browser.draws(440);
  const batch = browser.take();
  assert.equal(batch.draws, 440);
  assert.equal(batch.frameTime, 60);
  assert.equal(batch.fps, 16.67);
  assert.equal(batch.events.spikes, 1);
  const error = Error('Secret');
  error.stack = 'Secret\n    at fn (https://private/game.js?a=token:222:17)';
  for (let i = 0; i < 5000; i++) {
    browser.frame(90_016 + 16 * i);
    browser.ping(i);
    browser.error('javascript', error);
    browser.event('retry');
  }
  const bounded = browser.take();
  assert.equal(bounded.frames.length, 32);
  assert.equal(bounded.latency.length, 16);
  assert.equal(bounded.events.retry, 1000);
  assert.deepEqual(bounded.errors, [{ fault: 'javascript', count: 100, frames: [[222, 17]] }]);
  assert.equal(browser.take().errors.length, 0);
  assert.doesNotMatch(JSON.stringify(bounded), /secret|private|token/i);
});

void test('telemetry ingress validates all fields, origin and size before aggregation, then caps reports per alias', async (t) => {
  const { app, post } = await server();
  t.after(() => app.close());
  for (const invalid of [
    { name: 'private-name' },
    { browser: 'private-agent' },
    { latency: [-1] },
    { frames: Array(33).fill(1) },
    { scale: 5 },
    { draws: -1 },
    { draws: 1000001 },
    { events: { unexpected: 2 } },
    { errors: [{ fault: 'screen', count: 1, frames: [['private-stack', 1]] }] },
  ]) {
    assert.equal((await post({ ...report(), ...invalid })).statusCode, 400);
  }
  assert.equal((await post({ padding: 'a'.repeat(5000) })).statusCode, 413);
  const other = await app.inject({
    method: 'POST',
    url: '/api/telemetry',
    payload: report(),
    headers: { origin: 'https://invalid.invalid' },
  });
  assert.equal(other.statusCode, 403);
  for (let i = 0; i < 6; i++) assert.equal((await post(report())).statusCode, 204);
  assert.equal((await post(report())).statusCode, 429);
  const metrics = exposition();
  assert.match(metrics, /relic_client_fps_count\{browser="Firefox",quality="standard_msaa"\} 6/);
  assert.match(metrics, /relic_client_jitter_ms_sum 96/);
  assert.match(metrics, /relic_client_draw_calls_sum 768/);
  assert.match(metrics, /relic_client_latency_ms_bucket\{le="\+Inf"\} 18/);
  assert.doesNotMatch(metrics, /private|unexpected|invalid\.invalid|NaN|Infinity|undefined/);
});

void test('failed API requests and browser timings correlate only with a server-issued trace and redacted stack', async (t) => {
  const records: string[] = [];
  t.mock.method(console, 'error', (line: string) => records.push(line));
  const { app, post } = await server();
  t.after(() => app.close());
  const failure = await post({}, '/api/failure');
  assert.equal(failure.statusCode, 500);
  const token = String(failure.headers.traceparent);
  assert.match(token, /^00-[\da-f]{32}-[\da-f]{16}-01$/);
  const span = { token, started: Date.now(), duration: 18, failed: true };
  const packet = {
    ...report(),
    requests: [span, { ...span, token: '00-' + 'f'.repeat(32) + '-' + 'a'.repeat(16) + '-01' }],
    errors: [{ fault: 'rejection', count: 2, frames: [[42, 10]] }],
  };
  assert.equal((await post(packet)).statusCode, 204);
  const [http, client, linked] = records.map((line) => JSON.parse(line));
  assert.equal(records.length, 3);
  assert.equal(http.traceId, linked.traceId);
  assert.equal(linked.session, pseudonym('private-auth-id'));
  assert.equal(client.event, 'client_error');
  assert.deepEqual(client.stack, ['42:10']);
  assert.doesNotMatch(records.join(''), /private|api\/failure|ffffffffff/);
});

void test('a room task created inside admission does not inherit the owner after the response', async (t) => {
  const { app, post } = await server();
  t.after(() => app.close());
  let roomTick: typeof correlation | undefined;
  app.post('/api/admit', async () => {
    identifyRequest('private-auth-id');
    roomTick = AsyncResource.bind(correlation);
    const request = roomTick();
    assert.ok('session' in request);
    assert.equal(request.session, pseudonym('private-auth-id'));
    return { admitted: true };
  });
  assert.equal((await post({}, '/api/admit')).statusCode, 200);
  assert.ok(roomTick);
  assert.deepEqual(roomTick(), {});
});

void test('the request boundary distinguishes failed purchases from other rejected actions', async (t) => {
  const { app, post } = await server();
  t.after(() => app.close());
  app.post('/api/act', async (_req, reply) => reply.code(409).send({ message: 'Conflict' }));
  for (const type of ['unseal', 'vend', 'craft']) {
    const response = await post({ action: { type } }, '/api/act');
    assert.equal(response.statusCode, 409);
  }
  assert.match(exposition(), /relic_merchant_failures_total 1\n/);
});

void test('socket aliases follow travel and retire on close, with no stable identifier in labels', (t) => {
  t.mock.method(console, 'log', () => {});
  const battle = new Battle(),
    socket = { ref: new EventEmitter() } as unknown as Client;
  const session = pseudonym('private-auth-id');
  const first = config({ runId: randomUUID() }),
    second = config({ runId: randomUUID() });
  battle.begin('aB2_dC94z', first);
  battle.join(socket, 'private-auth-id', false);
  assert.equal(participants.get(session)?.match, first.runId);
  battle.begin('aB2_dC94z', second);
  assert.equal(participants.get(session)?.match, second.runId);
  socket.ref.emit('message', new Uint8Array(913));
  battle.close();
  assert.equal(participants.has(session), false);
  assert.equal(socket.ref.listenerCount('message'), 0);
  const stats = exposition();
  assert.match(stats, /relic_incoming_bytes_total 913/);
  for (const key of [session, 'aB2_dC94z', first.runId, second.runId])
    assert.equal(stats.includes(key), false);
});

void test('battle summaries count placements and victory once through post-match pickup and travel', async (t) => {
  const records: string[] = [];
  t.mock.method(console, 'log', (record: string) => records.push(record));
  await initPhysics();
  const cfg = config({ runId: randomUUID() });
  const mission = new Mission(cfg);
  t.after(() => mission.dispose());
  mission.join('pilot', 'Private Player', [basicHero()]);
  const battle = new Battle();
  battle.begin('aB2_dC94z', cfg);
  let prior: Snapshot | undefined;
  const publish = (phase: Snapshot['phase'], tick: number) => {
    const state = mission.snapshot();
    state.phase = phase;
    state.tick = tick;
    state.reports.pilot.deployments = [
      { kind: 0, placed: 2, spent: 40, damage: 0, kills: 0, repairs: 0, healing: 0 },
    ];
    battle.frame(state, prior, mission.dropCount);
    prior = state;
  };
  publish('prep', 2);
  publish('combat', 30);
  publish('combat', 330);
  publish('postmatch', 1830);
  assert.equal(battle.running, false);
  publish('postmatch', 2200);
  publish('victory', 2300);
  battle.begin('aB2_dC94z', config({ runId: randomUUID() }));
  battle.close();
  const stats = exposition();
  assert.match(stats, /relic_defences_placed_total\{defence="[^"]+"\} 2\n/);
  assert.match(stats, /relic_map_visits_total\{map="[^"]+"\} 1\n/);
  assert.match(stats, /relic_match_seconds_count 1\n/);
  assert.match(stats, /relic_match_seconds_sum 60\n/);
  assert.match(stats, /relic_wave_seconds_sum 60\n/);
  const endings = records.map((line) => JSON.parse(line)).filter((row) => row.event === 'match_end');
  assert.deepEqual(
    endings.map((row) => row.phase),
    ['victory'],
  );
  assert.doesNotMatch(records.join(''), /pilot|Private Player/);
});

void test('collector failures and overflow discard bounded batches without backpressure or retry', async () => {
  const payloads: string[] = [];
  const sink = new Exporter(async (_url, options) => {
    assert.ok(typeof options?.body === 'string');
    payloads.push(options.body);
    throw Error('offline');
  });
  sink.start(content, true);
  for (let i = 0; i < 600; i++) {
    sink.log('INFO', JSON.stringify({ event: 'ready' }));
    sink.span({ name: 'operation' });
  }
  await Promise.all([sink.flush(), sink.flush()]);
  await sink.close();
  assert.equal(payloads.length, 2);
  assert.equal(JSON.parse(payloads[0]).streams[0].values.length, 512);
  assert.equal(JSON.parse(payloads[1]).resourceSpans[0].scopeSpans[0].spans.length, 512);
  assert.match(exposition(), /relic_export_drops_total\{signal="logs"\} 600/);
  assert.match(exposition(), /relic_export_drops_total\{signal="spans"\} 600/);
});

void test('economy observations ignore duplicate receipts and use actual gold removed and paid back', () => {
  const { p, act } = fixture();
  const original = structuredClone(p);
  const quote = sealQuote(p, 1, 0).request;
  act(quote);
  const item = p.items.at(-1)!;
  assert.ok(item.merchant);
  committed(economy, original, p, 'unseal');
  committed(economy, undefined, p, 'unseal');
  const held = structuredClone(p);
  act({ type: 'vend', item: item.id });
  committed(economy, held, p, 'vend');
  assert.doesNotThrow(() =>
    committed(
      () => {
        throw Error('offline');
      },
      held,
      p,
      'vend',
    ),
  );
  const stats = exposition();
  assert.match(stats, /relic_merchant_purchases_total\{category="Weapon",outcome="[^"]+"\} 1/);
  assert.match(stats, /relic_merchant_disposals_total\{reason="sold"\} 1/);
  assert.ok(
    stats.includes('relic_currency_total{currency="gold",source="unseal",direction="spent"} ' + quote.price),
  );
  assert.ok(stats.includes('relic_merchant_resale_gold_sum ' + (p.money.gold - held.money.gold)));
  assert.equal(stats.includes(item.id), false);
  const moved = structuredClone(held);
  moved.items.reverse();
  committed(economy, held, moved, 'equip');
  assert.match(exposition(), /relic_merchant_disposals_total\{reason="consumed"\} 0\n/);
  const consumed = structuredClone(moved);
  consumed.items = consumed.items.filter((gear) => gear.id !== item.id);
  committed(economy, moved, consumed, 'craft');
  assert.match(exposition(), /relic_merchant_disposals_total\{reason="consumed"\} 1\n/);
});
