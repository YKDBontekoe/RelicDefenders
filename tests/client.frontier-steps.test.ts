import assert from 'node:assert/strict';
import test from 'node:test';
import { ModeId } from '../packages/content/ids';
import { elevation, field, sitesNear } from '../packages/content/frontier/land';
import { layout, floorAt, waterAt } from '../packages/content/layout';
import { occupy } from '../packages/content/frontier/solids';
import type { Holding, VisiblePart } from '../packages/content/frontier/estate';
import { passageSound } from '../apps/client/play/terrainSound';
import { footfall } from '../apps/client/play/audioEffects';
import { combatState } from './client.fixture';

const seed = 47213;
const town = sitesNear(seed, field.spawn, 950).find((q) => q.kind === 'settlement' && q.biome === 5)!;
const x = town.x - 14 - 125,
  z = town.z + 166 - 88;
const ground = elevation(seed, x, z);

void test('the shallow Wetlands ford splashes for runners and riders only at water level', () => {
  const area = layout(0, seed, 0, ModeId.Frontier);
  const player = { ...combatState().players[0], x, y: ground, z };
  const pool = waterAt(area, x, z)!;
  assert.ok(pool.y > player.y);
  assert.equal(footfall(player, area), 'water');
  assert.equal(footfall({ ...player, riding: 1 }, area), 'water');
  assert.equal(footfall({ ...player, y: pool.y + 3 }, area), 'step');
  assert.equal(footfall({ ...player, x: x + 26 }, area), 'step');
});

void test('timber crossings over water sound at the height of the boards and leave the lower ford audible', () => {
  const area = layout(0, seed, 0, ModeId.Frontier);
  const player = { ...combatState().players[0], x, y: ground, z };
  const c: Holding = {
    x,
    y: ground,
    z,
    id: 'keep',
    owner: 'owner',
    name: 'Keep',
    level: 3,
    hp: 1000,
    maxHp: 1000,
    parts: [],
    geometry: 0,
  };
  for (const kind of ['bridge', 'drawbridge', 'floor', 'balcony', 'ramp', 'stairs'] as const) {
    const piece: VisiblePart = {
      kind,
      id: 1,
      x: 0,
      y: 3,
      z: 0,
      yaw: Math.PI / 2,
      tier: 1,
      hp: 100,
      maxHp: 100,
    };
    c.parts = [piece];
    c.geometry++;
    occupy(area, [c]);
    const floor = area.spatial!.at(x, z).find((q) => q.y > ground)!;
    assert.equal(
      footfall({ ...player, y: floorAt(floor, x, z) }, area),
      kind === 'stairs' ? 'step' : 'plank',
      kind,
    );
    assert.equal(footfall(player, area), 'water');
    if (kind === 'drawbridge') {
      c.geometry++;
      occupy(area, [{ ...c, parts: [{ ...piece, open: true }] }]);
      assert.equal(footfall({ ...player, y: floorAt(floor, x, z) }, area), 'step');
    }
  }
});

void test('the closest confirmed gate or winch plays once for nearby travelers and stays silent on arrival', () => {
  const player = { ...combatState().players[0], x: 0, y: 3, z: -3, yaw: 0 };
  const plank: VisiblePart = {
    kind: 'drawbridge',
    id: 10,
    tier: 1,
    hp: 1200,
    maxHp: 1320,
    x: 2,
    y: 0,
    z: 0,
    yaw: 0,
  };
  const gate: VisiblePart = { ...plank, kind: 'gatehouse', id: 14, x: -6, z: 4 };
  const home: Holding = {
    x: 0,
    y: 3,
    z: 0,
    id: 'castle',
    owner: 'owner',
    name: 'Keep',
    level: 3,
    hp: 1000,
    maxHp: 1000,
    parts: [plank, gate],
    geometry: 30,
  };
  const open: Holding = {
    ...home,
    geometry: 31,
    parts: [
      { ...gate, open: true },
      { ...plank, open: true },
    ],
  };
  const hear = (old: Holding[], now: Holding) => passageSound(player, old, [now]);
  assert.equal(hear([], open), undefined);
  assert.equal(hear([{ ...home, parts: [] }], open), undefined);
  assert.equal(hear([open], open), undefined);
  assert.equal(hear([home], { ...open, parts: [{ ...plank, hp: 40 }, gate] }), undefined);
  assert.equal(hear([home], { ...open, id: 'visiting' }), undefined);
  assert.equal(hear([home], { ...open, x: 2 }), undefined);
  assert.equal(hear([home], { ...open, parts: [{ ...plank, open: true, x: 80 }] }), undefined);
  const winch = hear([home], open)!;
  assert.equal(winch.cue, 'windlass');
  assert.ok(winch.pan > 0 && winch.gain > 0.2 && winch.gain < 1);
  const turn = hear([open], { ...open, geometry: 32, parts: [gate, open.parts[1]] })!;
  assert.equal(turn.cue, 'creak');
  assert.ok(turn.pan < 0 && turn.gain < winch.gain);
});
