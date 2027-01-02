import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indoorSiege } from '../packages/content';
import { arrives, describeOpening, OpeningClock } from '../apps/client/play/openingClock';
import { combatState } from './client.fixture';

function prep(patch: Partial<ReturnType<typeof combatState>> = {}) {
  const s = combatState();
  return Object.assign(s, { phase: 'prep', wave: 1, tick: 4, map: 0 }, patch);
}

void test('the opening plays on a new battlefield and never on a reload or a later wave', () => {
  const s = prep();
  assert.ok(arrives(undefined, s));
  assert.ok(!arrives(s, prep({ tick: 6 })), 'the next snapshot of the same mission');
  assert.ok(!arrives(undefined, prep({ tick: 900 })), 'a reload during preparation');
  assert.ok(!arrives(undefined, prep({ wave: 3 })));
  assert.ok(!arrives(undefined, prep({ phase: 'combat' })));
  assert.ok(!arrives(undefined, prep({ phase: 'fortress' })), 'Headquarters');
  const next = prep();
  next.config = { ...next.config, runId: 'another-run' };
  assert.ok(arrives(s, next));
  assert.ok(
    arrives(prep({ phase: 'combat', wave: 3 }), prep({ wave: 4, map: 2, tick: 9000 })),
    'a new region',
  );
});

void test('the title names the region, the activity and what to expect', () => {
  assert.deepEqual(describeOpening(prep({ waves: 5 })), {
    key: prep().config.runId + '/0',
    region: 'Emberfall Keep',
    activity: 'Campaign · Normal',
    detail: '3 gates · 5 waves',
  });
  const siege = describeOpening(prep({ activity: indoorSiege, waves: 0 }));
  assert.equal(siege.region, 'Crown Hall');
  assert.match(siege.detail, /^3 gates · Endless waves$/);
});

function play(clock: OpeningClock, frame: number, from = 0) {
  let now = from;
  do clock.step((now += frame));
  while (!clock.done);
  return now - from;
}
void test('the opening lasts under five seconds at any frame rate and a skip lands quickly', () => {
  for (const frame of [7, 16.7, 50]) {
    const length = play(new OpeningClock(false), frame);
    assert.ok(length > 4500 && length < 4750, String(length));
    assert.ok(play(new OpeningClock(true), frame) < 2550);
  }
  for (const wait of [16, 1000, 4000]) {
    const clock = new OpeningClock(false);
    for (let now = 0; now <= wait; now += 16) clock.step(now);
    clock.rush();
    assert.ok(play(clock, 16, wait) < 420);
  }
  const stalled = new OpeningClock(false);
  stalled.step(0);
  stalled.step(60000);
  assert.ok(stalled.titled, 'one long frame does not swallow the title');
});
