import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, Mission } from '../packages/sim';
import { DefenseId, ModeId, RegionId } from '../packages/content/ids';
import { defenses } from '../packages/content/defenses';
import { delta, applyDelta } from '../packages/contracts/patch';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

void test('upgrade quotes match every training path, survive replication and stop at max tier', () => {
  // Exercise ordinary elemental rolls and both caps for attacks and service pulses.
  for (const [kind, elemental, multiplier] of [
    [DefenseId.BoltTurret, 25, 1.25],
    [DefenseId.SpikeTrench, -90, 0.3],
    [DefenseId.IronWall, 550, 5],
    [DefenseId.RepairStation, -90, 0.2],
    [DefenseId.RallyStandard, 550, 6],
    [DefenseId.Decoy, 25, 1.25],
  ] as const)
    for (const branch of [0, 1])
      for (const evolution of [0, 1, 2, 3]) {
        const game = new Mission(config({ map: RegionId.Headquarters, mode: ModeId.Headquarters }));
        try {
          const hero = basicHero();
          hero.defenses[0] = {
            id: kind,
            stats: { towerSpeed: 20, towerDamage: 45, towerHealth: 20, towerRange: 10, elemental },
          };
          game.join('a', 'Builder', [hero]);
          game.join('b', 'Helper', [basicHero(1)]);
          const send = commands(game);
          assert.equal(
            send('a', { type: 'place', slot: 0, x: 0, y: 0, z: -6, yaw: 0, surface: 'ground' }),
            null,
          );
          for (let tier = 1; tier < 5; tier++) {
            const frame = game.roomSnapshot();
            const tower = frame.towers[0];
            const quote = frame.upgrades![tower.id];
            assert.equal(quote.tier, tier);
            const choice = tier === 2 ? branch : tier === 4 ? evolution : undefined;
            const expected = quote.choices[choice ?? 0];
            if (tier === 1)
              assert.equal(
                quote.current.power,
                kind === DefenseId.Decoy ? 0 : defenses[kind].damage * 1.45 * multiplier,
              );
            if (kind === DefenseId.Decoy) {
              const amplify = tier >= 2 && branch === 0;
              const damaging = amplify || (tier === 4 && (evolution === 2 || evolution === 3));
              const base = defenses[kind].damage * (amplify ? 1.77 : 1.45) * [0, 1.42, 1.69, 2.1, 2.55][tier];
              assert.equal(expected.power, damaging ? base * 0.45 * multiplier : 0);
            } else assert.ok(expected.power > quote.current.power);
            assert.equal(quote.choices.length, tier === 2 ? 2 : tier === 4 ? 4 : 1);
            assert.equal(send('b', { type: 'upgrade', tier, id: tower.id, branch: choice }), null);
            const after = game.roomSnapshot();
            assert.deepEqual(applyDelta(frame, delta(frame, after)), after);
            assert.equal(after.towers[0].maxHp, expected.maxHp);
            assert.equal(after.towers[0].range, expected.range);
            assert.equal(tower.tier, tier);
            if (tier === 4) {
              assert.equal(after.upgrades, undefined);
              if (evolution === 1) assert.ok(expected.ticks < quote.current.ticks);
            } else assert.deepEqual(after.upgrades![tower.id].current, expected);
          }
        } finally {
          game.dispose();
        }
      }
});
