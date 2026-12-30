import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlayedTime } from '../packages/db';
import { PlaytimeLog, stirs } from '../apps/server/playtime';
import { dayLabel, playedTime } from '../apps/client/ui/playtime/format';

const none = { missions: 0, headquarters: 0, days: [] };
function harness() {
  const batches: PlayedTime[][] = [];
  const hooks: { save?: () => Promise<void> } = {};
  let scans = 0;
  const playtime = new PlaytimeLog({
    addPlaytime: async (batch) => {
      await hooks.save?.();
      batches.push(batch);
    },
    ownPlaytime: async () => none,
    sharedPlaytime: async () => {
      scans++;
      return { ...none, players: 1 };
    },
  });
  return { playtime, batches, hooks, scans: () => scans };
}

void test('playtime writes whole seconds and carries the remainder', async () => {
  const { playtime, batches } = harness();
  const day = Math.floor(Date.now() / 86400000);
  playtime.add('a', 'missions', 1700);
  playtime.add('a', 'headquarters', 900);
  playtime.add('b', 'headquarters', 2000);
  playtime.add('b', 'missions', -5);
  await playtime.flush();
  assert.deepEqual(batches[0], [
    { owner: 'a', day, missions: 1, headquarters: 0 },
    { owner: 'b', day, missions: 0, headquarters: 2 },
  ]);
  await playtime.flush();
  assert.equal(batches.length, 1);
  playtime.add('a', 'missions', 300);
  await playtime.close();
  assert.deepEqual(batches[1], [{ owner: 'a', day, missions: 1, headquarters: 0 }]);
});

void test('a failed write keeps its time and anything added meanwhile', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { playtime, batches, hooks } = harness();
  playtime.add('a', 'missions', 3000);
  hooks.save = async () => {
    playtime.add('a', 'missions', 2000);
    throw Error('offline');
  };
  await playtime.flush();
  assert.equal(batches.length, 0);
  hooks.save = undefined;
  await playtime.flush();
  assert.equal(batches[0][0].missions, 5);
});

void test('a stalled server credits only a few seconds and midnight starts a new day', async () => {
  const { playtime, batches } = harness();
  const midnight = Math.floor(Date.now() / 86400000) * 86400000;
  playtime.add('a', 'missions', 60_000, midnight - 1);
  playtime.add('a', 'missions', 1000, midnight);
  await playtime.flush();
  assert.deepEqual(
    batches[0].map((row) => row.missions),
    [5, 1],
  );
  assert.equal(batches[0][1].day - batches[0][0].day, 1);
});

void test('many readers share one community scan per minute', async () => {
  const { playtime, scans } = harness();
  const now = 1_800_000_000_000;
  await Promise.all([playtime.report('a', now), playtime.report('b', now + 100)]);
  assert.equal(scans(), 1);
  await playtime.report('a', now + 60_000);
  assert.equal(scans(), 2);
});

void test('an untouched frame is not activity', () => {
  const frame = { seq: 1, x: 0, z: 0, yaw: 1, pitch: 0 };
  assert.equal(stirs(frame), false);
  assert.equal(stirs({ ...frame, z: -1 }), true);
  assert.equal(stirs({ ...frame, fire: true }), true);
});

void test('durations round down and days read in UTC', () => {
  assert.deepEqual([0, 59, 60, 3599, 3600, 12_060, 360_000 + 1800, 4_334_400].map(playedTime), [
    '0 min',
    'Under 1 min',
    '1 min',
    '59 min',
    '1 h',
    '3 h 21 min',
    '100 h',
    '1,204 h',
  ]);
  assert.equal(dayLabel(20817, 20817), 'Today');
  assert.equal(dayLabel(20816, 20817), 'Dec 29');
});
