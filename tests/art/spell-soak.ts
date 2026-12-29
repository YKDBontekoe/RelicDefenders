/** A paced replay of the client effect pass, without a GPU, network or live
 * room. Keep one camera and a monotonically increasing tick for the run. */
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { cpus } from 'node:os';
import { Director } from '../../apps/client/render/core/camera';
import { budgets } from '../../apps/client/render/core/combat-budget';
import { EffectPass } from '../../apps/client/render/core/effects';
import { DAY, type Environment, type Stage } from '../../apps/client/render/core/pipeline';
import { initPhysics } from '../../packages/sim';
import { assignCasts, replaySockets, spellFrames } from './spells';

const seconds = Number(process.env.VFX_SOAK_SECONDS ?? 900);
assert.ok(Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600);
await initPhysics();
const names = [
  'crowd',
  'battery',
  'mixed',
  'crowdmed',
  'stars',
  'crowdlow',
  'crowdstill',
  'weapon4alt',
  'weapon14alt',
  'ignition',
  'spell13',
  'pet0',
  'pet6',
  'pet11',
  'move2',
  'move3',
  'move4',
];
const scenes = names.map((name) => spellFrames(name).filter((_, i) => !(i % 2)));
const camera = new Director();
const env: Environment = { camera, time: 0, dt: 1 / 60, mood: DAY, resolution: 1, low: false };
const effects = new EffectPass();
const pass = effects.combat;
const stage: Stage = {
  draw() {},
  light() {},
  field() {
    return true;
  },
};
const sockets = new Map(scenes.map((scene) => [scene, replaySockets(scene[0])]));
const mounts = new Map();
const costs = new Float32Array(seconds * 60);
const counters = [
  'instances',
  'lights',
  'particles',
  'debris',
  'triangles',
  'screen',
  'marks',
  'blasts',
  'draws',
] as const;
const peaks = Object.fromEntries(counters.map((key) => [key, 0]));
let elapsedTicks = 0,
  cycles = 0,
  frame = 0,
  bytePeak = 0,
  heapPeak = 0;
// Only rebase the local recording, once per 15 Hz sample. Reusing the
// scene must not confuse a new burst with an older scorch at the same spot.
const origins = new Int32Array(names.length);
function prepare(index: number) {
  const frames = scenes[index];
  const shift = elapsedTicks - origins[index];
  const idShift = shift * 2048;
  origins[index] = elapsedTicks;
  for (const view of frames) {
    const s = view.snapshot;
    s.config.runId = 'soak';
    s.tick += shift;
    for (const player of s.players)
      if (player.traversal) {
        player.traversal.start += shift;
        if (player.traversal.end != null) player.traversal.end += shift;
      }
    for (const table of [s.rootedUntil, s.markedUntil]) if (table) for (const id in table) table[id] += shift;
    for (const f of s.effects) {
      f.id += idShift;
      f.start += shift;
      f.end += shift;
      if (f.cast != null) f.cast += idShift;
    }
  }
  elapsedTicks += frames.length * 2;
  cycles++;
  return frames;
}
function sample(scene: ReturnType<typeof prepare>, i: number) {
  const view = scene[i >> 2];
  const anchors = sockets.get(scene)!;
  if (!(i % 4)) assignCasts(anchors, view);
  const tick = view.snapshot.tick + Math.min(1.37, (i % 4) * 0.5);
  camera.update(view, 1280, 720, env.dt);
  env.time = tick / 30;
  env.low = !!view.lowEffects;
  env.still = view.reducedMotion;
  const start = performance.now();
  pass.begin(stage, camera, view, env, tick);
  pass.pause();
  effects.draw(stage, camera, view, env, tick, anchors, mounts, pass);
  const cost = performance.now() - start;
  const s = pass.stats,
    budget = budgets[s.quality];
  for (const key of counters) {
    assert.ok(s[key] <= budget[key], key);
    peaks[key] = Math.max(peaks[key], s[key]);
  }
  assert.ok(s.bufferBytes < budget.mib * 1024 * 1024);
  bytePeak = Math.max(bytePeak, s.bufferBytes);
  return cost;
}
for (let n = 0; n < scenes.length * 2; n++) {
  const scene = prepare(n % scenes.length);
  for (let i = 0; i < scene.length * 4; i++) sample(scene, i);
}
console.log(
  JSON.stringify({ version: process.version, cpu: cpus()[0].model, seconds, names, forcedGC: !!global.gc }),
);
global.gc?.();
const initial = process.memoryUsage();
const warmup = cycles;
const start = performance.now();
while (frame < costs.length) {
  const scene = prepare(cycles % names.length);
  for (let i = 0; i < scene.length * 4 && frame < costs.length; i++) {
    const target = start + ((frame + 1) * 1000) / 60;
    const wait = target - performance.now();
    if (wait > 0) await delay(wait);
    costs[frame++] = sample(scene, i);
    if (frame % 60 === 0) {
      const heap = process.memoryUsage().heapUsed;
      heapPeak = Math.max(heapPeak, heap);
      if (frame % 3600 === 0) console.log(JSON.stringify({ frame, seconds: frame / 60, heap, bytePeak }));
    }
  }
}
const elapsedMs = performance.now() - start;
costs.sort();
global.gc?.();
const final = process.memoryUsage();
const heapGrowth = final.heapUsed - initial.heapUsed;
console.log(
  JSON.stringify({
    frame,
    cycles: cycles - warmup,
    elapsedMs,
    initial,
    final,
    heapGrowth,
    heapPeak,
    bytePeak,
    peaks,
    cpu_p50: costs[Math.floor(frame * 0.5)],
    cpu_p95: costs[Math.floor(frame * 0.95)],
    cpu_p99: costs[Math.floor(frame * 0.99)],
  }),
);
if (global.gc && seconds >= 900)
  assert.ok(heapGrowth <= 2 * 1024 * 1024, 'Retained heap grew by more than 2 MiB');
