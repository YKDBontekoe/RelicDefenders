import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeCollection, markDiscovery, seenDiscoveries } from '../apps/client/preferences';
import { fixture } from './progress.fixture';

void test('Codex baseline excludes existing discoveries and remembers only opened known entries', (t) => {
  const saved = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const { p } = fixture();
  p.collection = ['Weapons-1'];
  initializeCollection(p);
  p.collection.push('Weapons-2', 'Weapons-3');
  initializeCollection(p);
  assert.deepEqual([...seenDiscoveries(p)], ['Weapons-1']);
  markDiscovery(p, 'Weapons-2');
  markDiscovery(p, 'Weapons-4');
  assert.deepEqual([...seenDiscoveries({ ...p, realm: 'seasonal' })], ['Weapons-1', 'Weapons-2']);
});
