import { globSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Match the two globs in npm test. Keep service fixtures explicit so the
// runner never silently skips one because it lacks credentials or Chrome.
const services = new Set([
  'tests/auth.test.ts',
  'tests/frontier.postgres.test.ts',
  'tests/progress.community.test.ts',
  'tests/progress.postgres.test.ts',
  'tests/progress.recovery.test.ts',
  'tests/playtime.postgres.test.ts',
  'tests/rankings.postgres.test.ts',
]);

export function suites() {
  const groups = { unit: [], simulation: [], database: [] };
  for (const file of globSync(['tests/*.test.ts', 'scripts/quality/*.test.mjs']).sort()) {
    if (services.has(file)) groups.database.push(file);
    else if (/^tests\/(?:sim\.|golden\.|patch\.)/.test(file)) groups.simulation.push(file);
    else groups.unit.push(file);
  }
  return groups;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const name = process.argv[2];
  if (!['unit', 'simulation'].includes(name)) throw Error('Expected unit or simulation.');
  const files = suites()[name];
  if (!files.length) throw Error('Empty test group.');
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
