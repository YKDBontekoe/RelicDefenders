import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeCollection,
  lastMission,
  preferredRealm,
  rememberRealm,
  rememberMission,
  markDiscovery,
  readPreference,
  seenDiscoveries,
  writePreference,
} from '../apps/client/preferences';
import { fixture } from './progress.fixture';

void test('blocked browser storage retains unseen discoveries and inventory choices during the tab session', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Storage disabled');
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const { p } = fixture();
  assert.equal(preferredRealm(), 'eternal');
  assert.doesNotThrow(() => rememberRealm('seasonal'));
  p.collection = ['Weapons-1'];
  initializeCollection(p);
  p.collection.push('Weapons-2', 'Weapons-3');
  markDiscovery(p, 'Weapons-2');
  initializeCollection(p);
  assert.deepEqual([...seenDiscoveries(p)], ['Weapons-1', 'Weapons-2']);
  const filters = { sort: 2 };
  writePreference('inventory', filters);
  filters.sort = 1;
  assert.deepEqual(readPreference('inventory'), { sort: 2 });
});

void test('the last mission belongs to one player and realm, and unusable records are ignored', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const { p } = fixture();
  assert.equal(lastMission(p), undefined);
  rememberRealm('seasonal');
  assert.equal(saved.get('rd.realm'), 'seasonal');
  assert.equal(preferredRealm(), 'seasonal');
  const run = { mode: 4, map: 3, difficulty: 2, modifiers: [1, 3] };
  rememberMission(p, { ...run, scaling: 'sync' });
  assert.deepEqual(lastMission(p), run);
  assert.equal(lastMission({ ...p, realm: 'seasonal' }), undefined);
  assert.equal(lastMission({ ...p, id: 'someone-else' }), undefined);
  for (const bad of [{ mode: 99 }, { mode: 7 }, { map: 10 }, { difficulty: -1 }, { difficulty: 10006 }]) {
    rememberMission(p, { ...run, ...bad });
    assert.equal(lastMission(p), undefined, JSON.stringify(bad));
  }
  rememberMission(p, { ...run, modifiers: [99] });
  assert.equal(lastMission(p), undefined);
  for (const key of saved.keys()) saved.set(key, '"broken"');
  assert.equal(preferredRealm(), 'eternal');
  assert.equal(lastMission(p), undefined);
});
