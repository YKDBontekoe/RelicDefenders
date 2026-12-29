import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { remaining } from './budgets.mjs';
import { unusedExports } from './exports.mjs';

test('size exceptions apply once to a named function and only up to the recorded limit', () => {
  const debt = { "complexity: Function 'old'": [30] };
  const problem = (name, value) => ({
    ruleId: 'complexity',
    message: "Function '" + name + "' has a complexity of " + value + '. Maximum allowed is 25.',
  });
  const errors = [problem('old', 31), problem('new', 26), { ruleId: 'other', message: 'Unrelated' }];
  assert.deepEqual(remaining([problem('old', 27), ...errors, problem('old', 29)], debt), [
    ...errors,
    problem('old', 29),
  ]);
  assert.deepEqual(remaining([problem('old', 30)], debt), []);
});

test('export checks follow named re-exports, type aliases and real test consumers', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'relic-exports-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'packages'));
  writeFileSync(
    join(root, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler' } }),
  );
  writeFileSync(
    join(root, 'packages', 'model.ts'),
    'export type Foo = number; export const live = 1, dead = 2;',
  );
  writeFileSync(
    join(root, 'packages', 'index.ts'),
    "export { live as renamed, dead, type Foo } from './model';",
  );
  writeFileSync(
    join(root, 'tests.ts'),
    "import { renamed, type Foo as Bar } from './packages'; const sample: Bar = renamed;",
  );
  assert.deepEqual(unusedExports(root), ['packages/model.ts#dead']);
});
