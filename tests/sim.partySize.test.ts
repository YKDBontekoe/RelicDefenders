import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, Mission } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { finish } from '../packages/sim/waves';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

void test('a helper who leaves during the run still counts toward its party size', () => {
  for (const leaveEarly of [false, true]) {
    const m = new Mission(config());
    try {
      m.join('a', 'Ash', [basicHero(2)]);
      m.join('b', 'Bay', [basicHero(2)]);
      const act = commands(m);
      if (leaveEarly) m.leave('b');
      act('a', { type: 'ready', wave: 1, choice: true });
      if (!leaveEarly) act('b', { type: 'ready', wave: 1, choice: true });
      for (let i = 0; i < 30; i++) m.step();
      assert.equal(m.snapshot().phase, 'combat');
      m.leave('b');
      const arena = (m as unknown as { a: Arena }).a;
      arena.playersAtStart = 1;
      m.drainRewards();
      finish(arena, false);
      const grant = m.drainRewards().find((r) => r.playerId === 'a');
      assert.equal(grant?.partySize, 1);
      assert.equal(grant?.peakParty, leaveEarly ? undefined : 2);
    } finally {
      m.dispose();
    }
  }
});
