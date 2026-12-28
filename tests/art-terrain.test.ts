import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maps } from '../packages/content';
import { Paving, pavingFor } from '../apps/client/render/terrain-shader';
import { sampleFrame } from './sim.impact.fixture';

await test('The scouting table and tactical camera keep the mission paving on every gate selection', () => {
  const finishes = new Set<number>();
  for (const [map, region] of maps.entries()) {
    const snapshot = { ...sampleFrame(10), map };
    const mission = { mode: 'mission', snapshot, me: 'viewer' } as const;
    const finish = pavingFor(mission);
    finishes.add(finish);
    assert.equal(pavingFor({ ...mission, overhead: true }), finish);
    for (let scout = -1; scout < region.gates; scout++)
      assert.equal(
        pavingFor({ mode: 'world', selected: map, scout: { gate: scout, state: 0, survival: false } }),
        finish,
        region.name,
      );
  }
  assert.equal(finishes.size, maps.length);
});

await test('Atlas, Codex and themed headquarters keep the neutral surface after a mission', () => {
  const snapshot = { ...sampleFrame(10), map: 10 };
  for (let theme = 0; theme < 4; theme++) {
    const home = { theme, light: 1, weather: 0, music: 0, decor: [], rooms: [], secrets: [] };
    assert.equal(pavingFor({ mode: 'mission', snapshot, me: 'player', home }), Paving.ashlar);
  }
  assert.equal(pavingFor({ mode: 'world', selected: 9 }), Paving.ashlar);
  assert.equal(pavingFor({ mode: 'inspect', kind: 'map', id: 9 }), Paving.ashlar);
  assert.equal(pavingFor({ mode: 'camp', heroes: [] }), Paving.ashlar);
});
