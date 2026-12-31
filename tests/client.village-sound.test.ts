import test from 'node:test';
import assert from 'node:assert/strict';
import { field, sitesNear, type Site } from '../packages/content/frontier/land';
import { buildings, millRace } from '../packages/content/frontier/locations';
import { onLand } from '../packages/content/frontier/trails';
import { initPhysics, type Snapshot } from '../packages/sim';
import { marketCorner } from '../apps/client/render/world/villageMarket';
import { villageSound } from '../apps/client/play/villageSound';
import { fieldConfig, found, homestead, land } from './frontier.fixture';

await initPhysics();
const towns = sitesNear(land.seed, field.spawn, 950).filter((t) => t.kind === 'settlement');
const village = (biome: number) => towns.find((t) => t.biome === biome)!;

function visit(game: ReturnType<typeof homestead>, town: Site, dx = -2) {
  const { root } = marketCorner(land.seed, town);
  Object.assign(game.player, onLand(land.seed, { x: root[3], z: root[11] }, dx, 0), { yaw: 0 });
  return game.world.frame(game.id, fieldConfig);
}

function hear(frame: Snapshot, count = 198) {
  const heard = [];
  for (let tick = 2; tick <= count; tick += 2) {
    const sound = villageSound(frame.players[0], { ...frame, tick: tick - 2 }, { ...frame, tick });
    if (sound) heard.push({ ...sound, tick });
  }
  return heard;
}

void test('the six trades pan from their visible displays and fade as a visitor leaves the square', (t) => {
  const game = homestead();
  t.after(() => game.world.dispose());
  const cues = ['basket', 'foliage', 'lantern', 'quench', 'page', 'ripple'];
  for (const [i, cue] of cues.entries()) {
    const town = village(i);
    const left = hear(visit(game, town));
    const right = hear(visit(game, town, 2));
    assert.equal(left.length, 1);
    assert.equal(left[0].cue, cue);
    assert.ok(left[0].pan > 0.6 && right[0].pan < -0.6);
    assert.ok(left[0].gain < 0.4 && left[0].gain > hear(visit(game, town, 8))[0].gain);
    assert.deepEqual(hear(visit(game, town, 14)), []);
  }
  const mill = buildings(land.seed, village(5)).find((p) => p.form === 'watermill')!;
  Object.assign(game.player, onLand(land.seed, mill, -2, millRace.z - 2));
  const water = hear(game.world.frame(game.id, fieldConfig));
  assert.equal(water.length, 1);
  assert.equal(water[0].cue, 'paddle');
  assert.ok(water[0].pan > 0.5);
});

void test('trade sounds leave quiet intervals and skip stale ticks, arrivals, defeat and fights', (t) => {
  const game = homestead();
  t.after(() => game.world.dispose());
  const { x, y, z } = game.player;
  const frame = structuredClone(visit(game, village(3)));
  const sequence = hear(frame, 198 * 20);
  assert.equal(sequence.length, 20);
  for (const [i, entry] of sequence.entries()) {
    if (i) assert.ok(entry.tick - sequence[i - 1].tick >= 120);
    assert.ok(entry.rate > 0.9 && entry.rate < 1.1);
  }
  assert.ok(new Set(sequence.map((e) => e.rate)).size > 5);
  const now = { ...frame, tick: sequence[0].tick };
  const old = { ...now, tick: now.tick - 2 };
  const listener = now.players[0];
  assert.ok(villageSound(listener, old, now));
  assert.equal(villageSound(listener, now, now), undefined);
  assert.equal(villageSound(listener, { ...old, tick: now.tick - 9 }, now), undefined);
  assert.equal(villageSound(listener, { ...old, players: [] }, now), undefined);
  assert.equal(
    villageSound(listener, { ...old, players: [{ ...listener, connected: false }] }, now),
    undefined,
  );
  assert.equal(villageSound(listener, { ...old, frontier: undefined }, now), undefined);
  assert.equal(villageSound({ ...listener, x: listener.x + 6 }, old, now), undefined);
  assert.equal(villageSound({ ...listener, state: 'dead' }, old, now), undefined);
  assert.equal(villageSound(listener, old, { ...now, phase: 'combat' }), undefined);
  assert.equal(villageSound(listener, { ...old, phase: 'combat' }, now), undefined);

  Object.assign(game.player, { x, y, z });
  game.action(found);
  game.action({ type: 'siege', difficulty: 0, risks: [], confirm: true });
  const siege = game.world.sieges.owners.get(game.id)!.view();
  now.frontier!.assaults = [{ ...siege, combat: false }];
  assert.equal(villageSound(listener, old, now), undefined);
  now.frontier!.assaults = [{ ...siege, participants: [], combat: true }];
  assert.equal(villageSound(listener, old, now), undefined);
});
