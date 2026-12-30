import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync('apps/client/dist/release-manifest.json', 'utf8'));
if (process.env.RELIC_VERSION) assert.equal(manifest.version, process.env.RELIC_VERSION);
if (process.argv.includes('--offline')) {
  assert.equal(manifest.build, process.env.RELIC_BUILD);
  assert.ok(manifest.assets.some(({ file }) => file === 'index.html'));
  for (const { file, size, sha256 } of manifest.assets) {
    const bytes = readFileSync('apps/client/dist/' + file);
    assert.equal(bytes.length, size);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
  }
  process.exit(0);
}
const get = async (path) => {
  const r = await fetch('http://gateway:8080/' + path, { signal: AbortSignal.timeout(10000) });
  assert.equal(r.status, 200, path);
  return r;
};
const live = await (await get('api/release')).json();
assert.equal(live.build, process.env.RELIC_BUILD);
assert.equal(live.maintenance, 'validating');
assert.equal(live.healthy, false);
assert.equal(readFileSync(process.env.RELIC_GATE, 'utf8').trim(), 'validating ' + live.build);
assert.equal(live.build, manifest.build);
assert.equal(live.version, manifest.version);
assert.equal(live.content, manifest.content);
assert.equal(live.protocol, manifest.protocol);
for (const { file, size, sha256 } of manifest.assets) {
  const data = Buffer.from(await (await get(file)).arrayBuffer());
  assert.equal(data.byteLength, size, file);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha256, file);
}
console.log('Verified', manifest.assets.length, 'served files for', live.build);
