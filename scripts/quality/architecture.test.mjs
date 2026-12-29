import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspectArchitecture } from './architecture.mjs';

function inspect(files) {
  const root = mkdtempSync(join(tmpdir(), 'relic-architecture-'));
  try {
    for (const [name, source] of Object.entries(files)) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), source);
    }
    return inspectArchitecture(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('type-only contracts can refer to each other without evaluating either module', () => {
  const { files, edges, errors } = inspect({
    'packages/progression/types.ts': `import type { Build } from '../sim/types'
      export interface Profile { heroes: Build[] }`,
    'packages/sim/types.ts': `import {type Profile} from '../progression/types'
      export type Build = { owner: Profile }`,
    'packages/contracts/index.ts': `export {type Build} from '@relic/sim/types'
      export type Session = import('../progression/types').Profile`,
    'apps/client/main.tsx': `import {predict} from '@relic/sim/move'
      export type { Build } from '@relic/sim/types'`,
    'packages/sim/move.ts': 'export const predict = () => 1',
  });
  assert.equal(files, 5);
  assert.equal(edges, 1);
  assert.deepEqual(errors, []);
});

test('value cycles report the closing location and complete path through barrels and lazy imports', () => {
  const { errors } = inspect({
    'packages/content/index.ts': "export * from './tiles.js'",
    'packages/content/tiles.ts': "export async function lazy(){return import('./world')}",
    'packages/content/world.ts': "import {type Road, tiles} from './index';",
  });
  assert.equal(errors.length, 1);
  assert.match(
    errors[0],
    /world\.ts:1:\d+ runtime cycle: packages\/content\/index\.ts -> packages\/content\/tiles\.ts -> packages\/content\/world\.ts -> packages\/content\/index\.ts$/,
  );
});

test('side-effect imports, empty imports and self-loops are runtime edges', () => {
  const { edges, errors } = inspect({
    'packages/content/seed.ts': "import './seed'; import {} from './tiles';",
    'packages/content/tiles.ts': "export {} from './seed'",
  });
  assert.equal(edges, 3);
  assert.equal(errors.length, 2);
  assert.ok(errors.every((error) => error.includes('runtime cycle')));
});

test('client boundaries include type-only, require, aliases, raw imports and templates', () => {
  const { errors } = inspect({
    'tsconfig.json': '{"compilerOptions":{"paths":{"@private/*":["./packages/db/*"]}}}',
    'apps/client/render/scene.ts': "import {read} from '../store'",
    'apps/client/store.ts': [
      "import type {Row} from '../../packages/db'",
      'void import(`../../apps/server/auth`)',
      "import record = require('@relic/db')",
      "const query = require('@private/query')",
      "export * from '../../packages/db/query.ts?raw'",
      "export type Auth = import('../server/auth').Auth",
    ].join('\n'),
    'apps/server/auth.ts': 'export type Auth = string',
    'packages/db/query.ts': 'export const query = 2',
    'packages/db/index.ts': 'export type Row = number',
  });
  assert.equal(errors.length, 7);
  assert.ok(errors.every((error) => error.includes('cannot import')));
  assert.ok(errors.some((error) => error.includes('render cannot import apps/client/store')));
  assert.equal(errors.filter((error) => error.includes('(type)')).length, 2);
});

test('authority and profile logic share only types, and prediction cannot acquire authority transitively', () => {
  const { errors } = inspect({
    'apps/client/main.ts': "import '../../packages/sim'; import '../../packages/sim/build'",
    'packages/sim/index.ts': "import '../progression/types'",
    'packages/sim/build.ts': "import './physics'",
    'packages/sim/physics.ts': "void import('@dimforge/rapier3d-compat')",
    'packages/progression/types.ts': "import type {Engine} from '../sim/physics'",
  });
  assert.equal(errors.length, 4);
  assert.ok(errors.some((error) => error.includes('sim cannot import packages/sim/physics')));
  assert.ok(errors.some((error) => error.includes('sim cannot import packages/progression/types')));
});

test('browser, shared packages and production code reject server dependencies and tooling leaks', () => {
  const { errors } = inspect({
    'apps/client/main.tsx': "import 'node:fs/promises'; import 'pg'; import 'preact/hooks'",
    'apps/server/index.ts':
      "import '../client/main'; import '../../scripts/revision'; import '../../tests/sample'",
    'apps/client/vite.config.ts': "import 'node:path'; import '../../scripts/revision'",
    'packages/content/index.ts': "import 'crypto'; import 'redis'",
    'packages/db/index.ts': "import 'pg'; import '../../apps/server'",
    'scripts/revision.ts': "import 'node:crypto'",
    'tests/sample.ts': "import '../apps/server'",
  });
  assert.equal(errors.length, 8);
  assert.equal(errors.filter((error) => error.includes('cannot import')).length, 7);
  assert.ok(errors.some((error) => error.includes('runtime cycle')));
});

test('unresolved paths, unknown workspaces and computed imports fail closed', () => {
  const { files, errors } = inspect({
    'apps/client/main.ts':
      "import './missing'; import '@relic/not-real'; void import('./' + name); import './style.css'",
    'apps/client/style.css': 'body{}',
    'apps/client/dist/chunk.js': "import './missing'",
    'packages/unclassified/index.ts': 'export {}',
    'scripts/quality/node_modules/tool/index.js': "require('./missing')",
  });
  assert.equal(files, 2);
  assert.equal(errors.length, 4);
  assert.equal(errors.filter((error) => error.includes('cannot resolve')).length, 2);
  assert.ok(errors.some((error) => error.includes('literal import path')));
  assert.ok(errors.some((error) => error.includes('no architecture layer')));
});

test('only reward consumers can load the isolated economy tables', () => {
  const { errors } = inspect({
    'packages/content/index.ts': 'export const rate=0.5',
    'packages/progression/types.ts': 'export type Sense=string',
    'packages/progression/profile.ts': 'export const alter=()=>1',
    'packages/progression/economy.ts':
      "import {rate} from '../content'; import type {Sense} from './types'; import './profile'",
    'packages/sim/rewards.ts': "import '../progression/economy'; import '../progression/profile'",
    'packages/sim/arena.ts': "import '../progression/economy'",
    'packages/sim/move.ts': "import '../progression/economy'",
    'packages/sim/physics.ts': "import '../progression/economy'",
  });
  assert.equal(errors.length, 4);
  assert.equal(errors.filter((e) => e.includes('cannot import packages/progression/economy')).length, 2);
  assert.equal(errors.filter((e) => e.includes('cannot import packages/progression/profile')).length, 2);
});
