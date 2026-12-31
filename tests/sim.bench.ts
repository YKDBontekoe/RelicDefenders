/**
 * Run with node --import tsx tests/sim.bench.ts [seconds per scene] [--crowd].
 * Local CPU workload. Byte counts are encoded payload, excluding socket headers.
 * The fixture injects a dense horde and keeps it near the requested size.
 * Admission, physics initialization, database and real sockets are outside the timer.
 */
import { encode } from '@msgpack/msgpack';
import { packPrivate } from '../packages/contracts/private';
import { initPhysics, Mission, HZ, type PrivateState } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { spawn } from '../packages/sim/spawn';
import { point } from '../packages/content/layout';
import { delta, gridEnemies, privateDelta } from '../packages/contracts/patch';
import { revision } from '../scripts/revision';
import { config, commands } from './sim.fixture';
import { participants } from './patch.fixture';
import { cpus, platform, arch } from 'node:os';
import assert from 'node:assert/strict';

await initPhysics();
const duration = Number(process.argv[2] ?? 15);
assert.ok(Number.isInteger(duration) && duration >= 2);
const steps = HZ * duration;
const warm = HZ * 2;
const percentile = (v: number[], p: number) => Number(v[Math.floor(p * (v.length - 1))].toFixed(3));

function run(count: number, size: number) {
  const m = new Mission(config({ map: 9, mode: count > 4 ? 4 : 0, difficulty: 2 }), 20800),
    send = commands(m);
  const actors = participants(count);
  const arena = (m as unknown as { a: Arena }).a;
  try {
    for (const [i, p] of actors.entries()) {
      for (const hero of p.deck) hero.level = 50;
      const h = p.deck[0];
      h.weapons[0] = {
        id: [7, 4, 0, 14][i % 4],
        element: 3,
        stats: { chainOnCrit: 30, multishot: 2, homing: 1, split: 1 },
      };
      h.defenses = [5, 8, 10, 12].map((id) => ({ id }));
      m.join(p.id, p.name, p.deck);
    }
    for (const [i, p] of actors.entries()) {
      for (let j = 0; j < 20; j++) {
        const slot = (i + j) % 4;
        const j0 = i + count * j;
        send(p.id, {
          type: 'place',
          slot,
          x: (j0 % 9) * 2.7 - 10.8,
          y: 0,
          z: -5 + Math.floor(j0 / 9) * 3,
          yaw: 0,
        });
      }
      send(p.id, { type: 'ready', wave: 1, choice: true });
    }
    const towers = arena.structures.length;
    assert.ok(towers >= 4);
    m.step();
    arena.queue = [{ kind: 0, due: steps + warm + 900, lane: 0, boss: -1, elite: false }];
    for (const objective of arena.world.objectives) objective.hp = objective.maxHp = 1e9;
    let serial = 0;
    let prev = gridEnemies(m.snapshot());
    const cached = new Map<string, PrivateState>();
    const delivered = Array<number>(count).fill(0);
    const total: number[] = [],
      ticks: number[] = [],
      patches: number[] = [];
    let bytes = 0,
      peakShots = 0,
      sum = 0,
      fullCount = 0;
    for (let i = 1; i <= steps + warm; i++) {
      const tickStart = performance.now();
      for (const a of arena.members.values()) a.invuln = 600;
      for (const tower of arena.structures) tower.view.hp = tower.view.maxHp;
      while (arena.foes.length < size) {
        const n = serial++,
          boss = n === 0 ? 9 : -1;
        spawn(
          arena,
          n % 20,
          n % 10,
          boss,
          n % 9 === 1,
          point((n % 17) * 1.6 - 12.8, (Math.floor(n / 17) % 14) * 1.6 + 1),
          true,
        );
      }
      for (const [index, p] of actors.entries()) {
        if (count > 1 && i === warm + HZ && index === 0) m.disconnect(p.id);
        if (count > 1 && i === warm + HZ + 9 && index === 0) m.reconnect(p.id);
        m.input(p.id, {
          seq: i,
          x: 0,
          z: 0,
          pitch: -0.025,
          yaw: 0.55 * Math.sin(index + i * 0.045),
          fire: true,
        });
        if (i % 30 === 0) send(p.id, { type: 'cast', slot: Math.floor(i / 30) % 4 });
      }
      m.step();
      const simulated = performance.now();
      if (i > warm) {
        sum += arena.foes.length;
        peakShots = Math.max(peakShots, arena.shells.length);
        ticks.push(simulated - tickStart);
      }
      if (i % 2 === 0) {
        const current = gridEnemies(m.snapshot());
        const complete = i % 300 === 0;
        const update = complete ? undefined : encode(delta(prev, current));
        let frame: Uint8Array | undefined;
        for (const [index, pilot] of actors.entries()) {
          if (!current.players[index].connected) {
            cached.delete(pilot.id);
            continue;
          }
          const before = complete ? undefined : cached.get(pilot.id);
          const payload = before && update ? update : (frame ??= encode(current));
          const privateState = m.privateState(pilot.id, before);
          const change = before ? privateDelta(before, privateState) : packPrivate(privateState);
          const size = payload.byteLength + (change ? encode(change).byteLength : 0);
          if (i > warm) {
            bytes += size;
            delivered[index] += size;
          }
          cached.set(pilot.id, privateState);
        }
        if (i > warm && frame) fullCount++;
        prev = current;
        if (i > warm) patches.push(performance.now() - simulated);
      }
      if (i > warm) total.push(performance.now() - tickStart);
    }
    assert.equal(arena.world.phase, 'combat');
    assert.equal(total.length, steps);
    for (const arr of [total, ticks, patches]) arr.sort((a, b) => a - b);
    return {
      players: count,
      foes: size,
      meanFoes: Math.round(sum / steps),
      towers,
      peakShots,
      fullCount,
      sim95: percentile(ticks, 0.95),
      patch95: percentile(patches, 0.95),
      p50: percentile(total, 0.5),
      p95: percentile(total, 0.95),
      p99: percentile(total, 0.99),
      over33: total.filter((t) => t > 1000 / HZ).length,
      KiBpsEach: Math.round(bytes / (1024 * count * duration)),
      maxKiBps: Math.round(Math.max(...delivered) / (1024 * duration)),
      rssMiB: Math.round(process.memoryUsage.rss() / 1048576),
    };
  } finally {
    m.dispose();
  }
}
console.log({
  revision: revision(),
  host: cpus()[0]?.model,
  platform: platform() + ' ' + arch(),
  node: process.version,
  seconds: duration,
  warmup: warm / HZ,
  tickRate: HZ,
  patchRate: HZ / 2,
  heroesPerPlayer: 4,
  units: 'milliseconds',
});
const data = [];
const crowds = process.argv.includes('--crowd') ? [200, 350, 500, 1000] : [25, 50, 100, 200];
for (const players of [1, 4, 8]) for (const foes of crowds) data.push(run(players, foes));
console.table(data);
