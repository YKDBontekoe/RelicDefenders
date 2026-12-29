import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import type { ReleaseState } from '../apps/client/validate';

void test('release watcher tolerates outages and rollback, then reloads once per healthy build', async (t) => {
  const old = 'a'.repeat(40);
  const next = 'b'.repeat(40);
  const initial: ReleaseState = {
    providers: [],
    passkey: false,
    username: true,
    ice: '',
    build: old,
    protocol: 6,
    content: 'same',
    maintenance: 'open',
    healthy: true,
  };
  let reply: ReleaseState | null = initial;
  const timers: { run: () => void; ms: number }[] = [];
  const reload = t.mock.fn();
  const storage = new Map<string, string>();
  // The client store reads browser preferences on import. Node isolates this
  // fixture in its own test process. Drive only the watcher timers manually.
  Object.assign(globalThis, {
    __BUILD__: old,
    document: {
      getElementById: () => null,
      documentElement: { classList: { toggle() {} }, style: { setProperty() {} } },
    },
    matchMedia: () => ({ matches: false }),
    location: { reload },
    sessionStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    window: { setInterval() {}, setTimeout: (run: () => void, ms: number) => timers.push({ run, ms }) },
  });
  t.mock.method(globalThis, 'fetch', async () =>
    reply ? Response.json(reply) : new Response(null, { status: 503 }),
  );
  const { watchRelease, updateMessage } = await import('../apps/client/maintenance');
  const { working } = await import('../apps/client/store');
  await watchRelease();
  async function poll(state: ReleaseState | null) {
    reply = state;
    assert.equal(timers.length, 1);
    timers.shift()!.run();
    await turn();
  }
  await poll({ ...initial, maintenance: 'draining', healthy: false });
  assert.match(updateMessage.value, /Waiting/);
  for (let i = 0; i < 8; i++) {
    await poll(null);
    assert.ok(timers[0].ms >= 2000 && timers[0].ms <= 32000);
  }
  await poll({ ...initial, build: next, maintenance: 'validating', healthy: false });
  await poll(initial);
  assert.equal(updateMessage.value, '');
  await poll({ ...initial, build: next, healthy: false });
  working.value = true;
  await poll({ ...initial, build: next });
  working.value = false;
  assert.equal(reload.mock.callCount(), 0);
  await poll({ ...initial, build: next });
  assert.equal(reload.mock.callCount(), 1);
  await poll({ ...initial, build: next });
  assert.equal(reload.mock.callCount(), 1);
  assert.match(updateMessage.value, /Refresh/);
});
