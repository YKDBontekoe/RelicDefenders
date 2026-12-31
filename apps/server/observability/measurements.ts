type Labels = Record<string, string>;
type Series = { sum: number; count: number; buckets: number[] };

const families: Family[] = [];
const escape = (value: string) =>
  value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
const suffix = (labels: string) => (labels ? '{' + labels + '}' : '');

// Callers use catalogue values and closed enums only. This second ceiling
// also bounds memory if a future instrument accidentally uses an identifier.
class Family {
  private series = new Map<string, Series>();

  constructor(
    private readonly name: string,
    private readonly bounds?: readonly number[],
  ) {
    families.push(this);
  }

  initialize(labels?: Labels) {
    const key = labels
      ? Object.entries(labels)
          .map(([name, v]) => name + '="' + escape(v) + '"')
          .join(',')
      : '';
    let point = this.series.get(key);
    if (!point) {
      if (this.series.size >= 256) return;
      this.series.set(key, (point = { sum: 0, count: 0, buckets: this.bounds?.map(() => 0) ?? [] }));
    }
    return point;
  }

  record(value = 1, labels?: Labels) {
    if (!Number.isFinite(value) || value < 0) return;
    const point = this.initialize(labels);
    if (!point) return;
    point.sum += value;
    point.count++;
    if (this.bounds) {
      // Accumulate a single bin on the hot path. Emit cumulative counts at scrape time.
      let bin = 0;
      while (bin < this.bounds.length && value > this.bounds[bin]) bin++;
      if (bin < this.bounds.length) point.buckets[bin]++;
    }
  }

  emit(rows: string[]) {
    if (!this.series.size) return;
    const name = 'relic_' + this.name;
    rows.push('# TYPE ' + name + (this.bounds ? ' histogram' : ' counter'));
    for (const [key, point] of this.series) {
      if (!this.bounds) {
        rows.push(name + suffix(key) + ' ' + point.sum);
        continue;
      }
      const prefix = name + '_bucket{' + (key ? key + ',' : '') + 'le="';
      let cumulative = 0;
      this.bounds.forEach((v, i) => {
        cumulative += point.buckets[i];
        rows.push(prefix + v + '"} ' + cumulative);
      });
      rows.push(prefix + '+Inf"} ' + point.count);
      rows.push(name + '_count' + suffix(key) + ' ' + point.count);
      rows.push(name + '_sum' + suffix(key) + ' ' + point.sum);
    }
  }
}

const fast = [0.002, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 25, 33.33, 50, 100, 250, 500];
const slow = [0.1, 0.5, 1, 2, 4, 8, 16, 25, 40, 60, 80, 100, 150, 200, 300, 500, 1000, 2500, 5000, 15000];
const battle = [10, 30, 60, 90, 120, 150, 180, 240, 300, 600, 900, 1200, 1800, 3600, 7200];

/** All Prometheus families with dynamic dimensions. Never label series by a request, user or match. */
export const measure = {
  tick: new Family('tick_ms', fast),
  fieldTick: new Family('open_world_tick_ms', fast),
  fieldPath: new Family('open_world_navigation_ms', fast),
  castleMoney: new Family('castle_currency_total'),
  castleResult: new Family('castle_results_total'),
  castleWave: new Family('castle_completed_waves', [0, 1, 2, 3, 5, 10, 15, 20, 30, 50, 75, 100]),
  castleParty: new Family('castle_defenders', [1, 2, 3, 4, 5, 6, 7, 8]),
  castleGold: new Family(
    'castle_gold',
    [0, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 50000, 100000],
  ),
  castleRisk: new Family('castle_modifier_total'),
  castleLoss: new Family('castle_destroyed_total'),
  castleTower: new Family('castle_defense_total'),
  castleBoss: new Family('castle_milestones_total'),
  draws: new Family(
    'client_draw_calls',
    [10, 25, 50, 75, 100, 150, 200, 250, 400, 600, 800, 1200, 1800, 2400],
  ),
  gc: new Family('gc_ms', fast),
  stage: new Family('simulation_ms', fast),
  connection: new Family('connections_total'),
  messages: new Family('messages_total'),
  incoming: new Family('incoming_bytes_total'),
  message: new Family('message_ms', fast),
  db: new Family('query_ms', slow),
  dbFailure: new Family('database_failures_total'),
  api: new Family('api_ms', slow),
  errors: new Family('exceptions_total'),
  dropped: new Family('export_drops_total'),
  starts: new Family('matches_started_total'),
  visits: new Family('map_visits_total'),
  results: new Family('match_results_total'),
  duration: new Family('match_seconds', battle),
  wave: new Family('wave_seconds', battle),
  towers: new Family('defences_placed_total'),
  currency: new Family('currency_total'),
  gear: new Family('equipment_total'),
  merchant: new Family('merchant_purchases_total'),
  curses: new Family('merchant_curses_total'),
  disposals: new Family('merchant_disposals_total'),
  resale: new Family('merchant_resale_gold', [25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 50000]),
  purchaseFailures: new Family('merchant_failures_total'),
  fps: new Family('client_fps', [5, 10, 15, 20, 25, 30, 35, 40, 50, 55, 60, 75, 90, 120, 144, 180, 240]),
  meanFrame: new Family('client_mean_frame_ms', slow),
  frame: new Family('client_frame_ms', [4, 8, 12, 16.67, 20, 25, 33.33, 40, 50, 66.67, 100, 200, 500, 1000]),
  asset: new Family('client_asset_ms', slow),
  heap: new Family('client_heap_mib', [32, 64, 128, 256, 512, 1024, 2048, 4096]),
  latency: new Family('client_latency_ms', slow),
  jitter: new Family('client_jitter_ms', slow),
  client: new Family('client_events_total'),
};

// Expose sparse series at zero before the first event. A first observation
// between scrapes should contribute to rate() and increase() immediately.
for (const family of [
  measure.incoming,
  measure.purchaseFailures,
  measure.duration,
  measure.wave,
  measure.resale,
])
  family.initialize();
for (const event of ['attempt', 'joined', 'retry', 'reconnected', 'left', 'interrupted', 'auth_failure'])
  measure.connection.initialize({ event });
for (const signal of ['logs', 'spans']) measure.dropped.initialize({ signal });
for (const stage of ['connect', 'query', 'idle', 'audit']) measure.dbFailure.initialize({ stage });

/** Emit mergeable Prometheus histograms alongside the legacy drain and rolling-quantile metrics. */
export function exposition() {
  const rows: string[] = [];
  for (const family of families) family.emit(rows);
  return rows.join('\n') + '\n';
}
