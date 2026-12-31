// Read-only local smoke test. Never resolve a supplied host or forward a login redirect.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const port = Number(process.env.RELIC_GRAFANA_PORT || 43000);
const secret = process.env.RELIC_GRAFANA_PASSWORD;
assert.ok(secret, 'Load the private hosted environment before checking Grafana');
const authorization = 'Basic ' + Buffer.from('operator:' + secret).toString('base64');
const host = 'http://127.0.0.1:' + port;
const proxy = '/api/datasources/proxy/uid/relic-';
async function get(path, retries = 0) {
  const response = await fetch(host + path, {
    headers: { authorization },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 503 && retries > 0) {
    await response.body?.cancel();
    await delay(5000);
    return get(path, retries - 1);
  }
  assert.equal(response.status, 200, 'Grafana returned ' + response.status + ' for ' + path.split('?')[0]);
  return response;
}
const search = '/api/search?tag=relic';
const gated = await fetch(host + search, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
assert.equal(gated.status, 401, 'Anonymous dashboard access must be disabled');
const rows = await (await get(search)).json();
const live = await (await get(proxy + 'prometheus/api/v1/query?query=up%7Bjob%3D%22relic%22%7D')).json();
assert.equal(live.data.result[0]?.value[1], '1', 'The private game scrape is unhealthy');
await get(proxy + 'tempo/ready', 12);
await get(proxy + 'loki/ready', 12);
let queries = 0;
for (const name of ['rooms', 'server', 'client', 'network', 'errors', 'match', 'economy', 'castles']) {
  const uid = 'relic-' + name;
  assert.ok(
    rows.some((row) => row.uid === uid),
    'Missing dashboard ' + uid,
  );
  const { dashboard } = await (await get('/api/dashboards/uid/' + uid)).json();
  for (const panel of dashboard.panels) {
    for (const target of panel.targets) {
      const query = target.expr
        .replaceAll('$__rate_interval', '2m')
        .replaceAll('$__range', '5m')
        .replace(/\$(?:match|session|correlation)/g, '');
      const now = Math.floor(Date.now() / 1000);
      const params = new URLSearchParams({
        query,
        start: String(now - 120),
        end: String(now),
        step: '30',
        limit: '5',
      });
      const path =
        target.datasource.type === 'loki' ? 'loki/loki/api/v1/query_range' : 'prometheus/api/v1/query_range';
      try {
        const response = await (await get(proxy + path + '?' + params)).json();
        assert.equal(response.status, 'success');
        queries++;
      } catch (error) {
        throw Error(uid + ' · ' + panel.title + ' · ' + target.refId, { cause: error });
      }
    }
  }
  console.log(dashboard.title + ' · ' + dashboard.panels.length + ' panels');
}
console.log('Verified ' + queries + ' queries and all three private data sources.');
