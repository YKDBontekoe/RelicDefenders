import assert from 'node:assert/strict';
import test from 'node:test';
import { levelSurge, surgeSeconds } from '../apps/client/render/core/levelSurge';
import { Director } from '../apps/client/render/core/camera';
import type { Stage } from '../apps/client/render/core/pipeline';
import { describeRise, newRise, risen } from '../apps/client/play/rises';
import { RumbleReader } from '../apps/client/play/rumblePulse';
import { applyReward, skillPoints, toLoadout, xpRequired } from '../packages/progression';
import { initPhysics, Mission } from '../packages/sim';
import { fixture, reward } from './progress.fixture';
import { basicHero, config } from './sim.fixture';

await initPhysics();

void test('A saved reward raises the shown level once and leaves the fighting hero as it was', () => {
  const { p, h, ctx } = fixture();
  const mission = new Mission(config());
  try {
    mission.join(p.id, p.name, toLoadout(p));
    mission.join('peer', 'Sky', [basicHero(3)]);
    const old = mission.snapshot();
    const before = structuredClone(old.players[0].deck[0]);
    const points = skillPoints(p, h);

    mission.raiseLevels(p.id, p.heroes);
    assert.equal(mission.snapshot().players[0].rise, undefined, 'The same level is no news');

    applyReward(p, reward(p, { xp: xpRequired(1) + xpRequired(2) }), ctx);
    mission.raiseLevels(p.id, p.heroes);
    const s = mission.snapshot();
    const [me, peer] = s.players;
    assert.deepEqual(me.deck[0], { ...before, level: 3 });
    assert.deepEqual(me.rise, { tick: s.tick, gains: [{ hero: h.id, from: 1, to: 3 }] });
    assert.equal(peer.rise, undefined);

    const rise = newRise(old, s, p.id)!;
    assert.equal(describeRise(me, rise)!.points, skillPoints(p, h) - points);
    assert.equal(describeRise(me, rise)!.grand, false);
    assert.equal(newRise(s, { ...s, tick: s.tick + 2 }, p.id), undefined, 'Announced once');
    assert.equal(newRise(old, { ...s, tick: s.tick + 400 }, p.id), undefined, 'Old news after a reconnect');
    assert.equal(newRise(undefined, s, p.id), undefined);
    assert.ok(risen(me, s.tick) && !risen(me, s.tick + 200) && !risen(peer, s.tick));

    // A late or repeated profile never lowers or repeats the level.
    mission.raiseLevels(p.id, [{ id: h.id, level: 2 }]);
    mission.raiseLevels(p.id, p.heroes);
    assert.deepEqual(mission.snapshot().players[0].rise, me.rise);
  } finally {
    mission.dispose();
  }
});

void test('The banner leads with the hero in play and counts the extra points of a tenth level', () => {
  const { p } = fixture();
  const mission = new Mission(config());
  try {
    mission.join(p.id, p.name, [basicHero(0, 'a', 29), basicHero(3, 'b', 4)]);
    const old = mission.snapshot();
    mission.raiseLevels(p.id, [
      { id: 'a', level: 31 },
      { id: 'b', level: 5 },
    ]);
    const s = mission.snapshot();
    const [me] = s.players;
    const first = describeRise(me, me.rise!)!;
    assert.deepEqual([first.hero, first.points, first.grand], ['a', 4, true]);
    assert.deepEqual(
      first.others.map((o) => o.to),
      [5],
    );
    const second = describeRise({ ...me, active: 1 }, me.rise!)!;
    assert.deepEqual([second.hero, second.points, second.grand], ['b', 1, false]);

    const rumble = new RumbleReader();
    assert.equal(rumble.read(old, p.id), undefined);
    assert.equal(rumble.read(s, p.id)?.length, 420);
    assert.equal(rumble.read(s, p.id), undefined);
  } finally {
    mission.dispose();
  }
});

void test('The light stays small beside a horde, ends on time and holds still with reduced motion', () => {
  const record = (age: number, grand: boolean, options = {}) => {
    const rows: { key: string; m: number[]; alpha: number }[] = [];
    const stage = {
      draw(key: string, _model: unknown, m: number[], _color: number, alpha = 1) {
        assert.ok([...m, alpha].every(Number.isFinite) && alpha >= 0, key);
        rows.push({ key, m: [...m], alpha });
      },
    } as unknown as Stage;
    levelSurge(stage, new Director(), [1, 0, 2], age, grand, options);
    return rows;
  };
  for (const grand of [false, true])
    for (const low of [false, true])
      for (let age = 0; age < surgeSeconds; age += 1 / 30) {
        const rows = record(age, grand, { low });
        assert.ok(rows.length > 0 && rows.length <= 60, age + ': ' + rows.length);
        assert.ok(new Set(rows.map((r) => r.key)).size <= 6);
      }
  assert.equal(record(-0.1, true).length + record(surgeSeconds, true).length, 0);
  assert.deepEqual(record(0.3, true, { still: true }), record(1.4, true, { still: true }));
  const column = (clear: boolean) =>
    record(0.6, false, { clear }).find((r) => r.key === 'surge/column')!.alpha;
  assert.ok(column(true) < column(false) * 0.5, 'The column thins while its owner aims');
});
