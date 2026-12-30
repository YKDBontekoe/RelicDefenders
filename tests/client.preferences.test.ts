import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeCollection,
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
