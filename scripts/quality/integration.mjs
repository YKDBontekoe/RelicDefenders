import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { suites } from './suites.mjs';

// Deliberately ignore DATABASE_URL and REDIS_URL from the game environment.
// Public hosting credentials must never be used for a destructive test fixture.
export function localService(value, protocols) {
  const url = new URL(value);
  if (
    !protocols.includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.search ||
    url.hash
  )
    throw Error('Integration services require a local URL without query parameters.');
  return url;
}

async function gamePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

async function ready(server, origin) {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null || server.signalCode !== null)
      throw Error('The game exited during startup.');
    const status = await fetch(origin + '/ready', { signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (status?.ok) {
      const index = await fetch(origin + '/');
      if (!index.ok || !(await index.text()).includes('/assets/'))
        throw Error('The game did not serve its built client.');
      return;
    }
    await delay(500);
  }
  throw Error('Timed out waiting for the game, PostgreSQL and Redis.');
}

export function selection(args) {
  const known = [
    'account',
    'party',
    'bench',
    'latency',
    'spells',
    'headquarters',
    'motion',
    'play',
    'graphics',
    'mobile',
    'opening',
    'controller',
    'collection',
    'journey',
    'campaign',
    'frontier',
    'fieldtouch',
    'fieldpad',
    'castle',
    'siege',
    'respite',
    'strongholds',
    'roads',
    'treasure',
    'estate',
    'expedition',
    'chime',
    'circuit',
    'raid',
    'screens',
  ];
  const scenarios = known.filter((name) => args.includes('--' + name));
  const database = args.includes('--database');
  const network = args.includes('--network');
  if (database || network ? args.length !== 1 : args.length !== scenarios.length)
    throw Error('Choose --database, --network, or a list of supported scenarios.');
  return { database, network, scenarios };
}

async function run() {
  const { database: databaseOnly, network: networkOnly, scenarios } = selection(process.argv.slice(2));
  const withTests = !networkOnly && !scenarios.length;
  const postgres = localService(
    process.env.TEST_POSTGRES_URL ?? 'postgres://relic:relic_local@127.0.0.1:55473/relic',
    ['postgres:', 'postgresql:'],
  );
  const redis = localService(process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:56383/13', ['redis:']);
  const assets = resolve(process.env.ASSET_DIR ?? 'apps/client/dist');
  if (!databaseOnly)
    await access(join(assets, 'index.html')).catch(() => {
      throw Error('Run npm run build before integration tests.');
    });
  const port = await gamePort();
  // WebAuthn requires a domain as the relying party ID. Use the loopback hostname for passkey scenarios.
  const origin = (scenarios.includes('account') ? 'http://localhost:' : 'http://127.0.0.1:') + port;
  const admin = new Client({ connectionString: postgres.href, connectionTimeoutMillis: 5000 });
  const prefix = 'relic_ci_' + randomBytes(8).toString('hex');
  const created = [];
  async function database(suffix) {
    const name = prefix + suffix;
    await admin.query('CREATE DATABASE ' + name);
    created.push(name);
    return new URL('/' + name, postgres).href;
  }

  const children = new Set();
  const abort = new AbortController();
  const interrupt = () => {
    abort.abort();
    for (const child of children) child.kill('SIGTERM');
  };
  function start(args, env, quiet = false, executable = process.execPath) {
    abort.signal.throwIfAborted();
    const child = spawn(executable, args, { stdio: quiet ? 'ignore' : 'inherit', env });
    children.add(child);
    const closed = once(child, 'close').finally(() => children.delete(child));
    return { child, closed };
  }

  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  await admin.connect();
  try {
    const env = {
      ...process.env,
      PORT: String(port),
      ORIGIN: origin,
      TEST_ORIGIN: origin,
      GAME_URL: origin,
      NODE_ENV: 'test',
      DATABASE_URL: databaseOnly ? '' : await database('_game'),
      TEST_DATABASE_URL: withTests ? await database('_test') : '',
      INTEGRATION_DATABASE_URL: withTests ? await database('_integration') : '',
      REDIS_URL: redis.href,
      COMMUNITY_BROWSER: '1',
      ASSET_DIR: assets,
      AUTH_SECRET: randomBytes(48).toString('base64url'),
      GOOGLE_CLIENT_ID: '',
      DISCORD_CLIENT_ID: '',
    };
    const check = async (command) => {
      const { closed } = process.env.npm_execpath
        ? start([process.env.npm_execpath, ...command], env)
        : start(command, env, false, 'npm');
      const [code] = await closed;
      if (code !== 0) throw Error('npm ' + command.join(' ') + ' failed.');
    };
    if (databaseOnly) {
      const files = suites().database;
      if (!files.length) throw Error('Empty database test group.');
      const { closed } = start(['--import', 'tsx', '--test', ...files], env);
      const [code] = await closed;
      if (code !== 0) throw Error('Database tests failed.');
      return;
    }
    if (withTests) await check(['test']);
    // Keep the account fixture's server logs private, including on an error
    // from an authentication provider. Scenarios report only the failed step.
    const { child, closed } = start(
      ['--import', 'tsx', 'apps/server/index.ts', '--production'],
      env,
      scenarios.length > 0,
    );
    try {
      await ready(child, origin);
      if (!scenarios.length) await check(['run', 'test:network']);
      for (const name of scenarios) {
        const script =
          name === 'chime' || name === 'strongholds'
            ? ['tests/frontier.' + name + '.ts']
            : name === 'raid'
              ? ['tests/live.ts', '8', '4']
              : name === 'campaign'
                ? ['tests/browser.journey.ts', '--campaign']
                : ['tests/browser.' + name + '.ts'];
        const scenario = start(['--import', 'tsx', ...script], env);
        const [code] = await scenario.closed;
        if (code !== 0) throw Error('Integration scenario failed for ' + name + '.');
      }
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      const force = setTimeout(() => child.kill('SIGKILL'), 15000);
      try {
        await closed;
      } finally {
        clearTimeout(force);
      }
    }
  } finally {
    try {
      // Only remove databases successfully created by this invocation.
      for (const name of created) await admin.query('DROP DATABASE ' + name + ' WITH (FORCE)');
      console.log('Removed ' + created.length + ' disposable integration databases.');
    } finally {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
      await admin.end();
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();
