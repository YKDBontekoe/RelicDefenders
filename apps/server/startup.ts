import { closeInOrder } from './shutdown';
import Fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import { roomEndpoint } from './security';
import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import { createClient } from 'redis';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { validateContent } from '../../packages/content';
import { GameStore } from '../../packages/db';
import { validateProgression } from '../../packages/progression';
import { initPhysics } from '../../packages/sim';
import { registerAuth } from './auth';
import { audit, economy } from './observability/economy';
import { exporter } from './observability/exporter';
import { measure } from './observability/measurements';
import { FrontierHost } from './frontier';
import { openWorld, content, port, allowed, prod, databaseUrl, redisUrl } from './config';
import { registerGame } from './rooms';
import { active, type Service } from './registry';
import { registerHealth } from './health';
import { registerAssets } from './routes/assets';
import { registerTelemetry } from './routes/telemetry';
import { registerGameRoutes } from './routes/game';
import { registerPolicy } from './routes/policy';
import { GamePool } from './pool';
import { Availability } from './availability';
import { log } from './log';
import { SettlementQueue } from './settlements';
import { Outbox } from './outbox';
import { PlaytimeLog } from './playtime';

/** Compose the game's single process. Register cleanup before connecting so a failed migration can release its pool. */
export async function start(onClose: (cleanup: () => Promise<void>) => void, signal: AbortSignal) {
  exporter.start(content);
  validateContent();
  validateProgression();
  const app = Fastify({
    requestIdHeader: false,
    genReqId: () => randomUUID(),
    bodyLimit: 128 * 1024,
    trustProxy: prod ? (_ip, hop) => hop === 0 : false,
  });
  const pool = new GamePool({
    connectionString: databaseUrl,
    max: 16,
    connectionTimeoutMillis: 5000,
    statement_timeout: 20000,
    lock_timeout: 5000,
  });
  const store = new GameStore(pool, economy);
  const outbox = new Outbox(store, {
    revision(id, realm) {
      const p = active.get(id)?.members.get(id)?.profile;
      return p?.realm === realm ? p.revision : undefined;
    },
    refresh(profile) {
      active.get(profile.id)?.refresh(profile, true);
    },
  });
  const settlements = new SettlementQueue(store);
  settlements.onRecovered = ({ reward }, profile) =>
    active.get(reward.playerId)?.recoverReward(reward, profile);
  const redis = createClient({
    url: redisUrl,
    socket: { reconnectStrategy: (retries) => Math.min(200 * 2 ** retries, 5000) },
  });

  redis.on('error', (error) => log('redis_error', { error }));
  const playtime = new PlaytimeLog(store, redis);
  pool.on('error', (error) => {
    measure.dbFailure.record(1, { stage: 'idle' });
    log('database_error', { error });
  });
  const state = new Availability();
  const transport = new WebSocketTransport({
    server: app.server,
    maxPayload: 16384,
    beforeUpgrade(req) {
      if (!roomEndpoint(new URL(req.url), matchMaker.processId))
        return new Response('Not found', { status: 404 });
      if (!allowed(req.headers.get('origin'))) return new Response('Untrusted origin', { status: 403 });
    },
  });
  let frontier: FrontierHost | undefined;
  let accepting = false;
  onClose(async () => {
    state.stopping = state.draining = true;
    await closeInOrder([
      () => outbox.close(),
      async () => {
        if (accepting) await matchMaker.gracefullyShutdown();
      },
      async () => {
        transport.shutdown();
      },
      () => app.close(),
      async () => {
        await frontier?.close();
      },
      () => settlements.close(),
      () => playtime.close(),
      async () => {
        if (redis.isOpen) await redis.close();
      },
      () => pool.end(),
      () => exporter.close(),
    ]);
  });
  await app.register(formbody);
  await app.register(rateLimit, { global: false, max: 300, timeWindow: '1 minute' });

  signal.throwIfAborted();
  registerPolicy(app, state);
  registerHealth(app, state, pool, redis);
  log('connecting');
  await Promise.all([store.migrate(), initPhysics(), redis.connect()]);
  signal.throwIfAborted();
  await settlements.recover();
  const stopAudit = audit(store);
  app.addHook('onClose', async () => stopAudit());
  signal.throwIfAborted();
  const session = await registerAuth(app, pool, (a, b) => store.link(a, b));
  signal.throwIfAborted();
  new Server({ transport, greet: false, gracefullyShutdown: false });

  if (openWorld) frontier = await FrontierHost.open(store);
  const game: Service = {
    frontier,
    store,
    settlements,
    playtime,
    draining: () => state.draining || state.validating,
    writing: () => state.writes > 0,
    authenticate: async (headers) => {
      const authId = (await session(headers))?.user.id;
      if (!authId) return;
      return { authId, playerId: await store.identify(authId) };
    },
  };
  registerGame(game);
  registerTelemetry(app, session);
  registerGameRoutes(app, { store, session, state, redis, game, playtime });
  await matchMaker.accept();
  accepting = true;
  signal.throwIfAborted();
  await registerAssets(app);
  signal.throwIfAborted();
  await app.listen({ port, host: prod ? '0.0.0.0' : '127.0.0.1' });
  signal.throwIfAborted();
  outbox.start();
  playtime.start();

  state.ready = true;
  log('ready');
  state.watch();
}
