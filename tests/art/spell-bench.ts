/** Matched CPU replay. Runs against both versions of the renderer. Does
 * not measure FPS, GPU time, production draw calls or transport framing. */
import { cpus } from 'node:os';
import { encode } from '@msgpack/msgpack';
import { delta } from '../../packages/contracts/patch';
import { initPhysics } from '../../packages/sim';
import { Director } from '../../apps/client/render/core/camera';
import { EffectPass } from '../../apps/client/render/core/effects';
import type { Stage, Environment } from '../../apps/client/render/core/pipeline';
import { regionStyle } from '../../apps/client/render/world/regions';
import { build } from '../../apps/client/render/core/sculpt';
import { assignCasts, replaySockets, spellFrames } from './spells';

await initPhysics();
const hardware = cpus();
const workloads = [
  'spell4',
  'spell5',
  'spell6',
  'spell7',
  'spell25',
  'weapon4',
  'crowd',
  'battery',
  'stars',
  'mixed',
  'crowdmed',
  'crowdlow',
  'crowdstill',
];
console.log(
  JSON.stringify({ version: process.version, cpu: hardware[0].model, logicalCPUs: hardware.length }),
);
function makeReplay(key: string) {
  const frames = spellFrames(key);
  const effects = new EffectPass();
  const lens = new Director();
  const env: Environment = {
    camera: lens,
    time: 0,
    dt: 1 / 30,
    low: !!frames[0].lowEffects,
    still: frames[0].reducedMotion,
    mood: regionStyle(0).mood,
    resolution: 1,
  };
  const geometry = new Map<string, number>(),
    batches = new Set<string>();
  let lights = 0,
    instances = 0,
    triangles = 0;
  const stage: Stage = {
    draw(key, model, _world, _tint, _alpha, layer = 'opaque', _joints, detail = 1) {
      const label = key + layer + detail;
      if (!geometry.has(label))
        geometry.set(label, (typeof model === 'function' ? build(model, detail) : model).indices.length / 3);
      instances++;
      batches.add(label);
      if (layer === 'add' || layer === 'translucent') triangles += geometry.get(label)!;
    },
    light() {
      lights++;
    },
    field() {
      return true;
    },
  };
  const anchors = replaySockets(frames[0]);
  const mounts = new Map();
  const deltaBytes = frames.reduce(
    (bytes, v, i) =>
      i % 2 === 0 && i > 0 ? bytes + encode(delta(frames[i - 2].snapshot, v.snapshot)).length : bytes,
    0,
  );
  let run = 0;
  return (copies: number) => {
    const ms: number[] = [];
    let peakInstances = 0,
      peakBatches = 0,
      peakLights = 0,
      peakTriangles = 0;
    for (let i = 0; i < copies; i++) {
      // A new run id distinguishes rewinding a recording from stale packets.
      const id = key + '-' + run++;
      for (const frame of frames) {
        frame.snapshot.config.runId = id;
        lights = instances = triangles = 0;
        batches.clear();
        lens.update(frame, 1280, 720, 1 / 30);
        env.time = frame.snapshot.tick / 30;
        assignCasts(anchors, frame);
        const start = performance.now();
        effects.draw(stage, lens, frame, env, frame.snapshot.tick, anchors, mounts);
        ms.push(performance.now() - start);
        peakInstances = Math.max(instances, peakInstances);
        peakBatches = Math.max(peakBatches, batches.size);
        peakLights = Math.max(peakLights, lights);
        peakTriangles = Math.max(peakTriangles, triangles);
      }
    }
    ms.sort((a, b) => a - b);
    const quantile = (q: number) => Number(ms[Math.floor(q * ms.length)].toFixed(4));
    return {
      key,
      frames: ms.length,
      cpu_p50: quantile(0.5),
      cpu_p95: quantile(0.95),
      cpu_p99: quantile(0.99),
      peakInstances,
      peakBatches,
      peakLights,
      peakTriangles,
      deltaBytes,
    };
  };
}

const scenarios = process.argv.slice(2);
const replay = (scenarios.length ? scenarios : workloads).map(makeReplay);
for (const run of replay) run(4);
for (let sample = 1; sample <= 3; sample++)
  for (const run of replay) console.log(JSON.stringify({ sample, ...run(20) }));
