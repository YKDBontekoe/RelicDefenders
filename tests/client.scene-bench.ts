/**
 * CPU cost of presenting a mission: first-frame geometry and the steady
 * per-frame pose, cull and instance packing work. No GPU, HUD or network.
 * node --import tsx tests/client.scene-bench.ts [frames] [--crowd]
 */
import { cpus } from 'node:os';
import { loadSimplifier } from '../apps/client/render/core/crowd';
import { Director } from '../apps/client/render/core/camera';
import { MissionScene } from '../apps/client/render/core/mission';
import type { Environment, Model, Stage } from '../apps/client/render/core/pipeline';
import type { View } from '../apps/client/render/core/api';
import { build, ID, type M } from '../apps/client/render/core/sculpt';
import { indoorStyles, regionStyle } from '../apps/client/render/world/regions';
import { initPhysics } from '../packages/sim';
import { battlefield, type Load } from './frontier.load';
import { fieldConfig, homestead } from './frontier.fixture';
import { revision } from '../scripts/revision';
import { raidFrames, testRoom } from './patch.fixture';

type Mission = Extract<View, { mode: 'mission' }>;
type Snapshot = Mission['snapshot'];
const frames = Number(process.argv[2] ?? 240);
const verbose = process.argv.includes('--models');
await initPhysics();
await loadSimplifier();

interface Batch {
  shadow: boolean;
  joints: number;
  stream: Float32Array;
  length: number;
  triangles: number;
}
/** Packs poses the way the live batch writer does. */
class Recorder implements Stage {
  cache = new Map<string, Batch>();
  built: { key: string; ms: number; triangles: number; kb: number }[] = [];
  buildMs = 0;
  calls = 0;
  rows = 0;
  bytes = 0;
  begin() {
    for (const b of this.cache.values()) b.length = 0;
    this.buildMs = this.calls = this.rows = 0;
  }
  light() {}
  field() {
    return true;
  }
  draw(
    key: string,
    model: Model,
    world: M = ID,
    tint = 0xffffff,
    opacity = 1,
    layer = 'opaque',
    joints?: (M | undefined)[],
    detail = 1,
  ) {
    this.calls++;
    const uid = layer + detail + key;
    let b = this.cache.get(uid);
    if (!b) {
      const start = performance.now();
      const g = typeof model === 'function' ? build(model, detail) : model;
      const ms = performance.now() - start;
      const size = g.vertices.byteLength + g.indices.byteLength;
      this.buildMs += ms;
      this.bytes += size;
      b = {
        shadow: layer === 'opaque',
        joints: g.joints,
        stream: new Float32Array(16 * g.joints),
        length: 0,
        triangles: g.indices.length / 3,
      };
      this.built.push({ key, ms, triangles: b.triangles, kb: Math.round(size / 1024) });
      this.cache.set(uid, b);
    }
    const inc = b.joints * 16;
    if (b.length + inc > b.stream.length) {
      const next = new Float32Array(b.stream.length * 2);
      next.set(b.stream);
      b.stream = next;
    }
    for (let j = 0; j < b.joints; j++) {
      const k = b.length + j * 16;
      b.stream.set(joints?.[j] ?? world, k);
      b.stream[k + 12] = tint;
      b.stream[k + 15] = opacity;
    }
    this.rows += b.joints;
    b.length += inc;
  }
  triangles(shadow = false) {
    let n = 0;
    for (const b of this.cache.values())
      if (b.shadow || !shadow) n += (b.length / 16 / b.joints) * b.triangles;
    return n;
  }
  get draws() {
    let n = 0;
    for (const b of this.cache.values()) if (b.length) n++;
    return n;
  }
}

const quantile = (v: number[], q: number) => Number(v[Math.floor(q * (v.length - 1))].toFixed(2));
function measure(name: string, worlds: Snapshot[], turn: boolean) {
  const stage = new Recorder(),
    camera = new Director(),
    scene = new MissionScene();
  const map = worlds[0].map,
    me = worlds[0].players[0].id;
  let first = 0,
    firstBuild = 0,
    later = 0,
    worst = 0;
  const costs: number[] = [];
  let seen = 0,
    cast = 0;
  // The first pass compiles code and geometry. Only the second pass is timed.
  for (let i = 0; i < frames * 2; i++) {
    const snapshot = worlds[Math.min(worlds.length - 1, Math.floor((i % frames) / 4))];
    const view: Mission = {
      mode: 'mission',
      snapshot,
      me,
      distance: 4.7,
      yaw: turn ? (i / frames) * Math.PI * 2 : 0,
      pitch: -0.12,
      fov: 61,
    };
    const start = performance.now();
    camera.update(view, 1920, 1080, 1 / 60);
    const style = camera.layout.indoor ? indoorStyles[map] : regionStyle(map, undefined);
    const env: Environment = {
      camera,
      time: i / 60,
      dt: 1 / 60,
      low: false,
      mood: style.mood,
      resolution: 1,
    };
    stage.begin();
    scene.draw(stage, view, env, camera, style);
    const ms = performance.now() - start;
    if (!i) {
      first = ms;
      firstBuild = stage.buildMs;
    } else if (i < frames) {
      later += stage.buildMs;
      worst = Math.max(worst, ms);
    } else {
      costs.push(ms);
      seen += stage.triangles();
      cast += stage.triangles(true);
    }
  }
  costs.sort((a, b) => a - b);
  if (verbose)
    console.table(
      stage.built
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 14)
        .map((b) => ({ ...b, ms: +b.ms.toFixed(1) })),
    );
  return {
    name,
    firstMs: Math.round(first),
    firstBuild: Math.round(firstBuild),
    laterBuild: Math.round(later),
    worstWarmup: Math.round(worst),
    p50: quantile(costs, 0.5),
    p95: quantile(costs, 0.95),
    draws: stage.draws,
    calls: stage.calls,
    joints: stage.rows,
    // Averaged over a full turn. The shadow pass draws its casters again.
    kTris: Math.round(seen / frames / 1000),
    kShadow: Math.round(cast / frames / 1000),
    MB: Math.round(stage.bytes / 1e6),
  };
}
const steps = Math.ceil(frames / 4);
const raid = (foes: number) => [...raidFrames(steps, foes)].map((f) => f.world as Snapshot);
function town() {
  const { game } = testRoom(true);
  try {
    game.step();
    return [game.snapshot() as Snapshot];
  } finally {
    game.dispose();
  }
}
function frontier(load?: Load) {
  const { world } = load ? battlefield(load) : homestead(2);
  try {
    const id = world.explorers.keys().next().value!;
    const snapshots: Snapshot[] = [];
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < 2; j++) world.step(world.now + 1000 / 30);
      snapshots.push(world.frame(id, fieldConfig, snapshots.at(-1)));
    }
    return snapshots;
  } finally {
    world.dispose();
  }
}
console.log({ node: process.version, cpu: cpus()[0]?.model, frames, revision: revision() });
if (process.argv.includes('--frontier')) {
  console.table([
    measure('Greenvale', frontier(), true),
    measure('128 pieces, 24 guns, 72 foes', frontier({ parts: 128, weapons: 24, foes: 72 }), true),
    measure('2200 pieces, 180 guns, 360 foes', frontier({ parts: 2200, weapons: 180, foes: 360 }), true),
  ]);
} else if (process.argv.includes('--crowd'))
  console.table([200, 350, 500, 1000].map((foes) => measure('raid ' + foes + ' foes', raid(foes), true)));
else
  console.table([
    measure('headquarters x8', town(), true),
    measure('raid 25 foes', raid(25), true),
    measure('raid 100 foes', raid(100), true),
    measure('raid 200 foes', raid(200), true),
  ]);
