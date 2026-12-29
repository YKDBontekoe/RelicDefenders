import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { period, soundtrack, type Layer } from '../apps/client/play/soundtrack';
import { footfall, soundFor, spatial, weaponCue } from '../apps/client/play/audioEffects';
import { recorded, heroLines } from '../apps/client/play/lines';
import { courtyardSound } from '../apps/client/play/courtyardSound';
import { maps, npcs, weapons } from '../packages/content';
import { layout } from '../packages/content/layout';
import { combatState, target } from './client.fixture';

void test('music, atmosphere and dialogue have complete published audio coverage', () => {
  const keys: Layer[] = [
    'hearth',
    'fire',
    'breeze',
    'siege',
    'omen',
    ...maps.map((_, i) => ('region' + i) as Layer),
  ];
  assert.deepEqual(
    readdirSync('apps/client/public/audio')
      .filter((n) => n.endsWith('.mp3'))
      .sort(),
    keys.map((k) => k + '.mp3').sort(),
  );
  for (const key of keys) assert.equal(period(key), key === 'breeze' || key === 'fire' ? 25 : 40);
  const names = [
    ...Array.from({ length: 4 }, (_, i) => heroLines.map((_, j) => 'hero' + i + '-' + j)).flat(),
    ...npcs.flatMap((npc, i) =>
      [...(npc.greetings ?? [npc.greeting]), ...npc.topics].map((_, j) => 'resident' + i + '-' + j),
    ),
  ];
  assert.deepEqual([...recorded].sort(), names.toSorted());
  assert.deepEqual(
    readdirSync('apps/client/public/voices')
      .filter((n) => n.endsWith('.mp3'))
      .sort(),
    names.map((k) => k + '.mp3').sort(),
  );
});

void test('each speaker keeps the reviewed recordings in cue order', () => {
  const takes: Record<string, { speaker: string; cues: unknown[]; sha256: string }> = JSON.parse(
    readFileSync('assets/voices.json', 'utf8'),
  );
  for (const [id, { speaker, cues, sha256 }] of Object.entries(takes)) {
    const hash = createHash('sha256');
    for (const index of cues.keys())
      hash.update(readFileSync(`apps/client/public/voices/${id}-${index}.mp3`));
    assert.equal(hash.digest('hex'), sha256, `Review all lines for ${speaker} together`);
  }
});

void test('battle music builds with pressure and boss phases and returns to a region or the hearth', () => {
  const s = combatState();
  assert.ok(soundtrack().hearth);
  s.phase = 'fortress';
  assert.ok(soundtrack(s, 4).region3);
  assert.ok(soundtrack(s, 999).hearth);
  s.phase = 'prep';
  assert.ok(soundtrack(s).region0);
  assert.equal(soundtrack(s).siege, undefined);
  s.phase = 'combat';
  const base = soundtrack(s);
  s.objectives[0].hit = 3;
  const pressure = soundtrack(s);
  assert.ok(pressure.siege! > base.siege!);
  s.enemies = [target({ boss: 0, phase: 0 })];
  const boss = soundtrack(s);
  s.enemies[0].phase = 3;
  assert.ok(soundtrack(s).omen! > boss.omen! && boss.region0! < base.region0!);
  s.map = 7;
  assert.ok(soundtrack(s).region7);
  assert.equal(soundtrack(s).region0, undefined);
  s.phase = 'victory';
  assert.ok(soundtrack(s).hearth);
  s.phase = 'defeat';
  assert.equal(soundtrack(s).omen, undefined);
});

void test('sound sources rotate with the listener and impacts respect the material and threat', () => {
  const p = combatState().players[0];
  Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0 });
  assert.deepEqual(spatial(p, p), { pan: 0, volume: 1 });
  assert.ok(spatial(p, { x: 5, y: 0, z: 0 }).pan > 0);
  assert.equal(spatial(p, { x: 44, y: 0, z: 0 }).volume, 0);
  assert.ok(spatial({ ...p, yaw: Math.PI / 2 }, { x: 0, y: 0, z: 5 }).pan < 0);
  const scene = layout(0, 256);
  const bridge = scene.solids.find((s) => s.kind === 'bridge')!;
  assert.ok(bridge);
  assert.equal(footfall({ ...p, x: bridge.x, y: bridge.y + bridge.h, z: bridge.z }, scene), 'plank');
  assert.equal(footfall({ ...p, ...scene.water[0], y: 0 }, { ...scene, solids: [] }), 'water');
  assert.deepEqual(
    weapons.map((_, i) => weaponCue(i)),
    [
      'rifle',
      'heavy',
      'heavy',
      'rifle',
      'launch',
      'bow',
      'bow',
      'magic',
      'magic',
      'blade',
      'blade',
      'blade',
      'blade',
      'blade',
      'launch',
    ],
  );
  const e = { id: 1, x: 0, y: 0, z: 0, element: 0, start: 20, end: 40, radius: 1, hostile: true };
  assert.equal(soundFor({ ...e, kind: 'wedge' }), 'telegraph');
  assert.equal(soundFor({ ...e, kind: 'mark' }), 'telegraph');
  assert.equal(soundFor({ ...e, kind: 'shot', crit: true }), 'shatter');
  assert.equal(soundFor({ ...e, kind: 'revive' }), 'restore');
});

void test('courtyard work, canal and passing footsteps play at the right location without stale impacts', () => {
  const state = combatState();
  state.map = 10;
  state.phase = 'fortress';
  const home = layout(10);
  const visitor = state.players[0];
  Object.assign(visitor, home.visits[1]);
  const cues: string[] = [];
  const sound = (name: string) => cues.push(name);
  state.tick = 44;
  courtyardSound(42, state, visitor, home, [], undefined, sound);
  assert.equal(cues.filter((v) => v === 'hammer').length, 1);
  cues.length = 0;
  courtyardSound(12, state, visitor, home, [], undefined, sound);
  assert.equal(cues.length, 0);
  Object.assign(visitor, { x: 0, z: 8.7, y: 0 });
  assert.equal(footfall(visitor, home), 'plank');
  for (let i = 2; i < 235; i += 2) {
    state.tick = i;
    courtyardSound(i - 2, state, visitor, home, [], undefined, sound);
  }
  assert.equal(cues.includes('hammer'), false);
  assert.ok(cues.includes('ripple'));
  assert.ok(cues.includes('footpad'));
  Object.assign(visitor, { x: 8.08, z: 3.12 });
  assert.equal(footfall(visitor, home), 'water');
});
