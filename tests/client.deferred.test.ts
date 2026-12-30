import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { retryable } from '../apps/client/retryable';

const client = join(import.meta.dirname, '../apps/client');
const read = (file: string) => readFileSync(join(client, file), 'utf8');
/** Client modules and packages the browser must download before main.tsx can run. */
function startup() {
  const files = new Set<string>(),
    packages = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    for (const [, name] of read(file).matchAll(/^(?:import|export|\})(?! type\b)[^;]*?['"]([^'"]+)['"];/gm)) {
      if (!name.startsWith('.')) packages.add(name);
      const path = normalize(join(file, '..', name));
      const found = [path + '.ts', path + '.tsx', join(path, 'index.ts')].find((p) =>
        existsSync(join(client, p)),
      );
      if (found && !path.startsWith('..')) visit(found);
    }
  };
  visit('main.tsx');
  return { files, packages };
}

void test('the title screen starts without the menus or the room connection', () => {
  const { files, packages } = startup();
  // Confirm the walk follows real imports before trusting what it leaves out.
  for (const file of ['boot.ts', 'net.ts', join('ui', 'login.tsx'), join('ui', 'common.tsx')])
    assert.ok(files.has(file), file);
  assert.ok(packages.has('preact'));
  for (const file of ['screens.ts', 'transport.ts', join('ui', 'camp.tsx'), join('ui', 'hud.tsx')])
    assert.ok(!files.has(file), file + ' loads at startup');
  assert.ok(!packages.has('@colyseus/sdk') && !packages.has('@msgpack/msgpack'));
});

void test('every screen stylesheet loads at startup, with touch overrides last', () => {
  const listed = [...read('styles.ts').matchAll(/import '\.\/(.+\.css)';/g)].map(([, file]) =>
    normalize(file),
  );
  const used = globSync(['play/**/*.ts*', 'ui/**/*.ts*'], { cwd: client }).flatMap((file) =>
    [...read(file).matchAll(/import '(\..+\.css)';/g)].map(([, css]) => normalize(join(file, '..', css))),
  );
  assert.ok(used.length > 20);
  assert.deepEqual(
    used.filter((file) => !listed.includes(file)),
    [],
  );
  assert.equal(listed[0], 'style.css');
  assert.deepEqual(listed.slice(-2), [join('ui', 'mobile-menus.css'), join('ui', 'touch.css')]);
});

void test('deferred code downloads once and can be retried after a failure', async () => {
  let calls = 0,
    offline = true;
  const load = retryable(async () => {
    calls++;
    if (offline) throw TypeError('Failed to fetch dynamically imported module');
    return 'ready';
  });
  const failed = await Promise.allSettled([load(), load()]);
  assert.ok(failed.every((r) => r.status === 'rejected' && /Check your connection/.test(String(r.reason))));
  assert.equal(calls, 1);
  offline = false;
  assert.deepEqual(await Promise.all([load(), load()]), ['ready', 'ready']);
  assert.equal(await load(), 'ready');
  assert.equal(calls, 2);
});
