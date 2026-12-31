import test from 'node:test';
import assert from 'node:assert/strict';
import { daily, maps, StopId } from '../packages/content';
import { applyReward, campaignAccess, campaignLock, nextCampaign } from '../packages/progression';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { planJourney } from '../packages/sim/route';
import { resolveWave } from '../packages/sim/waves';
import { addPlayer } from '../packages/sim/party';
import { basicHero, config } from './sim.fixture';
import { fixture, reward } from './progress.fixture';

await initPhysics();

void test('only final Campaign victories unlock a chapter and its other activities for the whole realm', () => {
  const { p, ctx, act } = fixture();
  const win = reward(p, { loot: [] });
  assert.deepEqual(campaignAccess(p), { available: [0], cleared: [] });
  const lock = (mode: number, map = 0) => campaignLock(campaignAccess(p), { mode, map });
  assert.equal(lock(7, 10), undefined);
  assert.ok(lock(0, 1));
  for (const mode of [1, 2, 3, 4, 5, 6]) assert.ok(lock(mode));
  for (const result of ['checkpoint', 'extract', 'defeat', 'leave'] as const) {
    applyReward(p, { ...win, result }, ctx);
    assert.deepEqual(campaignAccess(p).cleared, []);
  }
  for (const mode of [2, 3, 4, 5]) {
    applyReward(p, { ...win, config: { ...win.config, mode } }, ctx);
    assert.deepEqual(campaignAccess(p).cleared, []);
  }
  applyReward(p, win, ctx);
  act({ type: 'create', name: 'Iona', classId: 1 });
  assert.deepEqual(campaignAccess(p), { available: [0, 1], cleared: [0] });
  assert.equal(nextCampaign(campaignAccess(p)), 1);
  for (const mode of [0, 1, 2, 6]) assert.equal(lock(mode), undefined);
  assert.ok(lock(0, 2));
  assert.ok(lock(2, 1));
  assert.ok(lock(4));
  for (let n = 0; n < 35; n++) applyReward(p, { ...win, result: 'leave' }, ctx);
  assert.equal(
    p.records.some((r) => r.result === 'victory'),
    false,
  );
  assert.equal(lock(1), undefined);
  assert.ok(campaignLock(campaignAccess(fixture().p), { map: 0, mode: 2 }));
});
void test('older nonsequential wins are retained and daily challenge checks its actual underlying activity', () => {
  const { p } = fixture();
  p.bests = { '3-0-6': 236, '4-2-2': 420, '0-0-1': 127, '0-0-0': 264, '2-1-0': 13, '7-0-1': NaN };
  assert.deepEqual(campaignAccess(p), { available: [0, 1, 3, 4], cleared: [0, 3] });
  const all = fixture().p;
  for (const i of maps.keys()) all.bests[i + '-0-0'] = 100;
  for (let seed = 20000; seed < 20100; seed++) {
    const { map, mode } = daily(seed);
    assert.equal(
      !!campaignLock(campaignAccess(p), { mode: 5, map, seed }),
      mode === 3 || ![0, 3].includes(map),
    );
    assert.equal(
      campaignLock(campaignAccess(p, all), { mode: 5, map, seed }),
      campaignLock(campaignAccess(p), { mode: 5, map, seed }),
    );
    assert.equal(campaignLock(campaignAccess(all), { mode: 5, map, seed }), undefined);
  }
});
void test('both expedition gates and automatic raids visit three different shared campaign clears', () => {
  for (const mode of [3, 4])
    for (const risk of [true, false]) {
      const a = new Arena(config({ mode, map: 2 }));
      try {
        addPlayer(a, 'a', 'Defender', [basicHero()]);
        a.routePool = [0, 2, 9];
        planJourney(a);
        const gates = () => a.world.journey!.stops.flatMap((s) => (s.map === undefined ? [] : [s.map]));
        if (mode === 3) assert.deepEqual(new Set(gates()), new Set([0, 9]));
        for (let i = 1; i <= 2; i++) {
          a.queue.length = 0;
          a.world.phase = 'combat';
          a.world.wave = i * (mode === 3 ? 3 : 5);
          const next = a.world.journey?.stops.find((s) => s.kind === StopId.Gate && !!s.risky === risk)?.map;
          if (a.world.journey) a.world.journey.path = [0, 3, risk ? 8 : 7];
          resolveWave(a);
          if (next !== undefined) assert.equal(a.world.map, next);
          assert.ok(a.routePool.includes(a.world.map));
          assert.equal(a.world.previousMaps?.length, i);
        }
        assert.equal(a.danger, mode === 3 && risk ? 2 : 0);
        assert.deepEqual(
          new Set([a.world.map, ...a.world.previousMaps!.map((s) => s.map)]),
          new Set(a.routePool),
        );
      } finally {
        a.dispose();
      }
    }
});
