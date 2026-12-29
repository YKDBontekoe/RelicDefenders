import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, encode } from '@msgpack/msgpack';
import { actor } from '../apps/client/render/actors/actors';
import { ImpactRoll } from '../apps/client/render/core/combat-feedback';
import { Director } from '../apps/client/render/core/camera';
import { T } from '../apps/client/render/core/sculpt';
import { applyDelta, delta, type Patch } from '../packages/contracts/patch';
import { abilities, classes, enemyShape, pets } from '../packages/content';
import { initPhysics } from '../packages/sim';
import { Arena } from '../packages/sim/arena';
import { enqueue, readInput } from '../packages/sim/input';
import { addPlayer, changeHero } from '../packages/sim/party';
import { moves, assignCasts, replaySockets, spellFrames, type CombatView } from './art/spells';
import { recorder } from './art/spell-recorder';
import { basicHero, config } from './sim.fixture';

await initPhysics();

await test('Harvest never sweeps a blade across the camera at near or normal follow distance', () => {
  const frames = spellFrames('spell19');
  for (const distance of [1.8, 4.7]) {
    const harness = recorder();
    for (const frame of frames.slice(9, 24)) {
      const attack = sample({ ...frame, distance }, harness);
      const cuts = attack.rows.filter((r) => r.key === 'vfx/sickle');
      assert.ok(cuts.length);
      for (const { m } of cuts) {
        const depth = harness.pass.visibleDepth(m[3], m[7], m[11], 1.4);
        const radius = Math.hypot(m[0], m[4], m[8]);
        assert.ok(radius < depth * 0.25);
      }
    }
  }
});

await test('Earthsplitter opens a staggered lane with grounded crests on both sides of the actual attack', () => {
  const v = spellFrames('spell3')[15];
  const beam = v.snapshot.effects.find((f) => f.kind === 'beam')!;
  const dx = beam.to!.x - beam.x,
    dz = beam.to!.z - beam.z;
  const length = Math.hypot(dx, dz);
  for (const lowEffects of [true, false]) {
    const teeth = sample({ ...v, lowEffects }).rows.filter((q) => q.key === 'vfx/stone fang');
    const sides = new Set<number>();
    for (const { m } of teeth) {
      const x = m[3] - beam.x,
        z = m[11] - beam.z;
      const u = (x * dx + z * dz) / length,
        lateral = (x * dz - z * dx) / length;
      assert.ok(u > 0 && u < length);
      assert.ok(Math.abs(lateral) > 1 && Math.abs(lateral) < beam.width!);
      sides.add(Math.sign(lateral));
    }
    assert.equal(sides.size, 2);
  }
});

await test('Split Shot renders one bow flourish and seven authoritative traces, including duplicates in a packet', () => {
  const v = spellFrames('spell12')[9];
  const shots = v.snapshot.effects.filter((f) => f.kind === 'shot');
  assert.equal(shots.length, 7);
  const { rows } = sample(v);
  const arcs = rows.filter((q) => q.key === 'vfx/arc');
  assert.equal(rows.filter((q) => q.key === 'vfx/pinion').length, 7);
  for (const f of shots) {
    const point = f.to!;
    assert.ok(
      arcs.some(
        (q) =>
          Math.hypot(point.x - q.m[3] - q.m[1], point.y - q.m[7] - q.m[5], point.z - q.m[11] - q.m[9]) <
          0.0001,
      ),
    );
  }
  v.snapshot.effects.push(...structuredClone(shots));
  assert.deepEqual(sample(v).rows, rows);
});

await test('Crowded targets leave the Rift Ray, Owl and Quarry silhouettes above the Brute', () => {
  for (const [key, shape] of [
    ['pet14', 'vfx/eclipse'],
    ['pet1', 'vfx/quarry'],
    ['spell14', 'vfx/quarry'],
  ] as const) {
    const v = spellFrames(key)[14];
    const target = v.snapshot.enemies[0];
    const height = target.y + enemyShape(target).height;
    for (const quiet of [false, true]) {
      const { rows } = sample({
        ...v,
        lowEffects: quiet,
        reducedMotion: quiet,
        particleDensity: quiet ? 0 : 1,
      });
      const cue = rows.find((q) => q.key === shape)!;
      assert.ok(cue.m[7] > height, key + ' was obscured');
      assert.ok(Math.hypot(cue.m[3] - target.x, cue.m[11] - target.z) < 0.001);
    }
  }
});

await test('Persistent marks use the individual target height below the health label at every preset', () => {
  const v = spellFrames('spell14')[40];
  const s = v.snapshot;
  for (const lowEffects of [false, true]) {
    const { rows } = sample({ ...v, lowEffects });
    const marks = rows.filter((q) => q.key === 'vfx/quarry');
    assert.ok(marks.length >= 2);
    for (const { m } of marks) {
      const target = s.enemies.find((e) => e.x === m[3] && e.z === m[11])!;
      const lift = m[7] - target.y - enemyShape(target).height;
      assert.ok(lift > 0 && lift + 0.34 * m[5] < 0.31, 'mark should sit between head and health label');
    }
  }
});

await test('The Lynx leaves three separate claw cuts across the near face of the enemy pack', () => {
  const view = spellFrames('pet12')[14];
  const target = view.snapshot.enemies[0];
  const harness = recorder();
  for (const lowEffects of [false, true]) {
    const { rows } = sample({ ...view, lowEffects, particleDensity: 0 }, harness);
    const claws = rows.filter((q) => q.key === 'vfx/arc');
    assert.equal(claws.length, 3);
    const { forward, right } = harness.lens;
    const offsets = claws
      .map(({ m }) => {
        const dx = m[3] - target.x,
          dz = m[11] - target.z;
        assert.ok(dx * forward[0] + dz * forward[2] < -enemyShape(target).radius);
        assert.ok(m[7] + m[5] > target.y + enemyShape(target).height);
        return dx * right[0] + dz * right[2];
      })
      .sort((a, b) => a - b);
    assert.ok(offsets[0] < -0.5 && Math.abs(offsets[1]) < 0.01 && offsets[2] > 0.5);
  }
});

await test('Tide Otter crests clear the pack and settle into persistent ripples with or without motion', () => {
  const views = spellFrames('pet11');
  for (const reducedMotion of [false, true]) {
    const settings = { reducedMotion, particleDensity: 0 };
    const crests = sample({ ...views[20], ...settings }).rows.filter((r) => r.key === 'vfx/splash');
    assert.ok(crests.length >= 4);
    assert.ok(crests.every(({ m }) => m[7] + m[5] > 1.8));
    const pool = sample({ ...views[38], ...settings }).rows;
    assert.ok(pool.some((r) => r.key === 'vfx/foam'));
    assert.ok(!pool.some((r) => r.key === 'vfx/splash'));
  }
});

await test('Only visible live marks and roots persist after the original burst and through a new viewer baseline', () => {
  for (const [key, shape, status] of [
    ['spell13', 'briar', 'rootedUntil'],
    ['spell14', 'quarry', 'markedUntil'],
  ] as const) {
    const frames = spellFrames(key);
    const v = frames[40];
    const s = v.snapshot;
    assert.equal(
      s.effects.some((f) => f.ability != null),
      false,
    );
    assert.ok(s[status] && Object.values(s[status]).some((t) => t > s.tick));
    const baseline = decode(encode(s)) as CombatView['snapshot'];
    const has = (frame: CombatView['snapshot']) =>
      sample({ ...v, snapshot: frame }).rows.some((q) => q.key === 'vfx/' + shape);
    assert.ok(has(baseline));
    for (const e of s.enemies) e.hidden = true;
    assert.ok(!has(s));
    baseline.tick = Math.max(...Object.values(baseline[status]!));
    assert.ok(!has(baseline));
  }
});

// A shape signature has to survive at Low with both optional particles
// and flash turned off. Color, camera movement and light do not count.
const silhouettes = {
  spell: [
    'kite shield/fracture',
    'kite shield',
    'war horn',
    'stone fang',
    'frost',
    'arc',
    'sunstone',
    'eclipse',
    'charge/flame',
    'spanner',
    'clockwork',
    'charge/arc',
    'pinion/arc',
    'briar',
    'quarry',
    'pinion/frost',
    'heart/drop/arc',
    'wraith',
    'frost/wraith',
    'sickle',
    'flask/splash',
    'flask/flame',
    'splash/vortex',
    'petal/mending',
    'battlement',
    'frost',
    'clockwork/charge',
    'sail/pinion',
    'wraith',
    'rune',
  ],
  pet: [
    'flame/arc',
    'quarry/clockwork',
    'vortex/sunstone',
    'stone fang/kite shield',
    'sail/flame',
    'drop/kite shield',
    'arc',
    'doubloon',
    'briar/mending',
    'clockwork',
    'sail/rune',
    'splash/foam',
    'flame/arc',
    'pinion/frost',
    'eclipse/sail',
  ],
  move: ['pinion/arc', 'clockwork', 'sail', 'grapnel/arc', 'sunstone/arc', 'rune'],
};
function sample(view: CombatView, harness = recorder()) {
  const sockets = replaySockets(view);
  assignCasts(sockets, view);
  return harness.render(view, 1280, 720, false, sockets);
}
await test('Ignitable gas has a persistent body and a terrain edge at its horizontal trigger radius', () => {
  const view = spellFrames('weapon4')[3];
  const { snapshot } = view;
  const f = {
    id: 501,
    kind: 'gas' as const,
    x: 2,
    y: 1.6,
    z: -3.4,
    radius: 3.8,
    element: 4,
    hostile: false,
    start: snapshot.tick - 30,
    end: snapshot.tick + 100,
  };
  snapshot.effects = [f];
  for (const quiet of [false, true]) {
    const scene = { ...view, lowEffects: quiet, reducedMotion: quiet, particleDensity: quiet ? 0 : 1 };
    const { rows } = sample(scene);
    assert.ok(rows.some((row) => row.key === 'vfx/bubbles'));
    if (!quiet) assert.ok(rows.some((row) => row.key === 'vfx/drop'));
    const marks = rows.filter((row) => row.key === 'vfx/boundary');
    assert.ok(marks.length >= 6);
    for (const { m } of marks) assert.ok(Math.abs(Math.hypot(m[3] - f.x, m[11] - f.z) - f.radius) < 0.001);
    snapshot.effects.push({ ...f });
    assert.deepEqual(sample(scene).rows, rows);
    snapshot.effects.pop();
  }
  snapshot.effects = [{ ...f, tower: 10 }];
  const vent = sample(view).rows.filter((row) => row.key === 'vfx/boundary');
  assert.ok(vent.length >= 6);
  for (const { m } of vent)
    assert.ok(Math.abs(Math.hypot(m[3] - f.x, m[7] - 0.036 - f.y, m[11] - f.z) - f.radius) < 0.07);
  snapshot.tick = f.end;
  assert.equal(sample(view).rows.length, 0);
});

await test('Simultaneous ignition replaces the active gas on the authoritative tick and shares the blast', () => {
  const frames = spellFrames('ignition');
  const at = frames.findIndex((v) => v.snapshot.effects.some((f) => f.cueKind === 'ignited'));
  assert.ok(at > 0);
  const clouds = frames[at - 1].snapshot.effects.filter((f) => f.kind === 'gas');
  assert.ok(clouds.length >= 4);
  const view = frames[at];
  const ignited = view.snapshot.effects.filter((f) => f.cueKind === 'ignited');
  assert.equal(ignited.length, clouds.length);
  assert.ok(!view.snapshot.effects.some((f) => f.kind === 'gas'));
  for (const quiet of [false, true]) {
    const harness = recorder();
    const settings = { lowEffects: quiet, reducedMotion: quiet, particleDensity: quiet ? 0 : 1 };
    const before = sample({ ...frames[at - 1], ...settings }, harness);
    const marker = before.rows.filter((r) => r.key === 'vfx/bubbles');
    const brute = view.snapshot.enemies[0];
    const head = brute.y + enemyShape(brute).height;
    // The persistent cloud starts at the enemy's feet. Its upper bubbles
    // must clear the tall front row even without any optional fog.
    assert.ok(marker.some(({ m }) => m[7] > head && Math.hypot(m[3] - brute.x, m[11] - brute.z) < 0.001));
    for (const f of clouds) assert.ok(marker.some(({ m }) => Math.hypot(m[3] - f.x, m[11] - f.z) < 0.001));
    const { rows, stats, fields } = sample({ ...view, ...settings }, harness);
    assert.ok(!rows.some((r) => r.key === 'vfx/drop' || r.key === 'vfx/bubbles'));
    assert.equal(harness.pass.bursts, ignited.length + 1);
    assert.ok(fields > 0);
    assert.ok(stats.blasts <= 1);
    const fire = rows.filter((q) => q.key === 'vfx/flame');
    for (const f of ignited) assert.ok(fire.some(({ m }) => Math.hypot(m[3] - f.x, m[11] - f.z) < 0.6));
  }
});

await test('A dense elemental chain keeps its confirmed positions and warning without repeated flares', () => {
  const view = spellFrames('crowd')[11];
  const { snapshot } = view;
  const warning = snapshot.effects.find((f) => f.kind === 'warn')!;
  const hits = Array.from({ length: 64 }, (_, index) => ({
    id: 1000 + index,
    kind: 'shock' as const,
    cueKind: 'corrosion' as const,
    hostile: false,
    x: 2 + ((index % 8) - 4) * 0.46,
    y: 1.37,
    z: -3.4 + Math.floor(index / 8) * 0.43,
    start: snapshot.tick - 4,
    end: snapshot.tick + 14,
    radius: 2.25,
    element: 4,
    owner: view.me,
  }));
  snapshot.effects = [warning, ...hits];
  for (const quiet of [false, true]) {
    const scene = { ...view, lowEffects: quiet, reducedMotion: quiet, particleDensity: quiet ? 0 : 1 };
    const { rows, fields } = sample(scene);
    assert.ok(fields > 0);
    const drops = rows.filter((q) => q.key === 'vfx/drop');
    assert.equal(drops.length, hits.length);
    for (const f of hits) assert.ok(drops.some(({ m }) => Math.hypot(m[3] - f.x, m[11] - f.z) < 0.001));
    assert.ok(!rows.some((q) => q.key === 'vfx/radiance'));
    snapshot.effects.reverse();
    assert.deepEqual(sample(scene).rows, rows);
  }
});

function tickOf(key: string) {
  return key.startsWith('move') ? 2 : key === 'spell29' ? 4 : 5;
}

for (const kind of ['spell', 'pet', 'move'] as const) {
  await test(
    'Each ' + kind + ' keeps its signature with movement, particles, flash and bloom disabled',
    () => {
      const length = kind === 'spell' ? abilities.length : kind === 'pet' ? pets.length : moves.length;
      assert.equal(silhouettes[kind].length, length);
      const harness = recorder();
      for (const [id, shape] of silhouettes[kind].entries()) {
        const name = kind + id;
        const frames = spellFrames(name);
        const v = frames[8 + tickOf(name)];
        const before = structuredClone(v.snapshot);
        for (const quiet of [false, true]) {
          const settings = quiet
            ? {
                lowEffects: true,
                reducedMotion: true,
                particleDensity: 0,
                screenFlash: 0,
                cameraShake: 0,
                bloom: 0,
              }
            : {};
          const { rows, stats } = sample({ ...v, ...settings }, harness);
          for (const key of shape.split('/'))
            assert.ok(
              rows.some((row) => row.key === 'vfx/' + key && row.alpha > 0.01),
              name + ' missing ' + key,
            );
          assert.ok(!rows.some((row) => row.key === 'wave shell'), name);
          if (quiet) {
            assert.equal(stats.particles + stats.debris + stats.lights, 0, name);
            assert.equal(stats.quality, 'low');
          }
        }
        assert.deepEqual(v.snapshot, before);
      }
    },
  );
}
await test('Public movement cues survive the codec, stop on expiry, and have no input or effect IDs of their own', () => {
  for (const [i, skill] of moves.entries()) {
    const frames = spellFrames('move' + i);
    const prior = frames[7].snapshot,
      first = frames[8].snapshot,
      current = frames[10].snapshot;
    const cue = first.players[0].traversal!;
    assert.equal(cue.skill, skill);
    assert.equal(cue.start, first.tick);
    if (skill === 'wallRun' || skill === 'glide') {
      assert.equal(cue.end, undefined);
      assert.deepEqual(cue, frames[27].snapshot.players[0].traversal);
      assert.equal(frames[32].snapshot.players[0].traversal?.end, 127);
    } else if (skill !== 'grapple')
      assert.deepEqual(cue.from, [prior.players[0].x, prior.players[0].y, prior.players[0].z]);
    assert.equal(first.effects.length, 0);
    assert.equal(prior.players[0].traversal, undefined);
    assert.equal(frames.at(-1)!.snapshot.players[0].traversal, undefined);
    const decoded = applyDelta(prior, decode(encode(delta(prior, current))) as Patch)!;
    assert.deepEqual(decoded.players[0].traversal, current.players[0].traversal);
    const late = { ...frames[10], snapshot: decoded };
    assert.deepEqual(sample(late).rows, sample(frames[10]).rows);
    const owner = late.snapshot.players[0];
    const old = owner.active;
    owner.active = 1;
    assert.equal(sample(late).rows.length, 0);
    owner.active = old;
    owner.connected = false;
    assert.equal(sample(late).rows.length, 0);
  }
});

await test('Grapple resolves only at a real lip, a blocked blink ends at the sweep, switching cancels the trail', () => {
  const a = new Arena(config());
  try {
    const hero = basicHero(3);
    hero.mobility = ['teleport', 'grapple'];
    const m = addPlayer(a, 'hunter', 'Hunter', [hero, basicHero(0)]);
    const p = m.view;
    Object.assign(p, { x: 6, y: 0, z: -16.2 });
    const press = (seq: number, yaw: number, moveSkill?: 'grapple' | 'teleport') => {
      a.world.tick = seq;
      assert.ok(enqueue(a, p.id, { seq, x: 0, z: 0, pitch: 1.04, yaw, moveSkill }));
      readInput(a, m);
    };
    press(1, 0, 'grapple');
    assert.equal(p.skillTicks, 0);
    assert.ok(!p.traversal);
    press(2, 0);
    press(3, Math.PI / 2, 'teleport');
    const blink = structuredClone(a.world.players[0]).traversal!;
    assert.ok(blink.to && blink.to[0] < 10 && blink.to[0] > 6);
    assert.deepEqual(blink.to, [p.x, p.y, p.z]);
    assert.equal(changeHero(a, m, 1), null);
    assert.equal(p.traversal, undefined);
  } finally {
    a.dispose();
  }
  const hook = spellFrames('move3')[8].snapshot.players[0].traversal!;
  assert.equal(hook.to?.[1], 6.3);
  const slam = spellFrames('move4');
  const hit = slam.find(({ snapshot: s }) => s.effects.some((f) => f.mobility === 'slam'))!;
  assert.equal(hit.snapshot.players[0].traversal, undefined);
  assert.ok(hit.snapshot.players[0].grounded);
  assert.ok(sample(slam[8 + 7]).rows.some((r) => r.key === 'vfx/stone fang'));
});

await test('A replacement pet cannot adopt an old casting socket or erase the real impact', () => {
  const breath = spellFrames('pet0')[11];
  const p = breath.snapshot.players[0];
  const beam = breath.snapshot.effects.find((f) => f.kind === 'beam')!;
  const anchored = sample(breath).rows.find((q) => q.key === 'vfx/arc')!;
  assert.equal(anchored.m[3], p.x - 1.42);
  p.deck[p.active].pet = 1;
  const orphan = sample(breath).rows.find((q) => q.key === 'vfx/arc')!;
  assert.equal(orphan.m[3], beam.x);
  assert.equal(orphan.m[3] + orphan.m[1], beam.to!.x);
  const mimic = spellFrames('pet7')[12];
  assert.ok(sample(mimic).rows.some((q) => q.key === 'vfx/doubloon'));
  mimic.snapshot.players[0].deck[0].pet = 5;
  assert.ok(!sample(mimic).rows.some((q) => q.key === 'vfx/doubloon'));
});

await test('Class gestures are distinct through the moving grip and release the wrists on recovery, reload and Reduced Motion', () => {
  const { stage } = recorder();
  for (const [id, hero] of classes.entries()) {
    if (id === 1) continue; // Arcanist exercises its dedicated rig in art-spells.
    const pose = (ability?: number, progress = 0.28, reload = 0, reducedMotion = false) =>
      actor(
        stage,
        T(2, 0, -10),
        { classId: id, weapon: hero.weapons[0] },
        {
          time: 2,
          battle: true,
          speed: 3.71,
          step: 0.31,
          shotAge: 0.15,
          cast: ability == null ? undefined : { ability, progress },
          reload,
          reducedMotion,
        },
      );
    const held = pose();
    const poses = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const ability = id * 4 + i;
      const cast = pose(ability);
      poses.add(cast.weaponPose.map((v) => v.toFixed(5)).join());
      assert.notDeepEqual(cast.weaponPose, held.weaponPose, hero.name);
      assert.deepEqual(pose(ability, 0), held);
      assert.deepEqual(pose(ability, 1), held);
      assert.deepEqual(pose(ability, 0.28, 0, true), pose(undefined, 0, 0, true));
      assert.deepEqual(pose(ability, 0.28, 0.44), pose(undefined, 0, 0.44));
    }
    assert.equal(poses.size, 4, hero.name);
  }
});

await test('Directional shake is bounded, non-stacking, suppressible and leaves camera position and aim invariant', () => {
  const v = spellFrames('spell8')[8],
    p = v.snapshot.players[0];
  const f = v.snapshot.effects.find((e) => e.kind === 'explosion')!;
  f.x = p.x + 2;
  f.z = p.z;
  const roll = (view: CombatView) => new ImpactRoll().sample(view, p, [1, 0, 0], 1 / 60);
  const value = roll(v);
  assert.ok(value > 0 && value < 0.005);
  assert.equal(roll({ ...v, reducedMotion: true }), 0);
  assert.equal(roll({ ...v, steady: true }), 0);
  assert.equal(roll({ ...v, cameraShake: 0 }), 0);
  assert.ok(roll({ ...v, aiming: true }) < value);
  v.snapshot.effects = Array.from({ length: 96 }, (_, i) => ({ ...f, id: i }));
  assert.equal(roll(v), value);
  for (const hit of v.snapshot.effects) hit.x = p.x - 2;
  assert.equal(roll(v), -value);
  const a = new Director(),
    b = new Director();
  a.update(v, 1280, 720, 1 / 60);
  b.update({ ...v, cameraShake: 0 }, 1280, 720, 1 / 60);
  assert.deepEqual(a.forward, b.forward);
  assert.deepEqual(a.eye, b.eye);
  assert.notDeepEqual(a.right, b.right);
});

await test('A packed line of towers keeps its elemental cues and the endpoints of every secondary bolt', () => {
  const view = spellFrames('crowd')[11];
  const { effects, tick } = view.snapshot;
  const warning = effects.find((f) => f.hostile && f.kind === 'warn')!;
  const pulse = {
    x: 2,
    y: 0,
    z: -4,
    start: tick - 3,
    end: tick + 11,
    owner: 'p0',
    hostile: false,
    element: 2,
    radius: 1.6,
  };
  const bolt = {
    ...pulse,
    kind: 'bolt' as const,
    id: 900,
    y: 1.1,
    radius: 0.1,
    element: 3,
    to: { x: 1, y: 1.2, z: -1 },
  };
  view.snapshot.effects = [warning, bolt];
  for (let i = 0; i < 60; i++)
    view.snapshot.effects.push({
      ...pulse,
      kind: 'ring',
      id: 1000 + i,
      tower: i,
      x: (i % 10) - 2,
      z: Math.floor(i / 10) - 3,
    });
  for (const lowEffects of [true, false]) {
    const { fields, rows, stats } = sample({ ...view, lowEffects });
    assert.ok(fields);
    assert.ok(rows.some((row) => row.key === 'vfx/frost'));
    const flash = rows.find((row) => row.key === 'vfx/short-arc')!;
    assert.deepEqual([flash.m[3], flash.m[7], flash.m[11]], [bolt.x, bolt.y, bolt.z]);
    assert.deepEqual(
      [flash.m[3] + flash.m[1], flash.m[7] + flash.m[5], flash.m[11] + flash.m[9]],
      [bolt.to.x, bolt.to.y, bolt.to.z],
    );
    assert.ok(stats.instances <= 121);
  }
  const quiet = sample({ ...view, particleDensity: 0, reducedMotion: true });
  assert.ok(quiet.fields && quiet.rows.some((row) => row.key === 'vfx/glint'));
  assert.ok(!quiet.stats.particles && !quiet.stats.lights);
});

await test('Friendly attenuation and adaptive cuts preserve the hostile telegraph and resolved impact endpoints', () => {
  const v = spellFrames('battery')[36];
  const before = sample(v);
  const muted = sample({ ...v, friendlyEffects: 0, screenFlash: 0, particleDensity: 0 });
  assert.equal(muted.stats.lights, 0);
  assert.ok(muted.stats.particles < before.stats.particles);
  assert.ok(muted.fields > 0);
  assert.ok(!muted.rows.some((r) => r.key === 'spell cloud'));
  assert.ok(before.rows.some((r) => r.key === 'spell stream' && r.color === 0x214aff));
  assert.equal(muted.fields, before.fields);
  assert.ok(muted.rows.some((q) => q.key === 'vfx/clockwork'));
  assert.ok(muted.rows.some((q) => q.key === 'vfx/short-arc'));
});
