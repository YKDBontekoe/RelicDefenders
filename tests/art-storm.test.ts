import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import type { Environment, Stage } from '../apps/client/render/core/pipeline';
import { embers } from '../apps/client/render/world/ambient';
import { regionStyle } from '../apps/client/render/world/regions';
import { flashAt, forecast, lightning } from '../apps/client/render/world/stormFront';
import { bolt, flashLight, showers, StormFront, type Weather } from '../apps/client/render/world/stormScene';
import { indoorSiege } from '../packages/content/indoor';
import type { Snapshot } from '../packages/sim/types';
import { combatState, target } from './client.fixture';

const state = (change: Partial<Snapshot> = {}): Snapshot => ({ ...combatState(), waves: 5, ...change });
const storm: Weather = { fall: 'rain', front: 1, wet: 1, gust: 1, age: Infinity };

await test('Weather builds towards the finale and clears when the mission ends', () => {
  for (let map = 0; map < 10; map++) {
    const { front } = forecast(state({ map, wave: 1 }));
    assert.ok(front < 0.5 && (front === 0 || map === 2 || map === 8), `wave 1 on map ${map}`);
    assert.equal(forecast(state({ map, wave: 5 })).front, 1);
    assert.equal(forecast(state({ map, wave: 2, enemies: [target({ boss: map })] })).front, 1);
    assert.equal(forecast(state({ map, wave: 5, phase: 'victory' })).front, 0);
    assert.ok(forecast(state({ map, wave: 5, phase: 'prep' })).front < 1);
  }
  const s = state();
  assert.equal(forecast({ ...s, wave: 5, phase: 'fortress', map: 10 }).front, 0);
  assert.equal(forecast({ ...s, wave: 5, activity: indoorSiege }).front, 0);
  const frontier = {} as Snapshot['frontier'];
  assert.equal(forecast({ ...s, frontier }).front, 0);
  assert.ok(forecast({ ...s, frontier }, ['storm']).front > 0.5);
});

await test('Lightning is the same for the whole party and never flickers', () => {
  const sky = { fall: 'rain', front: 1 } as const;
  const strikes = new Map<number, number>();
  for (let tick = 0; tick < 30 * 60 * 10; tick++) {
    const strike = lightning(714, tick, sky);
    assert.deepEqual(strike, lightning(714, tick, sky));
    if (strike) {
      assert.ok(strike.at <= tick && strike.delay > 0.5);
      strikes.set(strike.at, strike.delay);
    }
  }
  const times = [...strikes.keys()];
  assert.ok(times.length > 20 && times.length < 60);
  assert.ok(times.every((t, i) => !i || t - times[i - 1] > 90));
  assert.equal(lightning(714, times[0], { fall: 'rain', front: 0.3 }), undefined);
  assert.equal(lightning(714, times[0], { fall: 'snow', front: 1 }), undefined);
  // A single rise and a single fall.
  const pulse = Array.from({ length: 100 }, (_, i) => flashAt(i / 100));
  const peak = pulse.indexOf(Math.max(...pulse));
  assert.ok(pulse.every((x, i) => !i || (i <= peak ? x >= pulse[i - 1] : x <= pulse[i - 1])));
});

await test('Rain wets the ground quickly and dries slowly, and a late arrival sees the storm at once', () => {
  const front = new StormFront();
  const fight = state({ wave: 5 });
  assert.equal(front.update({ ...fight, phase: 'victory' }, 1 / 60).wet, 0);
  for (let i = 0; i < 60 * 60; i++) front.update(fight, 1 / 60);
  assert.ok(front.update(fight, 1 / 60).wet > 0.99);
  const won = { ...fight, phase: 'victory' as const };
  for (let i = 0; i < 60 * 20; i++) front.update(won, 1 / 60);
  const after = front.update(won, 1 / 60);
  assert.ok(after.front < 0.05 && after.wet > 0.4);
  assert.equal(new StormFront().update(fight, 1 / 60).front, 1);
  assert.equal(new StormFront().update({ ...fight, map: 4 }, 1 / 60).wet, 0);
});

function count(low: boolean, still: boolean, weather?: Weather) {
  const camera = new Director();
  camera.update(
    { mode: 'mission', snapshot: state(), me: 'a', distance: 4.7, yaw: 0, pitch: 0, fov: 61 },
    1280,
    720,
    1 / 60,
  );
  let draws = 0;
  const keys = new Set<string>();
  const stage: Stage = {
    light() {},
    draw(key) {
      draws++;
      keys.add(key);
    },
  };
  const e = { camera, time: 12.3, dt: 1 / 60, low, still } as unknown as Environment;
  const share = 1 - 0.7 * (weather?.front ?? 0);
  embers(stage, camera, camera.eye, 12.3, 14, Math.round((low ? 124 : 437) * share), 'embers');
  if (weather) showers(stage, camera, e, weather);
  return { draws, keys };
}

await test('A full storm submits fewer particles than calm weather at every quality', () => {
  for (const low of [false, true]) {
    const calm = count(low, false),
      wild = count(low, false, storm);
    assert.ok(wild.keys.has('weather/rain'));
    assert.ok(wild.draws < calm.draws, `${wild.draws} < ${calm.draws}`);
  }
  assert.ok(!count(false, true, storm).keys.has('weather/rain'));
});

await test('Flashes follow the Screen flash setting', () => {
  const { mood } = regionStyle(0);
  const lit: Weather = { ...storm, age: 0.07, strike: { at: 3, bearing: 0, delay: 1 } };
  assert.equal(flashLight(mood, lit, 0), mood);
  assert.ok(flashLight(mood, lit, 1).ambient[0] > mood.ambient[0]);
  assert.equal(flashLight(mood, { ...lit, age: Infinity }, 1), mood);
  let bolts = 0;
  const stage: Stage = { light() {}, draw: () => void bolts++ };
  bolt(stage, new Director(), lit, 0);
  assert.equal(bolts, 0);
  bolt(stage, new Director(), lit, 1);
  assert.equal(bolts, 1);
});
