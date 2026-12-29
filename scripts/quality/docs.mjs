import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { inspectApi } from './api-docs.mjs';

const guides = readdirSync('docs')
  .filter((name) => name.endsWith('.md'))
  .map((name) => 'docs/' + name);
const decisions = ['decisions', 'history'].flatMap((dir) =>
  readdirSync('docs/' + dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => 'docs/' + dir + '/' + name),
);
const files = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'SECURITY.md', ...guides, ...decisions];
const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const broken = [];
let links = 0;
let commands = 0;
const read = (file) => readFileSync(file, 'utf8');
const readme = read('README.md');
for (const guide of guides) {
  if (!readme.includes('](' + guide + ')')) broken.push('Guide missing from README.md → ' + guide);
}
for (const file of files) {
  const prose = read(file);
  for (const [, command] of prose.matchAll(/\bnpm run ([a-z0-9][a-z0-9:-]*)/gi)) {
    commands++;
    if (!Object.hasOwn(scripts, command)) broken.push(file + ' → unknown npm script ' + command);
  }
  for (const [, href] of prose
    .replace(/^\x60\x60\x60[^]*?^\x60\x60\x60/gm, '')
    .matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:\/\//i.test(href)) continue;
    links++;
    const [path, fragment] = decodeURIComponent(href).split('#');
    const target = relative('.', path ? resolve(dirname(file), path) : resolve(file))
      .split(sep)
      .join('/');
    if (
      !target ||
      target.startsWith('../') ||
      /^(docs\/design|\.artifacts|\.data|node_modules)\//.test(target) ||
      !existsSync(target)
    ) {
      broken.push(file + ' → broken or private link ' + href);
      continue;
    }
    if (!fragment || !target.endsWith('.md')) continue;
    const anchors = Array.from(read(target).matchAll(/^#{1,6}\s+(.+)$/gm), ([, title]) =>
      title
        .trim()
        .toLowerCase()
        .replace(/[^\p{Letter}\p{Number} _-]/gu, '')
        .replaceAll(' ', '-'),
    );
    if (!anchors.includes(fragment)) broken.push(file + ' → missing heading ' + href);
  }
}
const api = inspectApi(process.cwd());
broken.push(...api.missing);
if (broken.length) throw Error(broken.join('\n'));
console.log('Checked JSDoc for', api.count, 'public declarations.');
console.log('Verified', links, 'relative links and', commands, 'npm commands in', files.length, 'documents.');
