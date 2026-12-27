import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Effect } from '../packages/sim/types';
import { packImpact, type Impact } from '../packages/content/impact';
import { maps, weapons } from '../packages/content';
import { type View } from '../apps/client/render/api';
import { Director } from '../apps/client/render/camera';
import { Discharge } from '../apps/client/render/discharge';
import { confirmedContacts, surfaceDust } from '../apps/client/render/impacts';
import { MissionScene } from '../apps/client/render/mission';
import { regionStyle } from '../apps/client/render/regions';
import { heartstones } from '../apps/client/render/shrines';
import { type Stage, type Environment } from '../apps/client/render/pipeline';
import { build, position, sub, at, T, type V, type M } from '../apps/client/render/sculpt';
import { combatState, target } from './client.fixture';
import { firingSequence } from './art/firing';
import { shoulderFixture } from './art/shoulder';

type Mission = Extract<View, { mode: 'mission' }>;
const dt = 1 / 60;

function fixture(weapon = 0) {
  const snapshot = combatState();
  snapshot.players.length = 1;
  const player = snapshot.players[0];
  const hero = player.deck[0];
  hero.weapons[0] = weapon;
  hero.weapon = 0;
  hero.elements[0] = weapons[weapon].element;
  const camera = new Director();
  const view: Mission = {
    mode: 'mission',
    snapshot,
    me: player.id,
    distance: 4.7,
    fov: 66,
    pitch: -0.061,
    yaw: 0,
  };
  const style = regionStyle(snapshot.map);
  const scene = new MissionScene();
  const env: Environment = { camera, time: 0, dt, low: false, mood: style.mood, resolution: 1 };
  const rows: { key: string; world: M; tint: number; opacity: number; layer: string; coverage: number }[] =
    [];
  const shapes = new Set<string>();
  const geometry = new Set([
    'contact flash',
    'hit fleck',
    'cast off',
    'broken facets',
    'tracer',
    'energy ribbon',
    'cast glyph',
    'tempered edge',
    'muzzle crown',
    'powder smoke',
    'spent brass',
    'string release',
    'arrow-flight',
  ]);
  const stage: Stage = {
    light(p, c, r, b = 1) {
      assert.ok([...p, c, r, b].every(Number.isFinite));
    },
    draw(
      key,
      model,
      world = T(),
      tint = 0xffffff,
      opacity = 1,
      layer = 'opaque',
      joints,
      _detail,
      _upgrade,
      coverage = 1,
    ) {
      if (geometry.has(key) && !shapes.has(key)) {
        shapes.add(key);
        const { vertices, indices } = typeof model === 'function' ? build(model) : model;
        assert.ok(indices.length > 0 && indices.length % 3 === 0, key);
        assert.ok(
          vertices.every((v, i) => i % 8 === 6 || Number.isFinite(v)),
          key,
        );
        assert.ok(
          indices.every((i) => i < vertices.length / 8),
          key,
        );
      }
      assert.ok(world.every(Number.isFinite) && Number.isFinite(opacity), key);
      if (joints)
        assert.ok(
          joints.every((m) => !m || m.every(Number.isFinite)),
          key,
        );
      rows.push({ key, world, tint, opacity, layer, coverage });
    },
  };
  const draws = (key: string) => rows.filter((r) => r.key === key);
  function frame() {
    rows.length = 0;
    camera.update(view, 1280, 720, dt);
    env.time += dt;
    env.low = !!view.lowEffects;
    env.still = view.reducedMotion;
    scene.draw(stage, view, env, camera, style);
  }
  camera.update(view, 1280, 720, dt);
  return { snapshot, player, hero, view, camera, stage, env, scene, rows, draws, frame };
}

await test('A predicted discharge plays once across acknowledgement, cooldown and retransmission', () => {
  const { player, snapshot, hero } = fixture();
  const release = new Discharge();
  const pulse = { firing: true, fireSequence: 41, fireAlt: true, fireCharge: 15 };
  snapshot.phase = 'prep';
  release.sample(player, snapshot, dt, pulse);
  assert.equal(release.number, 0);
  snapshot.phase = 'combat';
  release.sample(player, snapshot, dt, pulse);
  assert.ok(release.alt && release.charge === 15 && release.fresh && release.kick > 0);
  release.sample(player, snapshot, 0.216, pulse);
  assert.ok(!release.fresh);
  player.lastShot = { tick: snapshot.tick, seq: 41, weapon: 0, alt: true, charge: 15, interval: 7 };
  release.sample(player, snapshot, dt, {});
  assert.equal(release.number, 1);
  assert.equal(release.interval, 7 / 30);
  assert.ok(release.age > 0.216);
  // Two short, authoritative-only intervals still count as two releases.
  for (const seq of [42, 43]) {
    player.lastShot = { ...player.lastShot, seq, tick: ++snapshot.tick };
    release.sample(player, snapshot, dt, {});
    assert.ok(release.fresh);
  }
  assert.equal(release.number, 3);
  hero.weapons[0] = 13;
  hero.block = true;
  release.sample(player, snapshot, dt, { firing: true, fireSequence: 44 });
  assert.equal(release.progress, 0);
  assert.equal(release.kick, 0);
  hero.block = false;
  player.state = 'dead';
  release.sample(player, snapshot, dt, { firing: true, fireSequence: 45 });
  assert.equal(release.number, 0);
});

await test('All 15 weapons have a distinct family cue at the socket and prediction cannot imply a hit', () => {
  for (const [id, spec] of weapons.entries()) {
    const { view, frame, draws, rows } = fixture(id);
    view.firing = true;
    view.fireSequence = 22;
    const name = spec.melee
      ? 'tempered edge'
      : id === 5 || id === 6
        ? 'string release'
        : id === 7 || id === 8
          ? 'cast glyph'
          : 'muzzle crown';
    frame();
    assert.ok(draws(name).length, spec.name);
    assert.equal(draws('contact flash').length, 0);
    assert.equal(draws('hit fleck').length, 0);
    assert.equal(draws('spent brass').length, Number(id < 4));
    assert.equal(draws('tracer').length, 0);
    view.firing = false;
    for (let i = 0; i < 57; i++) frame();
    assert.ok(!draws(name).length && !draws('spent brass').length, spec.name);
    assert.ok(!rows.some((r) => r.opacity < 0));
  }
});

await test('Pellets share a shot gesture and one surface burst per victim without hiding the individual flight paths', () => {
  const { view, frame, draws } = fixture(1);
  const salvo = firingSequence(view, 'salvo1weak');
  for (let n = 0; n < 21; n++) {
    salvo(n);
    frame();
  }
  assert.equal(draws('muzzle crown').length, 2);
  assert.equal(draws('spent brass').length, 1);
  assert.equal(draws('contact flash').length, 1);
  assert.equal(draws('tracer').length, 8);
  assert.ok(draws('hit fleck').length >= 6 && draws('cast off').length >= 2);
  view.lowEffects = true;
  frame();
  assert.equal(draws('spent brass').length, 0);
  assert.equal(draws('tracer').length, 3);
  assert.equal(draws('hit fleck').length, 3);
  view.reducedMotion = true;
  frame();
  assert.equal(draws('contact flash').length, 1);
  assert.equal(draws('hit fleck').length, 0);
  assert.equal(draws('cast off').length, 0);
});

function contact(extra: Partial<Impact> = {}): Effect {
  return {
    id: 25,
    victim: 8,
    kind: 'spark',
    start: 3,
    end: 13,
    owner: 'a',
    hostile: false,
    x: 0.4,
    y: 1,
    z: -2,
    radius: 0.05,
    element: 0,
    impact: packImpact({
      kind: 1,
      boss: -1,
      source: 'weapon',
      weapon: 0,
      yaw: 0,
      pitch: 0,
      guard: false,
      weak: false,
      broken: false,
      interrupt: false,
      lethal: false,
      ...extra,
    }),
  };
}

await test('Confirmed contacts follow incoming direction, distinguish materials and bound a dense volley', () => {
  const { camera, stage, env, draws, rows } = fixture();
  function show(effects: Effect[], tick = 4, top = false) {
    rows.length = 0;
    confirmedContacts(stage, camera, env, tick, effects, 'a', top);
    return draws('contact flash');
  }
  const impact = contact();
  const [plain] = show([impact]);
  const pos = position(plain.world);
  assert.ok(Math.hypot(...sub(pos, [impact.x, impact.y, impact.z - 0.054])) < 1e-6);
  assert.ok(draws('hit fleck').every((r) => at(r.world, [0, 1, 0])[2] < pos[2]));
  assert.ok(draws('cast off').every((r) => position(r.world)[2] < pos[2]));
  assert.equal(draws('broken facets').length, 0);
  const armor = draws('cast off')[0].tint;
  const [shield] = show([contact({ guard: true })]);
  assert.notEqual(shield.tint, plain.tint);
  assert.equal(draws('broken facets').length, 1);
  show([contact({ kind: 20 })]);
  assert.notEqual(draws('cast off')[0].tint, armor);
  assert.equal(show([impact], 2).length, 0);
  assert.equal(show([impact], 13).length, 0);
  assert.equal(show([{ ...impact, impact: undefined }]).length, 0);
  assert.equal(show([{ ...impact, z: camera.eye[2] - 1 }]).length, 0);
  assert.equal(show([{ ...impact, x: 99 }]).length, 0);
  const volley: Effect[] = Array.from({ length: 75 }, (_, n) => ({
    ...impact,
    owner: 'peer',
    victim: n,
    x: -1,
  }));
  volley.push({ ...impact, victim: 80 });
  assert.equal(show(volley).length, 32);
  assert.ok(draws('contact flash').some((r) => position(r.world)[0] === impact.x));
  assert.equal(show(volley, 4, true).length, 8);
  env.low = true;
  assert.equal(show(volley).length, 12);
  assert.equal(draws('cast off').length, 0);
  env.low = false;
  env.still = true;
  show([impact]);
  assert.equal(draws('contact flash').length, 1);
  assert.ok(!draws('hit fleck').length && !draws('cast off').length);
});

await test('A miss in open air produces no false surface contact', () => {
  const { stage, camera, draws, rows } = fixture();
  surfaceDust(stage, camera, [1.58, 2.1, -3.69], 0.47, 116);
  assert.equal(rows.length, 0);
  surfaceDust(stage, camera, [1.58, 0, -3.69], 0.47, 116);
  assert.equal(draws('powder smoke').length, 1);
  assert.equal(draws('contact flash').length, 0);
});

await test('A visible defeated enemy reuses one opaque mesh while fading, then leaves no body', () => {
  const { rows, view, frame, draws } = fixture();
  const fire = firingSequence(view, 'salvo0kill');
  const keys = new Set<string>();
  for (let n = 0; n < 21; n++) {
    fire(n);
    frame();
    if (n === 2) for (const r of rows) keys.add(r.key);
  }
  const disappearing = rows.filter((r) => r.opacity < 0);
  assert.equal(disappearing.length, 1);
  assert.equal(disappearing[0].layer, 'opaque');
  assert.ok(keys.has(disappearing[0].key));
  assert.ok(draws('cast off').length);
  for (let n = 21; n < 49; n++) {
    fire(n);
    frame();
  }
  assert.equal(rows.filter((r) => r.opacity < 0).length, 0);
  assert.equal(draws('cast off').length, 0);
});

await test('The rifle camera moves on its sightline and steady, reduced and fixed modes remove recoil', () => {
  for (const mode of [{}, { steady: true }, { reducedMotion: true }, { fixed: true }]) {
    const { view, snapshot, frame, camera } = fixture();
    Object.assign(view, mode, { smoothing: 0 });
    snapshot.enemies = [target({ x: 0.87, z: -2 })];
    frame();
    const eye: V = [...camera.eye],
      dir: V = [...camera.forward],
      fov = camera.fov;
    const aim = camera.fireAim();
    view.firing = true;
    view.fireSequence = 5;
    frame();
    assert.deepEqual(camera.forward, dir);
    const shot = camera.fireAim();
    assert.ok(Math.abs(shot.yaw - aim.yaw) + Math.abs(shot.pitch - aim.pitch) < 1e-6);
    if (Object.keys(mode).length) {
      assert.deepEqual(camera.eye, eye);
      assert.equal(camera.fov, fov);
    } else {
      assert.ok(Math.hypot(...sub(camera.eye, eye)) > 0.01);
      assert.ok(camera.fov > fov && camera.fov - fov < 0.012);
    }
    view.firing = false;
    for (let n = 0; n < 23; n++) frame();
    assert.deepEqual(camera.eye, eye);
    assert.equal(camera.fov, fov);
  }
});

await test('The extended melee camera at spawn cannot see the inside of a Heartstone', () => {
  const { camera, view, stage, env, rows, snapshot } = fixture(9);
  const stone = snapshot.objectives[0];
  const mesh = () => rows.filter((r) => r.key.startsWith('generated/')).length;
  function show(yaw: number) {
    rows.length = 0;
    camera.update({ ...view, yaw }, 1280, 720, dt);
    heartstones(stage, camera, snapshot, env);
    return mesh();
  }
  assert.equal(show(0), 0);
  assert.ok(Math.hypot(...sub(camera.eye, [stone.x, stone.y + 1.768, stone.z])) < 1.38);
  assert.ok(show(Math.PI) > 0);
});

await test('A downed hero can take a knee and fire, an extracted hero cannot', () => {
  const { player, view, frame, draws } = fixture();
  player.state = 'down';
  view.firing = true;
  view.fireSequence = 17;
  frame();
  assert.equal(draws('muzzle crown').length, 1);
  assert.equal(draws('weapon/0/0/0').length, 1);
  player.state = 'extracted';
  frame();
  assert.equal(draws('muzzle crown').length, 0);
  assert.equal(draws('weapon/0/0/0').length, 0);
});

await test('A charging Marshal cannot push the locked shoulder under the hero or away from the reticle', () => {
  const { view, snapshot, player } = fixture();
  shoulderFixture(view, 'shouldergap7');
  const boss = snapshot.enemies[0];
  const center = maps[0].height * 0.55;
  for (const [w, h] of [
    [1280, 720],
    [1920, 540],
  ])
    for (const shoulder of [-1, 1] as const)
      for (const aiming of [false, true]) {
        const camera = new Director();
        Object.assign(view, { shoulder, aiming, distance: aiming ? 1.8 : 4.7 });
        for (const gap of [8.4, 6, 5, 4, 3, 2, 1.3, 0.7, 0.27, 0.07, 0, 0.7, 3, 6]) {
          boss.z = player.z + gap;
          const dz = Math.hypot(0.017, gap);
          view.pitch = Math.atan2(center - 1.35, dz);
          view.yaw = Math.atan2(0.017, gap);
          for (let f = 0; f < 7; f++) {
            camera.update(view, w, h, dt);
            const point = camera.project(boss.x, center, boss.z);
            assert.ok(point.visible && Math.abs(point.x - w * 0.5) + Math.abs(point.y - h * 0.5) < 0.001);
            assert.ok(camera.eye[1] > 1.09, 'Boom hit the floor');
            assert.equal(camera.localOpacity, 1);
            assert.equal(
              camera.foreground([boss.x, boss.y, boss.z], maps[0].radius, maps[0].height, 'target'),
              1,
            );
          }
        }
      }
});

await test('An ally, tower and enemy on the lens fade with their attachments without changing gameplay', () => {
  const { view, snapshot, frame, rows, draws } = fixture();
  shoulderFixture(view, 'shouldergap591allytowerpassing');
  const copy = structuredClone(snapshot);
  frame();
  assert.ok(draws('weapon/0/0/0').some((r) => r.coverage === 0));
  assert.ok(draws('weapon/0/0/0').some((r) => r.coverage === 1));
  assert.ok(rows.some((r) => r.key.startsWith('foe/1') && r.coverage === 0));
  assert.ok(rows.some((r) => r.key.startsWith('tower/8/') && r.coverage === 0));
  assert.equal(draws('foe/boss0')[0].coverage, 1);
  assert.deepEqual(snapshot, copy);
  view.overhead = true;
  frame();
  assert.ok(rows.every((r) => r.coverage === 1));
  view.overhead = false;
  for (const actor of [snapshot.enemies[2], snapshot.players[1], snapshot.towers[0]])
    Object.assign(actor, { x: 1, y: 0, z: -2.7 });
  frame();
  assert.ok(draws('weapon/0/0/0').every((r) => r.coverage === 1));
  assert.ok(rows.filter((r) => r.key.startsWith('tower/')).every((r) => r.coverage === 1));
});
