import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectNotes, localNotes } from '../patchNotes.ts';

function repository(cwd) {
  return (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trimEnd();
}

// Only explicit public files can supply game copy. Compare with the first parent
// so a merge collects the whole branch and later edits preserve older releases.
function changedNotes(cwd, git, { base, commit }) {
  const flags = ['--raw', '-z', '--no-abbrev', '--no-renames', '--diff-filter=AMT'];
  const changes = commit
    ? git(
        'diff-tree',
        '--root',
        '-r',
        '--no-commit-id',
        ...flags,
        '--diff-merges=first-parent',
        commit,
        '--',
        'patch-notes',
      )
    : git('diff', ...flags, base, '--', 'patch-notes');
  const records = changes.split('\0');
  const blobs = new Map();
  const prior = new Map();
  // Each raw diff record is a mode/hash header followed by the literal path.
  for (let i = 0; i < records.length - 1; i += 2) {
    const [, mode, old, blob, status] = records[i].split(' ');
    const file = records[i + 1];
    if (mode !== '100644') throw Error('Patch notes must be plain files.');
    blobs.set(file, blob);
    if (status === 'M') prior.set(file, old);
  }
  const previous = (file) => (prior.has(file) ? git('cat-file', 'blob', prior.get(file)) : undefined);
  if (commit)
    return collectNotes([...blobs.keys()], (file) => git('cat-file', 'blob', blobs.get(file)), previous);
  const files = git('ls-files', '--others', '--exclude-standard', '-z', '--', 'patch-notes')
    .split('\0')
    .filter(Boolean);
  return localNotes(cwd, [...new Set([...blobs.keys(), ...files])], previous);
}

export function previewNotes(cwd) {
  const git = repository(cwd);
  // Include work already committed by other agents on this branch. A local
  // checkout without an upstream can still preview its pending files.
  const main = git('for-each-ref', '--format=%(objectname)', 'refs/remotes/origin/main');
  const base =
    main && git('rev-parse', '--is-shallow-repository') === 'false'
      ? git('merge-base', 'HEAD', main)
      : 'HEAD';
  return changedNotes(cwd, git, { base });
}

export function releaseInfo(cwd, expected, pullRequest = false) {
  const git = repository(cwd);
  if (git('rev-parse', '--is-shallow-repository') !== 'false')
    throw Error('A complete checkout is required to number builds.');
  const build = git('rev-parse', 'HEAD');
  if (expected && build !== expected) throw Error('The checkout does not match the requested commit.');
  const height = Number(git('rev-list', '--first-parent', '--count', 'HEAD'));
  const base = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8')).version;
  if (!/^\d+\.\d+\.\d+$/.test(base)) throw Error('Expected a numeric major.minor.patch base version.');
  const version = pullRequest ? base + '-pr+' + height + '.' + build.slice(0, 7) : base + '+' + height;
  // Unrelated changes must never age public updates out of the game.
  const commits = git('rev-list', '--first-parent', '-64', build, '--', 'patch-notes')
    .split('\n')
    .filter(Boolean);
  const notes = [];
  for (const commit of commits) {
    const items = changedNotes(cwd, git, { commit });
    if (!items.length) continue;
    const since = Number(git('rev-list', '--first-parent', '--count', commit + '..' + build));
    notes.push({ sequence: height - since, items });
    if (notes.length === 12) break;
  }
  return { build, version, notes, patch: notes[0]?.sequence ?? 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--preview')) {
    const items = previewNotes(process.cwd());
    console.log(items.length + (items.length === 1 ? ' pending patch note' : ' pending patch notes'));
    for (const text of items) console.log('• ' + text);
    process.exit(0);
  }
  const { build, version, patch, notes } = releaseInfo(
    process.cwd(),
    process.env.GITHUB_SHA,
    process.env.GITHUB_EVENT_NAME === 'pull_request',
  );
  // Encode the whole list as one JSON value. No Git text is evaluated by
  // the workflow shell or used as a version, image tag or deployment input.
  const values = {
    RELIC_BUILD: build,
    RELIC_VERSION: version,
    RELIC_PATCH: patch,
    RELIC_NOTES: JSON.stringify(notes),
  };
  if (process.env.GITHUB_ENV)
    appendFileSync(
      process.env.GITHUB_ENV,
      Object.entries(values)
        .map(([k, v]) => k + '=' + v + '\n')
        .join(''),
    );
  console.log(
    'Relic Defenders v' +
      version +
      ' · ' +
      build.slice(0, 7) +
      ' · ' +
      notes.reduce((count, note) => count + note.items.length, 0) +
      ' patch notes',
  );
}
