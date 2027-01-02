import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combatState } from './client.fixture';

// Build the mission before the browser stand-ins exist. The physics engine looks for them.
const mission = combatState();
const nothing = () => {};
const element = { style: { setProperty: nothing }, classList: { toggle: nothing }, dataset: {} };
Object.assign(globalThis, {
  document: { getElementById: () => element, documentElement: element, addEventListener: nothing },
  window: { addEventListener: nothing, setTimeout, clearTimeout },
  localStorage: { getItem: () => null, setItem: nothing },
  matchMedia: () => ({ matches: false, addEventListener: nothing }),
  addEventListener: nothing,
  innerWidth: 1280,
  innerHeight: 720,
});
const { page, snap } = await import('../apps/client/state');
const { adjust } = await import('../apps/client/settings');
const { opening, openingFrame, setupOpening, skipOpening, sweepProgress } =
  await import('../apps/client/play/opening');
setupOpening();

let run = 0;
function arrive() {
  const s = structuredClone(mission);
  Object.assign(s, { phase: 'prep', wave: 1, tick: 2 });
  s.config = { ...s.config, runId: 'run-' + ++run };
  page.value = 'play';
  snap.value = s;
  return s;
}

void test('a skip clears the title at once while the camera lands', () => {
  arrive();
  assert.ok(opening.peek());
  assert.equal(sweepProgress(), 0);
  openingFrame(0);
  openingFrame(400);
  assert.ok(skipOpening());
  assert.ok(!skipOpening(), 'only once');
  assert.ok(sweepProgress()! > 0);
  openingFrame(600);
  openingFrame(900);
  assert.equal(sweepProgress(), undefined);
});

void test('the opening ends when a teammate starts the wave or the player leaves the battlefield', () => {
  const s = arrive();
  snap.value = { ...s, phase: 'combat' };
  assert.equal(opening.peek(), undefined);
  arrive();
  page.value = 'pause';
  assert.equal(opening.peek(), undefined);
  assert.equal(sweepProgress(), undefined);
  page.value = 'play';
  assert.equal(opening.peek(), undefined, 'returning does not replay it');
});

void test('Reduced motion and Fixed camera keep the title without the sweep, and the setting removes both', () => {
  for (const calm of [{ reducedMotion: true }, { fixed: true }]) {
    adjust({ reducedMotion: false, fixed: false, ...calm });
    arrive();
    assert.ok(opening.peek());
    assert.equal(sweepProgress(), undefined);
  }
  adjust({ reducedMotion: false, fixed: false, missionOpening: false });
  arrive();
  assert.equal(opening.peek(), undefined);
  assert.equal(sweepProgress(), undefined);
});
