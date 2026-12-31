import assert from 'node:assert/strict';
import test from 'node:test';
import { ClassId, DefenseId } from '../packages/content';
import { invested, repairQuote } from '../packages/content/frontier/economy';
import { castleRules, parts, production } from '../packages/content/frontier/rules';
import { waveGold, siegeMultiplier, siegeRules } from '../packages/content/frontier/siege';
import { applyReward, hasBossTrophy } from '../packages/progression';
import { initPhysics, HZ } from '../packages/sim';
import { geometryOf } from '../packages/sim/arena';
import { fieldConfig, homestead, piece, found } from './frontier.fixture';

await initPhysics();

for (const casting of [false, true])
  void test(
    casting
      ? 'a starter Engineer using Scatter charge can defeat the first boss and fund repairs and replacements'
      : 'an Engineer using a weapon can save all four turrets and display the first boss',
    (t) => {
      const { world, p, id, order, action, estate, castle, seconds, ctx } = homestead(
        ClassId.Engineer,
        'starter-4',
      );
      t.after(() => world.dispose());
      const initial = p.money.gold;
      action(found);
      const defense = { hero: p.heroes[0].id, kind: DefenseId.BoltTurret, surface: 'ground' as const };
      order(
        ...[
          [-4, 0],
          [4, 0],
          [0, 4],
          [-5, 4],
        ].map(([x, z]) => ({ ...piece('defense', x, z), defense })),
      );
      seconds(110);
      const budget = invested(castle());
      assert.equal(initial - p.money.gold, budget);
      const turretPrice = castle().parts[0].cost;
      const wallet = p.money.gold;
      action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
      const battle = world.sieges.owners.get(id)!;
      let casts = 0,
        seq = 0,
        expected = 0;
      for (let wave = 1; wave <= siegeRules.restoreEvery; wave++) {
        if (wave > 1) action({ type: 'advance', wave: wave - 1 });
        let i = 0;
        while (battle.b.combat && !battle.lost && i++ < 240 * HZ) {
          const me = battle.a.members.get(id)!.view;
          const foe = battle.a.foes
            .map((q) => q.view)
            .filter((q) => !q.hidden && q.hp > 0)
            .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
          if (foe) {
            const dx = foe.x - me.x,
              dz = foe.z - me.z,
              dy = foe.y + geometryOf(foe).height * 0.64 - me.y - 1.35;
            world.input(id, {
              seq: ++seq,
              x: 0,
              z: 0,
              pitch: Math.atan2(dy, Math.hypot(dx, dz)),
              yaw: Math.atan2(dx, dz),
              fire: true,
            });
            if (casting && i % 20 === 0) {
              const rejection = world.action(id, { type: 'cast', slot: 0, requestId: `cast-${seq}` });
              assert.notEqual(rejection, 'Invalid command.');
              if (rejection === null) casts++;
            }
          } else world.input(id, { seq: ++seq, x: 0, z: 0, pitch: 0, yaw: 0, reload: true });
          world.step(world.now + 1000 / HZ);
        }
        assert.equal(battle.lost, false);
        assert.equal(battle.b.combat, false);
        expected += waveGold(wave, 1);
        assert.equal(world.privateState(id).frontier!.spoils?.gold, expected);
        assert.equal(p.money.gold, wallet);
      }
      const result = world.sieges.secure(
        fieldConfig.runId,
        id,
        estate().revision,
        siegeRules.restoreEvery,
        world.now,
      );
      const keep = result.save.estate.castle!;
      const repairs = [keep, ...keep.parts].reduce((v, p) => v + repairQuote(p).cost, 0);
      const lost = budget - invested(keep);
      assert.ok(repairs > 0);
      // On this seed the rifle alone leaves the two front turrets at 8 HP.
      // The Scatter charge run loses both and must pay the full replacement price.
      if (casting) assert.ok(casts > 0);
      else assert.equal(casts, 0);
      const replacements = casting ? 2 : 0;
      assert.equal(keep.lost.length, replacements);
      assert.equal(keep.parts.length, 4 - replacements);
      assert.equal(lost, replacements * turretPrice);
      t.diagnostic(
        'Paid ' +
          result.record.gold +
          ' gold, repairs ' +
          repairs +
          ', replacements ' +
          lost +
          ', net ' +
          (result.record.gold - repairs - lost) +
          ' gold, ' +
          casts +
          ' confirmed casts.',
      );
      assert.equal(result.record.gold, expected);
      assert.equal(result.record.destroyedValue, lost);
      assert.ok(expected - repairs - lost > 0);
      const [boss] = result.grants[0].reward.bosses;
      assert.ok(boss >= 0);
      assert.equal(hasBossTrophy(p, boss), false);
      applyReward(p, result.grants[0].reward, { ...ctx, now: world.now });
      assert.equal(hasBossTrophy(p, boss), true);
      result.save.estate.revision++;
      world.load(result.save);
      const paid = p.money.gold;
      assert.ok(paid >= wallet + expected);
      action({ type: 'repair', ids: 'affordable', confirm: true });
      while (castle().lost.length) action({ type: 'replace', index: 0 });
      seconds(120);
      assert.equal(paid - p.money.gold, repairs + lost);
      assert.equal(invested(castle()), budget);
      assert.equal(castle().parts.length, 4);
      assert.ok(
        [castle(), ...castle().parts].every((q) => q.hp === q.maxHp && !('unfinished' in q && q.unfinished)),
      );
      assert.ok(p.money.gold > wallet);
      order(piece('trophy', 3.35, -5));
      seconds(5);
      const trophy = castle().parts.find((q) => q.kind === 'trophy')!;
      action({ type: 'facility', id: trophy.id, service: { type: 'trophy', boss }, profile: p.revision });
      assert.equal(estate().auto?.pieces.find((q) => q.kind === 'trophy')?.display, boss);
    },
  );

void test('milestones outpace a passive farm and the risk premium grows independently of how much the owner has spent', () => {
  const day = production.farm * castleRules.productionFactor;
  const normal = siegeMultiplier(0, []),
    risky = siegeMultiplier(0, ['night', 'lastStand', 'reinforced']);
  let gross = 0,
    high = 0;
  const milestones: number[] = [];
  for (let wave = 1; wave <= 50; wave++) {
    const income = waveGold(wave, normal);
    gross += income;
    high += waveGold(wave, risky);
    if (wave % siegeRules.restoreEvery === 0) {
      assert.ok(income > waveGold(wave - 1, normal));
      assert.ok(income > waveGold(wave + 1, normal));
      assert.ok(high > gross);
      assert.ok(gross > day * wave);
      milestones.push(gross);
    }
  }
  assert.ok(milestones[0] > parts.farm.cost);
  assert.ok(milestones.at(-1)! > 10 * milestones[0]);
  assert.ok(milestones.every((n, i) => i === 0 || n > milestones[i - 1]));
});
