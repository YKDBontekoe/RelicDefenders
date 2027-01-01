import test from 'node:test';
import assert from 'node:assert/strict';
import { BossId } from '../packages/content';
import type { Loot, PrivateState } from '../packages/sim/types';
import { newSignature } from '../apps/client/play/bossDrops';
import { soundFor } from '../apps/client/play/audioEffects';
import { drop, fixture } from './progress.fixture';

const { p } = fixture();
const pocket = (...loot: Loot[]) =>
  ({ drops: loot.map((loot) => ({ x: 0, y: 0, z: 0, loot })) }) as unknown as PrivateState;
const found = (id: string, signature?: true) =>
  drop(p, { id, boss: BossId.ChainSovereign, roll: { level: 9, target: -1, pity: 0, signature } });

void test('only a boss item that just landed gets a reveal', () => {
  const plain = found('plain'),
    unique = found('unique', true);
  assert.deepEqual(newSignature(pocket(plain), pocket(plain, unique)), {
    id: 'unique',
    boss: BossId.ChainSovereign,
    name: 'Crown Breaker',
  });
  assert.equal(newSignature(pocket(), pocket(plain)), undefined, 'a missed roll is ordinary loot');
  assert.equal(newSignature(pocket(unique), pocket(unique, plain)), undefined, 'known loot stays quiet');
  assert.equal(newSignature(undefined, pocket(unique)), undefined, 'loot found on joining is not news');
});
void test('every power has a sound of its own and a star on its way down only rushes', () => {
  const fx = { id: 1, x: 0, y: 0, z: 0, radius: 1, element: 0, hostile: false, start: 0, end: 9 };
  for (const power of Object.values(BossId)) assert.ok(soundFor({ ...fx, kind: 'shock', power, tower: 3 }));
  assert.equal(soundFor({ ...fx, kind: 'mark', power: BossId.PaleAstronomer }), 'wind');
});
