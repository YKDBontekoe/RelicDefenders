import assert from 'node:assert/strict';
import test from 'node:test';
import { TriggerQueue } from '../apps/client/play/trigger';
import { reloadTicks } from '../packages/content';
import { ModeId, RegionId, WeaponId } from '../packages/content/ids';
import { initPhysics, Mission } from '../packages/sim';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

for (const manual of [true, false]) {
  void test(
    (manual ? 'manual' : 'empty magazine') + ' reload predicts the first shot on the server tick',
    () => {
      const mission = new Mission(config({ mode: ModeId.Headquarters, map: RegionId.Headquarters }));
      try {
        const hero = basicHero();
        const slot = manual ? 0 : 1;
        hero.stats = { reload: 20 };
        hero.weapons[slot] = { id: WeaponId.AssaultRifle, stats: { reload: 30 } };
        mission.join('a', 'Vale', [basicHero(1), hero]);
        const send = commands(mission);
        assert.equal(send('a', { type: 'switch', slot: 1 }), null);
        if (slot) assert.equal(send('a', { type: 'weapon', slot }), null);
        const queue = new TriggerQueue();
        const data = mission.privateState('a');
        const duration = reloadTicks(WeaponId.AssaultRifle, 50);
        let baseline = mission.snapshot();
        let started = 0;
        for (let seq = 1; seq <= 200; seq++) {
          const input = { seq, x: 0, z: 0, yaw: 0, pitch: 0, fire: true, reload: manual && seq === 2 };
          const prediction = queue.submit(baseline, baseline.players[0], input, data);
          assert.ok(mission.input('a', input));
          mission.step();
          const current = mission.snapshot();
          const { deck, lastShot, active } = current.players[0];
          // Withhold acknowledgements through the entire reload. Receiving the server's
          // remaining time early would hide a wrong local estimate.
          if (!started && deck[active].reload) {
            started = seq;
            assert.equal(deck[active].reload, duration);
          }
          if (!started) baseline = current;
          else if (seq < started + duration) {
            assert.notEqual(lastShot?.seq, seq);
            assert.equal(prediction, undefined);
          } else {
            assert.equal(lastShot?.seq, seq);
            assert.equal(prediction?.kind, 'shot');
            return;
          }
        }
        assert.fail('The rifle never fired again.');
      } finally {
        mission.dispose();
      }
    },
  );
}
