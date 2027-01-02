import assert from 'node:assert/strict';
import test from 'node:test';
import { options } from 'preact';
import { passScreen } from '../apps/client/transitions';

const turn = () => new Promise<void>((done) => queueMicrotask(done));

void test('a screen change waits for the picture of the old screen, then renders once', async (t) => {
  let photographed = () => {};
  let skipped = 0;
  const transitions: unknown[] = [];
  const root = { dataset: {} as Record<string, string> };
  const fake = {
    hidden: false,
    documentElement: root,
    startViewTransition(update: () => void) {
      photographed = update;
      const transition = {
        skipTransition: () => skipped++,
        // Browsers reject these when a fade is skipped. None may surface as an unhandled error.
        updateCallbackDone: Promise.reject(new Error('skipped')),
        ready: Promise.reject(new Error('skipped')),
        finished: new Promise(() => {}),
      };
      transitions.push(transition);
      return transition;
    },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: fake, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let renders = 0;
  const schedule = () => options.debounceRendering!(() => renders++);

  schedule();
  await turn();
  assert.equal(renders, 1, 'Ordinary updates are not delayed');

  // State can change just before or after the fade starts. Neither may reach the old screen.
  schedule();
  passScreen('deeper');
  schedule();
  passScreen('back');
  await turn();
  assert.equal(renders, 1);
  assert.equal(transitions.length, 1, 'Changes before the picture share one fade');
  assert.equal(root.dataset.passage, 'back');
  photographed();
  assert.equal(renders, 3);
  t.mock.timers.tick(1000);
  assert.equal(skipped, 0);

  // A browser too busy to take the picture must not hold the next screen back.
  passScreen('level');
  schedule();
  await turn();
  assert.equal(renders, 3);
  t.mock.timers.tick(250);
  assert.equal(renders, 4);
  assert.equal(skipped, 1);
  photographed();
  assert.equal(renders, 4);

  fake.hidden = true;
  passScreen('level');
  assert.equal(transitions.length, 2, 'A hidden tab changes at once');
});
