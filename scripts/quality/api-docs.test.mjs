import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectFile } from './api-docs.mjs';

test('API docs require prose on values, function declarations, classes, type exports and defaults', () => {
  const result = inspectFile(
    'api.ts',
    [
      'export const limit = 10;',
      '/** */ export function empty() {}',
      '/** @returns a number */ export function tagged() { return 1 }',
      '// This is a line comment.',
      'export interface Options {}',
      '/** Session lifetime in seconds. */',
      'export type Seconds = number;',
      'export class Missing {}',
      'export default {limit};',
    ].join('\n'),
  );
  assert.equal(result.count, 7);
  assert.deepEqual(
    result.missing.map((issue) => issue.split(' ')[0]),
    ['api.ts:1', 'api.ts:2', 'api.ts:3', 'api.ts:5', 'api.ts:8', 'api.ts:9'],
  );
});

test('API docs count grouped bindings, renamed locals and overloads once per public name', () => {
  const result = inspectFile(
    'api.ts',
    `
    import { external } from './other';
    export { external, hidden as renamed };
    export { remote } from './remote';
    export * from './barrel';
    const hidden = 1;
    /** Total and remaining seats. */
    export const { total, remaining: free } = seats;
    /** Look up the seat by its stable ID or its last known slot. */
    export function find(id: string): number;
    export function find(slot: number): number;
    export function find(key: string | number) { return Number(key) }
    export default find;
  `,
  );
  assert.equal(result.count, 4);
  assert.equal(result.missing.length, 1);
  assert.match(result.missing[0], /hidden/);
});
