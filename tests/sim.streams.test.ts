import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { daily, ModeId } from '../packages/content';
import { initPhysics, type Mission } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { rollLoot } from '../packages/sim/rewards';
import { liveMission } from '../apps/server/mission';
import { basicHero, config, driver, play } from './sim.fixture';

await initPhysics();

function transcript(size: number, copies: 0 | 1 | 5) {
  const hash = createHash('sha256');
  const pilots = Array.from({ length: size }, (_, i) => ({
    ...driver(i, 'hybrid', 45),
    blueprint: [2, 0],
    guardCore: true,
  }));
  const run = play(config({ mode: ModeId.IndoorSiege }), pilots, undefined, undefined, {
    copies,
    ignoreFloor: true,
    onTick: (s) => {
      hash.update(JSON.stringify(s)).update('\n');
    },
  });
  assert.equal(run.result.phase, 'victory');
  assert.ok(run.result.reports[pilots[0].id].crits > 0);
  return {
    hash: hash.digest('hex'),
    ticks: run.result.tick,
    count: run.rewards.flatMap((r) => r.loot).length,
  };
}
for (const size of [1, 4]) {
  void test('every combat tick is identical with 0×, 1× and 5× loot for ' + size + ' players', () => {
    const none = transcript(size, 0),
      normal = transcript(size, 1),
      flood = transcript(size, 5);
    assert.equal(none.count, 0);
    assert.ok(normal.count >= size);
    assert.equal(flood.count, 5 * normal.count);
    assert.equal(none.hash, normal.hash);
    assert.equal(flood.hash, normal.hash);
    assert.equal(flood.ticks, normal.ticks);
    console.log({ size, none, normal, flood });
  });
}

void test('live Daily attempts share a battlefield only, and rewards are stable per purpose and recipient', () => {
  const seed = 20803;
  const cfg = config({ ...daily(seed), mode: ModeId.DailyChallenge, seed });
  const a = liveMission(cfg, 45),
    b = liveMission(cfg, 45);
  const arena = (m: Mission) => (m as unknown as { a: Arena }).a;
  try {
    for (const game of [a, b]) for (const id of ['one', 'two']) game.join(id, id, [basicHero()]);
    assert.deepEqual(a.snapshot(), b.snapshot());
    const first = arena(a),
      second = arena(b);
    const sample = (s: Arena, id: string) => rollLoot(s, s.members.get(id)!, -1, 0, 'enemy', 127);
    const start = sample(first, 'one');
    for (let i = 0; i < 100; i++) {
      rollLoot(first, first.members.get('two')!, -1, 0, 'chest', i);
      first.streams.carrier('mark', '', i);
      first.streams.secondary('other', 'one', 127, i);
    }
    a.disconnect('one');
    a.reconnect('one');
    const again = sample(first, 'one');
    assert.equal(start.seed, again.seed);
    assert.equal(start.secondarySeed, again.secondarySeed);
    assert.notEqual(start.id, again.id);
    assert.notEqual(start.seed, sample(first, 'two').seed);
    assert.notEqual(start.seed, sample(second, 'one').seed);
    assert.equal(first.uid(), second.uid());
    assert.deepEqual(a.snapshot().config, cfg);
    assert.ok(!JSON.stringify(a.privateState('two')).includes(start.id));
  } finally {
    a.dispose();
    b.dispose();
  }
});
