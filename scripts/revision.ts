import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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
