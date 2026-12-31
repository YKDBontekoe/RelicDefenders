import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorldEnabled } from '../apps/server/config';

void test('the official game opens the shared world on image-only updates and honors a shutdown', () => {
  const live = 'https://relicdefenders.ykdbonte.dev';
  assert.equal(openWorldEnabled(true, live), true);
  assert.equal(openWorldEnabled(true, live, '0'), false);
  assert.equal(openWorldEnabled(true, live, '1'), true);
  assert.equal(openWorldEnabled(true, live, 'invalid'), false);
});

void test('other public hosts opt in and local development can still opt out', () => {
  const host = 'https://relicdefenders.ykdbonte.dev.example.org';
  assert.equal(openWorldEnabled(true, host), false);
  assert.equal(openWorldEnabled(true, host, '1'), true);
  assert.equal(openWorldEnabled(false, 'http://localhost:4210'), true);
  assert.equal(openWorldEnabled(false, 'http://localhost:4210', '0'), false);
});
