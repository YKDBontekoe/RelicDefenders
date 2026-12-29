import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { exporter, nanos } from './exporter';
import { measure } from './measurements';

const secret = randomBytes(32);
const sign = (value: string) => createHmac('sha256', secret).update(value).digest('hex').slice(0, 16);
const ms = () => performance.timeOrigin + performance.now();
interface RequestTrace {
  traceId: string;
  spanId: string;
  started: number;
  endpoint: string;
  sampled: boolean;
  session?: string;
  closed?: boolean;
}
const current = new AsyncLocalStorage<RequestTrace>();

// Room timers can be created by an admission request and outlive its response.
// Never attribute those later ticks, logs or writes to the admitting player.
function active() {
  const trace = current.getStore();
  return trace?.closed ? undefined : trace;
}

/** Correlate browser reports and live sockets without ever exporting user IDs or session cookies.
 * Pseudonyms expire with this server. */
export function pseudonym(id: string) {
  return sign('session/' + id);
}

/** Attach only authenticated context. Room transitions replace the current match atomically. */
export const participants = new Map<string, { room: string; match: string }>();

/** Enrich a request once its cookie has been authenticated. */
export function identifyRequest(authId: string) {
  const request = active();
  if (request) request.session = pseudonym(authId);
}

/** Include trace and optional authenticated context on server-generated error records. */
export function correlation() {
  const trace = active();
  if (!trace) return {};
  const { session, traceId } = trace;
  return { traceId, session, ...(session && participants.get(session)) };
}

function span(
  trace: Pick<RequestTrace, 'traceId' | 'spanId' | 'session'>,
  name: string,
  start: number,
  duration: number,
  error: boolean,
  attributes: Record<string, string>,
  child = false,
) {
  const { traceId, spanId, session } = trace;
  const tags = { ...attributes, session, ...(session && participants.get(session)) };
  exporter.span({
    traceId,
    spanId: child ? randomBytes(8).toString('hex') : spanId,
    parentSpanId: child ? spanId : undefined,
    name,
    kind: child ? 3 : 2,
    startTimeUnixNano: nanos(start),
    endTimeUnixNano: nanos(start + duration),
    status: { code: error ? 2 : 1 },
    attributes: Object.entries(tags)
      .filter(([, v]) => v)
      .map(([key, stringValue]) => ({ key, value: { stringValue } })),
  });
}

/** Record timing only. Never copy a query, parameter, connection string or PostgreSQL error. */
export function queryTimer() {
  const trace = active(),
    start = ms();
  return (error: boolean) => {
    const elapsed = ms() - start;
    measure.db.record(elapsed);
    if (error) measure.dbFailure.record(1, { stage: 'query' });
    if (trace?.sampled && !trace.closed)
      span(trace, 'postgresql', start, elapsed, error, { 'db.system.name': 'postgresql' }, true);
  };
}

function endpoint(path: string) {
  const part = path.slice(5).split(/[/?]/, 1)[0];
  return [
    'auth',
    'release',
    'report',
    'session',
    'status',
    'act',
    'social',
    'admit',
    'telemetry',
    'inspect',
  ].includes(part)
    ? part
    : 'other';
}

/** Create trusted W3C IDs. Ignore incoming trace headers. Return a signed span ID for
 * sampled or failing API calls so the client can attach timing to this exact request. */
export function registerTracing(app: FastifyInstance) {
  app.addHook('onRequest', (req, res, done) => {
    if (!req.url.startsWith('/api/')) return done();
    const id = randomBytes(16);
    const traceId = id.toString('hex');
    const trace: RequestTrace = {
      traceId,
      spanId: sign('span/' + traceId),
      endpoint: endpoint(req.url),
      started: ms(),
      sampled: id[0] < 13,
    };
    res.raw.once('close', () => {
      trace.closed = true;
    });
    current.run(trace, done);
  });
  app.addHook('onSend', async (_req, res, payload) => {
    const trace = current.getStore();
    if (trace && (trace.sampled || res.statusCode >= 500))
      res.header('traceparent', '00-' + trace.traceId + '-' + trace.spanId + '-01');
    return payload;
  });
  app.addHook('onResponse', async (_req, res) => {
    const trace = current.getStore();
    if (!trace) return;
    trace.closed = true;
    const duration = ms() - trace.started;
    measure.api.record(duration, { endpoint: trace.endpoint });
    const failed = res.statusCode >= 500;
    if (trace.sampled || failed)
      span(trace, 'HTTP ' + trace.endpoint, trace.started, duration, failed, {
        'http.response.status_code': String(res.statusCode),
      });
  });
}

/** Only accept client timings linked to a signed ID issued by this process. */
export function clientSpan(
  token: string,
  started: number,
  duration: number,
  failed: boolean,
  session?: string,
) {
  const [, traceId, spanId] = token.split('-');
  if (spanId !== sign('span/' + traceId) || Math.abs(Date.now() - started) > 120_000) return;
  span(
    { traceId, spanId, session },
    'browser.fetch',
    started,
    duration,
    failed,
    { component: 'browser' },
    true,
  );
  return traceId;
}
