import assert from 'node:assert/strict';
import test from 'node:test';

const saved = new Map<string, string>();
const root = { style: { setProperty() {} }, classList: { toggle() {} } };
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false }),
  document: { documentElement: root },
});
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  },
});
// Settings saved by a player who moved Reload to G before mastery moves existed.
const older = { reload: 'KeyG', snap: 'KeyR', jump: 'KeyT', target: 'Space' };
saved.set('rd.settings.2', JSON.stringify({ bindings: older, fov: 80 }));
const { bind, defaults, key, padActive, settings, adjust, padDefaults } =
  await import('../apps/client/settings');

const reload = () => JSON.parse(saved.get('rd.settings.2')!).bindings as Record<string, string>;
const users = (code: string) =>
  Object.entries(settings.value.bindings).flatMap(([k, v]) => (v === code ? [k] : []));

void test('settings saved before mastery moves keep every key and add the move to the snap key', () => {
  const { bindings, fov } = settings.value;
  assert.equal(fov, 80);
  for (const [k, code] of Object.entries(older)) assert.equal(bindings[k as keyof typeof bindings], code);
  assert.equal(bindings.technique, 'KeyR');
});

void test('only the mastery move and grid snapping can share a key after any rebinding', () => {
  adjust({ bindings: { ...defaults } });
  bind('technique', 'KeyH');
  assert.deepEqual(users('KeyH').sort(), ['snap', 'technique']);
  assert.deepEqual(users('KeyG'), ['shoulder']);
  bind('technique', 'F9');
  assert.deepEqual([users('F9'), users('KeyH')], [['technique'], ['snap']]);
  bind('snap', 'F9');
  assert.deepEqual(users('F9').sort(), ['snap', 'technique']);
  bind('reload', 'F9');
  assert.deepEqual(users('F9'), ['reload']);
  assert.deepEqual(users('KeyR').sort(), ['snap', 'technique']);
  const codes = Object.values(reload());
  assert.equal(new Set(codes).size, codes.length - 1);
});

void test('a controller shows the Ready button for the move until the move has its own', () => {
  padActive.value = true;
  assert.equal(key('technique'), key('ready'));
  const pad = padDefaults.slice();
  pad[10] = 'technique';
  adjust({ pad });
  assert.equal(key('technique'), 'LS');
});
