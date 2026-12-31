// Run with --check in a clean checkout, or without arguments to regenerate
// Grafana's provisioned files. Production only needs the resulting JSON.
import { readFile, writeFile } from 'node:fs/promises';
import { format, resolveConfig } from 'prettier';

const prom = { type: 'prometheus', uid: 'relic-prometheus' };
const loki = { type: 'loki', uid: 'relic-loki' };
const range = '[$__rate_interval]';
const rate = (name) => 'rate(relic_' + name + range + ')';
const increase = (name) => 'increase(relic_' + name + '[$__range])';
const windowMean = (name) => 'sum(' + increase(name + '_sum') + ') / sum(' + increase(name + '_count') + ')';
const avg = (name, group = '') => {
  const aggregate = group ? 'sum by (' + group + ')' : 'sum';
  return aggregate + '(' + rate(name + '_sum') + ') / ' + aggregate + '(' + rate(name + '_count') + ')';
};
const quantile = (name, q, group = '') =>
  'histogram_quantile(' +
  q +
  ', sum by (le' +
  (group ? ', ' + group : '') +
  ') (' +
  rate(name + '_bucket') +
  '))';
const percentiles = (name) => [50, 95, 99].map((q) => ['p' + q, quantile(name, q / 100)]);
const countBy = (name, group) => 'sum by (' + group + ') (' + increase(name) + ')';
const events = '{service_name="relic"}';
const failures = '{service_name="relic", level=~"ERROR|FATAL"}';
const stages = 'match_phase|match_sample';
const matching = events + ' |= "$match" | json | match!=""';
function errorCounts(key, service) {
  const filter = service ? ' | service="relic-' + service + '"' : '';
  return 'sum by (' + key + ') (count_over_time(' + failures + ' | json' + filter + ' | __error__="" [5m]))';
}
const matchField = (field) => matching + ' | event=~"' + stages + '" | unwrap ' + field + ' | __error__=""';
const battle = (field) => 'max_over_time(' + matchField(field) + ' [45s]) by (match)';
const perMatch = (field) => 'sum by (match) (sum_over_time(' + matchField(field) + ' [1m])) / 60';

const dashboards = [];
let doc;
let y;
function dashboard(file, title, description, variables = []) {
  y = 0;
  doc = {
    uid: 'relic-' + file,
    title: 'Relic Defenders • ' + title,
    description,
    tags: ['relic'],
    editable: false,
    schemaVersion: 40,
    version: 2,
    refresh: '30s',
    time: { from: 'now-1h', to: 'now' },
    timezone: 'utc',
    graphTooltip: 1,
    links: [
      {
        type: 'dashboards',
        title: 'Relic Defenders',
        tags: ['relic'],
        asDropdown: true,
        includeVars: true,
        keepTime: true,
      },
    ],
    templating: {
      list: variables.map(([name, label]) => ({
        name,
        label,
        type: 'textbox',
        query: '',
        current: { text: '', value: '' },
      })),
    },
    panels: [],
  };
  dashboards.push([file, doc]);
}
function panel(type, title, unit, queries, options = {}, source = prom) {
  const targets = queries.map(([legendFormat, expr], i) => ({
    refId: String.fromCharCode(65 + i),
    expr,
    legendFormat,
    datasource: source,
    ...(type === 'heatmap' ? { format: 'heatmap' } : {}),
    ...(type === 'bargauge' || (type === 'stat' && expr.includes('$__range'))
      ? { instant: true, range: false }
      : {}),
  }));
  return {
    title,
    type,
    datasource: source,
    targets,
    options,
    fieldConfig: { defaults: { unit, min: 0, noValue: '—' }, overrides: [] },
  };
}
function row(...panels) {
  const height = panels[0].type === 'stat' ? 4 : panels[0].type === 'logs' ? 10 : 8;
  const w = 24 / panels.length;
  panels.forEach((value, i) =>
    doc.panels.push({ ...value, id: doc.panels.length + 1, gridPos: { w, h: height, x: i * w, y } }),
  );
  y += height;
}
function stat(title, expr, unit = 'short') {
  const result = panel('stat', title, unit, [[title, expr]], {
    reduceOptions: { calcs: ['lastNotNull'] },
    textMode: 'value',
    graphMode: expr.includes('$__range') ? 'none' : 'area',
    colorMode: 'value',
  });
  result.fieldConfig.defaults.color = { mode: 'fixed', fixedColor: 'blue' };
  return result;
}
function signal(result, at, below, above) {
  const defaults = result.fieldConfig.defaults;
  defaults.color = { mode: 'thresholds' };
  defaults.thresholds = {
    mode: 'absolute',
    steps: [
      { value: null, color: below },
      { value: at, color: above },
    ],
  };
  return result;
}
function chart(title, unit, queries, source = prom) {
  return panel(
    'timeseries',
    title,
    unit,
    queries,
    {
      legend: { displayMode: 'list', placement: 'bottom', showLegend: true },
      tooltip: { mode: 'multi', sort: 'desc' },
    },
    source,
  );
}
function heat(title, name) {
  return panel('heatmap', title, 'short', [['{{le}}', 'sum by (le) (' + rate(name + '_bucket') + ')']], {
    calculate: false,
    color: { mode: 'scheme', scheme: 'Blues', steps: 64 },
    tooltip: { show: true, yHistogram: true },
  });
}
function bars(title, expr, legend, unit = 'short') {
  return panel('bargauge', title, unit, [[legend, 'sort_desc(' + expr + ')']], {
    orientation: 'horizontal',
    displayMode: 'gradient',
    reduceOptions: { calcs: ['lastNotNull'] },
    showUnfilled: false,
  });
}
function logs(title, expr, line) {
  return panel(
    'logs',
    title,
    'short',
    [['', line ? expr + ' | line_format "' + line + '"' : expr]],
    {
      showTime: true,
      showLabels: false,
      wrapLogMessage: true,
      prettifyLogMessage: false,
      enableLogDetails: true,
      sortOrder: 'Descending',
    },
    loki,
  );
}

dashboard(
  'rooms',
  'System Overview',
  'Availability and demand across all live rooms. Metric histograms aggregate across rooms. Single-user and match details stay in private logs.',
);
row(
  stat('Connected players', 'relic_connected'),
  stat('Active parties', 'relic_parties'),
  stat('Active matches', 'relic_matches'),
  signal(stat('Scrape health', 'up{job="relic"}', 'percentunit'), 1, 'red', 'green'),
);
row(
  stat('Mean client FPS', avg('client_fps'), 'fps'),
  stat('Mean round trip', avg('client_latency_ms'), 'ms'),
  signal(
    stat('Exceptions per second', 'sum(' + rate('exceptions_total') + ')', 'ops'),
    0.000001,
    'green',
    'orange',
  ),
  stat('Uptime', 'relic_uptime_seconds', 's'),
);
row(
  chart('Connections and reservations', 'short', [
    ['Connected', 'relic_connected'],
    ['Seats held', 'relic_players - relic_connected'],
    ['Matches', 'relic_matches'],
  ]),
  chart('Admission and availability', 'short', [
    ['Reachable', 'up{job="relic"}'],
    ['Draining', 'relic_draining'],
    ['Restarts in 1h', 'changes(relic_start_time_seconds[1h])'],
  ]),
);
row(
  chart('CPU usage', 'percentunit', [['Share of one core', rate('cpu_seconds_total')]]),
  chart('Memory', 'bytes', [
    ['Resident', 'relic_rss'],
    ['JS heap', 'relic_heap_bytes'],
  ]),
);
row(
  chart('Outstanding rewards', 'short', [
    ['Pending', 'relic_settlements_pending'],
    ['Held', 'relic_settlements_held'],
    ['Unwritten', 'relic_settlements_unwritten'],
  ]),
  chart('Persistence health', 'ms', [
    ['Settlement p95', 'relic_write_p95_ms'],
    ['SQL p95', quantile('query_ms', 0.95)],
    ['Pool wait p95', 'relic_pool_wait_p95_ms'],
    ['Outbox lag', 'relic_outbox_lag_ms'],
  ]),
);

dashboard(
  'server',
  'Server Performance',
  'Authoritative simulation and replication. Pathfinding is a subset of AI. Stage durations are sampled once per 17 combat steps. Tick duration includes every step and replication.',
);
row(
  chart('Step duration · 33.3 ms budget', 'ms', percentiles('tick_ms')),
  chart('Step and patch rates', 'ops', [
    ['Steps per active room', rate('steps') + ' / clamp_min(relic_parties, 1)'],
    ['Patches per active room', rate('patches') + ' / clamp_min(relic_parties, 1)'],
  ]),
);
row(
  chart('Simulation p95 · AI, path, spawn, towers and projectiles', 'ms', [
    ['{{stage}}', quantile('simulation_ms', 0.95, 'stage')],
  ]),
  chart(
    'Active entities',
    'short',
    ['entities', 'enemies', 'towers', 'projectiles', 'drops', 'effects'].map((key) => [key, 'relic_' + key]),
  ),
);
row(
  chart('CPU and event loop', 'ms', [
    ['CPU ms per second', rate('cpu_seconds_total') + ' * 1000'],
    ['Event loop p99', 'relic_event_loop_delay_p99_ms'],
  ]),
  chart('Process memory', 'bytes', [
    ['Resident', 'relic_rss'],
    ['JS heap', 'relic_heap_bytes'],
  ]),
);
row(
  chart('Garbage collection pauses', 'ms', percentiles('gc_ms')),
  chart('Overrun and catch-up', 'ops', [
    ['Late steps', rate('late')],
    ['Dropped steps', rate('dropped')],
  ]),
);
row(
  chart('Database query latency', 'ms', percentiles('query_ms')),
  chart('API latency p95', 'ms', [['{{endpoint}}', quantile('api_ms', 0.95, 'endpoint')]]),
);
row(
  chart('Settlement latency', 'ms', [
    ['p50', 'relic_write_p50_ms'],
    ['p95', 'relic_write_p95_ms'],
    ['p99', 'relic_write_p99_ms'],
  ]),
  chart('Recovery and writes', 'ops', [
    ['Retries', rate('settlement_retries')],
    ['Write failures', rate('settlement_failures')],
    ['Published', rate('events_published')],
  ]),
);

dashboard(
  'client',
  'Client Performance',
  'Visible frames only. Average FPS uses the entire interval, while frame-time distributions sample up to 32 intervals per batch. Heap reporting depends on browser support.',
);
row(
  heat('FPS distribution · frames per second', 'client_fps'),
  heat('Frame-time distribution · milliseconds', 'client_frame_ms'),
);
row(
  chart('FPS by effects and anti-aliasing', 'fps', [['{{quality}}', avg('client_fps', 'quality')]]),
  chart('FPS by browser', 'fps', [['{{browser}}', avg('client_fps', 'browser')]]),
);
row(
  chart('Frame durations', 'ms', [
    ['Mean of visible intervals', avg('client_mean_frame_ms')],
    ...percentiles('client_frame_ms'),
  ]),
  chart('Spikes over 50 ms', 'ops', [['Spikes', rate('client_events_total{event="spikes"}')]]),
);
row(
  chart('Asset loading', 'ms', percentiles('client_asset_ms')),
  chart('Asset failures and client crashes', 'ops', [
    ['{{event}}', rate('client_events_total{event=~"asset_failure|javascript|rejection|render|screen|gpu"}')],
  ]),
);
row(
  chart('Browser JS heap', 'decmbytes', percentiles('client_heap_mib')),
  chart('Frame time p95 by quality', 'ms', [['{{quality}}', quantile('client_frame_ms', 0.95, 'quality')]]),
);
row(
  logs(
    'Screen resolution, scale and device context',
    events + ' | json | event="client_sample"',
    '{{.browser}} · {{.width}}×{{.height}} at {{.scale}}× · {{.quality}}{{if .fps}} · {{.fps}} FPS · {{.frameTime}} ms{{end}}{{if .latency}} · RTT {{.latency}} ms{{end}} · {{.clientVersion}}{{if .session}} · {{.session}}{{end}}',
  ),
);

dashboard(
  'network',
  'Network Performance',
  'Latency comes from WebSocket round trips. Jitter is the absolute change between consecutive pings in a report. Application bytes exclude transport framing.',
);
row(
  heat('Round-trip distribution · milliseconds', 'client_latency_ms'),
  chart('Round-trip latency', 'ms', percentiles('client_latency_ms')),
);
row(
  chart('Jitter', 'ms', percentiles('client_jitter_ms')),
  chart('Message processing p95', 'ms', [['{{channel}}', quantile('message_ms', 0.95, 'channel')]]),
);
row(
  chart('Throughput', 'Bps', [
    ['Incoming', rate('incoming_bytes_total')],
    ['Public snapshots', rate('public_bytes')],
    ['Private updates', rate('private_bytes')],
    ['Control', rate('control_bytes')],
  ]),
  chart('Messages', 'ops', [['{{direction}}', rate('messages_total')]]),
);
row(
  chart('Connections, exits and interruptions', 'ops', [['{{event}}', rate('connections_total')]]),
  chart('Reconnection success', 'percentunit', [
    [
      'Server',
      rate('connections_total{event="reconnected"}') +
        ' / ignoring(event) ' +
        rate('connections_total{event="retry"}'),
    ],
    [
      'Client',
      rate('client_events_total{event="restored"}') +
        ' / ignoring(event) ' +
        rate('client_events_total{event="retry"}'),
    ],
  ]),
);
row(
  chart('Synchronization', 'ops', [
    ['Refresh requests', rate('resync_requests')],
    ['Invalid baselines', rate('client_events_total{event="sync_failure"}')],
    ['Delivery failures', rate('delivery_failures')],
  ]),
  chart('Rejected messages', 'ops', [
    ['All rejections', rate('rejected')],
    ['Rate limits', rate('socket_rate_limits_total')],
  ]),
);

dashboard(
  'errors',
  'Errors and Exceptions',
  'Paste a trace ID or an opaque session alias into the filter to correlate records. Expand a line and follow Trace in Tempo for sampled calls and failed requests.',
  [['correlation', 'Trace or session']],
);
row(
  chart('Exceptions per second', 'ops', [['{{event}}', rate('exceptions_total')]]),
  chart('Failed requests and authentication', 'ops', [
    ['HTTP 4xx', rate('http_client_errors_total')],
    ['HTTP 5xx', rate('http_server_errors_total')],
    ['Sign-in', rate('sign_in_failures_total')],
  ]),
);
row(
  chart('Database failures', 'ops', [['{{stage}}', rate('database_failures_total')]]),
  chart('Telemetry discarded', 'ops', [['{{signal}}', rate('export_drops_total')]]),
);
row(
  chart(
    'Errors per 5 min by version',
    'short',
    [
      ['Server · {{version}}', errorCounts('version', 'server')],
      ['Client · {{clientVersion}}', errorCounts('clientVersion', 'client')],
    ],
    loki,
  ),
  chart('Errors per 5 min by environment', 'short', [['{{environment}}', errorCounts('environment')]], loki),
);
row(
  bars('Most frequent exceptions', countBy('exceptions_total', 'event'), '{{event}}'),
  chart('Client faults per 5 min', 'short', [['{{fault}}', errorCounts('fault', 'client')]], loki),
);
row(logs('Client and server errors · redacted stacks', failures + ' |= "$correlation"'));

dashboard(
  'match',
  'Match Diagnostics',
  'Copy a match UUID from the timeline into the match filter. Party IDs survive travel. Session aliases survive socket reconnects within a server process. Traffic is summed over 60 seconds.',
  [
    ['match', 'Match UUID'],
    ['session', 'Session alias'],
  ],
);
row(
  logs(
    'Match timeline · start, waves and outcome',
    matching + ' | event=~"match_phase|match_end"',
    '{{.match}} · {{.phase}} · tick {{.tick}} · players {{.players}}{{if .wave}} · wave {{.wave}} · map {{.map}} · enemies {{.enemies}} · towers {{.towers}}{{else}} · {{.elapsed}} s{{end}}',
  ),
);
row(
  chart('Wave progression', 'short', [['{{match}}', battle('wave')]], loki),
  chart('Connected players', 'short', [['{{match}}', battle('players')]], loki),
);
row(
  chart(
    'Enemies and towers',
    'short',
    [
      ['Enemies · {{match}}', battle('enemies')],
      ['Towers · {{match}}', battle('towers')],
    ],
    loki,
  ),
  chart(
    'Projectiles and private drops',
    'short',
    [
      ['Projectiles · {{match}}', battle('projectiles')],
      ['Drops · {{match}}', battle('drops')],
    ],
    loki,
  ),
);
row(
  chart('Peak tick duration', 'ms', [['{{match}}', battle('tickMax')]], loki),
  chart(
    'Bandwidth by match',
    'Bps',
    [
      ['Out · {{match}}', perMatch('outgoing')],
      ['In · {{match}}', perMatch('incoming')],
    ],
    loki,
  ),
);
row(
  logs(
    'Player participation and connection events',
    matching + ' |= "$session" | event=~"member_join|member_leave|interrupted|reconnected"',
    '{{.match}} · party {{.room}} · session {{.session}} · {{.event}}{{if .tick}} · tick {{.tick}}{{end}}',
  ),
);
row(
  logs(
    'Match warnings and errors',
    '{service_name="relic",level=~"WARN|ERROR|FATAL"} |= "$match" |= "$session" | json | match!=""',
  ),
);

dashboard(
  'economy',
  'Gameplay and Economy',
  'Counts use committed, non-duplicate transactions. Currency flows exclude player-to-player transfers. The retention audit uses all-time receipts and owned merchant gear, refreshed every 15 minutes. Other panels follow the selected time range.',
);
row(
  bars('Most played maps', countBy('map_visits_total', 'map'), '{{map}}'),
  bars('Starting difficulty', countBy('matches_started_total', 'difficulty'), '{{difficulty}}'),
);
row(
  stat(
    'Completion rate',
    'sum(' +
      increase('match_results_total{result="victory"}') +
      ') / sum(' +
      increase('match_results_total') +
      ')',
    'percentunit',
  ),
  stat('Mean match duration', windowMean('match_seconds'), 's'),
  stat('Mean wave duration', windowMean('wave_seconds'), 's'),
  stat('Purchases', 'sum(' + increase('merchant_purchases_total') + ')'),
);
row(
  chart('Match duration', 's', percentiles('match_seconds')),
  chart('Wave duration', 's', percentiles('wave_seconds')),
);
row(
  bars('Defences placed', countBy('defences_placed_total', 'defence'), '{{defence}}'),
  bars('Equipment added by rarity', countBy('equipment_total', 'rarity'), '{{rarity}}'),
);
row(
  bars('Currency earned', countBy('currency_total{direction="earned"}', 'currency'), '{{currency}}'),
  bars('Currency spent', countBy('currency_total{direction="spent"}', 'currency'), '{{currency}}'),
);
row(
  bars('Merchant outcomes', countBy('merchant_purchases_total', 'outcome'), '{{outcome}}'),
  bars('Sealed categories', countBy('merchant_purchases_total', 'category'), '{{category}}'),
);
row(
  bars('Cursed modifiers', countBy('merchant_curses_total', 'modifier'), '{{modifier}}'),
  bars('Merchant equipment rarity', countBy('equipment_total{source="unseal"}', 'rarity'), '{{rarity}}'),
);
const spending = 'sum(' + increase('currency_total{source="unseal",currency="gold",direction="spent"}') + ')';
const buyback = 'sum(' + increase('currency_total{source="vend",currency="gold",direction="earned"}') + ')';
row(
  stat('Gold spent on seals', spending),
  stat('Net gold removed', spending + ' - (' + buyback + ' or vector(0))'),
  stat('Mean resale value', windowMean('merchant_resale_gold')),
  stat('Failed purchases', 'sum(' + increase('merchant_failures_total') + ')'),
);
const consumed = '(relic_merchant_issued - relic_merchant_sold - relic_merchant_held)';
row(
  stat('Purchases · lifetime', 'relic_merchant_issued'),
  stat('In inventory', 'relic_merchant_held'),
  stat('Resales · lifetime', 'relic_merchant_sold'),
  stat('Other removals · lifetime', consumed),
);
row(
  stat('Retained · lifetime', 'relic_merchant_held / relic_merchant_issued', 'percentunit'),
  stat('Sold · lifetime', 'relic_merchant_sold / relic_merchant_issued', 'percentunit'),
  stat('Consumed · lifetime', consumed + ' / relic_merchant_issued', 'percentunit'),
  signal(stat('Audit age', 'time() - relic_merchant_audit_seconds', 's'), 1800, 'green', 'orange'),
);
row(
  bars('Match outcomes', countBy('match_results_total', 'result'), '{{result}}'),
  bars('Merchant disposals', countBy('merchant_disposals_total', 'reason'), '{{reason}}'),
);

dashboard(
  'castles',
  'Open World and Castle Defense',
  'Live field counts and settled siege outcomes. Owner net subtracts repairs and rebuilding during the siege. Lost value shows prior investment separately. Away means disconnected at settlement. Network, memory and browser panels cover the whole game.',
);
row(
  stat('Explorers', 'relic_open_world_explorers'),
  stat('Active chunks', 'relic_open_world_chunks'),
  stat('Loaded castles', 'relic_open_world_castles'),
  stat('Loaded ruins', 'relic_open_world_ruins'),
  stat('Live sieges', 'relic_open_world_sieges'),
  stat('Defenses in battle', 'relic_open_world_defenses'),
);
const total = (name) => 'sum(' + increase(name) + ')';
const value = (kind) => total('castle_gold_sum{kind="' + kind + '"}');
const goldMean = (kind) => value(kind) + ' / ' + total('castle_gold_count{kind="' + kind + '"}');
const net = stat(
  'Mean owner net · gold',
  '(' + value('gross') + ' - ' + value('expenses') + ') / ' + total('castle_gold_count{kind="gross"}'),
);
delete net.fieldConfig.defaults.min;
row(
  stat('Mean starting value · gold', goldMean('investment')),
  net,
  stat('Lost value · gold', value('lost')),
  stat('Mean rebuild price · gold', goldMean('rebuild')),
);
row(
  stat('Waves cleared per siege', windowMean('castle_completed_waves')),
  stat('Defenders per siege', windowMean('castle_defenders')),
  stat(
    'Milestones cleared',
    total('castle_milestones_total{result="cleared"}') +
      ' / ' +
      total('castle_milestones_total{result="reached"}'),
    'percentunit',
  ),
  stat(
    'Ended while owner away',
    total('castle_results_total{owner="away"}') + ' / ' + total('castle_results_total'),
    'percentunit',
  ),
);
row(
  bars(
    'Outcomes by owner presence',
    countBy('castle_results_total', 'result, owner'),
    '{{result}} · {{owner}}',
  ),
  bars('Challenges taken', countBy('castle_modifier_total', 'risk'), '{{risk}}'),
  bars('Structures lost', countBy('castle_destroyed_total', 'kind'), '{{kind}}'),
);
for (const direction of ['earned', 'spent']) {
  row(
    bars(
      'Gold ' + direction,
      countBy('castle_currency_total{direction="' + direction + '",currency="gold"}', 'flow'),
      '{{flow}}',
    ),
    bars(
      'Other resources ' + direction,
      countBy('castle_currency_total{direction="' + direction + '",currency!="gold"}', 'flow, currency'),
      '{{flow}} · {{currency}}',
    ),
  );
}
row(
  bars('Defense damage', countBy('castle_defense_total{effect="damage"}', 'kind'), '{{kind}}'),
  bars(
    'Kills and assists',
    countBy('castle_defense_total{effect=~"kills|assists"}', 'kind, effect'),
    '{{kind}} · {{effect}}',
  ),
  bars(
    'Defense support',
    countBy('castle_defense_total{effect=~"repairs|healing|control"}', 'kind, effect'),
    '{{kind}} · {{effect}}',
  ),
);
row(
  chart('Field activity', 'short', [
    ['Enemies', 'relic_open_world_enemies'],
    ['Defenses', 'relic_open_world_defenses'],
    ['Explorers', 'relic_open_world_explorers'],
  ]),
  chart('Field simulation', 'ms', percentiles('open_world_tick_ms')),
  chart('Navigation · one sampled tick per second', 'ms', percentiles('open_world_navigation_ms')),
);
row(
  chart('All rooms · throughput', 'Bps', [
    ['Public snapshots', rate('public_bytes')],
    ['Private updates', rate('private_bytes')],
    ['Control', rate('control_bytes')],
    ['Incoming', rate('incoming_bytes_total')],
  ]),
  chart('All rooms · server memory', 'bytes', [['Resident', 'relic_rss']]),
);
row(
  chart('All browsers · submitted FPS', 'fps', percentiles('client_fps')),
  chart('All browsers · draw calls', 'short', percentiles('client_draw_calls')),
);

for (const [file, body] of dashboards) {
  const target = new URL('./grafana/dashboards/' + file + '.json', import.meta.url);
  const output = await format(JSON.stringify(body), { ...(await resolveConfig(target)), parser: 'json' });
  if (process.argv.includes('--check')) {
    if ((await readFile(target, 'utf8')) !== output) throw Error('Regenerate dashboard ' + file);
  } else await writeFile(target, output);
}
