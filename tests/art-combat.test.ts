import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Effect } from '../packages/sim/types';
import { packImpact, type Impact } from '../packages/content/impact';
import { layout } from '../packages/content/layout';
import { EnemyId, indoorMaps, indoorSiege, maps, weapons } from '../packages/content';
import { spawn } from '../packages/sim/spawn';
import { TriggerQueue } from '../apps/client/play/trigger';
import { type View } from '../apps/client/render/core/api';
import { actor } from '../apps/client/render/actors/actors';
import { Director } from '../apps/client/render/core/camera';
import { J } from '../apps/client/render/actors/costumes';
import { Discharge } from '../apps/client/render/defenses/discharge';
import { muzzle, strikingPoint } from '../apps/client/render/actors/weapons';
import { confirmedContacts, surfaceDust } from '../apps/client/render/core/impacts';
import { MissionScene } from '../apps/client/render/core/mission';
import { indoorStyles, regionStyle } from '../apps/client/render/world/regions';
import { heartstones } from '../apps/client/render/world/shrines';
import { traffic } from '../apps/client/render/world/square';
import { type Stage, type Environment } from '../apps/client/render/core/pipeline';
import { build, position, sub, at, T, Mat, type V, type M } from '../apps/client/render/core/sculpt';
import { combatState, target } from './client.fixture';
import { testRoom } from './patch.fixture';
import { ultimateScene } from './art/ultimates';
import { applyDelta, delta } from '../packages/contracts/patch';
import { firingSequence } from './art/firing';
import { shoulderFixture } from './art/shoulder';

type Mission = Extract<View, { mode: 'mission' }>;
const dt = 1 / 60;

function fixture(weapon = 0, checkRoom = false) {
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
  const rows: {
    key: string;
    world: M;
    tint: number;
    opacity: number;
    layer: string;
    coverage: number;
    joints?: (M | undefined)[];
  }[] = [];
  const shapes = new Set<string>();
  const geometry = new Set([
    'ultimate dial',
    'spell stream',
    'short stream',
    'spell cloud',
    'falling star',
    'ice lance',
    'cinder',
    'hunt broadhead',
    'hunt leaf',
    'venom drop',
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
    'ground slam',
    'hammer shockwave',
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
      detail,
      _upgrade,
      coverage = 1,
    ) {
      if ((geometry.has(key) || (checkRoom && /^(indoor|walls|court)\//.test(key))) && !shapes.has(key)) {
        shapes.add(key);
        const { vertices, indices } = typeof model === 'function' ? build(model, detail) : model;
        assert.ok(indices.length > 0 && indices.length % 3 === 0, key);
        if (key.startsWith('indoor/')) {
          const limit = env.low ? 32_000 : 64_000;
          assert.ok(indices.length / 3 <= limit, key + ' exceeded ' + limit + ' triangles');
        }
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
      rows.push({ key, world, tint, opacity, layer, coverage, joints });
    },
  };
  const draws = (key: string) => rows.filter((r) => r.key === key);
  function frame() {
    rows.length = 0;
    camera.update(view, 1280, 720, dt);
    env.time += dt;
    env.low = !!view.lowEffects;
    env.still = view.reducedMotion;
    const region = camera.layout.indoor ? indoorStyles[view.snapshot.map] : style;
    env.mood = region.mood;
    scene.draw(stage, view, env, camera, region);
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

await test('Both sword combos reach local and remote players once, including a wave-ending third hit', () => {
  for (const slot of [0, 1]) {
    const { game, arena, members } = testRoom(false, 2);
    try {
      const { id } = members[0];
      const member = arena.members.get(id)!;
      const p = member.view;
      Object.assign(p, { active: 3, x: 0, y: 0, z: -8 });
      p.deck[p.active].weapon = slot;
      const local = new Discharge(),
        remote = new Discharge(),
        trigger = new TriggerQueue();
      arena.world.phase = 'combat';
      arena.queue = [{ kind: 0, due: 1200, lane: 0, boss: -1, elite: false }];
      let snap = game.snapshot();
      const predicted: number[] = [],
        confirmed: number[] = [];
      // 30 inputs, 15 snapshots and 60 display frames per second.
      for (let seq = 1; seq <= 90 && snap.phase === 'combat'; seq++) {
        const command = { seq, x: 0, z: 0, yaw: 0, pitch: -0.03, fire: true };
        const event = trigger.submit(snap, snap.players[0], command);
        const pulse =
          event?.kind === 'shot' ? { firing: true, fireSequence: seq, fireInterval: event.interval } : {};
        local.sample(snap.players[0], snap, dt, pulse);
        if (local.fresh) predicted.push(local.combo);
        remote.sample(snap.players[0], snap, dt);
        if (!arena.foes.length && member.combo < 3 && p.deck[p.active].fire <= 1) {
          const target = spawn(arena, 0, 0, -1, false, { x: 0, y: 0, z: -6.21 });
          target.view.hp = 1;
          if (member.combo === 2) arena.queue = [];
        }
        assert.ok(game.input(id, command));
        game.step();
        if (!(seq % 2)) snap = game.snapshot();
        local.sample(snap.players[0], snap, dt);
        remote.sample(snap.players[0], snap, dt);
        if (remote.fresh) {
          assert.equal(remote.combo, member.combo);
          confirmed.push(remote.combo);
        }
      }
      assert.equal(snap.phase, 'prep');
      assert.ok(snap.effects.some((f) => f.kind === 'death' && f.owner === id));
      assert.deepEqual(predicted, [1, 2, 3]);
      assert.deepEqual(confirmed, predicted);
      for (const release of [local, remote]) {
        assert.equal(release.number, 3);
        const start = release.progress;
        assert.ok(start > 0);
        release.sample(snap.players[0], snap, 0.1, { firing: true, fireSequence: 100 });
        assert.ok(!release.fresh && release.progress > start);
        release.sample(snap.players[0], snap, 0.6);
        assert.equal(release.progress, 0);
      }
    } finally {
      game.dispose();
    }
  }
});

await test('Only primary cuts advance the 38-tick chain, and a delayed confirmation never rewinds the blade', () => {
  const { player, snapshot, hero } = fixture(9);
  const release = new Discharge();
  const fire = (seq: number, tick: number, alt = false) => {
    snapshot.tick = tick;
    player.lastShot = { tick, seq, alt, charge: 0, interval: 16, weapon: 9 };
    release.sample(player, snapshot, dt);
    return release.combo;
  };
  assert.equal(fire(1, 1), 1);
  assert.equal(fire(2, 39), 2);
  assert.equal(fire(3, 55, true), 2);
  assert.equal(fire(4, 78), 1);
  snapshot.tick = 94;
  release.sample(player, snapshot, dt, { firing: true, fireSequence: 5, fireInterval: 8 });
  release.sample(player, snapshot, 0.07);
  assert.equal(release.interval, 8 / 30);
  const phase = release.progress;
  assert.equal(fire(5, 95), 2);
  assert.ok(!release.fresh && release.progress > phase);
  assert.equal(release.interval, 16 / 30);
  hero.id += '-swapped';
  release.sample(player, snapshot, dt);
  assert.equal(release.progress, 0);
  assert.equal(fire(6, 111), 1);
});

await test('Switching blades preserves the chain without treating the equip delay as a swing', () => {
  const { player, snapshot, hero } = fixture(9);
  const release = new Discharge();
  const equip = (id: number) => {
    hero.weapons[0] = id;
    hero.fire = 6;
    release.sample(player, snapshot, dt);
    assert.equal(release.progress, 0);
    assert.equal(release.number, 0);
  };
  const attack = (seq: number) => {
    snapshot.tick += 20;
    hero.fire = 13;
    player.lastShot = {
      tick: snapshot.tick,
      seq,
      weapon: hero.weapons[0],
      alt: false,
      charge: 0,
      interval: hero.fire,
    };
    release.sample(player, snapshot, dt);
    return release.combo;
  };
  release.sample(player, snapshot, dt);
  equip(13);
  assert.equal(attack(1), 1);
  equip(9);
  assert.equal(attack(2), 2);
  equip(13);
  assert.equal(attack(3), 3);
});

await test('A tactical map cut preserves the attack and a full block consumes it', () => {
  const { frame, player, view, snapshot, hero, camera, draws } = fixture(13);
  player.lastShot = { tick: snapshot.tick, seq: 4, weapon: 13, alt: false, charge: 0, interval: 13 };
  frame();
  for (const overhead of [true, false]) {
    const phase = camera.release.progress;
    view.overhead = overhead;
    frame();
    assert.ok(!camera.release.fresh && camera.release.progress > phase);
  }
  assert.equal(draws('tempered edge').length, 1);
  hero.block = true;
  for (let i = 0; i < 6; i++) {
    frame();
    assert.equal(draws('tempered edge').length, 0);
  }
  assert.equal(camera.release.guard, 1);
  hero.block = false;
  frame();
  assert.equal(camera.release.progress, 0);
  assert.equal(draws('tempered edge').length, 0);
});

await test('A brief guard cannot bring the interrupted sword trail back on release', () => {
  const { player, hero, camera, snapshot, frame, draws } = fixture(13);
  player.lastShot = { tick: snapshot.tick, seq: 4, weapon: 13, alt: false, charge: 0, interval: 13 };
  for (let n = 0; n < 5; n++) frame();
  assert.equal(draws('tempered edge').length, 1);
  hero.block = true;
  frame();
  hero.block = false;
  for (let n = 0; n < 12; n++) {
    frame();
    assert.equal(draws('tempered edge').length, 0);
  }
  assert.equal(camera.release.progress, 0);
  assert.equal(camera.release.guard, 0);
  snapshot.tick += 13;
  player.lastShot = { ...player.lastShot, tick: snapshot.tick, seq: 17 };
  frame();
  assert.equal(draws('tempered edge').length, 1);
  assert.equal(camera.release.combo, 2);
});

await test('A new connection can play input one again without replaying the old cooldown', () => {
  const { player, snapshot, hero } = fixture(9);
  const release = new Discharge();
  player.ack = 101;
  release.sample(player, snapshot, dt, { firing: true, fireSequence: 102 });
  assert.ok(release.fresh);
  // The local client can go straight to the new baseline, without
  // receiving its own disconnected frame.
  player.ack = 0;
  hero.fire = 6;
  snapshot.tick += 13;
  release.sample(player, snapshot, dt, {});
  assert.equal(release.progress, 0);
  snapshot.tick += 6;
  hero.fire = 0;
  release.sample(player, snapshot, dt, { firing: true, fireSequence: 1 });
  assert.ok(release.fresh);
  assert.equal(release.combo, 1);
});

await test('Only a confirmed interruption on the guard tick kicks the shield back, once', () => {
  const { game, arena, members } = testRoom(false, 2);
  try {
    const { id } = members[0];
    const player = arena.members.get(id)!.view;
    Object.assign(player, { active: 3, x: 0, y: 0, z: -8 });
    player.deck[3].weapon = 1;
    arena.world.phase = 'combat';
    const foe = spawn(arena, 0, 0, -1, false, { x: 0, y: 0, z: -6.21 });
    foe.view.tell = 14;
    foe.view.hp = 1000;
    assert.ok(game.input(id, { seq: 1, x: 0, z: 0, yaw: 0, pitch: 0, alt: true }));
    game.step();
    assert.equal(foe.view.tell, 0);
    const snap = game.snapshot();
    const guard = snap.effects.find((e) => e.kind === 'shield' && e.owner === id)!;
    const spark = snap.effects.find((e) => e.kind === 'spark' && e.owner === id)!;
    assert.ok(guard && spark);
    for (const effects of [
      [guard],
      [spark],
      [guard, { ...spark, owner: 'other' }],
      [guard, { ...spark, start: spark.start - 1 }],
    ]) {
      const idle = new Discharge();
      idle.sample(player, { ...snap, effects }, 0.1);
      idle.sample(player, { ...snap, effects }, 0.08);
      assert.equal(idle.parry, 0);
    }
    const release = new Discharge();
    for (let i = 0; i < 6; i++) release.sample(player, snap, dt);
    assert.ok(release.parry > 0.9 && release.guard === 1);
    assert.equal(release.number, 0);
    release.sample(player, snap, 0.5);
    assert.equal(release.parry, 0);
    assert.equal(release.guard, 1);
  } finally {
    game.dispose();
  }
});

await test('A rested town sword lifts from the hip before its first cut and settles after the last', () => {
  for (const id of [9, 13]) {
    const { frame, rows, view, snapshot, camera } = fixture(id);
    snapshot.map = 10;
    snapshot.phase = 'fortress';
    snapshot.enemies = [target({ kind: 20 })];
    const tip = () => {
      frame();
      const weapon = rows.find((r) => r.key.startsWith('weapon/'))!;
      return at(weapon.world, strikingPoint(id));
    };
    const rest = tip();
    view.firing = true;
    const opening = tip();
    const distance = Math.hypot(...sub(opening, rest));
    assert.ok(distance > 0.05 && distance < 1, 'The blade should start moving without snapping upright');
    assert.ok(camera.release.fresh);
    view.firing = false;
    let up = opening[1];
    for (let i = 0; i < 12; i++) up = Math.max(up, tip()[1]);
    assert.ok(up > rest[1] + 1);
    for (let i = 0; i < 100; i++) frame();
    assert.ok(Math.hypot(...sub(tip(), rest)) < 0.18);
  }
});

await test('Each trail follows the active edge, including the offhand and the paired dagger finish', () => {
  for (const id of [9, 10, 11, 12, 13]) {
    const { view, frame, camera, draws, rows } = fixture(id);
    for (const combo of [1, 2, 3]) {
      view.firing = true;
      view.fireSequence = combo;
      frame();
      view.firing = false;
      for (let n = 0; n < Math.ceil(weapons[id].interval * 0.38); n++) frame();
      const edges = draws('tempered edge');
      const grips = rows.filter((r) => r.key.startsWith('weapon/'));
      const active = id !== 10 || combo === 1 ? [0] : combo === 2 ? [1] : [0, 1];
      assert.equal(camera.release.combo, combo);
      assert.equal(edges.length, active.length);
      for (const [i, grip] of active.entries()) {
        const joints = edges[i].joints!;
        const tip = at(grips[grip].world, strikingPoint(id));
        assert.deepEqual(position(joints[0]!), tip);
        assert.ok(Math.hypot(...sub(position(joints.at(-1)!), tip)) > 0.03);
      }
      for (let n = 0; n < weapons[id].interval * 2; n++) frame();
    }
    view.reducedMotion = view.firing = true;
    view.fireSequence = 4;
    frame();
    assert.equal(draws('tempered edge').length, 0);
    assert.equal(draws('contact flash').length, 0);
  }
});

await test('A confirmed heavy shock follows the downstroke and respects the attack direction and lifetime', () => {
  for (const weapon of [9, 12]) {
    const key = weapon === 9 ? 'ground slam' : 'hammer shockwave';
    const { view, player, frame, snapshot, camera, draws } = fixture(weapon);
    const start = snapshot.tick;
    const interval = Math.round(weapons[weapon].interval * 1.8);
    view.firing = view.fireAlt = true;
    view.fireSequence = 1;
    view.fireInterval = interval;
    frame();
    assert.ok(camera.release.fresh);
    assert.equal(draws(key).length, 0);
    view.firing = false;
    player.lastShot = { tick: start, seq: 1, weapon, alt: true, interval, charge: 0 };
    const shock: Effect = {
      id: 937,
      kind: 'shock',
      owner: player.id,
      weapon,
      start,
      end: start + 10,
      x: player.x,
      y: player.y + 1,
      z: player.z,
      to: { x: player.x + 7, y: player.y, z: player.z },
      element: 0,
      radius: 7,
      hostile: false,
    };
    snapshot.effects = [shock];
    let seen = 0,
      previous = 0;
    for (let i = 1; i < 20; i++) {
      snapshot.tick = start + Math.floor(i / 2);
      frame();
      assert.equal(draws('wave shell').length, 0);
      const front = draws(key)[0];
      if (camera.release.progress < 0.32) assert.ok(!front);
      if (!front) continue;
      const offset = sub(at(front.world, [0, 0, 1]), position(front.world));
      const radius = Math.hypot(...offset);
      assert.ok(radius >= previous && radius <= shock.radius + 1e-6);
      if (weapon === 12) assert.ok(offset[0] > 0 && Math.abs(offset[2]) < 1e-6);
      previous = radius;
      seen++;
    }
    assert.ok(seen >= 5 && previous > 6);
    snapshot.tick = shock.end;
    frame();
    assert.equal(draws(key).length, 0);
    // An unrelated shock keeps its normal effect, even on the same actor.
    snapshot.effects = [{ ...shock, start: shock.end, end: shock.end + 10, weapon: undefined }];
    frame();
    assert.equal(draws(key).length, 0);
    assert.equal(draws('wave shell').length, 1);
    // A late remote effect still has a visible tail without a local cue.
    snapshot.effects = [{ ...shock, start: shock.end - 8, end: shock.end + 2, owner: 'other' }];
    frame();
    assert.ok(draws(key)[0].opacity > 0);
    view.reducedMotion = true;
    frame();
    const still = draws(key)[0].world;
    assert.ok(Math.abs(Math.hypot(still[2], still[6], still[10]) - shock.radius) < 1e-6);
    frame();
    assert.deepEqual(draws(key)[0].world, still);
  }
});

await test('The minigun barrel and flash turn together through a burst and coast to a stop at any refresh rate', () => {
  const { player, snapshot, frame, rows, draws, view } = fixture(3);
  const stop = [30, 60, 120].map((rate) => {
    const release = new Discharge();
    for (let n = 0; n <= rate; n++) {
      const fire = n === 0 || n === rate / 10;
      const angle = release.rotor;
      release.sample(player, snapshot, 1 / rate, fire ? { firing: true, fireSequence: n } : {});
      if (n > 0 && n < 0.45 * rate) assert.ok(release.rotor > angle);
      if (n > 0.5 * rate) assert.equal(release.rotor, angle);
    }
    return release.rotor;
  });
  assert.ok(Math.max(...stop) - Math.min(...stop) < 1e-6);
  view.firing = true;
  view.fireSequence = 1;
  frame();
  view.firing = false;
  frame();
  const barrel = rows.find((r) => r.key.startsWith('weapon/'))!.joints![1]!;
  const flash = position(draws('muzzle crown')[0].world);
  assert.ok(Math.hypot(...sub(flash, at(barrel, muzzle(3)))) < 1e-6);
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
  const shotgun = draws('weapon/1/0/0')[0].world;
  for (const [i, side] of [-1, 1].entries())
    assert.deepEqual(position(draws('muzzle crown')[i].world), at(shotgun, muzzle(1, side)));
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

await test('A crowd outside the lens skips rigs while edge crossings, flyers and locks stay visible', () => {
  const { snapshot, camera, view, rows, frame } = fixture();
  frame();
  function foe(id: number, depth: number, offset = 0) {
    const position = camera.eye.map((n, i) => n + depth * camera.forward[i] + offset * camera.right[i]);
    return target({ id, x: position[0], y: position[1] - 1, z: position[2] });
  }
  const edge = (10 * Math.tan(camera.fov / 2) * camera.width) / camera.height;
  snapshot.enemies = [
    foe(1, 10),
    foe(2, 10, edge + 0.3),
    foe(3, 10, -edge - 0.3),
    { ...foe(4, -16), kind: EnemyId.SiegeBeast },
    { ...foe(5, -12), flying: true },
    ...Array.from({ length: 60 }, (_, i) => foe(6 + i, 10, edge + 18 + i / 3)),
  ];
  const visible = () => rows.filter((row) => row.key.startsWith('foe/')).length;
  const copy = structuredClone(snapshot);
  frame();
  assert.equal(visible(), 4);
  assert.deepEqual(snapshot, copy);
  snapshot.enemies[5] = foe(6, 8);
  frame();
  assert.equal(visible(), 5);
  // Target locking swings the camera around to face the chosen enemy.
  view.focusEnemy = 4;
  frame();
  assert.ok(rows.some((row) => row.key === 'foe/' + EnemyId.SiegeBeast));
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

await test('The shoulder camera follows the crouch smoothly entering and leaving a slide', () => {
  for (const reducedMotion of [false, true]) {
    const { frame, player, rows, view, camera } = fixture();
    Object.assign(view, { aiming: true, reducedMotion });
    player.vz = 9;
    let previous = 0;
    for (let i = 0; i < 68; i++) {
      player.slideTicks = i >= 16 && i < 50 ? Math.ceil((50 - i) / 2) : 0;
      frame();
      const rig = rows.find((r) => r.key.startsWith('hero'))!.joints!;
      const head = camera.project(...position(rig[J.head]!));
      assert.ok(head.visible);
      if (i >= 16) assert.ok(Math.abs(head.y - previous) < 30, `frame ${i} moved ${head.y - previous}px`);
      previous = head.y;
    }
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

await test('A courtyard visitor stays visible on approach and fades only when crossing behind the hero', () => {
  const { snapshot, player, view, frame, draws } = fixture();
  snapshot.map = 10;
  snapshot.phase = 'fortress';
  const visitor = traffic(0).find((p) => p.speed === 0)!;
  view.smoothing = 0;
  for (const shoulder of [1, -1] as const) {
    view.shoulder = shoulder;
    player.x = visitor.x - shoulder * 0.6;
    for (const distance of [4.7, 2.4, 1.8]) {
      view.distance = distance;
      for (const gap of [2.4, 1.4, 0.9, -0.75, 0.9]) {
        player.z = visitor.z - gap;
        frame();
        const [body] = draws('visitor/' + visitor.id);
        assert.ok(body, `Missing visitor at gap ${gap} with camera distance ${distance}`);
        if (gap > 0) assert.equal(body.coverage, 1);
        else assert.ok(body.coverage > 0 && body.coverage < 1);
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

await test('The cloister hides a Heartstone between the camera and hero, but keeps it on the tactical map', () => {
  const { camera, view, stage, env, rows, snapshot, player } = fixture();
  snapshot.map = snapshot.config.map = 1;
  snapshot.config.mode = indoorSiege;
  const room = layout(1, snapshot.config.seed, 0, indoorSiege);
  Object.assign(snapshot.objectives[0], room.objectives[0]);
  Object.assign(player, room.spawn, { x: 0, z: -11.6 });
  const show = (yaw: number, overhead = false) => {
    rows.length = 0;
    camera.update({ ...view, yaw, overhead }, 1280, 720, dt);
    heartstones(stage, camera, snapshot, env);
    return rows.some((r) => r.key.startsWith('generated/'));
  };
  assert.equal(show(0), false);
  assert.ok(Math.hypot(camera.eye[0], camera.eye[2] - room.objectives[0].z) > 1.393);
  assert.equal(show(Math.PI), true);
  assert.equal(show(0, true), true);
});

await test('Looking up from a dry bank keeps the shoulder lens above the waterline without blocking aim', () => {
  const { camera, view, snapshot, player } = fixture();
  snapshot.map = snapshot.config.map = 6;
  Object.assign(player, { x: 7, y: 0, z: 4 });
  camera.update({ ...view, yaw: -0.81, pitch: 0.33, reducedMotion: true }, 1024, 576, dt);
  const channel = camera.layout.water.find((q) => q.x > 12 && q.z < 2)!;
  assert.ok(camera.eye[0] > channel.x - channel.w / 2);
  assert.ok(camera.eye[1] > channel.y + 0.19);
  assert.equal(camera.lineOfSight({ x: 10, y: 1, z: 2 }, { x: 10, y: 0.1, z: 2 }), true);
});

await test('Indoor tactical rays reach the visible floor while ordinary sight still hits the roof', () => {
  const { camera, view, snapshot, player } = fixture();
  view.overhead = true;
  const sites = [
    [0, 14, 2.45],
    [-7, -11, 2.16],
    [-7, 6.5, 0.42],
    [0, -1.7, 0],
    [0, 42, 0],
  ];
  for (const [i, [x, z, y]] of sites.entries()) {
    const map = i === 4 ? 10 : i;
    const mode = i === 4 ? 7 : indoorSiege;
    snapshot.map = snapshot.config.map = map;
    if (i < 4) {
      snapshot.config.mode = 0;
      camera.update(view, 1280, 720, dt);
      assert.ok(!camera.layout.indoor);
    }
    snapshot.config.mode = mode;
    Object.assign(player, layout(map, snapshot.config.seed, 0, mode).spawn);
    for (const [w, h] of [
      [1280, 720],
      [390, 844],
    ]) {
      camera.update(view, w, h, dt);
      assert.equal(!!camera.layout.indoor, i < 4);
      const screen = camera.project(x, y, z);
      assert.ok(screen.visible);
      const p = camera.aim(screen.x, screen.y);
      assert.ok(
        p && p.surface === 'ground' && Math.hypot(p.x - x, p.y - y, p.z - z) < 0.001,
        'map ' + map + ' ' + JSON.stringify(p),
      );
      assert.equal(camera.lineOfSight({ x, y: y + 1, z }, { x, y: 22, z }), false);
    }
  }
});

await test('Every interior draws nonempty geometry at eye level and with its ceiling cut away', () => {
  for (const [map, site] of indoorMaps.entries()) {
    for (const low of [false, true]) {
      const { view, snapshot, player, frame, rows } = fixture(0, true);
      view.lowEffects = low;
      snapshot.map = snapshot.config.map = map;
      snapshot.config.mode = indoorSiege;
      const room = layout(map, snapshot.config.seed, 0, indoorSiege);
      Object.assign(player, room.spawn);
      snapshot.objectives = room.objectives.map((p) => ({ ...snapshot.objectives[0], ...p }));
      for (const overhead of [false, true]) {
        view.overhead = overhead;
        frame();
        assert.equal(rows.filter((row) => row.key === 'indoor/gate/' + map).length, site.gates);
        for (const piece of ['shell', 'interior'])
          assert.ok(
            rows.some((row) => row.key === 'indoor/' + map + '/' + overhead + '/' + piece),
            site.name + ' ' + piece,
          );
        assert.ok(!rows.some((row) => row.key.startsWith('walls/')));
      }
    }
  }
});

await test('Spell shaders have distinct material IDs from scenery and other effects', () => {
  const materials = Object.values(Mat);
  assert.equal(new Set(materials).size, materials.length);
});

await test('Each confirmed ultimate keeps its own geometry on local and remote clients', () => {
  const cases = [
    [24, 8, 0xffdf70],
    [25, 19, 'falling star'],
    [26, 16, 0x214aff],
    [27, 6, 'hunt broadhead'],
    [28, 12, 0x5041ff],
    [29, 4, 'venom drop'],
  ] as const;
  for (const [id, age, shape] of cases) {
    for (const remote of [false, true]) {
      const { view, frame, draws, rows, env } = fixture();
      const scene = env.mood;
      const visible = (stream: string) =>
        typeof shape === 'number' ? draws(stream).some((r) => r.tint === shape) : draws(shape).length > 0;
      const snap = ultimateScene(id, age, remote);
      const before = { ...snap, tick: snap.tick - 2, effects: [] };
      view.snapshot = applyDelta(before, delta(before, snap))!;
      view.me = remote ? 'peer' : 'caster';
      const original = structuredClone(view.snapshot.effects);
      frame();
      assert.ok(visible('spell stream'), 'full effect ' + id);
      assert.ok(draws('spell stream').length);
      assert.equal(env.mood === scene, remote);
      if (!remote) assert.ok(env.mood.strength < scene.strength);
      const full = rows.length;
      view.lowEffects = true;
      frame();
      assert.ok(visible('short stream'), 'low effect ' + id);
      assert.ok(rows.length < full, 'low effect ' + id);
      view.reducedMotion = true;
      frame();
      assert.equal(visible('short stream'), false);
      assert.equal(draws('short stream').length, 0);
      assert.equal(env.mood, scene);
      assert.ok(draws('ultimate dial').length);
      view.reducedMotion = false;
      view.overhead = true;
      frame();
      assert.equal(visible('short stream'), false);
      assert.equal(draws('short stream').length, 0);
      assert.ok(draws('ultimate dial').length);
      assert.deepEqual(view.snapshot.effects, original);
      view.snapshot.tick += 70;
      frame();
      assert.equal(draws('ultimate dial').length, 0);
    }
  }
});

await test('Wild hunt limits arrows on screen without spending its budget on targets behind the camera', () => {
  const { view, frame, draws } = fixture();
  const snap = ultimateScene(27, 9);
  const shot = snap.effects.find((f) => f.ultimate === 27 && f.kind === 'shot')!;
  snap.effects = Array.from({ length: 160 }, (_, i) => ({
    ...shot,
    id: 1000 + i,
    to: { ...shot.to!, z: i < 80 ? -32 : -4 },
  }));
  view.snapshot = snap;
  view.me = 'caster';
  frame();
  // Ten detailed targets get two additional arrows each.
  assert.equal(draws('hunt broadhead').length, 32 + 2 * 10);
  assert.ok(draws('hunt broadhead').every((r) => r.opacity < 1));
  view.lowEffects = true;
  frame();
  assert.equal(draws('hunt broadhead').length, 12);
});

await test('Ultimate gestures recover cleanly and yield to aim and weapon fire on every rig', () => {
  const { stage } = fixture();
  for (let id = 24; id <= 29; id++) {
    const hero = { classId: id - 24 };
    const pose = { time: 1, battle: true };
    const base = actor(stage, T(), hero, pose).weaponPose;
    const cast = (progress: number) => ({ ...pose, ultimate: { id, progress } });
    assert.deepEqual(actor(stage, T(), hero, cast(0)).weaponPose, base);
    assert.deepEqual(actor(stage, T(), hero, cast(1)).weaponPose, base);
    assert.notDeepEqual(actor(stage, T(), hero, cast(0.27)).weaponPose, base);
    for (const action of [
      { aim: true },
      { strike: 0.3 },
      { reload: 0.4 },
      { block: true },
      { guard: 0.45 },
      { parry: 0.6 },
      { down: true },
      { reducedMotion: true },
    ]) {
      assert.deepEqual(
        actor(stage, T(), hero, { ...cast(0.27), ...action }).weaponPose,
        actor(stage, T(), hero, { ...pose, ...action }).weaponPose,
      );
    }
  }
});
