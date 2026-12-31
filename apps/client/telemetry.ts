import type { BrowserReport } from '../../packages/contracts/telemetry';

declare const __CONTENT__: string;
type Fault = BrowserReport['errors'][number]['fault'];
const rounded = (v: number) => Math.round(v * 100) / 100;
const bounded = (ms: number) => rounded(Math.max(0, Math.min(60_000, ms)));

function browser(agent: string): BrowserReport['browser'] {
  if (/Edg\//.test(agent)) return 'Edge';
  if (/Firefox|FxiOS/.test(agent)) return 'Firefox';
  if (/Chrome|Chromium|CriOS/.test(agent)) return 'Chromium';
  if (/Safari/.test(agent)) return 'Safari';
  return 'Other';
}

function stack(error: unknown): [number, number][] {
  const result: [number, number][] = [];
  try {
    if (!(error instanceof Error)) return result;
    for (const line of error.stack?.split('\n', 15).slice(1) ?? []) {
      const match = /:(\d{1,8}):(\d{1,8})\)?$/.exec(line);
      if (match) result.push([Number(match[1]), Number(match[2])]);
      if (result.length >= 5) break;
    }
  } catch {
    // A thrown value can itself have a throwing stack property.
  }
  return result;
}

class Interval {
  draws?: number;
  elapsed = 0;
  count = 0;
  readonly frames: number[] = [];
  readonly assets: number[] = [];
  readonly latency: number[] = [];
  readonly events: BrowserReport['events'] = {};
  readonly errors: BrowserReport['errors'] = [];
  readonly requests: BrowserReport['requests'] = [];
}

/** Sample visible, submitted frames. A small reservoir represents all frame intervals,
 * including slow ones, while the mean and spike count use every submitted frame. */
export class BrowserTelemetry {
  private current = new Interval();
  private previous = 0;

  resetClock() {
    this.previous = 0;
  }

  draws(count: number) {
    this.current.draws = count;
  }
  frame(time: number) {
    const prior = this.previous;
    this.previous = time;
    if (!prior || time <= prior) return;
    const batch = this.current,
      ms = bounded(time - prior);
    batch.elapsed += ms;
    batch.count++;
    if (ms > 50) this.event('spikes');
    const index = batch.count <= 32 ? batch.count - 1 : Math.floor(Math.random() * batch.count);
    if (index < 32) batch.frames[index] = ms;
  }

  ping(ms: number) {
    if (this.current.latency.length < 16 && Number.isFinite(ms)) this.current.latency.push(bounded(ms));
  }

  event(event: keyof BrowserReport['events']) {
    const { events } = this.current;
    events[event] = Math.min(1000, (events[event] ?? 0) + 1);
  }

  error(fault: Fault, error: unknown) {
    const { errors } = this.current;
    const seen = errors.find((e) => e.fault === fault);
    if (seen) seen.count = Math.min(100, seen.count + 1);
    else errors.push({ fault, count: 1, frames: stack(error) });
  }

  api(response: Response, started: number) {
    const { requests } = this.current;
    const token = response.headers?.get('traceparent');
    if (!token || !/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/.test(token) || requests.length >= 8) return;
    requests.push({
      token,
      started: Math.round(performance.timeOrigin + started),
      duration: bounded(performance.now() - started),
      failed: response.status >= 500,
    });
  }

  asset(resource: PerformanceResourceTiming) {
    if (
      !resource.name.startsWith(location.origin + '/') ||
      resource.name.startsWith(location.origin + '/api/')
    )
      return;
    if (resource.responseStatus >= 400) this.event('asset_failure');
    if (this.current.assets.length < 16) this.current.assets.push(bounded(resource.duration));
  }

  take() {
    const { elapsed, count, draws, frames, latency, events, errors, assets, requests } = this.current;
    this.current = new Interval();
    return {
      ...(draws == null ? {} : { draws }),
      fps: elapsed ? Math.min(1000, rounded((count * 1000) / elapsed)) : undefined,
      frameTime: count ? rounded(elapsed / count) : undefined,
      frames,
      latency,
      events,
      errors,
      assets,
      requests,
    };
  }
}

/** Tab-local only. Nothing here is authoritative, persisted locally, or awaited by gameplay. */
export const telemetry = new BrowserTelemetry();

type Options = { lowEffects: boolean; multisample: boolean; scale: number };

function flush(settings: () => Options, keepalive = false) {
  try {
    const batch = telemetry.take();
    if (
      !batch.frames.length &&
      !batch.assets.length &&
      !batch.errors.length &&
      !batch.requests.length &&
      !batch.latency.length &&
      !Object.keys(batch.events).length
    )
      return;
    const { lowEffects, multisample, scale } = settings();
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      ?.usedJSHeapSize;
    const body: BrowserReport = {
      ...batch,
      version: __CONTENT__,
      browser: browser(navigator.userAgent),
      width: screen.width,
      height: screen.height,
      scale,
      quality: lowEffects ? (multisample ? 'low_msaa' : 'low') : multisample ? 'standard_msaa' : 'standard',
      heapMiB: heap ? Math.round(heap / 1048576) : undefined,
    };
    void fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      keepalive,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  } catch {
    // Best effort, including browsers with optional APIs disabled.
  }
}

/** Collect bounded batches independently of the connection and game request retry logic. */
export function startTelemetry(settings: () => Options) {
  document.addEventListener('visibilitychange', () => telemetry.resetClock());
  window.addEventListener(
    'error',
    (event: Event) => {
      if (event instanceof ErrorEvent) telemetry.error('javascript', event.error);
      else if (event.target instanceof HTMLElement) telemetry.event('asset_failure');
    },
    true,
  );
  window.addEventListener('unhandledrejection', (event) => telemetry.error('rejection', event.reason));
  window.addEventListener('pagehide', () => flush(settings, true));
  window.setInterval(() => flush(settings), 20_000);
  try {
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) telemetry.asset(entry as PerformanceResourceTiming);
    }).observe({ type: 'resource', buffered: true });
  } catch {
    // Resource timings are unavailable on some browsers.
  }
}
