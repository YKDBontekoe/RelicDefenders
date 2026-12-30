import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { localNotes } from '../patchNotes.ts';
import { previewNotes, releaseInfo } from './release.mjs';

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'relic-releases-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=test@example.test',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd, stdio: 'pipe' },
    );
  const save = (path, body, title) => {
    writeFileSync(join(cwd, path), body);
    git('add', path);
    git('commit', '-qm', title);
  };
  git('init', '-q', '--initial-branch=main');
  mkdirSync(join(cwd, 'apps/client'), { recursive: true });
  mkdirSync(join(cwd, 'docs/history'), { recursive: true });
  mkdirSync(join(cwd, 'patch-notes'));
  save('package.json', '{"version":"1.4.0"}', 'setup');
  return { cwd, git, save };
}

test('first-parent versions are stable across retries and notes only advance with player changes', (t) => {
  const { cwd, git, save } = fixture(t);
  save('apps/client/index.ts', 'before', 'Older work (#2)');
  assert.deepEqual(releaseInfo(cwd).notes, []);
  writeFileSync(join(cwd, 'patch-notes/defenses.md'), 'Preview upgrades.');
  git('add', 'patch-notes/defenses.md');
  writeFileSync(join(cwd, 'patch-notes/inventory.md'), 'Compare gear.');
  assert.deepEqual(previewNotes(cwd), ['Preview upgrades.', 'Compare gear.']);
  save('patch-notes/inventory.md', 'Compare gear.', 'Initial notes (#3)');
  assert.deepEqual(previewNotes(cwd), []);
  const first = releaseInfo(cwd);
  assert.equal(first.version, '1.4.0+3');
  assert.deepEqual(first.notes, [{ sequence: 3, items: ['Preview upgrades.', 'Compare gear.'] }]);
  assert.deepEqual(releaseInfo(cwd, first.build), first);
  assert.match(releaseInfo(cwd, first.build, true).version, /^1\.4\.0-pr\+3\.[0-9a-f]{7}$/);
  assert.throws(() => releaseInfo(cwd, 'f'.repeat(40)), /checkout/);
  git('checkout', '-qb', 'topic');
  writeFileSync(join(cwd, 'docs/history/AgentChangelog.md'), 'Design decision for contributors only.');
  git('add', 'docs/history/AgentChangelog.md');
  save('apps/client/index.ts', 'changes', 'fix: unmerged draft');
  save('apps/client/index.ts', 'more', 'temporary');
  git('checkout', '-q', 'main');
  git('merge', '--no-ff', 'topic', '-m', 'Internal migration rationale (#5)');
  save('docs/history/AgentChangelog.md', 'Another internal decision.', 'Internal docs (#6)');
  const next = releaseInfo(cwd);
  assert.equal(next.version, '1.4.0+5');
  assert.equal(next.patch, first.patch);
  assert.deepEqual(next.notes, first.notes);
  writeFileSync(join(cwd, 'patch-notes/invalid.md'), 'First line.\nSecond line.');
  assert.throws(() => previewNotes(cwd), /invalid.md/);
  writeFileSync(join(cwd, 'patch-notes/invalid.md'), 'a'.repeat(181));
  assert.throws(() => previewNotes(cwd), /invalid.md/);
  const env = join(cwd, 'env');
  execFileSync(process.execPath, [join(import.meta.dirname, 'release.mjs')], {
    cwd,
    env: { ...process.env, GITHUB_SHA: next.build, GITHUB_ENV: env, GITHUB_EVENT_NAME: 'push' },
  });
  const values = readFileSync(env, 'utf8').trim().split('\n');
  assert.deepEqual(values, [
    'RELIC_BUILD=' + next.build,
    'RELIC_VERSION=' + next.version,
    'RELIC_PATCH=3',
    'RELIC_NOTES=' + JSON.stringify(next.notes),
  ]);
  rmSync(join(cwd, 'patch-notes/invalid.md'));
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('checkout', '-qb', 'parallel');
  save('patch-notes/salvage.md', 'See salvage balances.', 'First agent');
  save('patch-notes/bag.md', 'Check bag capacity.', 'Second agent');
  writeFileSync(join(cwd, 'patch-notes/repeated.md'), 'Check bag capacity.');
  writeFileSync(join(cwd, 'patch-notes/codex.md'), 'Find new entries.');
  git('add', 'patch-notes/codex.md');
  const combined = ['Check bag capacity.', 'Find new entries.', 'See salvage balances.'];
  assert.deepEqual(previewNotes(cwd), combined);
  git('add', 'patch-notes/repeated.md');
  git('commit', '-qm', 'Coordinator');
  assert.deepEqual(previewNotes(cwd), combined);
  git('checkout', '-q', 'main');
  git('merge', '--no-ff', 'parallel', '-m', 'Merge updates (#7)');
  assert.deepEqual(releaseInfo(cwd).notes, [{ sequence: 6, items: combined }, ...next.notes]);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.deepEqual(previewNotes(cwd), []);
});

test('editing a public file preserves older builds and only new wording advances the prompt', (t) => {
  const { cwd, git, save } = fixture(t);
  const file = 'patch-notes/inventory.md';
  save(file, 'Compare gear.', 'First');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  writeFileSync(join(cwd, file), 'View gear stats.');
  assert.deepEqual(previewNotes(cwd), ['View gear stats.']);
  save(file, 'View gear stats.', 'Second');
  assert.deepEqual(previewNotes(cwd), ['View gear stats.']);
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  save(file, 'View gear stats.\n', 'Format only');
  assert.deepEqual(previewNotes(cwd), []);
  git('rm', '-q', file);
  git('commit', '-qm', 'Remove retired source');
  const result = releaseInfo(cwd);
  assert.equal(result.patch, 3);
  assert.deepEqual(result.notes, [
    { sequence: 3, items: ['View gear stats.'] },
    { sequence: 2, items: ['Compare gear.'] },
  ]);
});

test('release history and development previews stay bounded as the repository grows', (t) => {
  const { cwd, save } = fixture(t);
  for (let i = 1; i <= 14; i++) save('patch-notes/gear.md', 'Gear update ' + i, 'Internal title ' + i);
  const { notes } = releaseInfo(cwd);
  assert.equal(notes.length, 12);
  assert.deepEqual(notes[0], { sequence: 15, items: ['Gear update 14'] });
  assert.deepEqual(notes.at(-1), { sequence: 4, items: ['Gear update 3'] });
  for (let i = 1; i <= 65; i++)
    save('docs/history/AgentChangelog.md', 'Internal decision ' + i, 'Agent changelog');
  const later = releaseInfo(cwd);
  assert.equal(later.version, '1.4.0+80');
  assert.equal(later.patch, 15);
  assert.deepEqual(later.notes, notes);
  for (let i = 1; i <= 25; i++) writeFileSync(join(cwd, 'patch-notes/item-' + i + '.md'), 'Item ' + i);
  assert.equal(localNotes(cwd).length, 24);
  assert.throws(() => previewNotes(cwd), /at most 24/);
});

test('local builds, previews and releases reject a link to the agent changelog', (t) => {
  const { cwd, git, save } = fixture(t);
  save('docs/history/AgentChangelog.md', 'Only for contributors.', 'Decision');
  const file = 'patch-notes/gear.md';
  symlinkSync('../docs/history/AgentChangelog.md', join(cwd, file));
  assert.throws(() => localNotes(cwd), /regular file/);
  assert.throws(() => previewNotes(cwd), /regular file/);
  git('add', file);
  git('commit', '-qm', 'Wrong source');
  assert.throws(() => releaseInfo(cwd), /plain files/);
});
