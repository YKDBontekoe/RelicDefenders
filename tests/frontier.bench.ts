/** Run npm run bench:frontier -- [seconds]. The initial keyframes and checkpoint encoding
 * are timed separately. Measured ticks include observation, deltas and MessagePack for every
 * viewer. No real sockets, database, display adapter or HTTP requests are in this measurement. */
import assert from 'node:assert/strict';
import { cpus, platform, arch } from 'node:os';
import { encode } from '@msgpack/msgpack';
import { delta, privateDelta } from '../packages/contracts/patch';
import { packPrivate } from '../packages/contracts/private';
import { HZ, initPhysics } from '../packages/sim';
import type { PrivateState, Snapshot } from '../packages/sim/types';
import { revision } from '../scripts/revision';
import { fieldConfig } from './frontier.fixture';
import { battlefield, type Load } from './frontier.load';

await initPhysics();
const seconds = Number(process.argv[2] ?? 10);
assert.ok(Number.isInteger(seconds) && seconds >= 2 && seconds <= 600);
const warm = HZ * 2;
const steps = HZ * seconds;
function percentile(values: number[], p = 0.95) {
  const data = values.slice().sort((a, b) => a - b);
  return Number((data[Math.floor((data.length - 1) * p)] || 0).toFixed(3));
}

function measure(options: Load) {
  const started = performance.now();
  const { world, viewers } = battlefield(options);
  const prep = performance.now() - started;
  const frames: Snapshot[] = [],
    pockets: PrivateState[] = [];
  const tick: number[] = [],
    send: number[] = [],
    total: number[] = [],
    paths: number[] = [],
    checkpoints: number[] = [];
  const publicBytes = viewers.map(() => 0),
    privateBytes = [...publicBytes];
  let first = 0,
    save = 0,
    live = 0,
    totalFoes = 0;
  const sieges = [...world.sieges.owners.values()];
  const timing = { now: () => performance.now(), ai: 0, path: 0, spawn: 0, towers: 0, projectiles: 0 };
  // Keep the encounter active for the whole measurement. Walls and weapons still break.
  for (const siege of sieges) {
    siege.a.timing = timing;
    siege.c.hp = siege.c.maxHp = 1_000_000_000;
  }
  function transmit(i: number, full = false) {
    for (const [j, id] of viewers.entries()) {
      const old = full ? undefined : frames[j];
      const prior = full ? undefined : pockets[j];
      const frame = world.frame(id, fieldConfig, old);
      const pocket = world.privateState(id, prior);
      const edit = prior ? privateDelta(prior, pocket) : packPrivate(pocket);
      const a = encode(old ? delta(old, frame) : frame).byteLength;
      const b = edit ? encode(edit).byteLength : 0;
      if (full) first = Math.max(first, a + b);
      if (i >= 0) {
        publicBytes[j] += a;
        privateBytes[j] += b;
      }
      pockets[j] = pocket;
      frames[j] = frame;
    }
  }
  try {
    transmit(-1, true);
    for (let i = -warm; i < steps; i++) {
      timing.path = 0;
      const a = performance.now();
      world.step(world.now + 1000 / HZ);
      const b = performance.now();
      if (i % 2 === 0) transmit(i, world.tick % 1800 === 0);
      const end = performance.now();
      if (i < 0) continue;
      tick.push(b - a);
      if (i % 2 === 0) send.push(end - b);
      total.push(end - a);
      paths.push(timing.path);
      for (const s of sieges) {
        totalFoes += s.a.foes.length;
        if (!s.lost) live++;
        if (i % HZ === 0) {
          const start = performance.now();
          save = Math.max(save, Buffer.byteLength(JSON.stringify(s.capture())));
          checkpoints.push(performance.now() - start);
        }
      }
    }
    const kib = (n: number) => Math.round(n / 1024);
    return {
      battles: sieges.length,
      viewers: viewers.length,
      parts: options.parts,
      guns: options.weapons,
      avgFoes: Math.round(totalFoes / steps),
      activePct: Math.round((100 * live) / steps / sieges.length),
      prep: Math.round(prep),
      sim95: percentile(tick),
      path95: percentile(paths),
      send95: percentile(send),
      p50: percentile(total, 0.5),
      p95: percentile(total),
      p99: percentile(total, 0.99),
      max: percentile(total, 1),
      over33: total.filter((t) => t > 1000 / HZ).length,
      fullKiB: kib(first),
      publicKiBs: kib(Math.max(...publicBytes) / seconds),
      privateKiBs: kib(Math.max(...privateBytes) / seconds),
      save95: percentile(checkpoints),
      saveKiB: kib(save),
      rssMiB: Math.round(process.memoryUsage.rss() / 1048576),
    };
  } finally {
    world.dispose();
  }
}
console.log({
  revision: revision(),
  host: cpus()[0]?.model,
  os: platform() + ' ' + arch(),
  node: process.version,
  warm,
  steps,
  units: 'milliseconds, peak KiB/s per viewer',
});
for (const scene of [
  { parts: 128, weapons: 24, foes: 72, observers: 3 },
  { parts: 2200, weapons: 180, foes: 360 },
  { parts: 2200, weapons: 180, foes: 360, observers: 3 },
  { parts: 2200, weapons: 180, foes: 360, battles: 2, observers: 1 },
])
  console.log(JSON.stringify(measure(scene)));
