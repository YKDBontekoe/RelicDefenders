import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { hashedSound } from '../apps/client/play/soundFile';

const folders = ['audio', 'voices'];

/** A short content hash for every file under the public sound folders, keyed by its path. */
export function soundHashes(root: string): Record<string, string> {
  return Object.fromEntries(
    folders
      .flatMap((folder) => readdirSync(join(root, folder), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((file) => [
        relative(root, file).split(sep).join('/'),
        createHash('sha256').update(readFileSync(file)).digest('base64url').slice(0, 8),
      ]),
  );
}

/** Built sounds move to `/assets/` with their hash in the name, where every server marks files immutable.
 * A browser then replays them from its own storage and only downloads the sounds that changed. */
export function soundFiles(): Plugin {
  let hashes: Record<string, string> = {},
    out = '';
  return {
    name: 'sound-files',
    config(_, { command }) {
      if (command === 'build') hashes = soundHashes(resolve('apps/client/public'));
      return { define: { __SOUNDS__: JSON.stringify(hashes) } };
    },
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      for (const [path, hash] of Object.entries(hashes)) {
        const target = join(out, hashedSound(path, hash));
        mkdirSync(dirname(target), { recursive: true });
        renameSync(join(out, path), target);
      }
      for (const folder of folders) rmSync(join(out, folder), { recursive: true });
    },
  };
}
