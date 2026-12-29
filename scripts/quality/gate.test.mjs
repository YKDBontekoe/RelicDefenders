import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGate, selectJobs } from './gate.mjs';

const pr = 'pull_request';
test('only known documentation paths skip PR tests, never main or a deployment', () => {
  const docs = ['README.md', 'docs/Players.md', 'docs/images/intro.jpg'];
  assert.deepEqual(selectJobs(pr, docs), { tests: false, image: false });
  for (const path of ['docs/runner.ts', 'README.md\nother', 'packages/content/new.ts', 'unrecognized'])
    assert.equal(selectJobs(pr, [...docs, path]).tests, true);
  for (const path of [
    'Dockerfile',
    '.dockerignore',
    'apps/client/package.json',
    'package-lock.json',
    'package.json',
  ])
    assert.deepEqual(selectJobs(pr, [...docs, path]), { tests: true, image: true });
  assert.deepEqual(selectJobs(pr, []), { tests: true, image: true });
  assert.deepEqual(selectJobs('push', docs), { tests: true, image: true });
  assert.deepEqual(selectJobs('workflow_dispatch', docs), { tests: true, image: false });
});

test('the gate rejects failed, cancelled and unexpectedly skipped jobs', () => {
  const jobs = ['changes', 'static', 'unit', 'simulation', 'database', 'network', 'image'];
  const needs = Object.fromEntries(jobs.map((job) => [job, { result: 'success' }]));
  needs.changes.outputs = { tests: 'true', image: 'true' };
  checkGate(pr, needs);
  for (const job of jobs) {
    for (const result of ['failure', 'cancelled', 'skipped']) {
      assert.throws(() => checkGate(pr, { ...needs, [job]: { ...needs[job], result } }));
    }
  }
  needs.changes.outputs.image = 'false';
  needs.image.result = 'skipped';
  checkGate('workflow_dispatch', needs);
  assert.throws(() => checkGate('push', needs));
  needs.changes.outputs.tests = 'false';
  for (const job of jobs.slice(2)) needs[job].result = 'skipped';
  checkGate(pr, needs);
  assert.throws(() => checkGate('workflow_dispatch', needs));
  for (const result of ['failure', 'cancelled'])
    assert.throws(() => checkGate(pr, { ...needs, unit: { result } }));
  delete needs.changes.outputs.tests;
  assert.throws(() => checkGate(pr, needs));
});
