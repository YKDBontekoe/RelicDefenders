import assert from 'node:assert/strict';
import test from 'node:test';
import { effectTakes } from '../apps/client/play/effectTakes';
import { menuShapes } from '../apps/client/play/menuShapes';
import { pressCue, settledCue } from '../apps/client/play/menuSound';
import type { Action } from '../packages/progression';

const act = (action: Action) => settledCue({ path: 'act', action });
/** A control with these attributes. Only presence selectors are needed. */
const control = (attributes: Record<string, string>) => ({
  getAttribute: (name: string) => attributes[name] ?? null,
  matches: (selector: string) =>
    selector.split(',').some((part) => {
      const [, name, value] = /^\[([\w-]+)(?:="(.*)")?\]$/.exec(part)!;
      return name in attributes && (value === undefined || attributes[name] === value);
    }),
});

void test('every menu sound has a recording', () => {
  for (const cue of Object.keys(menuShapes)) assert.ok(effectTakes['cue-' + cue], cue);
});

void test('a change sounds like what it did', () => {
  assert.equal(act({ type: 'equip', hero: 'h', slot: 0, item: 'i' }), 'equip');
  assert.equal(act({ type: 'equip', hero: 'h', slot: 0, item: null }), 'stow');
  assert.equal(act({ type: 'socket', item: 'i', slot: 0, rune: null }), 'stow');
  assert.equal(act({ type: 'challenge', id: 'c', op: 'claim' }), 'claim');
  assert.equal(act({ type: 'challenge', id: 'c', op: 'pin' }), 'mark');
  assert.equal(act({ type: 'craft', item: 'i', op: 'upgrade' }), 'forge');
  assert.equal(act({ type: 'craft', item: 'i', op: 'salvage' }), 'break');
  assert.equal(act({ type: 'loadout', hero: 'h', op: 'apply', index: 0 }), 'equip');
  // The same word means something else between players.
  assert.equal(act({ type: 'remove', id: 'd' }), 'stow');
  assert.equal(settledCue({ path: 'social', action: { type: 'purchase', listing: 'l' } }), 'coins');
});

void test('screens with a moment of their own stay free of a second sound', () => {
  assert.equal(act({ type: 'prestige', hero: 'h', confirm: true }), undefined);
  assert.equal(act({ type: 'unseal', category: 0, band: 0, price: 1, revision: 1 }), undefined);
});

void test('a press tells leaving, choosing and ordinary buttons apart', () => {
  assert.equal(pressCue(control({})), 'click');
  assert.equal(pressCue(control({ 'aria-label': 'Close map' })), 'back');
  assert.equal(pressCue(control({ 'aria-label': 'Backpack' })), 'click');
  assert.equal(pressCue(control({ 'data-pad-dismiss': '' })), 'back');
  assert.equal(pressCue(control({ 'aria-pressed': 'false' })), 'select');
  assert.equal(pressCue(control({ role: 'option' })), 'select');
  assert.equal(pressCue(control({ 'data-sound': 'back', 'aria-pressed': 'true' })), 'back');
});
