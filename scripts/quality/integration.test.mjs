import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localService } from './integration.mjs';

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
