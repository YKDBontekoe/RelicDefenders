import test from 'node:test';
import assert from 'node:assert/strict';
import { ModeId, RegionId } from '../packages/content/ids';
import type { PlayedTime } from '../packages/db';
import { PlaytimeLog, stirs } from '../apps/server/playtime';
import { dayLabel, playedTime, share } from '../apps/client/ui/playtime/format';
import { activities, battlegrounds, calendar } from '../apps/client/ui/playtime/places';
import { beaconFor, titleFor } from '../apps/client/ui/playtime/ranks';

const none = { seconds: 0, days: [], activeDays: 0, streak: 0, places: [], classes: [] };
const siege = { mode: 0, map: 3, hero: 2 };
const home = { mode: 7, map: 10, hero: 2 };
function harness() {
  const batches: PlayedTime[][] = [];
  const hooks: { save?: () => Promise<void> } = {};
  let scans = 0;
  const saved = new Map<string, string>();
  const own = { seconds: 0 };
  const store: ConstructorParameters<typeof PlaytimeLog>[0] = {
    addPlaytime: async (batch) => {
      await hooks.save?.();
      batches.push(batch);
    },
    ownPlaytime: async () => ({ ...none, ...own }),
    sharedPlaytime: async () => {
      scans++;
      return { ...none, seconds: 100 * scans, players: 1, activeThisWeek: 1 };
    },
  };
  const cache = {
    get: async (key: string) => saved.get(key) ?? null,
    set: async (key: string, value: string, { EX }: { EX: number }) => {
      assert.equal(EX, 3 * 3600);
      saved.set(key, value);
    },
  };
  const create = () => new PlaytimeLog(store, cache);
  return { playtime: create(), create, cache, saved, own, batches, hooks, scans: () => scans };
}

void test('playtime writes whole seconds and carries the remainder', async () => {
  const { playtime, batches } = harness();
  const day = Math.floor(Date.now() / 86400000);
  playtime.add('a', siege, 1700);
  playtime.add('a', home, 900);
  playtime.add('b', home, 2000);
  playtime.add('b', siege, -5);
  await playtime.flush();
  assert.deepEqual(batches[0], [
    { owner: 'a', day, ...siege, seconds: 1 },
    { owner: 'b', day, ...home, seconds: 2 },
  ]);
  await playtime.flush();
  assert.equal(batches.length, 1);
  playtime.add('a', siege, 300);
  await playtime.close();
  assert.deepEqual(batches[1], [{ owner: 'a', day, ...siege, seconds: 1 }]);
});

void test('a failed write keeps its time and anything added meanwhile', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { playtime, batches, hooks } = harness();
  playtime.add('a', siege, 3000);
  hooks.save = async () => {
    playtime.add('a', siege, 2000);
    throw Error('offline');
  };
  await playtime.flush();
  assert.equal(batches.length, 0);
  hooks.save = undefined;
  await playtime.flush();
  assert.equal(batches[0][0].seconds, 5);
});

void test('a stalled server credits only a few seconds and midnight starts a new day', async () => {
  const { playtime, batches } = harness();
  const midnight = Math.floor(Date.now() / 86400000) * 86400000;
  playtime.add('a', siege, 60_000, midnight - 1);
  playtime.add('a', siege, 1000, midnight);
  await playtime.flush();
  assert.deepEqual(
    batches[0].map((row) => row.seconds),
    [5, 1],
  );
  assert.equal(batches[0][1].day - batches[0][0].day, 1);
});

void test('the community scan is stored for every reader and server', async () => {
  const { playtime, create, saved, own, scans } = harness();
  const now = 1_800_000_000_000;
  const [first] = await Promise.all([playtime.report('a', now), playtime.report('b', now)]);
  assert.equal(first.everyone.seconds, 100);
  assert.deepEqual((await create().report('a', now + 60_000)).everyone, first.everyone);
  assert.equal(scans(), 1);
  // One player above the stored total proves it is old.
  own.seconds = 101;
  assert.equal((await playtime.report('a', now)).everyone.seconds, 200);
  await playtime.report('a', now);
  assert.equal(scans(), 2);
  await playtime.report('a', now + 86400000);
  assert.equal(scans(), 3);
  saved.clear();
  await playtime.report('a', now + 86400000);
  assert.equal(scans(), 4);
});

void test('the community total survives a Redis failure', async () => {
  const { playtime, cache, scans } = harness();
  cache.get = cache.set = async () => {
    throw Error('offline');
  };
  assert.equal((await playtime.report('a')).everyone.seconds, 100);
  await playtime.report('a');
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

void test('titles and beacons advance exactly at their hours', () => {
  assert.deepEqual(
    [0, 3599, 3600, 15 * 3600, 5000 * 3600].map((n) => titleFor(n).name),
    ['Recruit', 'Recruit', 'Sentry', 'Warden', 'Legend'],
  );
  assert.deepEqual(titleFor(3 * 3600), {
    index: 1,
    name: 'Sentry',
    next: 'Defender',
    progress: 0.5,
    left: 7200,
  });
  assert.deepEqual(beaconFor(30 * 3600), { lit: 1, next: 50, progress: 0.5, left: 72_000 });
  assert.equal(beaconFor(200_000 * 3600).next, undefined);
});

void test('battlegrounds join activities without mixing indoor maps, regions and Headquarters', () => {
  const time = {
    ...none,
    places: [
      { mode: 0, map: 1, seconds: 50 },
      { mode: 8, map: 1, seconds: 40 },
      { mode: 2, map: 1, seconds: 30 },
      { mode: 7, map: 10, seconds: 20 },
      { mode: 0, map: 99, seconds: 5 },
    ],
  };
  assert.deepEqual(
    battlegrounds(time).map(({ name, seconds }) => [name, seconds]),
    [
      ['Verdant Ruins', 80],
      ['Briar Cloister', 40],
      ['Headquarters', 20],
    ],
  );
  assert.deepEqual(
    activities(time).map(({ name }) => name),
    ['Campaign', 'Indoor siege', 'Boss hunt', 'Headquarters'],
  );
  assert.deepEqual(
    [share(0, 0), share(1, 5000), share(15, 1000), share(1, 3)],
    ['0%', 'Under 0.1%', '1.5%', '33%'],
  );
});

void test('Open World activity names the biome without pooling it with the same Campaign or Indoor siege ID', () => {
  const time = {
    ...none,
    places: [
      { mode: ModeId.Frontier, map: 1, seconds: 60 },
      { mode: ModeId.Campaign, map: 1, seconds: 50 },
      { mode: ModeId.IndoorSiege, map: 1, seconds: 40 },
      { mode: ModeId.Frontier, map: 2, seconds: 30 },
    ],
  };
  assert.deepEqual(
    battlegrounds(time).map(({ name, seconds }) => [name, seconds]),
    [
      ['Oldwood', 60],
      ['Verdant Ruins', 50],
      ['Briar Cloister', 40],
      ['Frostpass', 30],
    ],
  );
  assert.equal(battlegrounds(time).at(-1)?.map, RegionId.FrostveilPass);
  assert.deepEqual(activities(time)[0], { id: ModeId.Frontier, name: 'Open World', seconds: 90 });
});

void test('the calendar puts Monday first and fits thirteen columns', () => {
  // 30 December 2026 is a Wednesday.
  for (let today = 20817; today < 20824; today++) {
    const days = Array.from({ length: 84 }, (_, i) => (i === 83 ? 100 : i === 82 ? 1 : 0));
    const { cells } = calendar(days, today);
    assert.equal(cells.at(-1)!.row, ((2 + today - 20817) % 7) + 1);
    assert.ok(cells.every((cell) => cell.column >= 1 && cell.column <= 13));
    assert.deepEqual(
      cells.slice(-3).map((cell) => cell.level),
      [0, 1, 4],
    );
  }
});
