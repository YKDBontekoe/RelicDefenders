import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { suites } from './suites.mjs';

test('CI runs each npm test file once with the right services', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
  const patterns = scripts.test.split(' --test ')[1].split(' ');
  const files = globSync(patterns).sort();
  const groups = suites();
  assert.deepEqual(Object.values(groups).flat().sort(), files);
  for (const group of Object.values(groups)) assert.ok(group.length);
  for (const file of files) {
    if (
      /process\.env\.(TEST_DATABASE_URL|INTEGRATION_DATABASE_URL|COMMUNITY_BROWSER)/.test(
        readFileSync(file, 'utf8'),
      )
    )
      assert.ok(groups.database.includes(file), file + ' needs database fixtures');
  }
});
