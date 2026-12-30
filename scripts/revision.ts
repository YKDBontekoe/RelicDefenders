import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** CI supplies a stable display version. A workspace build is explicitly marked as local. */
export function gameVersion(): string {
  return process.env.RELIC_VERSION || JSON.parse(readFileSync('package.json', 'utf8')).version + '-dev';
}

export function revision() {
  const hash = createHash('sha256');
  for (const dir of ['packages/content', 'packages/sim', 'packages/contracts', 'packages/progression']) {
    for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts'))
      .sort()) {
      hash.update(name).update(readFileSync(join(dir, name)));
    }
  }
  return hash.digest('hex').slice(0, 20);
}
