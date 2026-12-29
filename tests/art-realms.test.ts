import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClassId, WeaponId } from '../packages/content/ids';
import { Director } from '../apps/client/render/core/camera';
import { build, ID } from '../apps/client/render/core/sculpt';
import { realms, neighbor, type RealmView } from '../apps/client/render/core/realms';
import type { View } from '../apps/client/render/core/api';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { NIGHT } from '../apps/client/render/world/regions';
import { backgrounds } from '../apps/client/render/world/realms';
import { bake, type Request } from '../apps/client/render/world/realms/bake';
import { Scenery } from '../apps/client/render/world/realms/scenery';

type Capture = {
  key: string;
  pose: number[];
  tint: number;
  opacity: number;
  half?: string;
};
type Frame = Partial<RealmView> & {
  width?: number;
  height?: number;
  preview?: View['preview'];
  camp?: boolean;
  time?: number;
  low?: boolean;
  still?: boolean;
  inspect?: Stage['draw'];
  scenery?: Scenery;
  cached?: Stage['cached'];
};
function frame(index: number, opts: Frame = {}) {
  const {
    width = 1280,
    height = 720,
    preview,
    camp,
    low = false,
    still = false,
    time = 8.416,
    inspect,
  } = opts;
  const camera = new Director();
  const realm = {
    index,
    slide: opts.slide ?? 0,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    seed: opts.seed ?? 39,
    reaction: opts.reaction,
  };
  const heroes = [{ classId: ClassId.Huntress }, { classId: ClassId.Arcanist, weapon: WeaponId.Staff }];
  const view: View = camp
    ? { mode: 'camp', heroes, selected: 1, realm, preview, reducedMotion: still }
    : { mode: 'title', realm, preview, reducedMotion: still };
  const dt = 1 / 60;
  camera.update(view, width, height, dt);
  const env: Environment = { camera, time, dt, low, still, mood: NIGHT, resolution: 1 };
  const draws: Capture[] = [];
  const stage: Stage = {
    cached: opts.cached,
    draw(...args) {
      inspect?.(...args);
      const [key, , model = ID, tint = 0xffffff, opacity = 1, , , , , , half] = args;
      draws.push({ key, pose: Array.from(model), tint, opacity, half });
    },
    light() {},
  };
  const targets = opts.scenery
    ? opts.scenery.draw(stage, view, env, camera)
    : backgrounds(stage, view, env, camera);
  return { draws, targets, env };
}

await test('All six environments are animated 3D sets with separate light, scenery, actions and effects costs', () => {
  const baked = new Set<string>();
  const light = new Set<string>();
  const inspect: Stage['draw'] = (key, model, root = ID, _color, _opacity, _layer, joints, detail = 0) => {
    assert.ok(root.every(Number.isFinite), key);
    for (const bone of joints ?? []) if (bone) assert.ok(bone.every(Number.isFinite), key);
    const identity = key + '/' + detail;
    if (baked.has(identity)) return;
    baked.add(identity);
    const geo = typeof model === 'function' ? build(model, detail) : model;
    assert.ok(geo.indices.length >= 3, identity);
    assert.ok(
      geo.indices.every((index) => index * 8 < geo.vertices.length),
      identity,
    );
    for (let i = 0; i < geo.vertices.length; i++)
      if (i % 8 !== 6 && !Number.isFinite(geo.vertices[i]))
        assert.fail(identity + ' has a non-finite vertex');
  };
  for (let index = 0; index < realms.length; index++) {
    const name = realms[index];
    const { draws, env, targets } = frame(index, { inspect });
    light.add(JSON.stringify(env.mood.horizon));
    assert.ok(
      draws.some((d) => d.key === 'realm/frame/' + index),
      name,
    );
    assert.ok(
      draws.every((d) => !d.half),
      name,
    );
    assert.ok(draws.length > frame(index, { low: true }).draws.length, name);
    assert.notDeepEqual(draws, frame(index, { time: 9.624 }).draws, name);
    assert.ok(targets.length > 0, name);
    for (let target = 0; target < targets.length; target++) {
      const reaction = { target, age: 0.573 };
      const active = frame(index, { reaction, inspect });
      assert.notDeepEqual(draws, active.draws, name);
      const frozen = frame(index, { still: true });
      const feedback = frame(index, { still: true, reaction });
      assert.notDeepEqual(frozen.draws, feedback.draws, name);
    }
  }
  assert.equal(light.size, 6);
});

await test('Neighbour loading consumes the transferred mesh once, closes workers and ignores stale completions', () => {
  const jobs: Request[] = [];
  const workers: Worker[] = [];
  let closed = 0;
  const scenery = new Scenery(() => {
    const worker = {
      postMessage(job: Request) {
        jobs.push(job);
      },
      terminate() {
        closed++;
      },
    } as unknown as Worker;
    workers.push(worker);
    return worker;
  });
  const advance = (job: Request, worker: Worker) => {
    const data = bake(job);
    worker.onmessage!.call(worker, { data } as MessageEvent);
    return data;
  };
  const opts = { camp: true, scenery };
  frame(2, opts);
  frame(2, opts);
  assert.deepEqual(
    jobs.map((j) => j.index),
    [3, 1],
  );
  assert.equal(jobs[0].hero?.classId, ClassId.Arcanist);
  const grove = advance(jobs[0], workers[0]);
  advance(jobs[1], workers[0]);
  assert.equal(closed, 1);
  const large = grove.meshes.get('0realm/ruins');
  assert.ok(large);
  let imported = 0;
  const inspect: Stage['draw'] = (key, model) => {
    if (key === 'realm/ruins' && model === large) imported++;
  };
  for (const slide of [0.18, 0.47, 0.89]) frame(2, { ...opts, slide, inspect });
  assert.equal(imported, 1);
  assert.equal(jobs.length, 2);
  frame(3, { ...opts, cached: (key) => key === 'realm/frame/2' });
  assert.equal(jobs.length, 3);
  assert.equal(jobs[2].index, 4);
  scenery.dispose();
  assert.equal(closed, 2);
  frame(3, { ...opts, cached: (key) => key === 'realm/frame/2' });
  advance(jobs[2], workers[1]);
  const incoming: Stage['draw'] = (key, model) => {
    if (key === 'realm/frame/4') assert.equal(typeof model, 'function');
  };
  frame(3, { ...opts, slide: 0.4, inspect: incoming });
  scenery.dispose();
  assert.equal(closed, 3);
});

await test('A blocked scenery worker retains complete scenes, picking and crossing', () => {
  let attempts = 0;
  const scenery = new Scenery(() => {
    attempts++;
    throw Error('Workers blocked');
  });
  for (let index = 0; index < 6; index++) {
    const expected = frame(index);
    const actual = frame(index, { scenery });
    assert.deepEqual(actual.targets, expected.targets);
    assert.deepEqual(actual.draws, expected.draws);
    assert.equal(frame(index, { scenery, slide: 0.2 }).targets.length, 0);
  }
  assert.equal(attempts, 1);
});

await test('Projected secrets remain in the interactive area in both menus from portrait to 32:9', () => {
  const screens = [
    { width: 900, height: 1080 },
    { width: 960, height: 720 },
    { width: 1280, height: 720 },
    { width: 2520, height: 1080 },
    { width: 3840, height: 1080 },
    { width: 390, height: 844, preview: { x: 0, y: 61, width: 390, height: 359 } },
    { width: 844, height: 390, preview: { x: 342, y: 42, width: 461, height: 292 } },
  ];
  for (const screen of screens)
    for (const camp of [true, false])
      for (let index = 0; index < realms.length; index++) {
        const { targets } = frame(index, { ...screen, camp, x: -1, y: 1 });
        assert.ok(targets.length > 0, realms[index]);
        const area = screen.preview ?? { x: 0, y: 0, width: screen.width, height: screen.height };
        for (const target of targets) {
          const x = (target.x - area.x) / area.width;
          const y = (target.y - area.y) / area.height;
          if (camp && !screen.preview) {
            assert.ok(x > 0.31 && x < 0.69, 'clear both camp menus in ' + realms[index]);
          }
          assert.ok(
            x > 0.08 && x < 0.92 && y > 0.04 && y < 0.39,
            realms[index] + ' ' + JSON.stringify(target),
          );
          assert.ok(target.radius >= 20);
        }
      }
});

await test('Only outgoing and incoming geometry are masked, and lighting interpolates in both directions', () => {
  for (let index = 0; index < realms.length; index++) {
    const rest = frame(index);
    for (const sign of [-1, 1]) {
      const other = neighbor(index, sign);
      const end = frame(other);
      const mid = frame(index, { slide: sign * 0.5 });
      assert.equal(mid.targets.length, 0);
      assert.equal(mid.env.slide, sign * 0.5);
      assert.ok(mid.draws.every((d) => d.half === 'departing' || d.half === 'arriving'));
      const layers = mid.draws.filter((d) => d.key.startsWith('realm/frame/'));
      assert.deepEqual(
        layers.map((l) => [l.key, l.half]),
        [
          ['realm/frame/' + index, 'departing'],
          ['realm/frame/' + other, 'arriving'],
        ],
      );
      for (const field of ['ambient', 'horizon', 'zenith', 'fog', 'key', 'sun'] as const) {
        const expected = rest.env.mood[field].map((v, i) => (v + end.env.mood[field][i]) / 2);
        mid.env.mood[field].forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-6));
      }
    }
  }
});

await test('The Last Stand uses the selected hero, and repeated crossings reuse stable model names', () => {
  const selected = 'hero' + ClassId.Arcanist;
  const entrance = frame(5, { camp: true });
  assert.ok(entrance.draws.some((d) => d.key.startsWith(selected)));
  assert.equal(
    frame(5).draws.some((d) => d.key.startsWith(selected)),
    false,
  );
  const keys = new Set<string>();
  for (let cycle = 0; cycle < 6; cycle++) {
    const start = keys.size;
    for (let i = 0; i < realms.length; i++) {
      const { draws } = frame(i, { camp: true, slide: cycle % 2 ? 0.331 : -0.617, time: 8.1 + i });
      for (const d of draws) keys.add(d.key);
    }
    if (cycle >= 2) assert.equal(keys.size, start);
  }
  assert.ok(keys.size < 250);
});

await test('A rare visitor in the Void follows the local clock, and reduced motion suppresses it', () => {
  const watcher = (time: number, still = false, seed = 12) =>
    frame(4, { time, still, seed }).draws.some((d) => d.key === 'realm/watcher');
  const times = Array.from({ length: 58 }, (_, i) => i);
  const visits = times.filter((t) => watcher(t));
  assert.ok(visits.length >= 10 && visits.length <= 12);
  assert.deepEqual(
    times.filter((t) => watcher(t, true)),
    [],
  );
  assert.notDeepEqual(
    times.filter((t) => watcher(t, false, 2)),
    visits,
  );
});

await test('The distant valley stays behind the moving belfry when wrapping to the first landscape', () => {
  const box = { width: 640, height: 360, preview: { x: 290, y: 40, width: 338, height: 280 } };
  const rest = frame(0, box);
  const mid = frame(5, { ...box, slide: 0.458 });
  const drift = (key: string) => {
    const x = (draws: Capture[]) => draws.find((d) => d.key === key)!.pose[3];
    return Math.abs(x(mid.draws) - x(rest.draws));
  };
  const near = drift('realm/belfry');
  const far = drift('camp/valley');
  assert.ok(far > 0 && far < near * 0.4, JSON.stringify({ near, far }));
});
