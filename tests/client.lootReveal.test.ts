import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryPage, grandTier, revealPlan } from '../apps/client/ui/results/lootPlan';

const gaps = ({ at }: { at: number[] }) => at.slice(1).map((time, i) => time - at[i]);

void test('The best find turns over last, after the longest wait', () => {
  const plan = revealPlan(2, [3, 2, 1, 1, 0]);
  assert.equal(plan.at.length, 7);
  const waits = gaps(plan);
  assert.ok(waits.every((wait) => wait > 0));
  assert.equal(waits.indexOf(Math.max(...waits)), waits.length - 1);
  assert.ok(plan.end > plan.at[6] + 1000, 'The best find stays up long enough to read');
});

void test('Rare finds on the way get a longer look', () => {
  const waits = gaps(revealPlan(0, [7, grandTier, 1, 1]));
  assert.ok(waits[2] > waits[0]);
  assert.ok(gaps(revealPlan(0, [7, grandTier, 1, 1]))[2] > gaps(revealPlan(0, [7, 1, 1, 1]))[2]);
});

void test('A long run never makes the reveal longer than its first page', () => {
  const page = revealPlan(0, Array<number>(galleryPage).fill(2));
  assert.deepEqual(revealPlan(0, Array<number>(300).fill(2)), page);
  assert.ok(page.end < 6000);
  assert.ok(revealPlan(0, Array<number>(300).fill(7)).end < 8000);
});

void test('Missions with one find, only cores or nothing at all still settle', () => {
  assert.equal(revealPlan(0, [0]).at.length, 1);
  assert.equal(revealPlan(1, []).at.length, 1);
  assert.deepEqual(revealPlan(0, []), { at: [], end: 0 });
});
