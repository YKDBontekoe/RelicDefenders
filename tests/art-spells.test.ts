import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, encode } from '@msgpack/msgpack';
import { actor } from '../apps/client/render/actors/actors';
import { Director } from '../apps/client/render/core/camera';
import { AdaptiveQuality, budgets, intensity } from '../apps/client/render/core/combat-budget';
import { forms } from '../apps/client/render/core/combat-shapes';
import { EffectPass } from '../apps/client/render/core/effects';
import { DAY, type Environment, type Stage } from '../apps/client/render/core/pipeline';
import { ID, T, type M, type V } from '../apps/client/render/core/sculpt';
import { boundary, surfaceAt } from '../apps/client/render/core/surface-response';
import { applyDelta, delta, type Patch } from '../packages/contracts/patch';
import { impactOf } from '../packages/content/impact';
import { floorAt, layout, type Solid } from '../packages/content/layout';
import { initPhysics } from '../packages/sim';
import { cast } from '../packages/sim/abilities';
import { active, Arena } from '../packages/sim/arena';
import { addPlayer, changeHero } from '../packages/sim/party';
import { spellFrames, type CombatView } from './art/spells';
import { basicHero, config } from './sim.fixture';

await initPhysics();

function recorder() {
  const lens = new Director();
  const effects = new EffectPass();
  const pass = effects.combat;
  const rows: { key: string; m: M; color: number; alpha: number }[] = [];
  let lights = 0;
  let fields = 0;
  const stage: Stage = {
    draw(key, _model, m = ID, color = 0xffffff, alpha = 1) {
      assert.ok(m.every(Number.isFinite) && Number.isFinite(alpha) && Number.isFinite(color), key);
      rows.push({ key, m: [...m], color, alpha });
    },
    light(p, c, r, b = 1) {
      assert.ok([...p, c, r, b].every(Number.isFinite));
      lights++;
    },
    field() {
      fields++;
      return true;
    },
  };
  const env: Environment = { time: 0, camera: lens, dt: 1 / 30, mood: DAY, resolution: 1, low: false };
  function render(view: CombatView, width = 1280, height = 720, inside = false) {
    env.low = !!view.lowEffects;
    env.still = view.reducedMotion;
    const t = view.snapshot.tick;
    lens.update(view, width, height, env.dt);
    if (inside) lens.eye = [2, 0.87, -3.4];
    rows.length = lights = fields = 0;
    pass.begin(stage, lens, view, env, t);
    effects.draw(stage, lens, view, env, t, new Map(), new Map(), pass);
    const s = pass.stats,
      limit = budgets[s.quality];
    for (const key of [
      'instances',
      'lights',
      'particles',
      'debris',
      'triangles',
      'screen',
      'marks',
      'blasts',
      'draws',
    ] as const)
      assert.ok(s[key] <= limit[key], key + ' exceeded at ' + t);
    assert.ok(s.bufferBytes < limit.mib * 1024 * 1024);
    assert.equal(s.lights, lights);
    return { rows: rows.slice(), fields, stats: { ...s } };
  }
  return { render, pass, stage, env, lens };
}

await test('The moving first wave casts while firing and renders confirmed kills without touching the mission', () => {
  const views = spellFrames('battle');
  const start = views[0].snapshot;
  const last = views.at(-1)!.snapshot;
  assert.equal(last.tick - start.tick, views.length - 1);
  assert.ok(Math.abs(last.players[0].z - start.players[0].z) > 3);
  assert.ok(
    start.enemies.some((old) =>
      last.enemies.some((foe) => foe.id === old.id && Math.hypot(foe.x - old.x, foe.z - old.z) > 1),
    ),
  );
  const casts = views.filter(({ snapshot: s }) =>
    s.effects.some((f) => f.start === s.tick && f.kind === 'summon'),
  );
  assert.deepEqual(
    casts.map(({ snapshot: s }) => s.effects.find((f) => f.kind === 'summon')?.ability),
    [4, 5],
  );
  assert.ok(casts[1].snapshot.projectiles.length);
  assert.ok(casts[0].snapshot.effects.some((f) => f.kind === 'death' && f.owner === casts[0].me));
  const { render } = recorder();
  for (const view of casts) {
    const before = structuredClone(view.snapshot);
    assert.ok(render(view).rows.length);
    assert.deepEqual(view.snapshot, before);
  }
});

await test('The shared instance meshes are finite, prewarmable and have distinct stable keys', () => {
  assert.equal(new Set(forms.map((f) => f.key)).size, forms.length);
  for (const { mesh, key } of forms) {
    assert.equal(mesh.joints, 1, key);
    assert.ok(mesh.indices.length > 0 && mesh.indices.length % 3 === 0, key);
    assert.ok(
      mesh.indices.every((i) => i < mesh.vertices.length / 8),
      key,
    );
    assert.ok(
      mesh.vertices.every((v, i) => i % 8 === 6 || Number.isFinite(v)),
      key,
    );
  }
  const m = T(4, -2, 7, 0.93, 0.78, 1.3, 1.12, 2, 2);
  assert.deepEqual(T(0, 0, 0, 0, 0, 0, 1, 1, 1, m), ID);
});

await test('Arcanist silhouettes survive low detail, reduced motion and a mid-effect join', () => {
  for (const [id, t, key] of [
    [4, 7, 'frost'],
    [5, 3, 'arc'],
    [6, 4, 'sunstone'],
    [7, 22, 'eclipse'],
    [25, 20, 'cinder'],
    [25, 26, 'flame'],
  ] as const) {
    const view = spellFrames('spell' + id)[8 + t];
    for (const changes of [
      {},
      { lowEffects: true },
      { reducedMotion: true },
      { effectQuality: 'medium' as const },
    ]) {
      const current = { ...view, ...changes };
      const snapshot = structuredClone(view.snapshot);
      const { rows, stats } = recorder().render(current);
      assert.ok(
        rows.some(
          (r) => r.key === (key === 'cinder' && !current.reducedMotion ? 'falling star' : 'vfx/' + key),
        ),
        JSON.stringify({ id, t, changes, key }),
      );
      assert.ok(!rows.some((r) => r.key.startsWith('band') || r.key === 'burst' || r.key === 'decal'));
      if (current.reducedMotion) assert.equal(stats.lights, 0);
      assert.deepEqual(view.snapshot, snapshot);
    }
  }
});

await test('Chain links, beam width and the 22-tick meteor delay survive snapshot deltas', () => {
  for (const id of [4, 5, 6, 7, 25]) {
    const frames = spellFrames('spell' + id);
    const release = frames[8].snapshot;
    const root = release.effects.find((f) => f.kind === 'summon')!;
    assert.equal(root.ultimate ?? root.ability, id);
    assert.equal(root.casterSlot, 0);
    const children = release.effects.filter((f) => f.cast === root.id);
    assert.ok(children.length);
    assert.ok(children.every((f) => f.owner === root.owner && (f.ultimate ?? f.ability) === id));
    if (id === 5) {
      assert.ok(root.to);
      assert.equal(children.length, 7);
      assert.ok(children.every((f) => f.kind === 'bolt' && f.to));
    }
    if (id === 6) assert.equal(children[0].width, 2.4);
    if (id === 25) {
      assert.ok(!frames[29].snapshot.effects.some((f) => f.kind === 'explosion' && f.ultimate === 25));
      const meteor = frames[30].snapshot.effects.find((f) => f.kind === 'explosion' && f.ultimate === 25)!;
      assert.equal(meteor.start - root.start, 22);
      assert.equal(meteor.cast, root.id);
      assert.equal(meteor.radius, 10);
      assert.equal(meteor.x, children[0].x);
      assert.equal(meteor.z, children[0].z);
    }
    for (let i = 8; i < frames.length; i += 2) {
      const a = frames[i - 2].snapshot,
        b = frames[i].snapshot;
      const patch = decode(encode(delta(a, b))) as Patch;
      const result = applyDelta(a, patch)!;
      // Wire encoding normalizes optional absent fields and -0.
      assert.deepEqual(encode(result.effects), encode(b.effects));
      assert.equal(applyDelta(result, patch), null);
    }
  }
});

await test('Rejected and interrupted spells do not predict hits or leave a pending explosion', () => {
  const a = new Arena(config());
  try {
    const player = addPlayer(a, 'mage', 'Mage', [basicHero(1), basicHero(0)]);
    a.world.phase = 'combat';
    a.world.effects.length = 0;
    active(player).charge = 0;
    assert.ok(cast(a, player, 4));
    assert.equal(a.world.effects.length, 0);
    active(player).charge = 100;
    assert.equal(cast(a, player, 4), null);
    const mark = a.world.effects.find((f) => f.ultimate === 25 && f.kind === 'mark')!;
    assert.ok(mark.cast);
    const before = a.world.effects.length;
    assert.ok(cast(a, player, 4));
    assert.equal(a.world.effects.length, before);
    assert.equal(changeHero(a, player, 1), null);
    player.view.z += 3;
    a.world.tick += 22;
    const view: CombatView = { mode: 'mission', snapshot: a.world, me: 'mage' };
    const { render } = recorder();
    const waiting = render(view);
    assert.equal(waiting.stats.blasts, 0);
    for (const { run } of a.delayed) run();
    const explosion = a.world.effects.find((f) => f.kind === 'explosion' && f.ultimate === 25)!;
    assert.equal(explosion.cast, mark.cast);
    assert.equal(explosion.z, mark.z);
    const detached = structuredClone(view);
    detached.snapshot.players = [];
    const first = render(detached).rows.filter((r) => r.key.startsWith('vfx/'));
    detached.snapshot.effects.push({ ...explosion });
    detached.snapshot.effects.reverse();
    const second = render(detached).rows.filter((r) => r.key.startsWith('vfx/'));
    assert.deepEqual(first, second);
    detached.snapshot.tick = explosion.end + 150;
    assert.equal(render(detached).rows.length, 0);
    detached.snapshot.tick = explosion.start + 1;
    assert.equal(render(detached).stats.blasts, 0);
  } finally {
    a.dispose();
  }
});

await test('A lost impact delta waits for a new baseline and resumes at its current age', () => {
  const frames = spellFrames('spell25');
  const at = (tick: number) => frames[8 + tick];
  const patch = (t: number) => decode(encode(delta(at(t - 2).snapshot, at(t).snapshot))) as Patch;
  const before = at(20);
  const peer = recorder();
  assert.equal(peer.render(before).stats.blasts, 0);
  // The missing tick 22 contains the impact. A subsequent index patch
  // cannot safely be applied on top of the older pre-impact snapshot.
  assert.equal(applyDelta(before.snapshot, patch(24)), null);
  const baseline = decode(encode(at(26).snapshot)) as CombatView['snapshot'];
  assert.equal(applyDelta(baseline, patch(22)), null);
  const late = peer.render({ ...before, snapshot: baseline });
  const present = recorder().render(at(26));
  assert.equal(late.stats.blasts, 1);
  assert.deepEqual(late.rows, present.rows);
  const next = applyDelta(baseline, patch(28))!;
  assert.equal(next.tick, at(28).snapshot.tick);
  assert.equal(applyDelta(next, patch(28)), null);
  const missing = structuredClone(at(26));
  for (const f of missing.snapshot.effects) {
    delete f.ultimate;
    delete f.ability;
    delete f.cast;
    delete f.heading;
  }
  assert.equal(recorder().render(missing).stats.blasts, 1);
  const end = baseline.effects.find((f) => f.kind === 'explosion' && f.ultimate === 25)!.end;
  assert.equal(peer.render(at(end - at(0).snapshot.tick)).stats.blasts, 0);
});

await test('Companion commands retain their original pet and slot when the owner switches', () => {
  for (let id = 0; id < 15; id++) {
    const arena = new Arena(config());
    try {
      const current = basicHero(1),
        next = basicHero(3);
      current.pet = { id, stage: 1, rare: false, accessory: 0 };
      next.pet = { id: (id + 1) % 15, stage: 1, rare: false, accessory: 0 };
      const owner = addPlayer(arena, 'mage', 'Mage', [current, next]);
      arena.world.phase = 'combat';
      arena.world.effects.length = 0;
      if (id === 0) {
        for (let i = 0; i < 220; i++) arena.fx('spark', owner.view, 1, 6);
      }
      assert.equal(cast(arena, owner, 5), null);
      const root = arena.world.effects.find((f) => f.kind === 'summon' && f.owner === owner.view.id)!;
      assert.equal(root.pet, id);
      assert.equal(root.ability, undefined);
      if (id === 0) {
        const beam = arena.world.effects.find((f) => f.kind === 'beam')!;
        assert.equal(beam.pet, id);
        assert.equal(beam.cast, root.id);
      }
      assert.ok(cast(arena, owner, 5));
      assert.equal(changeHero(arena, owner, 1), null);
      assert.equal(root.casterSlot, 0);
      assert.notEqual(active(owner).pet, root.pet);
      assert.equal(arena.world.effects.filter((f) => f.kind === 'summon' && f.pet === id).length, 1);
    } finally {
      arena.dispose();
    }
  }
});

await test('Both firing modes of all 15 weapons use the confirmed action and impact tick', () => {
  const identity = [
    'spark',
    'glint',
    'fracture',
    'spark',
    'flame',
    'leaf',
    'splinter',
    'rune',
    'arc',
    'sunstone',
    'vortex',
    'rune',
    'splinter',
    'sunstone',
    'drop',
  ];
  for (const [weapon, primary] of identity.entries())
    for (const mode of ['', 'alt']) {
      const key = 'weapon' + weapon + mode;
      const frames = spellFrames(key);
      const block = mode && weapon === 13;
      const index = frames.findIndex((v) =>
        v.snapshot.effects.some((f) =>
          block ? f.weapon === 13 && f.kind === 'shield' : impactOf(f)?.weapon === weapon,
        ),
      );
      assert.ok(index >= 8, key);
      const impact = frames[index].snapshot.effects.find(
        (f) => f.kind === 'explosion' && f.weapon === weapon,
      );
      const explosive =
        [4, 14].includes(weapon) || (weapon === 7 && !mode) || (!!mode && [1, 6, 8].includes(weapon));
      assert.equal(!!impact, explosive, key);
      if (impact) {
        assert.equal(impact.start, 92 + index);
        assert.equal(impact.owner, frames[index].me);
        assert.ok(impact.heading != null && impact.heading >= 0 && impact.heading < 256);
        assert.ok(impact.radius > 0);
        assert.ok(!frames[index - 1].snapshot.effects.some((f) => f.id === impact.id));
      }
      const { render } = recorder();
      const { rows } = render(frames[index + 2]);
      const tag = explosive && [1, 6].includes(weapon) ? 'flame' : primary;
      assert.ok(
        rows.some((row) => row.key === 'vfx/' + tag),
        key + ' missing ' + tag,
      );
      const later = render(frames.at(-1)!);
      assert.ok(
        later.rows.every((row) => row.key === 'vfx/scorch'),
        key,
      );
    }
});

await test('Sustained overlapping casts keep enemy warnings outside the cosmetic limits', () => {
  for (const scene of ['battery', 'stars', 'mixed', 'crowd', 'crowdstill']) {
    const frames = spellFrames(scene);
    if (scene === 'stars') {
      const strikes = frames[30].snapshot.effects.filter((f) => f.kind === 'explosion' && f.ultimate === 25);
      assert.equal(strikes.length, 8);
      assert.equal(new Set(strikes.map((f) => f.cast)).size, 8);
    }
    if (scene === 'mixed') {
      const casts = frames[8].snapshot.effects.filter((f) => f.kind === 'summon');
      assert.equal(casts.length, 8);
      assert.equal(new Set(casts.map((f) => f.ultimate)).size, 6);
    }
    if (scene === 'battery') {
      const strikes = new Set(
        frames.flatMap((v) =>
          v.snapshot.effects.filter((f) => f.ultimate === 26 && f.kind === 'explosion').map((f) => f.id),
        ),
      );
      assert.equal(strikes.size, 96);
    }
    const { render } = recorder();
    for (let i = 8; i < frames.length; i += 2) {
      const quality = (['high', 'medium', 'low'] as const)[(i / 2) % 3];
      const view = { ...frames[i], effectQuality: quality };
      const result = render(view, i % 4 ? 375 : 1366, i % 4 ? 667 : 768, i % 6 === 0);
      assert.equal(result.stats.quality, quality);
      if (view.snapshot.tick < 160)
        assert.ok(result.fields > 0 || result.rows.some((r) => r.key.startsWith('band')));
    }
  }
});

await test('Only identical, simultaneous landing sites share a falling meteor', () => {
  const view = spellFrames('stars')[8 + 19];
  const { render } = recorder();
  const bodies = () => render(view).rows.filter((row) => row.key === 'falling star');
  const group = view.snapshot.effects.filter((f) => f.kind === 'mark' && f.ultimate === 25);
  assert.equal(group.length, 8);
  assert.equal(bodies().length, 1);
  group[0].x += 2.5;
  assert.equal(bodies().length, 2);
  group[0].x = group[1].x;
  group[0].start++;
  group[0].end++;
  assert.equal(bodies().length, 2);
  group[0].start--;
  group[0].end--;
  group[0].radius++;
  assert.equal(bodies().length, 2);
});

await test('Airburst edges use the true sphere section and leave no floor marks across open air', () => {
  const view = spellFrames('weapon4')[16];
  const f = view.snapshot.effects.find((f) => f.kind === 'explosion' && f.weapon === 4)!;
  f.y = 2;
  f.radius = 3;
  view.snapshot.effects = [f];
  const { render } = recorder();
  const first = render(view);
  const edges = first.rows.filter((r) => r.key === 'vfx/boundary');
  assert.ok(edges.length > 6);
  for (const { m } of edges) {
    const distance = Math.hypot(m[3] - f.x, m[7] - 0.036 - f.y, m[11] - f.z);
    assert.ok(Math.abs(distance - f.radius) < 0.07);
  }
  f.y = 5;
  view.snapshot.tick++;
  const second = render(view).rows;
  assert.ok(!second.some((r) => ['vfx/boundary', 'vfx/scorch', 'vfx/fracture'].includes(r.key)));
});

await test('Reused range strokes follow the camera, preset, fade and moving decks', () => {
  const { stage, pass, env, lens } = recorder();
  const view = spellFrames('spell4')[8];
  const lines: { y: number; alpha: number }[] = [];
  stage.draw = (key, _model, world, _color, alpha) => {
    if (key === 'vfx/boundary') lines.push({ y: world![7], alpha: alpha! });
  };
  lens.width = 1280;
  lens.height = 720;
  lens.eye = [0, 2, -14];
  lens.layout = layout(0);
  lens.layout.solids = [];
  lens.layout.water = [];
  function draw(strength = 0.8, y = 0) {
    lines.length = 0;
    pass.begin(stage, lens, view, env, view.snapshot.tick);
    boundary(pass, [0, y, 0], 5, 0xffffff, strength);
    pass.finish();
    return lines.slice();
  }
  const bright = draw();
  assert.equal(bright.length, 24);
  assert.equal(draw(0.4)[0].alpha, bright[0].alpha * 0.5);
  lens.forward = [0, 0, -1];
  assert.equal(draw().length, 0);
  lens.forward = [0, 0, 1];
  env.low = true;
  assert.equal(draw().length, 12);
  env.low = false;
  assert.deepEqual(draw(), bright);
  view.snapshot.map = 8;
  const platform: Solid = { kind: 'lift', x: 0, y: 0.9, z: 0, w: 16, d: 16, h: 0.2 };
  lens.layout.solids = [platform];
  const bottom = draw(1, 1.1);
  platform.y += 0.25;
  const top = draw(1, 1.1);
  assert.equal(bottom.length, 24);
  assert.equal(top.length, bottom.length);
  assert.ok(top.every((stroke, i) => Math.abs(stroke.y - bottom[i].y - 0.25) < 1e-6));
});

await test('Sightline protection has a fixed size, reserves the target and resets on the next frame', () => {
  const view = spellFrames('spell25')[34];
  const { render, pass, env, lens } = recorder();
  for (const lowEffects of [false, true]) {
    render({ ...view, lowEffects });
    const data = env.sightlines!;
    assert.equal(data[0], 0);
    for (let i = 0; i < 64; i++) pass.protect(1.7, 1.3, -4 + i * 0.1, 0.65, false);
    pass.protect(2, 1, -2, 0.9, true);
    pass.protect(...lens.eye, 1, true);
    assert.equal(data[0], lowEffects ? 4 : 8);
    const depth = lens.project(2, 1, -2).depth;
    assert.ok(data.some((x, i) => i > 4 && i % 4 === 2 && Math.abs(x - depth - 0.28) < 1e-4));
    assert.ok(data.every(Number.isFinite));
  }
});

await test('The frame controller drops on sustained pressure and needs longer headroom to recover', () => {
  const quality = new AdaptiveQuality();
  let q = quality.sample(0.016, 0.1, 10, true);
  for (let i = 0; i < 55; i++) q = quality.sample(0.033, 1.6, 28, true);
  assert.equal(q, 'medium');
  for (let i = 0; i < 55; i++) q = quality.sample(0.033, 1.6, 28, true);
  assert.equal(q, 'low');
  for (let i = 0; i < 240; i++) q = quality.sample(1 / 60, 0.12, 10, true);
  assert.equal(q, 'low');
  for (let i = 0; i < 90; i++) q = quality.sample(1 / 60, 0.12, 10, true);
  assert.equal(q, 'medium');
  for (let i = 0; i < 370; i++) q = quality.sample(1 / 60, 0.12, 10, true);
  assert.equal(q, 'high');
});

await test('A prolonged slow wave can recover from low without stepping outside the quality presets', () => {
  for (const touch of [false, true]) {
    const quality = new AdaptiveQuality();
    for (let i = 0; i < 1000; i++) quality.sample(0.05, 3, 44, touch);
    assert.equal(quality.sample(0.05, 3, 44, touch), 'low');
    for (let i = 0; i < 300; i++) quality.sample(1 / 60, 0.1, 10, touch);
    assert.equal(quality.sample(1 / 60, 0.1, 10, touch), 'medium');
    for (let i = 0; i < 3000; i++) quality.sample(1 / 60, 0.1, 10, touch);
    assert.equal(quality.sample(1 / 60, 0.1, 10, touch), 'high');
    for (let i = 0; i < 21; i++) quality.sample(0.05, 3, 44, touch);
    assert.equal(quality.sample(0.05, 3, 44, touch), 'medium');
  }
});

await test('Source hierarchy, visibility and translated poses stay independent of gameplay', () => {
  const f = spellFrames('spell25')[8].snapshot.effects[0];
  const base = { ...f, ability: undefined, ultimate: undefined, owner: 'self' };
  assert.deepEqual(
    [
      intensity({ ...base, tower: 0 }, 'self'),
      intensity(base, 'peer'),
      intensity({ ...base, pet: 0 }, 'self'),
      intensity(base, 'self'),
      intensity({ ...base, ability: 4 }, 'peer'),
      intensity({ ...base, ability: 4 }, 'self'),
      intensity({ ...base, ultimate: 25 }, 'peer'),
      intensity({ ...base, ultimate: 25 }, 'self'),
    ],
    [0.15, 0.25, 0.35, 0.5, 0.55, 0.75, 0.8, 1],
  );
  const { stage } = recorder();
  const pose = (progress?: number, dodge = false) =>
    actor(
      stage,
      T(2, 0, -10),
      { classId: 1, weapon: 7 },
      {
        battle: true,
        speed: 2.1,
        dodge,
        time: 2,
        cast: progress == null ? undefined : { ability: 25, progress },
      },
    );
  assert.deepEqual(pose(0), pose());
  assert.deepEqual(pose(0.4, true), pose(undefined, true));
  assert.ok(pose(0.36).palm[1] > pose().palm[1] + 0.29);
  assert.ok(Math.abs(pose(1).palm[1] - pose().palm[1]) < 1e-5);
});

await test('All five gestures blend back into a moving shot without changing the sightline', () => {
  const { stage } = recorder();
  for (const weapon of [7, 8, 2]) {
    const hero = { classId: 1, weapon };
    const shot = {
      time: 3,
      battle: true,
      speed: 4.3,
      step: 0.41,
      sidestep: 0.66,
      pitch: -0.17,
      aim: true,
      strike: 0.34,
      kick: 0.61,
    };
    const root = T(0, 0, -12);
    const held = actor(stage, root, hero, shot);
    const palms = new Set<string>();
    for (const ability of [4, 5, 6, 7, 25]) {
      const current = (progress: number) =>
        actor(stage, root, hero, { ...shot, cast: { ability, progress } });
      assert.deepEqual(current(0), held);
      const active = current(0.35);
      palms.add(active.palm.map((n) => n.toFixed(3)).join('/'));
      assert.ok(active.weaponPose.every(Number.isFinite));
      const after = current(1);
      for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs(after.muzzle[i] - held.muzzle[i]) < 1e-5);
        assert.ok(Math.abs(after.palm[i] - held.palm[i]) < 1e-5);
      }
      for (const action of [{ reload: 0.31 }, { block: true }, { slide: true }]) {
        const base = { ...shot, ...action };
        assert.deepEqual(
          actor(stage, root, hero, { ...base, cast: { ability, progress: 0.35 } }),
          actor(stage, root, hero, base),
        );
      }
    }
    if (weapon === 7 || weapon === 8) assert.equal(palms.size, 5);
  }
  const view = spellFrames('spell25')[12];
  const clean = structuredClone(view);
  clean.snapshot.effects.length = 0;
  const castCamera = new Director(),
    idleCamera = new Director();
  castCamera.update(view, 1280, 720, 1 / 60);
  idleCamera.update(clean, 1280, 720, 1 / 60);
  assert.deepEqual(castCamera.forward, idleCamera.forward);
  assert.deepEqual(castCamera.eye, idleCamera.eye);
  assert.equal(castCamera.fov, idleCamera.fov);
});

await test('Surface materials and normals follow grades, bridges, walls, water and open air', () => {
  const scene = layout(0, 256);
  const ramp: Solid = {
    kind: 'ramp',
    x: 1,
    y: 0,
    z: 0,
    w: 4,
    d: 2,
    h: 2,
    grade: { axis: 'x', low: 2, high: 0 },
  };
  scene.solids = [ramp];
  scene.water = [];
  scene.cutouts = [];
  const h = floorAt(ramp, 1, 0);
  const hit = surfaceAt(scene, 0, 1, h, 0);
  assert.equal(hit.type, 'stone');
  assert.ok(hit.normal[0] > 0.4);
  assert.ok(Math.abs(Math.hypot(...hit.normal) - 1) < 1e-6);
  assert.equal(surfaceAt(scene, 0, 1, h + 1.25, 0).supported, false);
  for (const [kind, map, type] of [
    ['bridge', 1, 'wood'],
    ['ice', 4, 'snow'],
    ['lift', 8, 'metal'],
  ] as const) {
    scene.solids = [{ ...ramp, kind, grade: undefined }];
    assert.equal(surfaceAt(scene, map, 1, 2, 0).type, type);
    assert.deepEqual(surfaceAt(scene, map, 3, 1, 0).normal, [1, 0, 0] as V);
  }
  scene.solids = [];
  scene.water = [{ x: 1, z: 0, d: 2, w: 2, y: 0.22 }];
  assert.equal(surfaceAt(scene, 0, 1, 0.22, 0).type, 'water');
  const field = { ...scene, water: [], lanes: [], facilities: [], objectives: [] };
  for (const [map, type] of [
    [0, 'grass'],
    [2, 'sand'],
    [88, 'generic'],
  ] as const)
    assert.equal(surfaceAt(field, map, 14, 0, 15).type, type);
});
