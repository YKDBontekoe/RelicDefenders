import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { protocol } from '../packages/contracts';
import { gameVersion, revision } from '../scripts/revision';

// This release manifest lives next to the files it describes. Changing a static
// asset can change the manifest independently of the gameplay revision.
const path = 'apps/client/dist';
const name = 'release-manifest.json';
const assets = readdirSync(path, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== name)
  .map((entry) => join(entry.parentPath, entry.name).slice(path.length + 1))
  .sort()
  .map((file) => {
    const bytes = readFileSync(join(path, file));
    return { file, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  });
if (!assets.some((asset) => asset.file === 'index.html')) throw Error('Missing built game.');
writeFileSync(
  join(path, name),
  JSON.stringify({
    build: process.env.RELIC_BUILD || undefined,
    version: gameVersion(),
    protocol,
    content: revision(),
    assets,
  }) + '\n',
);
