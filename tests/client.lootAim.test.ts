import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLoot } from '../apps/client/play/lootMap';
import { aimedLoot, chosenLoot, selectedLoot, trackedLoot } from '../apps/client/play/lootMap';

const spot = (id: string, x: number, y: number, visible = true) => ({ id, at: { x, y, visible } });

void test('the crosshair picks the closest visible item, and the best one of a stack', () => {
  const spots = [spot('best', 300, 100), spot('stacked', 302, 100), spot('plain', 100, 100)];
  assert.equal(pickLoot(spots, 110, 100), 'plain');
  assert.equal(pickLoot(spots, 303, 100), 'best');
  assert.equal(pickLoot([spot('behind', 110, 100, false), ...spots], 110, 100), 'plain');
  assert.equal(pickLoot([spot('behind', 0, 0, false)], 0, 0), undefined);
});

void test('the pick holds through small motion, and a tracked item wins only a close call', () => {
  const spots = [spot('a', 0, 0), spot('b', 100, 0)];
  assert.equal(pickLoot(spots, 54, 0, { current: 'a' }), 'a');
  assert.equal(pickLoot(spots, 70, 0, { current: 'a' }), 'b');
  assert.equal(pickLoot(spots, 40, 0, { tracked: 'b' }), 'b');
  assert.equal(pickLoot(spots, 5, 0, { tracked: 'b' }), 'a');
});

void test('a tap has to land on an item', () => {
  const spots = [spot('a', 0, 0), spot('b', 100, 0)];
  assert.equal(pickLoot(spots, 90, 10, { current: 'a', within: 36 }), 'b');
  assert.equal(pickLoot(spots, 50, 0, { within: 36 }), undefined);
});

void test('a choice by hand comes before the crosshair, then tracking and the server order', () => {
  const info = { pickupIds: ['near', 'aimed', 'tracked', 'chosen'] };
  try {
    assert.equal(selectedLoot(info), 'near');
    trackedLoot.value = 'tracked';
    assert.equal(selectedLoot(info), 'tracked');
    aimedLoot.value = 'aimed';
    assert.equal(selectedLoot(info), 'aimed');
    chosenLoot.value = 'chosen';
    assert.equal(selectedLoot(info), 'chosen');
    assert.equal(selectedLoot({ pickupIds: ['near'] }), 'near');
  } finally {
    chosenLoot.value = aimedLoot.value = trackedLoot.value = undefined;
  }
});
