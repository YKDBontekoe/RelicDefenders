import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Stage } from '../apps/client/render/core/pipeline';
import { build, type Geometry } from '../apps/client/render/core/sculpt';
import { drawGround, type GroundPlan } from '../apps/client/render/world/ground';
import {
  Groundwork,
  modelName,
  type GroundJob,
  type GroundModels,
} from '../apps/client/render/world/groundwork';
import { regionStyle } from '../apps/client/render/world/regions';
import { layout } from '../packages/content/layout';

function plan(state = 0, overhead = false, run = 'first', map = 4): GroundPlan {
  return {
    run,
    key: [map, 0, 714, state, 1].join('/'),
    map,
    scene: layout(map, 714, state),
    region: regionStyle(map),
    low: true,
    overhead,
  };
}
/** The worker entry point with a synchronous reply. */
function bake({ id, plan, wanted }: GroundJob): GroundModels {
  const meshes = new Map<string, Geometry>();
  drawGround(
    {
      light() {},
      draw(key, model, _world, _tint, _opacity, _layer, _joints, detail) {
        const name = modelName(key, detail);
        if (wanted.has(name) && typeof model === 'function') meshes.set(name, build(model, detail));
      },
    },
    plan,
  );
  return { id, meshes };
}
/** A model cache that notices geometry built inside a frame. */
function cache() {
  const ready = new Map<string, Geometry>();
  const drawn: string[] = [];
  const seen = { built: 0 };
  const stage: Stage = {
    light() {},
    cached: (key, layer, detail) => ready.has(layer + detail + key),
    draw(key, model, _world, _tint, _opacity, layer = 'opaque', _joints, detail = 1) {
      drawn.push(key);
      const name = layer + detail + key;
      if (ready.has(name)) return;
      if (typeof model === 'function') seen.built++;
      ready.set(name, typeof model === 'function' ? build(model, detail) : model);
    },
  };
  return { stage, ready, drawn, seen };
}
function service() {
  const jobs: GroundJob[] = [];
  const worker = {
    terminated: 0,
    onmessage: undefined as ((e: { data: GroundModels }) => void) | undefined,
    onerror: undefined as (() => void) | undefined,
    postMessage: (job: GroundJob) => jobs.push(structuredClone(job)),
    terminate() {
      this.terminated++;
    },
  };
  return { jobs, worker, start: () => worker as unknown as Worker };
}

await test('Arrival waits for terrain and draws exactly what the frame would have built', () => {
  const { jobs, worker, start } = service();
  const ground = new Groundwork(start, () => 0);
  const live = cache(),
    direct = cache();
  const arrival = plan();
  assert.equal(ground.prepare(live.stage, arrival), false);
  assert.equal(ground.prepare(live.stage, arrival), false);
  assert.equal(jobs.length, 1, 'Waiting must not queue the same terrain twice');
  worker.onmessage!({ data: bake(jobs[0]) });
  assert.equal(ground.prepare(live.stage, arrival), true);
  ground.draw(live.stage, arrival);
  assert.equal(live.seen.built, 0);
  drawGround(direct.stage, arrival);
  assert.deepEqual(live.ready, direct.ready);
  assert.deepEqual(live.drawn, direct.drawn);
});

await test('A lane switch keeps the old ground until its replacement arrives', () => {
  const { jobs, worker, start } = service();
  const ground = new Groundwork(start, () => 0);
  const live = cache();
  function present(next: GroundPlan) {
    live.drawn.length = 0;
    const shown = ground.prepare(live.stage, next);
    if (shown) ground.draw(live.stage, next);
    return shown;
  }
  const before = plan(0),
    after = plan(1);
  present(before);
  worker.onmessage!({ data: bake(jobs[0]) });
  assert.ok(present(before));
  assert.ok(present(after), 'The battle must stay on screen');
  assert.ok(live.drawn.includes('court/' + before.key) && !live.drawn.includes('court/' + after.key));
  assert.ok(
    [...jobs[1].wanted].every((name) => /court|walls/.test(name)),
    'Reuse scenery both states share',
  );
  // Flip back and forth before the first reply. A stale answer is ignored.
  assert.ok(present(before));
  assert.ok(present(after));
  worker.onmessage!({ data: bake(jobs[1]) });
  assert.ok(present(after));
  assert.ok(live.drawn.includes('court/' + before.key));
  worker.onmessage!({ data: bake(jobs[2]) });
  assert.ok(present(after));
  assert.ok(live.drawn.includes('court/' + after.key));
  assert.equal(live.seen.built, 0);
  assert.ok(present(before));
  assert.equal(jobs.length, 3, 'Cached terrain needs no worker');
  assert.equal(present(plan(1, false, 'second', 3)), false, 'Another map cannot borrow this ground');
});

await test('Terrain is built in the frame when a worker fails, stalls or is unavailable', () => {
  const arrival = plan();
  for (const failure of ['missing', 'crash', 'stall']) {
    const { worker, start } = service();
    let now = 0;
    const ground = new Groundwork(
      failure === 'missing'
        ? () => {
            throw Error('No workers');
          }
        : start,
      () => now,
    );
    const live = cache();
    if (failure !== 'missing') {
      assert.equal(ground.prepare(live.stage, arrival), false);
      if (failure === 'crash') worker.onerror!();
      else now = 60_000;
    }
    assert.equal(ground.prepare(live.stage, arrival), true, failure);
    ground.draw(live.stage, arrival);
    assert.ok(live.seen.built > 2);
    assert.equal(worker.terminated, failure === 'missing' ? 0 : 1);
  }
});
