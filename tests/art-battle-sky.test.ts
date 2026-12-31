import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mood } from '../apps/client/render/core/pipeline';
import {
  BattleSky,
  battleMood,
  bossSkies,
  daylight,
  lightFloor,
  readBattle,
  type Battle,
} from '../apps/client/render/world/battleSky';
import { indoorStyles, regionStyle } from '../apps/client/render/world/regions';
import { maps } from '../packages/content';
import type { AssaultView, Snapshot } from '../packages/sim/types';
import { combatState, target } from './client.fixture';

const places = [...maps.slice(0, 10).map((_, i) => regionStyle(i)), ...indoorStyles].map((r) => r.mood);
const base = places[0];
const state = (change: Partial<Snapshot> = {}): Snapshot => ({ ...combatState(), ...change });
const boss = (id: number, phase = 0) => target({ boss: id, phase });
const same: Battle = { gloom: 0, boss: -1, fury: 0, storm: 0, fall: 'rain' };

await test('Every fight keeps the ground light, the sight distance and the shadows of its region', () => {
  assert.equal(bossSkies.length, 10);
  for (const place of places)
    for (const gloom of [0, 0.5, 1])
      for (let id = -1; id < 10; id++)
        for (const outcome of [undefined, 'victory', 'defeat'] as const) {
          const storm = gloom;
          const mood = battleMood(place, {
            gloom,
            boss: id,
            fury: id < 0 ? 0 : 1,
            outcome,
            storm,
            fall: 'ash',
          });
          assert.ok(daylight(mood) >= daylight(place) * lightFloor - 1e-9);
          assert.ok(daylight(mood) <= daylight(place) * 1.4);
          for (const k of ['near', 'density', 'exposure', 'shafts'] as const) assert.equal(mood[k], place[k]);
          assert.equal(mood.sun, place.sun);
          for (const c of [mood.key, mood.ambient, mood.horizon, mood.zenith, mood.fog])
            assert.ok(c.every((x) => Number.isFinite(x) && x >= 0));
        }
});

await test('The sky darkens with the waves and the pressure, and clears between them', () => {
  const read = (change: Partial<Snapshot>) => readBattle(state({ waves: 5, ...change })).gloom;
  assert.deepEqual(readBattle(state({ phase: 'prep', wave: 1 })), same);
  assert.equal(battleMood(base, same), base);
  assert.ok(read({ wave: 5 }) > read({ wave: 1 }));
  const crowd = Array.from({ length: 40 }, (_, id) => target({ id }));
  assert.ok(read({ wave: 1, enemies: crowd }) > read({ wave: 1 }));
  assert.ok(read({ wave: 5, phase: 'prep' }) < read({ wave: 1 }));
  // Endless runs have no last wave. They grow darker for twenty waves and then hold.
  assert.equal(read({ waves: 0, wave: 21 }), read({ waves: 0, wave: 400 }));
});

await test('A boss brings its own sky from the entrance to its death', () => {
  const entrance = state({ map: 3, bossIntro: 60, waveBoss: 7 });
  assert.equal(readBattle(entrance).boss, 7);
  assert.equal(readBattle({ ...entrance, waveBoss: undefined }).boss, 3);
  const calm = readBattle(state({ enemies: [boss(7)] }));
  const furious = readBattle(state({ enemies: [boss(7, 3)] }));
  assert.ok(furious.fury > calm.fury);
  assert.equal(readBattle(state()).boss, -1);
});

await test('Headquarters and a peaceful Open World keep their authored light', () => {
  const frontier = {} as Snapshot['frontier'];
  const siege = { combat: true, wave: 3, leader: { id: 1, boss: 4, hp: 1, maxHp: 1 } } as AssaultView;
  assert.deepEqual(readBattle(state({ phase: 'fortress' })), same);
  assert.deepEqual(readBattle(state({ frontier })), same);
  assert.deepEqual(readBattle(state({ frontier }), { ...siege, combat: false }), same);
  assert.equal(readBattle(state({ frontier }), siege).boss, 4);
});

await test('The sky eases towards a change, settles and starts right for a late arrival', () => {
  const sky = new BattleSky();
  const fight = state({ enemies: [boss(5)] });
  const goal = battleMood(base, readBattle(fight));
  assert.deepEqual(new BattleSky().update(base, fight, 1 / 60), goal);

  assert.equal(sky.update(base, state({ phase: 'prep' }), 1 / 60), base);
  const steps: Mood[] = [];
  for (let i = 0; i < 60 * 8; i++) steps.push(sky.update(base, fight, 1 / 60));
  let before = base;
  for (const mood of steps) {
    assert.ok(Math.abs(mood.horizon[0] - before.horizon[0]) < 0.02);
    before = mood;
  }
  assert.deepEqual(before, goal);
  // A settled sky is one object, so a long fight allocates nothing for it.
  assert.equal(sky.update(base, fight, 1 / 60), before);
  // The next region of a raid starts on its own sky.
  const next = regionStyle(6).mood;
  const moved = { ...fight, map: 6 };
  assert.deepEqual(sky.update(next, moved, 1 / 60), battleMood(next, readBattle(moved)));
});

await test('An outcome replaces the battle', () => {
  const won = readBattle(state({ phase: 'victory', enemies: [boss(2)] }));
  assert.equal(won.outcome, 'victory');
  assert.ok(daylight(battleMood(base, won)) > daylight(base));
  const lost: Battle = readBattle(state({ phase: 'defeat' }));
  assert.ok(daylight(battleMood(base, lost)) < daylight(base));
});
