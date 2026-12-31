import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
const expected = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(expected)) throw Error('Expected the deployed commit id.');
const origin = 'https://relicdefenders.ykdbonte.dev';
const get = async (path, status = 200) => {
  const response = await fetch(origin + path, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  if (response.status !== status) throw Error(path + ' returned ' + response.status);
  return response;
};
class RolloutFailure extends Error {}
async function check() {
  const run = process.env.GITHUB_RUN_ID;
  if (run) {
    if (!/^[1-9][0-9]{1,18}$/.test(run)) throw new RolloutFailure('Unexpected workflow run.');
    const receipt = await fetch(origin + '/_release?run=' + run, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (receipt.status === 409)
      throw new RolloutFailure('Host checks failed. Inspect the release service journal.');
    if (receipt.status !== 204)
      throw Error('Waiting for completion of host checks for run ' + run + ' (HTTP ' + receipt.status + ')');
  }
  const release = await (await get('/api/release')).json();
  if (release.build !== expected) throw Error('Waiting for build ' + expected);
  if (typeof release.openWorld !== 'boolean') throw Error('Missing Open World status.');
  const files = await (await get('/release-manifest.json?build=' + expected)).json();
  if (
    process.env.RELIC_VERSION &&
    (files.version !== process.env.RELIC_VERSION || release.version !== files.version)
  )
    throw Error('The public client and server must report the expected game version.');
  if (files.build !== expected || files.protocol !== release.protocol || files.content !== release.content)
    throw Error('The server and client do not match.');
  const html = await (await get('/')).text();
  const entry = html.match(/src="\/(assets\/index-[\w-]+\.js)"/)?.[1];
  if (!entry) throw Error('The game entrypoint is missing.');
  const theme = files.assets.find((v) => /^assets\/audio\/hearth\.[\w-]+\.mp3$/.test(v.file))?.file;
  if (!theme) throw Error('The main theme is missing.');
  for (const name of [entry, 'index.html', theme]) {
    const asset = files.assets.find((v) => v.file === name);
    const data = name === 'index.html' ? html : Buffer.from(await (await get('/' + name)).arrayBuffer());
    if (!asset || asset.sha256 !== createHash('sha256').update(data).digest('hex'))
      throw Error('Unexpected public bytes for ' + name);
  }
  for (const path of ['/metrics', '/live', '/ready', '/_release']) await get(path, 404);
  console.log(
    origin,
    expected,
    'protocol',
    files.protocol,
    'content',
    files.content,
    'assets',
    files.assets.length,
    'openWorld',
    release.openWorld,
  );
}
const deadline = Date.now() + (process.argv.includes('--wait') ? 55 * 60 * 1000 : 0);
for (;;) {
  try {
    await check();
    break;
  } catch (e) {
    if (e instanceof RolloutFailure || Date.now() >= deadline) throw e;
    console.log(e.message);
    await delay(15000);
  }
}
