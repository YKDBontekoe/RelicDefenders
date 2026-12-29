import { test } from 'node:test';
import assert from 'node:assert/strict';
import { switchSounds } from '../apps/client/play/terrainSound';
import { TerrainShift, displacements } from '../apps/client/render/world/terrain-shift';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { Director } from '../apps/client/render/core/camera';
import { machines } from '../apps/client/render/world/machinery';
import { regionStyle } from '../apps/client/render/world/regions';
import { layout } from '../packages/content/layout';
import { indoorMaps, indoorSiege } from '../packages/content';
import type { Player, Snapshot } from '../packages/sim/types';

const snapshot = (map: number, state: number, tick = 1) =>
  ({ map, state, config: { runId: 'test', seed: 714 }, tick, effects: [] }) as unknown as Snapshot;

await test('Local lever reports respect ownership of the current run, every terrain type and both consoles', () => {
  const sounds = new Set<string>();
  for (let map = 0; map < 10; map++) {
    const area = layout(map, 714, 1);
    const old = snapshot(map, 0);
    for (const [i, p] of area.switches.entries()) {
      const current = snapshot(map, 1 << i, 3);
      const listener = { ...p, yaw: 0 } as Player;
      const tones = switchSounds(listener, old, current, layout(map, 714, current.state));
      assert.equal(tones.length, 2);
      assert.equal(tones[0].cue, 'metal');
      assert.equal(tones[0].pan, 0);
      assert.ok(tones[1].gain > 0.3);
      sounds.add(tones[1].cue);
      assert.deepEqual(switchSounds(listener, current, current, area), []);
      assert.deepEqual(switchSounds(listener, old, snapshot(map, 1, 18), area), []);
      assert.deepEqual(
        switchSounds(listener, old, { ...current, config: { ...current.config, runId: 'different' } }, area),
        [],
      );
    }
  }
  assert.equal(sounds.size, 7);
});

await test('Indoor lever sounds stay at the room switch when no floor moves', () => {
  for (const [map] of indoorMaps.entries()) {
    const area = layout(map, 714, 1, indoorSiege);
    const old = snapshot(map, 0),
      current = snapshot(map, 1, 3);
    old.config.mode = current.config.mode = indoorSiege;
    const listener = { ...area.switches[0], yaw: 0 } as Player;
    const tones = switchSounds(listener, old, current, area);
    assert.deepEqual(
      tones.map((t) => t.pan),
      [0, 0],
    );
    assert.ok(tones[1].gain > tones[0].gain);
  }
});

await test('The cage motor starts once, pans to the right cage, then locks on the confirmed last step', () => {
  const area = layout(8, 714, 1);
  const listener = { x: 7, y: 0.45, z: 0, yaw: 0 } as Player;
  const start = snapshot(8, 0);
  const moving = { ...snapshot(8, 1, 3), liftStep: 2 };
  const middle = { ...moving, tick: 5, liftStep: 4 };
  const end = snapshot(8, 1, 33);
  const motor = switchSounds(listener, start, moving, area);
  assert.equal(motor[1].cue, 'windlass');
  assert.ok(motor[1].pan > 0.3);
  assert.deepEqual(switchSounds(listener, moving, middle, area), []);
  assert.deepEqual(
    switchSounds(listener, { ...middle, tick: 31, liftStep: 29 }, end, area).map((s) => s.cue),
    ['clasp'],
  );
});

await test('The chain follows the grating through a full drop and retraction, including at 120 Hz', () => {
  const camera = new Director();
  const shift = new TerrainShift();
  const frame = { low: false, time: 0 } as Environment;
  let height = 0,
    links: number[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _model, world) {
      if (key.endsWith('portcullis')) height = world![7];
      if (key === 'drawbridge link') links.push(world![7]);
    },
  };
  let tick = 1;
  camera.layout = layout(0, 714, 0);
  assert.equal(shift.sample(snapshot(0, 0, tick++), camera.layout, 0, false), 0);
  for (const state of [1, 0]) {
    const area = layout(0, 714, state);
    camera.layout = area;
    const before = structuredClone(area);
    let last = state ? 0 : 1;
    for (let i = 0; i < 100; i++) {
      const s = snapshot(0, state, tick++);
      const closure = shift.sample(s, area, 1 / 120, false);
      links = [];
      machines(stage, camera, frame, regionStyle(0), s, false, closure);
      assert.ok(links.length >= 2);
      assert.ok(Math.abs(Math.min(...links) - height - 3.0775) < 0.001);
      assert.ok(Math.abs(Math.max(...links) - (2.6 + 6.664)) <= 0.095);
      assert.ok((closure - last) * (state ? 1 : -1) >= 0);
      assert.ok(Math.abs(closure - last) < 0.023);
      last = closure;
    }
    assert.equal(last, state);
    assert.deepEqual(area, before);
  }
  assert.equal(shift.sample(snapshot(0, 1, tick), layout(0, 714, 1), 0, true), 1);
});

await test('Rock and root fragments only appear at actual terrain changes and leave no stale effects', () => {
  for (const map of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const before = layout(map, 714, 0),
      after = layout(map, 714, 1);
    const changed = displacements(before, after);
    assert.equal(changed.length > 0, [0, 1, 3, 4, 6].includes(map), 'geometry on ' + map);
    const shifts = new TerrainShift();
    let draws = 0;
    const stage: Stage = {
      light() {
        assert.fail();
      },
      draw(_key, _model, matrix) {
        assert.ok(matrix?.every(Number.isFinite));
        draws++;
      },
    };
    shifts.sample(snapshot(map, 0), before, 1 / 60, false);
    shifts.draw(stage, false);
    assert.equal(draws, 0);
    shifts.sample(snapshot(map, 1, 2), after, 1 / 60, false);
    shifts.sample(snapshot(map, 1, 7), after, 0.22, false);
    shifts.draw(stage, false);
    assert.ok(draws > 0 && draws < 128);
    if (changed.length) assert.ok(draws > 2);
    draws = 0;
    shifts.sample(snapshot(map, 1, 10), after, 0.9, false);
    shifts.draw(stage, false);
    shifts.sample(snapshot(map, 0, 12), before, 0.2, true);
    shifts.draw(stage, false);
    assert.equal(draws, 0);
  }
});
