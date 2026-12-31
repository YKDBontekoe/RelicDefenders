import { exporter } from './observability/exporter';
import { correlation } from './observability/tracing';
import { measure } from './observability/measurements';

const levels = {
  connecting: 'INFO',
  ready: 'INFO',
  draining: 'INFO',
  open: 'INFO',
  room_open: 'INFO',
  room_close: 'INFO',
  member_join: 'INFO',
  member_leave: 'INFO',
  interrupted: 'WARN',
  reconnected: 'INFO',
  sync_failure: 'WARN',
  match_phase: 'INFO',
  match_sample: 'DEBUG',
  match_end: 'INFO',
  client_sample: 'DEBUG',
  client_error: 'ERROR',
  client_http_error: 'ERROR',
  http_error: 'ERROR',
  auth_error: 'ERROR',
  database_error: 'ERROR',
  frontier_load_error: 'ERROR',
  frontier_save_error: 'ERROR',
  redis_error: 'ERROR',
  journal_deferred: 'ERROR',
  apply_deferred: 'ERROR',
  delivery_error: 'ERROR',
  playtime_error: 'ERROR',
  startup_error: 'FATAL',
  shutdown_error: 'FATAL',
  shutdown_timeout: 'FATAL',
  uncaught_exception: 'FATAL',
  unhandled_rejection: 'FATAL',
} as const;
for (const [event, level] of Object.entries(levels))
  if (level === 'ERROR' || level === 'FATAL') measure.errors.initialize({ event });
const quantities = [
  'tick',
  'map',
  'mode',
  'difficulty',
  'wave',
  'players',
  'enemies',
  'towers',
  'drops',
  'projectiles',
  'effects',
  'incoming',
  'outgoing',
  'elapsed',
  'tickMax',
  'width',
  'height',
  'fps',
  'frameTime',
  'latency',
  'scale',
  'count',
  'heapMiB',
  'spikes',
] as const;
type Context = Partial<Record<(typeof quantities)[number], number>> & {
  request?: string;
  room?: string;
  match?: string;
  session?: string;
  traceId?: string;
  status?: number;
  code?: string;
  error?: unknown;
  phase?: string;
  browser?: string;
  quality?: string;
  clientVersion?: string;
  fault?: string;
  frames?: number[][];
};
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const safe = (value: string | undefined, pattern: RegExp) =>
  value && pattern.test(value) ? value : undefined;

function frames(error: unknown) {
  // Extract only project-relative source locations. Never include a function name,
  // message, query string, absolute path, SQL or a line of user-provided text.
  if (!(error instanceof Error)) return;
  return error.stack
    ?.split('\n')
    .slice(1, 20)
    .flatMap(
      (line) =>
        line.match(/\/((?:apps\/server|packages\/[a-z]+)\/[a-zA-Z/]+\.ts:\d+:\d+)\)?$/)?.slice(1) ?? [],
    )
    .slice(0, 6);
}
function details(c: Context) {
  const fields: Record<string, number> = {};
  for (const key of quantities) {
    const n = c[key];
    if (n !== undefined && Number.isFinite(n)) fields[key] = Math.round(n * 1000) / 1000;
  }
  return {
    ...fields,
    status:
      c.status && Number.isInteger(c.status) && c.status >= 100 && c.status < 600 ? c.status : undefined,
    code: safe(
      c.code,
      /^(?:[0-9]{2}[0-9A-Z]{3}|CONNECTION|REJECTED|INTERNAL|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EHOSTUNREACH|ENOTFOUND)$/,
    ),
    phase: safe(
      c.phase,
      /^(?:prep|combat|boss|postmatch|victory|defeat|aborted|travel|hub|break|route|training)$/,
    ),
    browser: safe(c.browser, /^(?:Chromium|Firefox|Safari|Edge|Other)$/),
    quality: safe(c.quality, /^(?:low|standard|low_msaa|standard_msaa)$/),
    clientVersion: safe(c.clientVersion, /^[0-9a-f]{20}$/),
    fault: safe(c.fault, /^(?:javascript|rejection|render|screen|gpu|api)$/),
    stack:
      c.frames
        ?.slice(0, 5)
        .filter((pair) => pair.length === 2 && pair.every(Number.isSafeInteger))
        .map(([line, column]) => line + ':' + column) ?? frames(c.error),
  };
}

/** Write allowlisted JSON only. Diagnostics must never turn a successful transaction into an error. */
export function log(event: keyof typeof levels, context: Context = {}) {
  try {
    const { request, room, match, session, traceId } = { ...correlation(), ...context };
    const level = levels[event];
    const client = event.startsWith('client_');
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      event,
      service: client ? 'relic-client' : 'relic-server',
      version: exporter.version,
      environment: exporter.environment,
      request: safe(request, uuid),
      room: safe(room, /^(?:[a-zA-Z0-9_-]{9}|[a-f0-9-]{36})$/),
      match: safe(match, uuid),
      session: safe(session, /^[a-f0-9]{16}$/),
      traceId: safe(traceId, /^[a-f0-9]{32}$/),
      ...details(context),
    });
    exporter.log(level, line);
    if (level === 'ERROR' || level === 'FATAL') {
      measure.errors.record(client ? (context.count ?? 1) : 1, { event });
      console.error(line);
    } else if (level !== 'DEBUG' || process.env.RELIC_DEBUG === 'true') console.log(line);
  } catch {
    measure.dropped.record(1, { signal: 'logs' });
  }
}
