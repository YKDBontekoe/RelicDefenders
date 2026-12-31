import test from 'node:test';
import assert from 'node:assert/strict';
import { CollectHold, collectHoldMs } from '../apps/client/play/collectHold';
import { cancelTarget, commandFor } from '../apps/client/play/inputPriority';

void test('Cancel unwinds one layer at a time, then returns to navigation', () => {
  const visible = {
    navigation: true,
    chat: true,
    visit: true,
    conversation: true,
    branch: true,
    draft: true,
    route: true,
    wheel: true,
    training: true,
    move: true,
    decor: true,
    drawing: true,
    building: true,
    map: true,
  };
  for (const layer of Object.keys(visible) as (keyof typeof visible)[]) {
    assert.equal(cancelTarget(visible), layer);
    visible[layer] = false;
  }
  assert.equal(cancelTarget(visible), 'navigation');
});

void test('Placing a defense or decoration takes priority over pinging the map', () => {
  for (const [building, decor] of [
    [true, false],
    [false, true],
  ]) {
    assert.equal(commandFor('fire', building, decor, true, false), 'place');
    assert.equal(commandFor('alt', building, decor, true, false), 'cancel');
    assert.equal(commandFor('rotate', building, decor, false, false), 'rotate');
    assert.equal(commandFor('reload', building, decor, false, false), building ? 'operation' : undefined);
  }
  assert.equal(commandFor('fire', false, false, true, false), 'ping');
  assert.equal(commandFor('fire', false, false, false, false), undefined);
  assert.equal(commandFor('skill1', false, false, true, false), undefined);
  assert.equal(commandFor('skill1', false, false, false, false), 'cast');
  assert.equal(commandFor('hero2', false, false, true, false), 'hero');
  assert.equal(commandFor('one', true, false, true, false), 'slot');
  assert.equal(commandFor('technique', false, false, false, false), 'technique');
  assert.equal(commandFor('technique', true, false, false, false), undefined);
});
void test('Only a fresh use in unobstructed headquarters triggers the prompt handler', () => {
  assert.equal(commandFor('use', false, false, false, true), 'use');
  assert.equal(commandFor('use', false, false, false, false), undefined);
  assert.equal(commandFor('use', true, false, false, true), undefined);
  assert.equal(commandFor('use', false, true, false, true), undefined);
  assert.equal(commandFor('use', false, false, true, true), undefined);
});

void test('Holding Interact sweeps a pile once per press and never follows a revive', () => {
  const hold = new CollectHold();
  const frame = 1000 / 60;
  const run = (holding: boolean, loot: boolean, ms: number) => {
    let sweeps = 0;
    for (let at = 0; at < ms; at += frame) sweeps += +hold.step(holding, loot, frame);
    return sweeps;
  };
  assert.equal(run(true, true, collectHoldMs * 0.8), 0);
  assert.equal(run(false, true, frame), 0);
  assert.equal(run(true, true, 3000), 1);
  run(false, true, frame);
  assert.equal(run(true, false, 4000), 0);
  assert.equal(run(true, true, 3000), 0);
});
