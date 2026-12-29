import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localService, selection } from './integration.mjs';

test('integration databases can only use explicit local service endpoints', () => {
  const postgres = ['postgres:', 'postgresql:'];
  for (const url of [
    'postgres://someone@example.com/relic',
    'postgres://127.0.0.1/relic?host=example.com',
    'postgresql://localhost.example.com/relic',
    'https://localhost/relic',
    'postgres://127.0.0.1@example.com/relic',
    'redis://127.0.0.1:6379',
  ])
    assert.throws(() => localService(url, postgres), /local URL/);
  const local = 'postgresql://relic:ci@127.0.0.1:5432/relic';
  assert.equal(localService(local, postgres).href, local);
  assert.equal(localService('redis://localhost:6379/13', ['redis:']).pathname, '/13');
});

test('integration defaults to both halves and rejects ambiguous or unknown flags', () => {
  assert.deepEqual(selection([]), { database: false, network: false, scenarios: [] });
  assert.equal(selection(['--database']).database, true);
  assert.equal(selection(['--network']).network, true);
  assert.deepEqual(selection(['--account', '--party']).scenarios, ['account', 'party']);
  for (const args of [
    ['--database', '--network'],
    ['--network', '--party'],
    ['--raid', '--database'],
    ['--net'],
  ])
    assert.throws(() => selection(args), /Choose/);
});
