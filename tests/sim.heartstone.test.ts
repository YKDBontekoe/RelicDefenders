import assert from 'node:assert/strict';
import test from 'node:test';
import { daily, difficulties, heartstoneHp, maps, ModeId, modes, RegionId } from '../packages/content';
import { initPhysics, Mission } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { resolveWave } from '../packages/sim/waves';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('each fixed difficulty lowers Heartstone HP, retaining a floor up to Rift 10000', () => {
  const opening = [1200, 1080, 960, 840, 720, 600, 540];
  assert.equal(opening.length, difficulties.length);
  for (const [difficulty, expected] of opening.entries()) {
    const game = new Mission(config({ difficulty }));
    try {
      const [core] = game.snapshot().objectives;
      assert.deepEqual([core.hp, core.maxHp], [expected, expected]);
    } finally {
      game.dispose();
    }
  }
  for (const mode of [ModeId.Campaign, ModeId.Expedition, ModeId.Raid, ModeId.BossHunt, ModeId.EndlessRift]) {
    for (const map of maps.keys()) {
      const normal = modes[mode].rules.coreHp + 70 * map;
      assert.equal(heartstoneHp(mode, map, 0), normal);
      assert.equal(heartstoneHp(mode, map, 5), normal / 2);
      assert.equal(heartstoneHp(mode, map, 10005), Math.round(normal * 0.45));
    }
  }
  assert.equal(heartstoneHp(ModeId.Survival, 8, 2), 0);
  assert.equal(
    heartstoneHp(ModeId.Headquarters, RegionId.Headquarters, 5),
    heartstoneHp(ModeId.Headquarters, RegionId.Headquarters, 0),
  );
});

void test('Daily resolves the actual activity, and each indoor objective gets its full scaled health', () => {
  const seed = 20800,
    today = daily(seed);
  for (const [mode, map, rule] of [
    [ModeId.DailyChallenge, today.map, today.mode],
    [ModeId.IndoorSiege, 3, ModeId.IndoorSiege],
    [ModeId.Survival, 8, ModeId.Survival],
  ]) {
    const game = new Mission(config({ mode, map, seed, difficulty: 2 }));
    try {
      const { objectives } = game.snapshot();
      if (mode === ModeId.Survival) assert.equal(objectives.length, 0);
      else assert.ok(objectives.length > 0);
      for (const core of objectives) {
        assert.equal(core.maxHp, Math.round((modes[rule].rules.coreHp + map * 70) * 0.8));
        assert.equal(core.hp, core.maxHp);
      }
    } finally {
      game.dispose();
    }
  }
});

void test('joining and reconnecting never heal a damaged stone, a new region uses its own scaled budget', () => {
  for (const mode of [ModeId.Raid, ModeId.Expedition]) {
    const game = new Mission(config({ mode, difficulty: 4 }));
    const arena = (game as unknown as { a: Arena }).a;
    try {
      game.join('p0', 'First', [basicHero()]);
      const w = arena.world,
        core = w.objectives[0];
      const base = modes[mode].rules.coreHp;
      core.hp -= 74;
      for (let i = 1; i < modes[mode].max; i++) game.join('p' + i, 'Peer ' + i, [basicHero()]);
      game.disconnect('p0');
      game.reconnect('p0');
      assert.equal(w.objectives[0].maxHp, base * 0.6);
      assert.equal(w.objectives[0].hp, base * 0.6 - 74);
      w.wave = modes[mode].rules.bossEvery;
      w.phase = 'combat';
      arena.queue.length = 0;
      w.toSpawn = 0;
      resolveWave(arena);
      assert.notEqual(w.map, 0);
      assert.ok(w.objectives.length);
      for (const next of w.objectives) {
        assert.equal(next.maxHp, Math.round((base + 70 * w.map) * 0.6));
        assert.equal(next.hp, next.maxHp);
      }
    } finally {
      game.dispose();
    }
  }
});
