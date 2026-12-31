import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldButtons, fieldShortcut } from '../apps/client/play/fieldPad';

void test('D-pad left cycles nearby actions and never risks the castle by itself', () => {
  const ready = 15;
  assert.deepEqual(fieldButtons(ready), { next: 14, modifier: 6 });
  const held: boolean[] = [];
  assert.equal(fieldShortcut(14, held, true, ready), 'next');
  assert.equal(fieldShortcut(6, held, true, ready), 'modifier');
  held[6] = true;
  assert.equal(fieldShortcut(14, held, true, ready), 'advance');
  assert.equal(fieldShortcut(14, held, false, ready), 'next');
  assert.equal(fieldShortcut(6, held, false, ready), undefined);
  assert.equal(fieldShortcut(15, held, true, ready), undefined);
});

void test('rebinding Ready keeps the single press to cash out separate from the next wave', () => {
  for (let ready = 0; ready < 16; ready++) {
    const { next, modifier } = fieldButtons(ready);
    assert.equal(new Set([ready, next, modifier]).size, 3);
    const held: boolean[] = [];
    assert.equal(fieldShortcut(next, held, true, ready), 'next');
    held[modifier] = true;
    assert.equal(fieldShortcut(next, held, true, ready), 'advance');
    assert.equal(fieldShortcut(ready, held, true, ready), undefined);
  }
});
