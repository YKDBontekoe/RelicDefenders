import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const addresses = { web: 'http://web:8080', game: 'http://127.0.0.1:4210' };
const request = async (target, path) => {
  const res = await fetch(addresses[target] + path);
  assert.equal(res.status, 200, 'Unable to load ' + path);
  return res;
};
const manifest = await (await request('web', '/release-manifest.json')).json();
const release = await (await request('game', '/api/release')).json();
const bundled = JSON.parse(readFileSync('apps/client/dist/release-manifest.json', 'utf8'));
assert.deepEqual(manifest, bundled, 'Client and game images do not belong to the same build.');
assert.equal(release.version, manifest.version, 'Version mismatch');
assert.equal(release.protocol, manifest.protocol, 'Protocol mismatch');
assert.equal(release.content, manifest.content, 'Content mismatch');
for (const { file, sha256, size } of manifest.assets) {
  const res = await request('web', '/' + file);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(bytes.length, size, 'Wrong size for ' + file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, 'Corrupt asset ' + file);
  const expected = file.startsWith('assets/') ? 'immutable' : 'no-cache';
  assert.ok(res.headers.get('cache-control')?.includes(expected), 'Unexpected cache policy for ' + file);
}
console.log(
  'Verified',
  manifest.assets.length,
  'assets with protocol',
  release.protocol,
  'and content',
  release.content,
);
