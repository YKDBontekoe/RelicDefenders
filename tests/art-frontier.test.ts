import test from 'node:test';
import assert from 'node:assert/strict';
import { actor } from '../apps/client/render/actors/actors';
import { classes } from '../packages/content';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { at, build, type M, ID, T } from '../apps/client/render/core/sculpt';
import { riftStorm } from '../apps/client/render/world/marketRoad';
import { elevation, type Site } from '../packages/content/frontier/land';
import { FallingStone } from '../apps/client/render/world/castleDamage';
import { parts, type Design, specification } from '../packages/content/frontier/rules';
import { DefenseId } from '../packages/content/ids';
import { stagedDefense, placementMarks } from '../apps/client/render/world/castleGuides';
import { ridingGates, stableFlag } from '../apps/client/render/world/courserGates';
import { circuitGates, circuitPost } from '../packages/content/frontier/circuits';
import { gallery } from '../apps/client/render/world/castleYards';
import { furnishings } from '../apps/client/render/world/castleRooms';
import { liveries } from '../apps/client/render/world/castleWalls';
import { masonry } from '../apps/client/render/world/castleWalls';
import { treasure } from '../apps/client/render/world/moonmoths';
import { keepsakePose } from '../apps/client/render/world/keepsakeMotion';
import { heirloom } from '../apps/client/render/world/heirlooms';
import { village } from '../apps/client/render/world/villages';
import { delivery, porters } from '../apps/client/render/world/villageLife';
import { handwork } from '../apps/client/render/world/instruments';
import { J } from '../apps/client/render/actors/costumes';
import { beneath } from '../packages/content/layout';
import { buildings as villageParts, landmarkSolids, millRace } from '../packages/content/frontier/locations';
import { millChannel, runningMill } from '../apps/client/render/world/millrace';
import { wheel } from '../apps/client/render/world/machinery';
import { regionStyle } from '../apps/client/render/world/regions';
import { field, sitesNear, biomes } from '../packages/content/frontier/land';
import { tales } from '../packages/content/frontier/tales';
import { wayfinding } from '../apps/client/play/wayfinding';
import { emptyEstate } from '../packages/content/frontier/estate';
import type { FrontierPocket, Player } from '../packages/sim/types';
import { trailLights } from '../apps/client/render/world/trailLights';
import { siegeSignals } from '../apps/client/render/world/siegeSignals';
import type { Effect, Snapshot, FrontierView } from '../packages/sim/types';

const seed = 47213;
function setting() {
  const camera = new Director();
  const e = { camera, time: 1.75, dt: 1 / 60, resolution: 1, mood: DAY, low: false };
  const frames = new Map<string, M>();
  const stage: Stage = {
    light() {},
    draw(key, recipe, root = ID, _color, _alpha, _layer, joints, detail) {
      assert.ok(root.every(Number.isFinite), key);
      if (joints) for (const m of joints) if (m) assert.ok(m.every(Number.isFinite), key);
      if (!frames.has(key)) {
        const mesh = typeof recipe === 'function' ? build(recipe, detail) : recipe;
        assert.ok(mesh.vertices.length && mesh.vertices.every(Number.isFinite), key);
      }
      frames.set(key, root);
    },
  };
  return { stage, camera, e, frames };
}
void test('the six village silhouettes turn their own mechanisms and have six different keepsakes', () => {
  const places = sitesNear(seed, field.spawn, 950);
  const sizes = new Set<number>();
  for (const [biome, t] of tales.entries()) {
    const q = places.find((q) => q.name === t.home)!;
    const { stage, camera, e, frames } = setting();
    camera.eye = [q.x, q.y + 2, q.z - 16];
    const draw = () => village(stage, camera, e, q, regionStyle(biomes[biome].region), seed, 16);
    draw();
    assert.ok(frames.has('roads/warden/' + biome));
    assert.ok(frames.has('village/keepsake/' + biome));
    const key = ['sails', '', '', '', 'astrolabe', 'paddles'][biome];
    if (key) {
      const initial = frames.get('village/' + key);
      assert.ok(initial);
      e.time += 1;
      draw();
      assert.notDeepEqual(frames.get('village/' + key), initial);
    }
    sizes.add(
      build((s) => {
        assert.equal(heirloom(s, t.relic, t.hue), true);
      }).vertices.length,
    );
  }
  assert.equal(sizes.size, tales.length);
});

void test('broken wall silhouettes differ, and confirmed debris lands and expires without new effects', () => {
  const whole = build((s) => masonry(s, 'wall', 0, 1, false));
  const damaged = build((s) => masonry(s, 'wall', 0, 1, false, true));
  assert.notDeepEqual(whole.vertices.length, damaged.vertices.length);
  for (const rubble of ['stone', 'timber', 'metal'] as const) {
    const { stage, camera, e, frames } = setting();
    const f: Effect = {
      id: 812,
      kind: 'explosion',
      start: 3,
      end: 25,
      x: 0,
      y: 4,
      z: 0,
      element: 0,
      radius: 2.6,
      hostile: true,
      rubble,
    };
    const debris = new FallingStone();
    const key = 'wall/shard/' + rubble;
    debris.draw(stage, camera, e, seed, 3, [f]);
    const thrown = frames.get(key);
    assert.ok(thrown);
    debris.draw(stage, camera, e, seed, 64, []);
    const landed = frames.get(key);
    assert.ok(landed && landed[7] >= 3 && landed[7] < 3.22);
    assert.notDeepEqual(landed, thrown);
    frames.clear();
    debris.draw(stage, camera, e, seed, 108, []);
    assert.equal(frames.size, 0);
  }
});

void test('every mounted class has two distinct hand sockets through all equipped grips and mounting transitions', () => {
  const stage: Stage = { draw() {}, light() {} };
  for (const [classId, role] of classes.entries())
    for (const weapon of role.weapons) {
      for (const riding of [0, 0.013, 0.5, 0.983, 1, 0.46, 0]) {
        const view = actor(
          stage,
          ID,
          { classId, weapon },
          { battle: true, speed: 9, riding, time: 2.86, step: 0.345, lowered: 0.65 },
        );
        assert.ok(view.hand.every(Number.isFinite) && view.palm.every(Number.isFinite));
        if (riding) assert.ok(view.hand[0] - view.palm[0] > 0.153, role.name);
      }
    }
});

void test('the searcher sees an open lid, while moonmoths still lead another player to the treasure', () => {
  const q = sitesNear(seed, { x: -166, z: 31 }, 7).find((q) => q.kind === 'hollow')!;
  const { stage, camera, e, frames } = setting();
  camera.eye = [q.x, q.y + 2, q.z - 13];
  const draw = (now: number) =>
    treasure(stage, camera, e, q, seed, now, { origin: q, searched: { [q.id]: 20 }, rewards: [] });
  draw(19);
  assert.ok(frames.has('glade/chest/1/1'));
  assert.ok(!frames.has('glade/wing'));
  frames.clear();
  draw(20);
  assert.ok(frames.has('glade/chest/1/0'));
  const wing = frames.get('glade/wing');
  assert.ok(wing);
  e.time += 0.125;
  draw(20);
  assert.notDeepEqual(frames.get('glade/wing'), wing);
  assert.ok(build((s) => assert.ok(heirloom(s, 'moth', 0x69f8ff))).vertices.length);
});

void test('every corner of each loading gallery supports the advertised roof height', () => {
  for (const kind of ['lumber', 'store', 'mine', 'workshop'] as const)
    for (const detail of [0, 1]) {
      const { w, d, h } = parts[kind];
      const v = build((s) => gallery(s, kind, 0x5979df), detail).vertices;
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          let atHeight = false;
          for (let i = 0; i < v.length; i += 8)
            if (v[i] * x > w / 2 - 0.117 && v[i + 2] * z > d / 2 - 0.117 && Math.abs(v[i + 1] - h) < 0.01)
              atHeight = true;
          assert.ok(atHeight, kind + ' upper corner ' + x + ',' + z);
        }
    }
});

void test('riding trials show one illuminated arch and a separate turn marker until the final gate', () => {
  const sites = sitesNear(seed, field.spawn, 950);
  for (const [biome, t] of tales.entries()) {
    const village = sites.find((q) => q.name === t.home)!;
    const { stage, camera, frames } = setting();
    const p = circuitPost(seed, village);
    const gates = circuitGates(seed, village);
    camera.eye = [p.x, p.y + 2, p.z - 3];
    stableFlag(stage, camera, seed, village, 0);
    assert.ok(frames.has('roads/circuit/flag/' + biome));
    for (const gate of [0, 1, gates.length - 1]) {
      frames.clear();
      assert.deepEqual(
        ridingGates(stage, camera, seed, { village, opened: 0, mount: 0, gate }, p, 1.5),
        gates[gate],
      );
      assert.ok(frames.has('roads/circuit/gate/' + biome));
      assert.equal(frames.has('roads/circuit/turn/' + biome), gate < gates.length - 1);
    }
    frames.clear();
    ridingGates(
      stage,
      camera,
      seed,
      { village, opened: 0, mount: 0, gate: gates.length, start: 1, finish: 800 },
      p,
      1.5,
    );
    assert.equal(frames.size, 0);
  }
});

void test('the build arrow climbs the actual ramp and a queued ceiling launcher hangs from the mount', () => {
  const { stage, camera, e, frames } = setting();
  const lines: M[] = [];
  const draw = stage.draw;
  const teal = 0x7affed;
  stage.draw = (key, recipe, root, hue, ...args) => {
    if (key === 'line' && root) lines.push(root);
    if (key.startsWith('tower/')) assert.equal(hue, teal);
    draw(key, recipe, root, hue, ...args);
  };
  const origin = { x: 2, z: 8, y: 1.5 };
  const ramp: Design = { kind: 'ramp', x: -7, z: 0, y: 0, yaw: Math.PI / 2, tier: 1 };
  placementMarks(stage, origin, ramp, teal);
  const shaft = lines.at(-3)!;
  const foot = at(shaft, [0, 0, 0]);
  const top = at(shaft, [0, 1, 0]);
  assert.ok(top[0] > foot[0] && top[1] > foot[1] && Math.abs(top[2] - foot[2]) < 0.001);
  assert.ok(Math.abs((top[1] - foot[1]) / (top[0] - foot[0]) - parts.ramp.h / parts.ramp.d) < 0.0001);
  const ceiling: Design = {
    kind: 'defense',
    x: 1,
    z: 2,
    y: 5,
    yaw: Math.PI / 6,
    tier: 3,
    defense: {
      kind: DefenseId.CeilingVolley,
      surface: 'ceiling',
      hero: 'keeper',
      priority: 0,
      branch: 1,
      evolution: -1,
    },
  };
  stagedDefense(stage, camera, e, origin, ceiling, teal);
  const inverted = frames.get('tower/' + DefenseId.CeilingVolley + '/3/1');
  assert.ok(inverted);
  assert.ok(inverted[5] < 0);
  assert.deepEqual(at(inverted, [0, 0, 0]), [3, 6.5, 10]);
  assert.ok(Math.abs(frames.get('band00')![7] - (6.571 - specification(ceiling).h)) < 0.0001);
});

void test('stained glass, rugs and carved chairs stay within the space reserved by their blueprints', () => {
  for (const kind of ['window', 'rug', 'chair'] as const) {
    const { w, d, h } = parts[kind];
    for (const detail of [0, 1]) {
      const designs = liveries.map((hue) => build((s) => furnishings(s, kind, hue, false), detail).vertices);
      for (const [j, v] of designs.entries()) {
        assert.ok(v.length && v.every(Number.isFinite));
        if (j) assert.notDeepEqual(v, designs[0]);
        for (let i = 0; i < v.length; i += 8) {
          assert.ok(Math.abs(v[i]) <= 0.5 * w + 0.001, kind + ' width ' + v[i]);
          assert.ok(Math.abs(v[i + 2]) <= 0.5 * d + 0.001, kind + ' depth ' + v[i + 2]);
          assert.ok(v[i + 1] >= -0.001 && v[i + 1] <= h + 0.001, kind + ' height ' + v[i + 1]);
        }
      }
    }
  }
});

void test('market deliveries stay in the street with both hands on the crate and no motion in reduced mode', () => {
  const sites = sitesNear(seed, field.spawn, 950);
  for (const [biome, t] of tales.entries()) {
    const town = sites.find((p) => p.name === t.home)!;
    const buildings = landmarkSolids(seed, town);
    const { stage, camera, e, frames } = setting();
    camera.eye = [town.x, town.y + 2, town.z - 16];
    const draw = stage.draw;
    const key = 'village/delivery/' + biome;
    stage.draw = (name, model, root, color, alpha, layer, joints, ...args) => {
      if (name === key) {
        const parcel = joints![handwork.main]!;
        for (const [side, hand] of [
          [-1, J.handL],
          [1, J.handR],
        ]) {
          const attach = at(parcel, [side * 0.299, 0.015, 0]);
          const wrist = at(joints![hand]!, [0, 0, 0]);
          assert.ok(Math.hypot(...attach.map((x, i) => x - wrist[i])) < 0.001, t.home);
        }
      }
      draw(name, model, root, color, alpha, layer, joints, ...args);
    };
    for (let i = 0; i < 520; i++) {
      const p = delivery(i / 10, biome);
      assert.ok(
        buildings.every((box) => !beneath(box, town.x + p.x, town.z + p.z, 0.615)),
        t.home,
      );
      if (i % 65 === 0) porters(stage, camera, { ...e, time: i / 10 }, town, seed);
    }
    const still = (time: number) => {
      frames.clear();
      porters(stage, camera, { ...e, still: true, time }, town, seed);
      return frames.get(key);
    };
    const pose = still(1);
    assert.ok(pose, t.home);
    assert.deepEqual(still(33), pose);
  }
});

void test('repair light leads to the nearest wall and core alarms belong to this battle, even with motion reduced', () => {
  const { stage, camera, e, frames } = setting();
  camera.eye = [0, 5, -27];
  const core = {
    owner: 'owner',
    x: 1,
    y: 3,
    z: -2,
    hp: 500,
    maxHp: 1000,
    parts: [{ kind: 'gatehouse', id: 19, x: 0, y: 0, z: -8, hp: 86, yaw: 0 }],
  };
  const battle = {
    owner: core.owner,
    combat: true,
    participants: [{ id: 'owner' }, { id: 'helper' }],
    channel: { part: 19, elapsed: 12 },
  };
  const s = {
    frontier: { holdings: [core], assaults: [battle] },
    players: [{ id: core.owner, x: 8, y: 3, z: -10, state: 'alive', connected: true, yaw: 1 }],
    objectives: [{ x: 1, z: -2, hit: 0 }],
  } as unknown as Snapshot;
  siegeSignals(stage, camera, e, s, 'spectator');
  assert.equal(frames.size, 0);
  siegeSignals(stage, camera, e, s, 'helper');
  const end = at(frames.get('line')!, [0, 1, 0]);
  assert.ok(end[0] > 5 && end[0] < 5.13);
  // The sparks hover just in front of the surface. The ray from the right hand
  // must meet the gate at the closest point on its east face.
  const beam = frames.get('line')!;
  const face = at(beam, [0, (5 - beam[3]) / beam[1], 0]);
  assert.ok(Math.abs(face[2] + 10) < 1e-6);
  frames.clear();
  s.frontier!.assaults[0].channel = undefined;
  siegeSignals(stage, camera, e, s, 'owner');
  assert.equal(frames.size, 0);
  s.objectives[0].hit = 13;
  siegeSignals(stage, camera, { ...e, still: true }, s, 'owner');
  const crown = at(frames.get('line')!, [0, 1, 0]);
  assert.ok(crown[1] > 14);
  const frozen = frames.get('star');
  siegeSignals(stage, camera, { ...e, time: 99, still: true }, s, 'owner');
  assert.deepEqual(frames.get('star'), frozen);
  frames.clear();
  s.objectives[0].hit = 0;
  core.hp = 220;
  siegeSignals(stage, camera, e, s, 'owner');
  assert.ok(frames.has('halo'));
  frames.clear();
  battle.combat = false;
  siegeSignals(stage, camera, e, s, 'owner');
  assert.equal(frames.size, 0);
});

void test('the leading light clears a mounted rider and settles back into the road near the destination', () => {
  const { camera, stage, e, frames } = setting();
  const w: FrontierView = {
    land: { version: field.version, seed },
    sites: [],
    group: [],
    now: 1,
    holdings: [],
    assaults: [],
    geometry: 0,
  };
  const journey = {
    origin: { x: 0, y: 3, z: -6 },
    destination: { x: 0, y: 3, z: -32 },
    rewards: [],
    searched: {},
  };
  const still = { ...e, still: true };
  trailLights(stage, camera, still, w, journey);
  const foot = at(frames.get('roads/wisp')!, [0, 0, 0]);
  const ride = { ...journey, origin: { ...journey.origin, riding: 0 } };
  trailLights(stage, camera, still, w, ride);
  const mounted = at(frames.get('roads/wisp')!, [0, 0, 0]);
  assert.equal(mounted[2], foot[2]);
  assert.equal(mounted[0], foot[0]);
  assert.ok(mounted[1] > foot[1] + 1.3);
  assert.ok(mounted[1] > 6);
  frames.clear();
  trailLights(stage, camera, still, w, { ...ride, destination: { x: 0, y: 3, z: -11 } });
  assert.equal(frames.has('roads/wisp'), false);
});

void test('earning a warden design restores its missing parts with attached hinges at home or on a miniature', () => {
  const places = sitesNear(seed, field.spawn, 950);
  for (const [biome, t] of tales.entries()) {
    const q = places.find((v) => v.name === t.home)!;
    const before = build((s) => heirloom(s, t.relic, t.hue, false));
    const complete = build((s) => heirloom(s, t.relic, t.hue));
    assert.ok(complete.vertices.length > before.vertices.length, t.home);
    const { stage, camera, e, frames } = setting();
    const seen = new Map<string, (M | undefined)[] | undefined>();
    const tracked: Stage = { ...stage, draw: keyDraw };
    function keyDraw(...args: Parameters<Stage['draw']>) {
      seen.set(args[0], args[6]);
      stage.draw(...args);
    }
    const draw = (earned: boolean, still: boolean) =>
      village(tracked, camera, { ...e, still }, q, regionStyle(biomes[biome].region), seed, 16, earned);
    draw(false, false);
    const name = 'village/keepsake/' + biome;
    assert.equal(seen.get(name), undefined);
    assert.ok(!frames.has(name + '/earned'));
    draw(true, false);
    assert.equal(seen.get(name + '/earned')?.length, complete.joints);
    draw(true, true);
    assert.equal(seen.get(name + '/earned'), undefined);
    for (const root of [T(8, 3, -2, Math.PI, 0, 0, 0.608), T(-17, 4, -33, 1.3)]) {
      const pose = keepsakePose(t.relic, root, 0)!;
      const next = keepsakePose(t.relic, root, 1.45)!;
      assert.deepEqual(pose[0], root);
      assert.notDeepEqual(next, pose);
      for (let j = 0; j < 20; j++) {
        const sample = keepsakePose(t.relic, root, j * 0.51)!;
        assert.ok(sample.length === complete.joints && sample.every((m) => m.every(Number.isFinite)));
        if (t.relic === 'bell') {
          const a = at(sample[1], [0, 1.625, 0]),
            b = at(sample[2], [0, 1.625, 0]);
          assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6);
        }
      }
    }
  }
});

void test('the moving Reedhaven wheel stays inside its shared collision and dips into the millrace', () => {
  const town = sitesNear(seed, field.spawn, 950).find((q) => q.name === 'Reedhaven')!;
  const mill = villageParts(seed, town).find((q) => q.form === 'watermill')!;
  const obstacles = landmarkSolids(seed, town);
  const { stage, frames } = setting();
  const inside = (x: number, y: number, z: number) => {
    assert.ok(
      obstacles.some((o) => beneath(o, x, z, 0.003) && y >= o.y && y <= o.y + o.h + 0.004),
      'mill surface at ' + [x - mill.x, y - mill.y, z - mill.z].map((n) => n.toFixed(3)).join(', '),
    );
  };
  for (const detail of [0, 1]) {
    const channel = build(millChannel, detail).vertices;
    for (let i = 0; i < channel.length; i += 8)
      inside(mill.x + channel[i], mill.y + channel[i + 1], mill.z + channel[i + 2]);
    const blades = build((s) => wheel(s, 0x875332, 0xffc364, !!detail), detail).vertices;
    for (let frame = 0; frame < 10; frame++) {
      runningMill(stage, mill, frame * 0.261, false);
      const root = frames.get('village/paddles')!;
      let low = Infinity;
      for (let i = 0; i < blades.length; i += 8) {
        const p = at(root, [blades[i], blades[i + 1], blades[i + 2]]);
        inside(...p);
        low = Math.min(low, p[1] - mill.y);
      }
      assert.ok(low > 0.21 && low < millRace.water, 'paddles cross water and clear the bottom');
    }
  }
  const foam = frames.get('village/foam')!;
  runningMill(stage, mill, 0, false);
  assert.notDeepEqual(frames.get('village/foam'), foam);
});

void test('the claimed crossroads marker fits the arrival strip and clears building, scouting and siege sightlines', () => {
  const { camera, e, frames, stage } = setting();
  const w: FrontierView = {
    land: { seed, version: field.version },
    holdings: [],
    group: [],
    now: 1,
    sites: [],
    assaults: [],
    geometry: 0,
  };
  const p = { ...field.spawn, y: 3, id: 'guest' } as Player;
  const info = { estate: emptyEstate() } as FrontierPocket;
  function post(preparing = false) {
    frames.clear();
    trailLights(stage, camera, e, w, wayfinding(w, p, info, preparing)!);
    return frames.get('roads/fingerpost');
  }
  const top = (root: M) => at(root, [0, 3.04, 0])[1] - 3;
  assert.ok(top(post()!) > 2.9);
  w.holdings.push({
    x: 0,
    y: 3,
    z: 0,
    owner: 'owner',
    id: 'fortress',
    level: 1,
    maxHp: 2200,
    hp: 2200,
    name: 'Guest',
    parts: [],
    geometry: 0,
  });
  const marker = post()!;
  assert.ok(top(marker) < 1.48);
  for (const d of [-1, 1]) {
    const [x, , z] = at(marker, [1.064 * d, 1.87, 0.14]);
    assert.ok(Math.abs(x - field.spawn.x) < 2 && Math.abs(z - field.spawn.z) < 2);
  }
  assert.equal(post(true), undefined);
  info.active = 'fortress';
  assert.equal(post(), undefined);
});

void test('the guide moves within sight on a backward or sideways turn and leads out again as the camera turns', () => {
  const { camera, e, frames, stage } = setting();
  const w: FrontierView = {
    land: { seed, version: field.version },
    holdings: [],
    group: [],
    now: 1,
    sites: [],
    assaults: [],
    geometry: 0,
  };
  const origin = { x: 0, z: -6, y: 3 };
  for (const [x, z] of [
    [0, -24],
    [24, 0],
    [-24, 0],
  ]) {
    const journey = { origin, destination: { x, y: 3, z: origin.z + z }, searched: {}, rewards: [] };
    const light = () => {
      trailLights(stage, camera, { ...e, still: true }, w, journey);
      return at(frames.get('roads/wisp')!, [0, 0, 0]);
    };
    camera.forward = [0, 0, 1];
    const first = light();
    const span = Math.hypot(first[0], first[2] - origin.z);
    assert.ok(span > 1 && span < 2.1, 'first light distance ' + span);
    assert.ok(first[0] * x + (first[2] - origin.z) * z > 0);
    assert.ok(first[1] > origin.y + 1.85);
    camera.forward = [x / 24, 0, z / 24];
    const far = light();
    assert.ok(Math.hypot(far[0], far[2] - origin.z) > 8);
  }
});

void test('a cleared rift grounds seven shards and leaves the private chest clear even in still mode', () => {
  const camera = new Director();
  const seed = 33231;
  const storm: Site = {
    x: 57,
    y: 3,
    z: -157,
    biome: 1,
    kind: 'rift',
    id: 'slot',
    name: 'Storm',
    cleared: true,
  };
  const fragments: M[] = [];
  const stage: Stage = {
    light() {
      assert.fail('the storm light should be out');
    },
    draw(key, recipe, root = ID) {
      assert.equal(key, 'roads/sealed');
      const v = (typeof recipe === 'function' ? build(recipe) : recipe).vertices;
      const [x, y, z] = at(root, [0, 0, 0]);
      assert.ok(Math.abs(y - elevation(seed, x, z)) < 0.0001);
      for (let i = 0; i < v.length; i += 8) {
        const p = at(root, [v[i], v[i + 1], v[i + 2]]);
        assert.ok(Math.hypot(p[0] - storm.x, p[2] - storm.z) > 1.3);
      }
      fragments.push(root);
    },
  };
  for (const still of [false, true])
    riftStorm(
      stage,
      camera,
      storm,
      { camera, time: 2.24, dt: 1 / 60, resolution: 1, mood: DAY, low: false, still },
      7,
      seed,
    );
  assert.equal(fragments.length, 14);
  assert.deepEqual(fragments.slice(0, 7), fragments.slice(7));
});
