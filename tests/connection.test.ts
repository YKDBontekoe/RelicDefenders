import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../packages/sim';
import { RemoteClock } from '../apps/client/play/remoteClock';
import { loadPrediction } from './client.prediction';
import { playConnection, type Connection } from './connection.fixture';

await initPhysics();
const client = await loadPrediction();

const steady: Record<string, Connection> = {
  'nearby server': { delay: 5, jitter: 3 },
  broadband: { delay: 25, jitter: 15 },
  'busy Wi-Fi': { delay: 35, jitter: 60 },
  'fast browser clock': { delay: 25, jitter: 15, drift: 1.004 },
  'slow browser clock': { delay: 25, jitter: 15, drift: 0.996 },
};
for (const [name, net] of Object.entries(steady)) {
  void test(`${name}: the hero is never corrected and teammates never stall`, () => {
    const run = playConnection(client, net);
    assert.ok(run.corrected < 0.001, `corrected ${run.corrected} m`);
    assert.ok(run.frozen < 0.005, `peer frozen for ${run.frozen}`);
    assert.ok(run.peerSpeed < 7.1, `peer reached ${run.peerSpeed} m/s`);
    assert.ok(run.waitP95 <= 110, `input waited ${run.waitP95} ms`);
  });
}

void test('mobile jitter and repeated stalls stay close to the predicted path', () => {
  const profiles: Connection[] = [
    { delay: 60, jitter: 110 },
    { delay: 40, jitter: 15, stall: 0.01, stallMs: 200 },
    { delay: 40, jitter: 15, stall: 0.004, stallMs: 450 },
  ];
  for (const net of profiles)
    for (const seed of [1, 2, 3]) {
      const run = playConnection(client, { ...net, seed });
      const label = JSON.stringify({ ...net, seed, ...run });
      assert.ok(run.corrected < 7, label);
      assert.ok(run.frozen < 0.05, label);
      assert.ok(run.peerSpeed < 20, label);
    }
});

void test('playback adds delay for jitter, returns when calm, and cuts after a suspended tab', () => {
  const clock = new RemoteClock();
  const samples: { time: number; s: { tick: number } }[] = [];
  const behind = (from: number, to: number, late: (tick: number) => number) => {
    let next = from,
      shown = 0;
    for (let frame = from * 2; frame < to * 2; frame++) {
      const now = (frame * 1000) / 60;
      while ((next * 1000) / 30 + late(next) <= now + 0.001) {
        samples.push({ time: now, s: { tick: next } });
        if (samples.length > 9) samples.shift();
        next += 2;
      }
      shown = clock.read(samples, now);
    }
    return to - 0.5 - shown;
  };
  const calm = behind(0, 120, () => 0);
  const rough = behind(120, 360, (tick) => (tick % 8 ? 0 : 60));
  const settled = behind(360, 1200, () => 0);
  assert.ok(Math.abs(calm - 4) < 0.2, `calm ${calm}`);
  assert.ok(rough > 4.1 && rough <= 7.1, `rough ${rough}`);
  assert.ok(Math.abs(settled - 4) < 0.2, `settled ${settled}`);
  const now = 60_000;
  samples.splice(0, samples.length, { time: now, s: { tick: 1800 } }, { time: now, s: { tick: 1802 } });
  assert.ok(clock.read(samples, now) >= 1800);
});
