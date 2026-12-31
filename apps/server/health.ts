import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { monitorEventLoopDelay, PerformanceObserver } from 'node:perf_hooks';
import { statfs } from 'node:fs/promises';
import { protocol } from '../../packages/contracts';
import { gameVersion } from '../../scripts/revision';
import { content, providers, openWorld } from './config';
import { passkeysEnabled } from './auth';
import { currentField } from './observability/castles';
import { inventory } from './observability/economy';
import { exposition, measure } from './observability/measurements';
import { currentBattles } from './observability/battle';
import { metrics } from './metrics';
import { rooms, active } from './registry';
import type { Availability } from './availability';

const version = gameVersion();
async function diskSpace() {
  // The working directory and PostgreSQL may have different backing devices.
  try {
    const { bavail, blocks, bsize } = await statfs(process.cwd());
    if (blocks > 0) return { disk_available_bytes: bavail * bsize, disk_total_bytes: blocks * bsize };
  } catch {
    // Lack of filesystem statistics must not hide the rest of the scrape.
  }
  return {};
}

/** Private liveness, readiness and Prometheus endpoints. The public release endpoint reports compatibility without exposing operational detail. */
export function registerHealth(
  app: FastifyInstance,
  state: Availability,
  pool: Pool,
  redis: { isReady: boolean; ping(): Promise<unknown> },
) {
  const lag = monitorEventLoopDelay({ resolution: 10 });
  lag.enable();
  const gc = new PerformanceObserver((entries) => {
    for (const entry of entries.getEntries()) measure.gc.record(entry.duration);
  });
  gc.observe({ type: 'gc' });
  let eventLoopP99 = 0;
  const timer = setInterval(() => {
    eventLoopP99 = lag.percentile(99) / 1e6;
    lag.reset();
  }, 15000).unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    lag.disable();
    gc.disconnect();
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
    if (!state.ready || state.draining || !redis.isReady) return res.code(503).send({ ok: false });
    if (!(await dependenciesReady())) return res.code(503).send({ ok: false });
    return { ok: true, content, protocol };
  });
  app.get('/metrics', async (_, res) => {
    const { user, system } = process.cpuUsage();
    const stats = {
      ...currentBattles(),
      ...currentField(),
      ...inventory,
      cpu_seconds_total: (user + system) / 1_000_000,
      uptime_seconds: process.uptime(),
      start_time_seconds: Math.floor(performance.timeOrigin / 1000),
      heap_bytes: process.memoryUsage().heapUsed,
      ...metrics.report(rooms.size, active.size),
      draining: state.draining ? 1 : 0,
      managed: state.gate ? 1 : 0,
      writes: state.writes,
      pool_waiting: pool.waitingCount,
      event_loop_delay_p99_ms: eventLoopP99,
      ...(await diskSpace()),
    };
    return res.type('text/plain; version=0.0.4').send(
      Object.entries(stats)
        .map(([k, v]) => 'relic_' + k + ' ' + v)
        .join('\n') +
        '\n' +
        exposition(),
    );
  });
  app.get('/api/release', async () => ({
    healthy:
      state.ready && redis.isReady && !state.validating && (await dependenciesReady()) && !state.draining,
    maintenance: state.validating ? 'validating' : state.draining ? 'draining' : 'open',
    build: process.env.RELIC_BUILD || undefined,
    version,
    content,
    protocol,
    providers: Object.keys(providers),
    openWorld,
    username: true,
    passkey: passkeysEnabled,
    ice: process.env.ICE_URL || '',
  }));
}
