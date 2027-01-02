import assert from 'node:assert/strict';
import test from 'node:test';
import { listTop, optionParts, typedMatch } from '../apps/client/play/picker';
import { tipParts } from '../apps/client/play/tips';

void test('list rows set counts and lock reasons apart from names', () => {
  assert.deepEqual(optionParts('Maps · 80%'), ['Maps', '80%']);
  assert.deepEqual(optionParts('Bag · 37 / 120'), ['Bag', '37 / 120']);
  assert.deepEqual(optionParts('Iron\n  · Locked', true), ['Iron', 'Locked']);
  assert.deepEqual(optionParts('1 · Bolt Turret'), ['1 · Bolt Turret', '']);
  assert.deepEqual(optionParts('Auto'), ['Auto', '']);
});

void test('a list stays on screen whichever side has room', () => {
  assert.equal(listTop(100, 140, 200, 720), 146);
  assert.equal(listTop(600, 640, 200, 720), 394);
  // A short landscape phone has room on neither side.
  const top = listTop(150, 190, 220, 360);
  assert.ok(top >= 6 && top + 220 <= 354);
  assert.equal(listTop(150, 190, 500, 360), 6);
});

void test('typing finds a choice, steps through repeats and wraps', () => {
  const names = ['Mage', 'Monk', 'Ranger', 'Mender'];
  assert.equal(typedMatch(names, 'm', 0), 1);
  assert.equal(typedMatch(names, 'mm', 1), 3);
  assert.equal(typedMatch(names, 'm', 3), 0);
  assert.equal(typedMatch(names, 'me', 3), 3);
  assert.equal(typedMatch(names, 'x', 0), -1);
});

void test('tooltips separate a heading and a key from the explanation', () => {
  assert.deepEqual(tipParts('Back (Esc)'), { head: 'Back', body: '', key: 'Esc' });
  assert.deepEqual(tipParts('Ember · Burns nearby enemies'), {
    head: 'Ember',
    body: 'Burns nearby enemies',
    key: '',
  });
  assert.equal(tipParts('Open the World map in Headquarters to start this mission').head, '');
});
