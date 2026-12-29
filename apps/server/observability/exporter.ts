import { measure } from './measurements';

const endpoint = {
  logs: 'http://loki:3100/loki/api/v1/push',
  spans: 'http://tempo:4318/v1/traces',
} as const;
type Signal = keyof typeof endpoint;
type Log = { level: string; line: string; at: string };
const drop = (signal: Signal, count = 1) => measure.dropped.record(count, { signal });

/** OTLP-JSON supports decimal strings for nanosecond timestamps. */
export function nanos(ms: number) {
  return Math.trunc(ms * 1000) + '000';
}

/** Fixed destination, capped queue, one flush in flight, no retry backlog.
 * Missing collectors must not create pressure on game sockets or persistence. */
export class Exporter {
  private logs: Log[] = [];
  private spans: object[] = [];
  private flushing?: Promise<void>;
  private timer?: NodeJS.Timeout;
  private since = 0;
  version = 'unknown';

  constructor(private readonly post: typeof fetch = fetch) {}

  get environment() {
    return process.env.NODE_ENV === 'production'
      ? 'production'
      : process.env.NODE_ENV === 'test'
        ? 'test'
        : 'development';
  }

  start(version: string, enabled = process.env.RELIC_TELEMETRY_EXPORT === 'true') {
    this.version = version;
    if (enabled && !this.timer) this.timer = setInterval(() => void this.flush(), 2000).unref();
  }

  log(level: string, line: string) {
    if (!this.timer) return;
    if (this.logs.length >= 512) return drop('logs');
    this.logs.push({ level, line, at: nanos(Date.now()) });
  }

  span(span: object) {
    if (!this.timer) return;
    if (this.spans.length >= 512) return drop('spans');
    this.spans.push(span);
  }

  private async send(signal: Signal, count: number, body: object) {
    if (!count) return;
    try {
      const result = await this.post(endpoint[signal], {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(1500),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      await result.body?.cancel();
      if (!result.ok) drop(signal, count);
    } catch {
      drop(signal, count);
    }
  }

  flush() {
    if (this.flushing) return this.flushing;
    const logs = this.logs.splice(0);
    const spans = this.spans.splice(0);
    const streams = new Map<string, string[][]>();
    for (const { level, line, at } of logs) {
      let group = streams.get(level);
      if (!group) streams.set(level, (group = []));
      // Distinguish adjacent events in the same millisecond.
      this.since = Math.max(this.since + 1, Number(at.slice(0, -3)));
      group.push([this.since + '000', line]);
    }
    const environment = this.environment;
    const attributes = Object.entries({
      'service.name': 'relic-server',
      'service.version': this.version,
      'deployment.environment.name': environment,
    }).map(([key, stringValue]) => ({ key, value: { stringValue } }));
    this.flushing = Promise.all([
      this.send('logs', logs.length, {
        streams: Array.from(streams, ([level, values]) => ({
          stream: { service_name: 'relic', level, environment },
          values,
        })),
      }),
      this.send('spans', spans.length, {
        resourceSpans: [{ resource: { attributes }, scopeSpans: [{ scope: { name: 'relic' }, spans }] }],
      }),
    ]).then(() => {
      this.flushing = undefined;
    });
    return this.flushing;
  }

  async close() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.flushing;
    await this.flush();
  }
}

/** Process-wide exporter shared by structured logs and sampled request traces. */
export const exporter = new Exporter();
