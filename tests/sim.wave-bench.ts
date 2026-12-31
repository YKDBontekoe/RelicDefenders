/**
 * Follow the real spawn schedule through Emberfall's five waves, on Normal
 * by default. WAVE_DIFFICULTY and WAVE_LEVEL can select harder battles.
 * Report CPU time and application payload, excluding sockets and persistence.
 * Reproduce with node --import tsx tests/sim.wave-bench.ts [1|4|8] [seed].
 * Optional memory probe after a specific seed needs --expose-gc before
 * --import and either --memory or --memory-without-drops after the seed.
 */
import assert from 'node:assert/strict';
import { arch, cpus, platform } from 'node:os';
import { encode } from '@msgpack/msgpack';
import { ModeId } from '../packages/content';
import { delta, gridEnemies, privateDelta } from '../packages/contracts/patch';
import { HZ, initPhysics, Mission, type PrivateState, type Snapshot } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { revision } from '../scripts/revision';
import { commands, config, construct, drive, driver } from './sim.fixture';

const control = process.argv[4] === '--memory-without-drops';
const probe = control || process.argv[4] === '--memory';
const difficulty = Number(process.env.WAVE_DIFFICULTY ?? 0);
assert.ok(Number.isInteger(difficulty) && difficulty >= 0);
function memory() {
  assert.ok(global.gc, 'Start Node with --expose-gc for the optional memory probe.');
  global.gc();
  return process.memoryUsage();
}

function measure(count: number, seed: number) {
  const raid = count === 8;
  const mode = raid ? ModeId.Raid : ModeId.Campaign;
  const level = Number(process.env.WAVE_LEVEL ?? (raid ? 21 : 1));
  assert.ok(Number.isInteger(level) && level >= 1 && level <= 100);
  const m = new Mission(config({ mode, seed, difficulty }), 20800),
    send = commands(m);
  // Capture short-lived enemies even if they die before the next network frame.
  const arena = (m as unknown as { a: Arena }).a;
  const spawned: number[] = [];
  const add = arena.addFoe.bind(arena);
  arena.addFoe = (enemy) => {
    const i = arena.world.wave - 1;
    spawned[i] = (spawned[i] ?? 0) + 1;
    return add(enemy);
  };
  const pilots = Array.from({ length: count }, (_, i) => ({
    ...driver(i, 'hybrid', level),
    blueprint: [2, 0],
    guardCore: true,
  }));
  try {
    for (const p of pilots) m.join(p.id, p.id, p.deck);
    const initial = probe ? memory() : undefined;
    let removed = 0;
    let s = m.snapshot(),
      previous: Snapshot | undefined;
    const cache = new Map<string, PrivateState>();
    let bytes = 0,
      peak = 0,
      towers = 0,
      rss = 0,
      drops = 0;
    const totals: number[] = [],
      times: number[] = [],
      ticks: number[] = [];
    let start = 0;
    const began = performance.now();
    // Raid wave six starts on a different map. Stop before the party changes tactics.
    while (s.wave <= 5 && s.tick < 1200 * HZ && (s.phase === 'prep' || s.phase === 'combat')) {
      if (s.phase === 'prep') {
        starts(s);
      } else if (ticks.length % 4 === 0) {
        for (const [i, p] of pilots.entries()) {
          const input = drive(s, p, i, send);
          if (input) m.input(p.id, input);
        }
      }
      const tickStart = performance.now();
      m.step();
      m.drainRewards();
      if (control) {
        // A separate memory control only. Keep the same loot RNG, then discard
        // private floor objects before replication. Never use these timings.
        for (const member of arena.members.values()) {
          removed += member.data.drops.length;
          member.data.drops.length = 0;
        }
      }
      if (ticks.length % 2 === 1) {
        s = gridEnemies(m.snapshot());
        const key = !previous || s.tick % 300 === 0 || s.map !== previous.map;
        bytes += count * encode(!key && previous ? delta(previous, s) : s).byteLength;
        previous = s;
        let floor = 0;
        for (const p of pilots) {
          const base = key ? undefined : cache.get(p.id),
            state = m.privateState(p.id, base);
          const data = base ? privateDelta(base, state) : state;
          if (data) bytes += encode(data).byteLength;
          cache.set(p.id, state);
          floor += state.drops.length;
        }
        drops = Math.max(drops, floor);
      }
      ticks.push(performance.now() - tickStart);
      peak = Math.max(peak, arena.foes.length);
      towers = Math.max(towers, s.towers.length);
      if (ticks.length % HZ === 0) rss = Math.max(rss, process.memoryUsage.rss());
    }
    function starts(state: Snapshot) {
      // Only the very first preparation can start on an odd half-frame.
      if (state.wave <= totals.length) return;
      if (totals.length) times.push((state.tick - start) / HZ);
      start = state.tick;
      totals.push(state.toSpawn);
      for (const [i, p] of pilots.entries()) {
        construct(state, p, i, send);
        assert.equal(send(p.id, { type: 'ready', wave: state.wave, choice: true }), null);
      }
    }
    times.push((s.tick - start) / HZ);
    const wall = performance.now() - began;
    ticks.sort((a, b) => a - b);
    const p = (fraction: number) => +ticks[Math.floor(fraction * (ticks.length - 1))].toFixed(3);
    return {
      memory: probe
        ? { initial, active: memory(), removed, objectives: s.objectives.map((o) => o.hp) }
        : undefined,
      players: count,
      seed,
      mode,
      map: 0,
      difficulty,
      level,
      phase: s.phase,
      ticks: ticks.length,
      waves: totals,
      spawned,
      meanSeconds: +(s.tick / HZ / totals.length).toFixed(2),
      durations: times.map((n) => +n.toFixed(2)),
      peak,
      towers,
      drops,
      p50: p(0.5),
      p95: p(0.95),
      p99: p(0.99),
      over33: ticks.filter((t) => t > 1000 / HZ).length,
      KiBpsEach: +((bytes * HZ) / ticks.length / count / 1024).toFixed(2),
      peakRSSMiB: Math.round(rss / 1048576),
      wallSeconds: +(wall / 1000).toFixed(2),
    };
  } finally {
    m.dispose();
  }
}

await initPhysics();
const players = process.argv[2] ? [Number(process.argv[2])] : [1, 4, 8];
const seeds = process.argv[3] ? [Number(process.argv[3])] : [42, 256, 1789];
console.log(
  JSON.stringify({
    revision: revision(),
    node: process.version,
    cpu: cpus()[0]?.model,
    platform: platform() + ' ' + arch(),
  }),
);
for (const n of players) {
  assert.ok([1, 4, 8].includes(n));
  for (const seed of seeds) {
    const result = measure(n, seed);
    const disposed = probe ? memory() : undefined;
    console.log(JSON.stringify({ ...result, disposed }));
  }
}
