import type { FastifyInstance, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';
import { z } from 'zod';
import {
  browsers,
  qualities,
  faults,
  clientEvents,
  type BrowserReport,
} from '../../../packages/contracts/telemetry';
import { log } from '../log';
import { measure } from '../observability/measurements';
import { clientSpan, identifyRequest, pseudonym } from '../observability/tracing';

for (const event of [...faults, ...clientEvents]) measure.client.initialize({ event });
const duration = z.number().min(0).max(60_000);
const coordinate = z.int().min(0).max(99_999_999);
const dimension = z.int().min(1).max(65536);
const report: z.ZodType<BrowserReport> = z.strictObject({
  version: z.string().regex(/^[a-f0-9]{20}$/),
  browser: z.enum(browsers),
  quality: z.enum(qualities),
  width: dimension,
  height: dimension,
  scale: z.number().min(0.5).max(2),
  draws: z.int().min(0).max(1000000).optional(),
  heapMiB: z.int().min(0).max(262144).optional(),
  fps: z.number().min(0).max(1000).optional(),
  frameTime: duration.optional(),
  frames: z.array(duration).max(32),
  latency: z.array(duration).max(16),
  assets: z.array(duration).max(16),
  events: z.partialRecord(z.enum(clientEvents), z.int().min(1).max(1000)),
  errors: z
    .array(
      z.strictObject({
        fault: z.enum(faults),
        count: z.int().min(1).max(100),
        frames: z.array(z.tuple([coordinate, coordinate])).max(5),
      }),
    )
    .max(5),
  requests: z
    .array(
      z.strictObject({
        token: z.string().regex(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/),
        started: z.int().nonnegative(),
        duration,
        failed: z.boolean(),
      }),
    )
    .max(8),
});

function collect(batch: BrowserReport, session?: string) {
  const { fps, frameTime, heapMiB, browser, quality, version: clientVersion, width, height, scale } = batch;
  const labels = { browser, quality };
  if (frameTime !== undefined) measure.meanFrame.record(frameTime);
  if (fps !== undefined) measure.fps.record(fps, labels);
  if (batch.draws !== undefined) measure.draws.record(batch.draws);
  if (heapMiB !== undefined) measure.heap.record(heapMiB);
  for (const ms of batch.frames) measure.frame.record(ms, { quality });
  for (const ms of batch.assets) measure.asset.record(ms);
  let total = 0;
  batch.latency.forEach((ms, i) => {
    measure.latency.record(ms);
    total += ms;
    if (i) measure.jitter.record(Math.abs(ms - batch.latency[i - 1]));
  });
  const latency = batch.latency.length ? total / batch.latency.length : undefined;
  const fields = { ...labels, clientVersion, width, height, scale, session };
  log('client_sample', { ...fields, fps, frameTime, heapMiB, latency, spikes: batch.events.spikes });
  for (const event of clientEvents) {
    const count = batch.events[event];
    if (!count) continue;
    measure.client.record(count, { event });
    if (event === 'sync_failure') log('sync_failure', { ...fields, count });
  }
  for (const { fault, count, frames } of batch.errors) {
    measure.client.record(count, { event: fault });
    log('client_error', { ...fields, fault, count, frames });
  }
  for (const { token, started, duration, failed } of batch.requests) {
    const traceId = clientSpan(token, started, duration, failed, session);
    if (traceId && failed) log('client_http_error', { ...fields, traceId, fault: 'api' });
  }
}

type Session = (headers: Headers) => Promise<{ user: { id: string } } | null>;

/** Separate, lossy ingestion. Limit by IP before parsing and by authenticated alias
 * (or IP before login) before aggregation. No profile is created or modified. */
export function registerTelemetry(app: FastifyInstance, session: Session) {
  const keys = new WeakMap<FastifyRequest, string>();
  const limit = app.createRateLimit({
    max: 6,
    timeWindow: '1 minute',
    keyGenerator: (req) => keys.get(req) ?? 'ip/' + req.ip,
  });
  app.post(
    '/api/telemetry',
    {
      bodyLimit: 4096,
      onRequest: app.rateLimit({ max: 60, timeWindow: '1 minute' }),
    },
    async (req, res) => {
      const data = report.safeParse(req.body);
      if (!data.success) return res.code(400).send({ message: 'Invalid telemetry.' });
      const user = (await session(fromNodeHeaders(req.headers)))?.user;
      if (user) {
        identifyRequest(user.id);
        keys.set(req, pseudonym(user.id));
      }
      const result = await limit(req);
      if (!result.isAllowed && result.isExceeded) return res.code(429).send({ message: 'Too many reports.' });
      collect(data.data, keys.get(req));
      return res.code(204).send();
    },
  );
}
