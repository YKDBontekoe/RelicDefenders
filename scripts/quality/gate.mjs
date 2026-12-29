import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const documentation =
  /^(?:(?:AGENTS|README|SECURITY|CONTRIBUTING)\.md|docs\/[\w/-]+\.md|docs\/images\/[\w-]+\.(?:png|webp|jpg))$/;
const dockerInput = /^(?:Dockerfile|\.dockerignore|(?:.*\/)?package(?:-lock)?\.json)$/;

export function selectJobs(event, paths) {
  const pr = event === 'pull_request';
  return {
    tests: !pr || !paths.length || !paths.every((path) => documentation.test(path)),
    image: event === 'push' || (pr && (!paths.length || paths.some((path) => dockerInput.test(path)))),
  };
}

export function checkGate(event, needs) {
  const { tests, image } = needs.changes.outputs;
  if (![tests, image].every((value) => value === 'true' || value === 'false'))
    throw Error('Missing or invalid job selection.');
  if (event !== 'pull_request' && (tests !== 'true' || image !== String(event === 'push')))
    throw Error('Unexpected change filter outside a pull request.');
  const required = ['changes', 'static'];
  if (tests === 'true') required.push('unit', 'simulation', 'database', 'network');
  if (image === 'true') required.push('image');
  for (const name of required) {
    if (needs[name]?.result !== 'success') throw Error('Required job did not pass: ' + name);
  }
  for (const [name, job] of Object.entries(needs)) {
    if (job.result === 'skipped' && ['unit', 'simulation', 'database', 'network', 'image'].includes(name))
      continue;
    if (job.result !== 'success') throw Error('Unexpected result for ' + name + ': ' + job.result);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const event = process.env.GITHUB_EVENT_NAME;
  if (process.argv[2] === 'select') {
    // PR checkouts use a merge commit. Compare its tree to the first parent
    // and include both sides of renames, even when a file moved into docs.
    const paths =
      event === 'pull_request'
        ? execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD'], {
            encoding: 'utf8',
          })
            .split('\0')
            .filter(Boolean)
        : [];
    const { tests, image } = selectJobs(event, paths);
    appendFileSync(process.env.GITHUB_OUTPUT, 'tests=' + tests + '\nimage=' + image + '\n');
  } else {
    checkGate(event, JSON.parse(process.env.JOB_RESULTS));
  }
}
