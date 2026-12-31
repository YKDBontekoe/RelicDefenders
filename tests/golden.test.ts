import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  abilities,
  classes,
  daily,
  defenses,
  enemies,
  indoorMaps,
  indoorSiege,
  maps,
  ModeId,
  modes,
  pets,
  weapons,
} from '../packages/content';
import {
  firstDraftSkill,
  skillTree,
  applyReward,
  freshProfile,
  release,
  reserve,
  toLoadout,
  type Action,
} from '../packages/progression';
import { initPhysics, Mission, type Config } from '../packages/sim';
import { companion, defense, encounter, spells, weapon } from './golden.combat';
import { catalogIds } from './golden.ids';
import ids from './golden.ids.json' with { type: 'json' };
import { fixture, reward } from './progress.fixture';
import { basicHero, commands, config, driver, play } from './sim.fixture';
import hashes from './golden.hashes.json' with { type: 'json' };
import protocolSevenHashes from './golden.protocol-7.hashes.json' with { type: 'json' };

import protocolEightWaves from './golden.protocol-8.hashes.json' with { type: 'json' };

import protocolNineEconomy from './golden.protocol-9.hashes.json' with { type: 'json' };

import combatEffects from './golden.effects.hashes.json' with { type: 'json' };
import type { Snapshot } from '../packages/sim/types';

// Each changed combat stream has two independent checks. Gameplay digests
// come from main (f63242f) before adding visual metadata. The complete wire
// digest also covers every effect, projectile owner and their field order.
const visualCases: Readonly<Record<string, { gameplay: string; wire: string }>> = combatEffects;
function gameplayFrame(values: unknown[]) {
  const snapshot = values[0] as Snapshot | undefined;
  if (!snapshot?.effects) return values;
  const projectiles = snapshot.projectiles.map(({ owner: _owner, ...p }) => p);
  return [{ ...snapshot, effects: undefined, projectiles }, ...values.slice(1)];
}

// Isolate the reviewed stream and progression changes. Retain all other replay checks.
const changes: Readonly<Record<string, string>> = protocolNineEconomy;
const revised = new Set([
  'indoor 3',
  'complete indoor siege',
  'spells 2',
  'weapon 1',
  ...[...classes.keys()].map((id) => 'progression ' + id),
  'trade settlement',
  'trade refund',
]);
const waves: Readonly<Record<string, string>> = protocolEightWaves;
// The persistent world has no authored opening. Its shared simulation is
// exercised across multiple parties, movement and reload in sim.frontier.test.ts.
const missionModes = [...modes.keys()].filter((id) => id !== ModeId.Frontier);
const rebalanced = new Set([
  ...missionModes.filter((id) => id !== ModeId.Headquarters).map((id) => 'mode ' + id),
  ...[...maps.keys()].slice(1).map((id) => 'campaign ' + id),
  ...[...indoorMaps.keys()].slice(1).map((id) => 'indoor ' + id),
  'complete indoor siege',
]);
const legacy: Readonly<Record<string, string>> = hashes;
const expected: Readonly<Record<string, string>> = protocolSevenHashes;
const registered = new Set<string>();

// Only the additive fields in protocol 7 are absent from the protocol 6 baseline.
// Keep all labels, values, array positions and the order of the pre-existing fields.
const additions = new Set([
  'cueKind',
  'buffKinds',
  'promptKind',
  'promptResident',
  'noticeBoss',
  'weaponReload',
]);
function protocolSix(key: string, value: unknown) {
  return additions.has(key) ? undefined : value;
}

await initPhysics();

void test('catalog and saved skill IDs retain their identities', () => {
  assert.deepEqual(catalogIds(), ids);
  assert.equal(skillTree.length, firstDraftSkill, 'Pin every draft branch before releasing it.');
});

// Protocol 10 replaced the two route vote fields with an Expedition journey. Put the empty
// fields back so every other activity still proves it matches its earlier digest.
function protocolNine(value: unknown) {
  const s = value as Snapshot | undefined;
  if (!s?.objectives || s.journey) return value;
  const open = s.phase !== 'postmatch' && s.phase !== 'victory';
  const { previousMaps, activity, ...rest } = s;
  return { previousMaps, activity, ...(open && { routeOptions: [], routeVotes: [0, 0] }), ...rest };
}

type RecordFrame = (...values: unknown[]) => void;

// Serialize each frame immediately. Many of the objects change in place on the next step.
function golden(key: string, exercise: (record: RecordFrame) => void) {
  assert.ok(!registered.has(key), key);
  registered.add(key);
  void test('golden ' + key, () => {
    const visual = visualCases[key];
    const hash = createHash('sha256');
    const wire = createHash('sha256');
    exercise((...frame) => {
      const values = frame.map(protocolNine);
      wire.update(JSON.stringify(values)).update('\n');
      hash
        .update(visual ? JSON.stringify(gameplayFrame(values)) : JSON.stringify(values, protocolSix))
        .update('\n');
    });
    if (visual) {
      assert.equal(hash.digest('hex'), visual.gameplay, key + ' gameplay before combat visuals');
      assert.equal(wire.digest('hex'), visual.wire, key + ' with combat visuals');
      return;
    }
    if (revised.has(key)) {
      assert.equal(wire.digest('hex'), changes[key], key + ' on protocol 9');
      return;
    }
    if (rebalanced.has(key)) {
      assert.equal(wire.digest('hex'), waves[key], key + ' on protocol 8');
      return;
    }
    assert.equal(hash.digest('hex'), legacy[key], key + ' projected onto protocol 6');
    assert.equal(wire.digest('hex'), expected[key], key + ' on protocol 7');
  });
}

function opening(record: RecordFrame, options: Config) {
  const mission = new Mission(options, 20800);
  try {
    const players = Array.from({ length: modes[options.mode].min }, (_, i) => 'player-' + i);
    const send = commands(mission);
    for (const [i, id] of players.entries()) mission.join(id, id, [basicHero(i)]);
    const capture = () =>
      record(
        mission.snapshot(),
        players.map((id) => mission.privateState(id)),
        mission.drainRewards(),
      );
    capture();
    if (options.mode !== 7)
      for (const id of players) assert.equal(send(id, { type: 'ready', wave: 1, choice: true }), null);
    for (let seq = 1; seq <= 120; seq++) {
      for (const id of players)
        assert.ok(mission.input(id, { seq, x: 0.25, z: 0.5, yaw: 0.2, pitch: 0, fire: true }));
      mission.step();
      capture();
    }
    const state = mission.snapshot();
    assert.equal(state.tick, 120);
    assert.ok(state.enemies.length);
    for (const id of players) mission.leave(id);
    record(mission.snapshot(), mission.drainRewards());
  } finally {
    mission.dispose();
  }
}

for (const mode of missionModes) {
  const options = mode === 5 ? { ...daily(20800), seed: 20800 } : { map: mode === 7 ? 10 : 0 };
  golden('mode ' + mode, (record) => opening(record, config({ ...options, mode })));
}
for (const map of maps.keys()) {
  if (map !== 0) golden('campaign ' + map, (record) => opening(record, config({ map })));
  golden('boss ' + map, (record) => encounter(record, map, true));
}
for (const map of indoorMaps.keys())
  if (map !== 0) golden('indoor ' + map, (record) => opening(record, config({ mode: indoorSiege, map })));

golden('complete indoor siege', (record) => {
  const pilot = { ...driver(0, 'hybrid'), blueprint: [2, 0] };
  const run = play(config({ mode: indoorSiege }), [pilot], 30 * 640, (snapshot, session) => {
    record(snapshot, session.privateState(pilot.id));
  });
  assert.equal(run.result.phase, 'victory');
  assert.ok(run.rewards.some((r) => r.bosses.includes(0)));
  // Practice was added to grants later. Without it every reward must match its earlier digest.
  record(
    run.rewards.map(({ practice, ...reward }) => {
      assert.ok(Object.values(practice ?? {}).every((n) => n > 0 && n <= 100));
      return reward;
    }),
    run.pockets,
  );
});

for (const id of classes.keys()) golden('spells ' + id, (record) => spells(record, id));
for (const id of pets.keys()) golden('companion ' + id, (record) => companion(record, id));
for (const id of defenses.keys()) golden('defense ' + id, (record) => defense(record, id));
for (const { kind: id } of enemies) golden('enemy ' + id, (record) => encounter(record, id, false));
for (const [id, spec] of weapons.entries())
  golden('weapon ' + id, (record) => weapon(record, id, spec.melee));

for (const classId of classes.keys())
  golden('progression ' + classId, (record) => {
    const { p, ctx, act, h } = fixture(classId);
    record(p, toLoadout(p));
    const actions: Action[] = [
      { type: 'skills', hero: h.id, skills: [0, 1, 3] },
      { type: 'loadout', hero: h.id, op: 'save', index: 0, name: 'Opening' },
      { type: 'rune', kind: classId },
      { type: 'room', room: classId },
      { type: 'create', classId: (classId + 1) % classes.length, name: 'Oak' },
    ];
    for (const action of actions) {
      act(action);
      record(p, toLoadout(p));
    }
    for (const result of ['pickup', 'checkpoint', 'victory'] as const) {
      const grant = reward(p, { result, key: result, loot: result === 'pickup' ? reward(p).loot : [] });
      applyReward(p, grant, ctx);
      record(p, toLoadout(p));
    }
  });

for (const confirm of [true, false])
  golden(confirm ? 'trade settlement' : 'trade refund', (record) => {
    const { p, ctx, act } = fixture();
    act({ type: 'rune', kind: 1 });
    const other = freshProfile(ctx.uuid(), 'DEF123AB42', 'Oak', 'eternal', 'eternal', ctx.now);
    other.materials[0] = 8;
    const left = { rune: p.runes.at(-1)!.id, gold: 27 };
    const right = { material: 0, quantity: 3 };
    record(reserve(p, left, other.id), reserve(other, right, p.id), p, other);
    release(p, left, confirm ? other : undefined);
    release(other, right, confirm ? p : undefined);
    record(p, other);
  });

void test('every recorded scenario runs and every ability is exercised', () => {
  for (const key of Object.keys(visualCases)) assert.ok(registered.has(key), key);
  assert.deepEqual(new Set(Object.keys(changes)), revised);
  assert.deepEqual(new Set(Object.keys(waves)), rebalanced);
  assert.deepEqual(registered, new Set(Object.keys(legacy)));
  assert.deepEqual(registered, new Set(Object.keys(expected)));
  const casts = classes.flatMap((_, classId) => {
    const hero = basicHero(classId);
    return [...hero.abilities, hero.ultimate].map(({ id }) => id);
  });
  assert.deepEqual(
    casts.toSorted((a, b) => a - b),
    [...abilities.keys()],
  );
});
