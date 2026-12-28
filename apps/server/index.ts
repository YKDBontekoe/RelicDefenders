import Fastify, { type FastifyRequest } from 'fastify';
import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import { fromNodeHeaders } from 'better-auth/node';
import { Pool } from 'pg';
import { createClient } from 'redis';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { validateContent } from '../../packages/content';
import { protocol } from '../../packages/contracts';
import { GameStore } from '../../packages/db';
import { validateProgression, type Action, type Realm, type SocialAction } from '../../packages/progression';
import { initPhysics } from '../../packages/sim';
import { registerAuth, passkeysEnabled } from './auth';
import { port, origin, allowed, built, content, prod, providers, databaseUrl, redisUrl } from './config';
import { metrics } from './metrics';
import { registerGame, rooms, active, admit, requireStation } from './rooms';
import { SettlementQueue } from './settlements';
import { Outbox } from './outbox';

validateContent();
validateProgression();
const app = Fastify({ bodyLimit: 128 * 1024, trustProxy: prod ? (_ip, hop) => hop === 0 : false });
const pool = new Pool({
  connectionString: databaseUrl,
  max: 16,
  connectionTimeoutMillis: 5000,
  statement_timeout: 20000,
  lock_timeout: 5000,
});
const store = new GameStore(pool);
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
redis.on('error', (e) => console.error('Redis', e.message));
pool.on('error', (e) => console.error('Database', e.message));
await app.register(formbody);
await app.register(rateLimit, { global: false, max: 300, timeWindow: '1 minute' });
let ready = false;
const gate = process.env.RELIC_GATE;
let validating = !!gate;
let draining = false;
let writes = 0;
async function mutate<T>(operation: () => Promise<T>) {
  if (draining || validating) throw failure('Update pending. Vault changes are paused.', 503);
  writes++;
  try {
    return await operation();
  } finally {
    writes--;
  }
}
let stopping = false;
app.addHook('onRequest', async (req, res) => {
  res.header('Referrer-Policy', 'no-referrer');
  res.header('X-Content-Type-Options', 'nosniff');
  res.header('Permissions-Policy', 'camera=(),geolocation=(),microphone=(self)');
  if (built)
    res.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' " +
        origin.replace(/^http/, 'ws') +
        "; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
    );
  if (req.url.startsWith('/api/')) {
    if (validating && req.url.split('?')[0] !== '/api/release')
      return res.code(503).send({ message: 'Validating game update.' });
    res.header('cache-control', 'no-store');
    if (!allowed(req.headers.origin)) return res.code(403).send({ message: 'Use the game origin.' });
    if (
      req.method !== 'GET' &&
      !req.url.startsWith('/api/auth/') &&
      req.headers['content-type']?.split(';')[0] !== 'application/json'
    )
      return res.code(415).send({ message: 'Send JSON.' });
  }
});
function failure(msg: string, status = 400) {
  return Object.assign(new Error(msg), { statusCode: status });
}
app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, res) => {
  if (err instanceof z.ZodError)
    return res.code(400).send({ message: 'Invalid request. Check the selection and try again.' });
  if (err.statusCode) return res.code(err.statusCode).send({ message: err.message });
  if (
    err.code ||
    err instanceof TypeError ||
    err.name === 'DrizzleQueryError' ||
    err.message?.includes('query:')
  ) {
    console.error(req.url.split('?')[0], err.name, err.code);
    return res.code(500).send({ message: 'The vault could not process that request. Try again.' });
  }
  return res.code(400).send({ message: err.message?.slice(0, 200) || 'Request rejected.' });
});
app.get('/live', async () => ({ ok: true }));
// Share the dependency probe across tabs during reconnect bursts.
let probe: Promise<boolean> | undefined;
function dependenciesReady() {
  if (!probe) {
    probe = Promise.all([pool.query('select 1'), redis.ping()])
      .then(
        () => true,
        () => false,
      )
      .finally(() => {
        setTimeout(() => {
          probe = undefined;
        }, 1000).unref();
      });
  }
  return probe;
}
app.get('/ready', async (_, res) => {
  if (!ready || draining || !redis.isReady) return res.code(503).send({ ok: false });
  if (!(await dependenciesReady())) return res.code(503).send({ ok: false });
  return { ok: true, content, protocol };
});
app.get('/metrics', async (_, res) => {
  const stats = {
    ...metrics.report(rooms.size, active.size),
    draining: draining ? 1 : 0,
    managed: gate ? 1 : 0,
    writes,
  };
  return res.type('text/plain; version=0.0.4').send(
    Object.entries(stats)
      .map(([k, v]) => 'relic_' + k + ' ' + v)
      .join('\n') + '\n',
  );
});
app.get('/api/release', async () => ({
  healthy: ready && redis.isReady && !validating && (await dependenciesReady()) && !draining,
  maintenance: validating ? 'validating' : draining ? 'draining' : 'open',
  build: process.env.RELIC_BUILD || undefined,
  content,
  protocol,
  providers: Object.keys(providers),
  username: true,
  passkey: passkeysEnabled,
  ice: process.env.ICE_URL || '',
}));
console.log('Connecting to local services…');
await Promise.all([store.migrate(), initPhysics(), redis.connect()]);
await settlements.recover();
const session = await registerAuth(app, pool, (a, b) => store.link(a, b));

const realm = z.enum(['eternal', 'seasonal']);
const common = z.object({ realm });
const action = common.extend({
  request: z.uuid(),
  action: z.looseObject({ type: z.string().min(1).max(28) }),
});
const admission = common.extend({
  version: z.number(),
  content: z.string(),
  choice: z
    .object({
      mode: z.int(),
      map: z.int(),
      modifiers: z.array(z.int()),
      difficulty: z.int(),
      scaling: z.enum(['sync', 'mentor', 'open']).optional(),
    })
    .optional(),
  room: z.string().max(80).optional(),
  visibility: z.enum(['public', 'friends', 'private']).optional(),
  invite: z.string().max(80).optional(),
});
async function identity(req: FastifyRequest) {
  const who = await session(fromNodeHeaders(req.headers));
  if (!who) throw failure('Sign in to continue.', 401);
  const { id: authId, name } = who.user;
  const id = await store.identify(authId, name);
  return { id, authId };
}
const heartbeat = (id: string) => redis.set('here:' + id, '1', { EX: 65 });
async function presence(id: string, r: Realm, friends: string[], blocked: string[]) {
  const available = [...rooms.values()]
    .filter((s) => s.visibleTo(id, blocked))
    .map((s) => s.info())
    .filter(
      (room) =>
        room.size &&
        room.realm === r &&
        (room.visibility === 'public' ||
          (room.visibility === 'friends' && friends.includes(room.leader)) ||
          active.get(id)?.roomId === room.id),
    );
  const online = friends.length ? await redis.mGet(friends.map((f) => 'here:' + f)) : [];
  return { rooms: available, online: friends.filter((f, i) => online[i] || active.has(f)) };
}
app.register(
  async (api) => {
    api.addHook('onRequest', app.rateLimit());
    api.post('/session', async (req) => {
      const { id } = await identity(req);
      const { realm } = common.parse(req.body);
      await settlements.wait(id, realm, true);
      const p = await store.profile(id, realm);
      await heartbeat(id);
      return {
        profile: p,
        active: active.get(id)?.info(),
        settlementPending: settlements.blocked(id, realm),
      };
    });
    api.post('/status', async (req) => {
      const { id } = await identity(req);
      await heartbeat(id);
      const { realm, revision } = common
        .extend({ revision: z.int().nonnegative().optional() })
        .parse(req.body);
      const { social, profile } = await store.status(id, realm, revision);
      return {
        social,
        profile,
        ...(await presence(
          id,
          realm,
          social.friends.map((p) => p.id),
          social.blocked.map((p) => p.id),
        )),
      };
    });
    api.post('/act', async (req) => {
      const { id } = await identity(req);
      const data = action.parse(req.body);
      await settlements.wait(id, data.realm);
      requireStation(id, data.realm, 'act', data.action);
      const room = active.get(id);
      if (
        room &&
        room.host.realm === data.realm &&
        room.host.config.mode !== 7 &&
        ['equip', 'deck', 'skills', 'pet', 'tool', 'prestige', 'loadout', 'create'].includes(data.action.type)
      )
        throw failure('Change the active deck at camp or headquarters.');
      const profile = await mutate(() => store.act(id, data.realm, data.request, data.action as Action));
      active.get(id)?.refresh(profile);
      return profile;
    });
    api.post('/social', async (req) => {
      const { id } = await identity(req);
      const data = action.parse(req.body);
      requireStation(id, data.realm, 'social', data.action);
      const social = await mutate(() =>
        store.interact(id, data.realm, data.request, data.action as SocialAction),
      );
      active.get(id)?.updateBlocks(
        id,
        social.blocked.map((p) => p.id),
      );
      const profile = await store.profile(id, data.realm);
      active.get(id)?.refresh(profile);
      return { social, profile };
    });
    api.post('/inspect', async (req) => {
      const { id } = await identity(req);
      const { realm, player } = common.extend({ player: z.uuid() }).parse(req.body);
      return store.inspect(id, realm, player);
    });
    api.post('/admit', async (req) => {
      const opts = admission.parse(req.body);
      if (opts.version !== protocol || opts.content !== content)
        throw failure('The game has changed. Refresh this page.', 409);
      const { id, authId } = await identity(req);
      if (draining && (!opts.room || active.get(id)?.roomId !== opts.room))
        throw failure('Server is restarting. Try again shortly.', 503);
      await heartbeat(id);
      return admit(authId, id, opts.realm, opts);
    });
  },
  { prefix: '/api' },
);

const transport = new WebSocketTransport({
  server: app.server,
  maxPayload: 16384,
  beforeUpgrade(req) {
    if (!allowed(req.headers.get('origin'))) return new Response('Untrusted origin', { status: 403 });
  },
});
new Server({ transport, greet: false, gracefullyShutdown: false });
registerGame({
  store,
  settlements,
  draining: () => draining || validating,
  writing: () => writes > 0,
  authenticate: async (headers) => {
    const authId = (await session(headers))?.user.id;
    if (!authId) return;
    return { authId, playerId: await store.identify(authId) };
  },
});
await matchMaker.accept();
let closeAssets: (() => Promise<void>) | undefined;
if (built) {
  const { default: serve } = await import('@fastify/static');
  await app.register(serve, {
    root: resolve(process.env.ASSET_DIR || 'apps/client/dist'),
    setHeaders(res, name) {
      if (name.includes('/assets/')) res.header('Cache-Control', 'public,max-age=31536000,immutable');
    },
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: resolve('apps/client'),
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'spa',
  });
  closeAssets = () => vite.close();
  await app.register((await import('@fastify/middie')).default);
  app.use((req, res, next) =>
    req.url?.startsWith('/api/') || ['/ready', '/metrics', '/live'].includes(req.url || '')
      ? next()
      : vite.middlewares(req, res, next),
  );
}
await app.listen({ port, host: prod ? '0.0.0.0' : '127.0.0.1' });
outbox.start();
ready = true;
console.log('Relic Defenders ready at ' + origin + ' • ' + content);
function setDrain(value: boolean) {
  if (stopping || draining === value) return;
  draining = value;
  for (const room of rooms.values()) room.updateMaintenance();
  console.log(
    draining ? 'Waiting for parties to finish. Reconnects stay available.' : 'Accepting new parties.',
  );
}
if (gate) {
  // A read-only directory contains only the host's atomic admission decision.
  // An unapproved candidate can pass dependency checks but cannot take seats.
  const syncGate = () => {
    if (stopping) return;
    let state: string;
    try {
      state = readFileSync(gate, 'utf8').trim();
    } catch {
      // Fail closed on startup. A missing file must never evict a live party.
      return;
    }
    const build = process.env.RELIC_BUILD;
    if (state !== 'open ' + build && state !== 'drain ' + build) return;
    validating = false;
    setDrain(state === 'drain ' + build);
  };
  syncGate();
  setInterval(syncGate, 500).unref();
}
// Keep legacy tooling safe even if it sends a toggle to a managed process.
// Without a handler, the default action for SIGUSR2 can terminate Node.
process.on('SIGUSR2', () => {
  if (!gate) setDrain(!draining);
});
async function stop() {
  if (stopping) return;
  stopping = draining = true;
  await outbox.close();
  await matchMaker.gracefullyShutdown();
  await closeAssets?.();
  transport.shutdown();
  await app.close();
  try {
    await settlements.close();
  } finally {
    await Promise.all([redis.close(), pool.end()]);
  }
}
function shutdown() {
  void stop().catch((error: unknown) => {
    console.error('Failed to close the game cleanly', error);
    process.exitCode = 1;
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
