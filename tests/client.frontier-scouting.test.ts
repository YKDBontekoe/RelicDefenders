import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { initPhysics } from '../packages/sim';
import { buildHero } from '../packages/progression/build';
import { estateAccount } from '../packages/progression/estate';
import { cores } from '../packages/content/frontier/rules';
import { emptyEstate, type Holding } from '../packages/content/frontier/estate';
import { fieldConfig, found, homestead, piece } from './frontier.fixture';
import { finishSiege } from '../packages/sim/frontier/stakes';
import {
  waveCountdown,
  resultWave,
  scoutingReport,
  siegeFootprints,
  siegeScale,
} from '../apps/client/play/siegeChart';
import { signalFire } from '../apps/client/render/core/scouting';

await initPhysics();

void test('the scout map previews the real first attack, follows the defended castle, and leaves spectators on the road atlas', (t) => {
  const { world, p, id, action, estate } = homestead();
  t.after(() => world.dispose());
  action(found);
  const helper = randomUUID(),
    other = randomUUID();
  const foreign = emptyEstate();
  foreign.castle = { ...structuredClone(estate().castle!), owner: helper, id: randomUUID(), x: 370 };
  world.load({ owner: helper, name: 'Keel', estate: foreign });
  world.join(other, helper, 'Keel', [buildHero(p, p.heroes[0])], []);
  const report = (viewer: string) =>
    scoutingReport(world.frame(viewer, fieldConfig), world.privateState(viewer).frontier);
  assert.equal(report(id), undefined);
  const forecast = scoutingReport(world.frame(id, fieldConfig), world.privateState(id).frontier, {
    rank: 0,
    risks: [],
  })!;
  assert.equal(forecast.keep.owner, id);
  assert.equal(forecast.wave, 1);
  assert.ok(forecast.plan.count > 0 && forecast.bearings.length > 0);
  action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  const active = report(id)!;
  assert.equal(active.wave, 1);
  assert.deepEqual(active.plan, forecast.plan);
  assert.equal(report(helper), undefined);
  const { save } = world.change(
    other,
    helper,
    { revision: estate().revision, request: randomUUID(), action: { type: 'reinforce', siege: siege.b.id } },
    estateAccount(p),
    world.now,
  );
  save.estate.revision++;
  world.load(save);
  const assisted = report(helper)!;
  assert.equal(assisted.keep.owner, id);
  assert.equal(assisted.wave, 1);
  assert.deepEqual(assisted.plan, report(id)!.plan);
  const s = world.frame(helper, fieldConfig);
  const pocket = world.privateState(helper).frontier;
  assert.equal(scoutingReport({ ...s, frontier: { ...s.frontier!, assaults: [] } }, pocket), undefined);
  assert.equal(scoutingReport({ ...s, frontier: { ...s.frontier!, holdings: [] } }, pocket), undefined);
  siege.b.combat = false;
  siege.b.remaining = 2700;
  world.step(world.now + 1000 / 30);
  assert.equal(report(helper)?.battle?.combat, false);
  assert.equal(report(helper)?.wave, 2);
  assert.equal(report(id)?.wave, 2);
});

void test('the fire on the map is on the correct side at all five sizes and all eight approaches', () => {
  const north = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ];
  for (const [i, level] of cores.entries()) {
    const keep: Holding = {
      x: -716,
      y: 9,
      z: 788,
      owner: 'owner',
      id: 'fort',
      name: 'Fort',
      level: i + 1,
      hp: level.hp,
      maxHp: level.hp,
      parts: [],
      geometry: 0,
    };
    const chart = siegeScale(keep, { x: keep.x + 3, z: keep.z - 2 });
    assert.deepEqual(chart.project(keep), { x: 0, y: 0 });
    for (const [index, dir] of north.entries()) {
      const beacon = signalFire(keep, index);
      assert.ok(chart.visible(beacon));
      const q = chart.fire(index);
      assert.deepEqual(q, chart.project(beacon));
      const distance = Math.hypot(q.x, q.y);
      assert.ok(Math.abs(distance - (level.radius + 9)) < 1e-5);
      assert.deepEqual(
        [q.x, q.y].map((v) => (Math.abs(v) < 1e-4 ? 0 : Math.sign(v))),
        dir,
      );
    }
  }
});

void test('the public plan shows the shield at the raised hinge and marks half-health defenses', (t) => {
  const { world, id, action, order, seconds } = homestead();
  t.after(() => world.dispose());
  action(found);
  order(piece('wall', 4, 4));
  seconds(15);
  const p = world.frame(id, fieldConfig).frontier!.holdings[0].parts[0];
  const bridge = { ...p, x: 0, y: 0, z: 0, yaw: 0, kind: 'drawbridge' as const };
  const down = siegeFootprints([bridge]);
  const up = siegeFootprints([{ ...bridge, open: true }]);
  assert.match(down.walls, /v8h/);
  assert.match(up.walls, /v0\.4h/);
  const tower = { ...p, kind: 'defense' as const, hp: 500, maxHp: 1000 };
  const paths = siegeFootprints([p, { ...p, unfinished: true }, tower, { ...tower, hp: 501 }]);
  for (const path of Object.values(paths)) assert.ok(path.startsWith('M'));
});

void test('defeats name the wave in combat and never add a clear to the record', (t) => {
  const { world, id, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ type: 'siege', difficulty: 0, risks: [], confirm: true });
  const fight = world.sieges.owners.get(id)!;
  for (let tick = 0; tick < 4500 && !fight.lost; tick++) world.step(world.now + 1000 / 30);
  assert.ok(fight.lost);
  const { record, save } = finishSiege(world.land.seed, fight.capture(), world.now, true);
  assert.equal(record.wave, 0);
  assert.equal(save.estate.history.best, 0);
  assert.equal(resultWave(record), 1);
  assert.equal(resultWave({ wave: 5, lost: true }), 6);
  assert.equal(resultWave({ wave: 5, lost: false }), 5);
});

void test('helpers see the paused preparation and owner grace separately until the host returns or grace ends', () => {
  const owner = { id: 'host', name: 'Keeper', lives: 0, online: false };
  const helper = { id: 'guest', name: 'Helper', lives: 2, online: true };
  const state = {
    owner: owner.id,
    wave: 5,
    grace: 120 * 30,
    remaining: 90 * 30,
    participants: [helper, owner],
  };
  const label = () => waveCountdown(state, (s) => Math.ceil(s) + 's');
  assert.equal(label(), 'Owner away · 120s to rejoin · 90s prep left');
  state.grace = 1;
  assert.equal(label(), 'Owner away · 1s to rejoin · 90s prep left');
  owner.online = true;
  assert.equal(label(), 'Wave 6 starts in 90s');
  owner.online = false;
  state.grace = 0;
  state.remaining = 30 * 27;
  assert.equal(label(), 'Wave 6 starts in 27s');
});
