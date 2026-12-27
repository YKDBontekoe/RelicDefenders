import test from 'node:test';
import assert from 'node:assert/strict';
import { startFixedSteps } from '../apps/server/timestep';
import { HZ } from '../packages/sim/move';

void test('fixed steps stay on absolute deadlines through timer rounding and ordinary lateness', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0;
  const steps: number[] = [];
  const stop = startFixedSteps(
    (tick) => steps.push(tick),
    () => assert.fail('Ordinary wake jitter cannot drop steps'),
    () => time,
  );
  // An integer timer should wake at 34, 67, 100... ms. Mix in ordinary
  // scheduling noise, still well below a full simulation step.
  for (let i = 1; i <= 60 * HZ; i++) {
    const previous = time;
    time = Math.ceil((i * 1000) / HZ) + [0, 3, 0, 1, 4][i % 5];
    t.mock.timers.tick(time - previous);
    assert.equal(steps.length, i);
    assert.equal(steps.at(-1), i - 1);
  }
  assert.equal(steps.filter((n) => n % 2 === 0).length, 900);
  stop();
  time += 200;
  t.mock.timers.tick(200);
  assert.equal(steps.length, 1800);
});

void test('early callbacks rearm and real stalls have bounded catch-up and exact dropped-step counts', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0;
  let dropped = 0;
  const steps: number[] = [];
  const stop = startFixedSteps(
    (tick) => steps.push(tick),
    (n) => (dropped += n),
    () => time,
  );
  // Model an early native callback independently of the monotonic clock.
  time = 33.25;
  t.mock.timers.tick(34);
  assert.equal(steps.length, 0);
  time = 34.25;
  t.mock.timers.tick(1);
  assert.deepEqual(steps, [0]);
  // One second of wall time would allow 30 steps. Only five are caught up.
  time += 1000;
  t.mock.timers.tick(1000);
  assert.equal(dropped, 25);
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 5]);
  time += 33;
  t.mock.timers.tick(33);
  assert.equal(steps.at(-1), 6);
  assert.equal(dropped, 25);
  stop();
});

void test('disposing inside a catch-up step cancels the rest of the batch and the next timeout', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let time = 0;
  let steps = 0;
  const stop = startFixedSteps(
    () => {
      steps++;
      stop();
    },
    () => assert.fail('No dropped steps expected'),
    () => time,
  );
  time = 120;
  t.mock.timers.tick(120);
  time += 100;
  t.mock.timers.tick(100);
  assert.equal(steps, 1);
});
