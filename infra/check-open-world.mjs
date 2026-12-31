/** Verify the operator switch in both Compose layers without reading a host
 * environment file, contacting a game, or starting containers. Run from the repo root. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const isolated = {
  HOME: process.env.HOME,
  PATH: process.env.PATH,
  RELIC_HOST: 'example.invalid',
  RELIC_ORIGIN: 'https://example.invalid',
  RELIC_TAG: 'review',
  RELIC_IMAGE: 'example.invalid/game:review',
  RELIC_AUTH_SECRET: 'example',
  RELIC_DB_PASSWORD: 'example',
  RELIC_REDIS_PASSWORD: 'example',
  RELIC_ADMIN_PASSWORD: 'example',
  RELIC_GRAFANA_KEY: 'example',
  RELIC_GRAFANA_PASSWORD: 'example',
};
for (const host of [false, true]) {
  for (const flag of [undefined, '0', '1']) {
    const args = ['compose', '--env-file', '/dev/null', '-f', 'infra/compose.yaml'];
    if (host) args.push('-f', 'infra/release/host.yaml');
    args.push('config', '--format', 'json');
    const config = spawnSync('docker', args, {
      env: { ...isolated, OPEN_WORLD: flag },
      encoding: 'utf8',
    });
    assert.equal(config.status, 0, 'Check the Compose template with Docker Compose v2 on Linux.');
    const { services } = JSON.parse(config.stdout);
    assert.equal(services.game.environment.NODE_ENV, 'production');
    assert.equal(services.game.environment.OPEN_WORLD, flag ?? (host ? '1' : '0'), 'Incorrect game switch');
    for (const [name, service] of Object.entries(services))
      if (name !== 'game') assert.equal(service.environment?.OPEN_WORLD, undefined);
  }
}
console.log('Open World defaults on for the dedicated host. Both templates honor explicit settings.');
