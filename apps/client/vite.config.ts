import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { localNotes } from '../../scripts/patchNotes.ts';
import { soundFiles } from '../../scripts/soundFiles.ts';
import { gameVersion, revision } from '../../scripts/revision.ts';
const notes = process.env.RELIC_NOTES
  ? JSON.parse(process.env.RELIC_NOTES)
  : [{ sequence: 0, items: localNotes() }].filter((group) => group.items.length);
if ((notes[0]?.sequence ?? 0) !== Number(process.env.RELIC_PATCH || 0))
  throw Error('The client patch notes do not match the release number.');
export default defineConfig({
  plugins: [soundFiles()],
  define: {
    __BUILD__: JSON.stringify(process.env.RELIC_BUILD || ''),
    __GAME_VERSION__: JSON.stringify(gameVersion()),
    __PATCH_NOTES__: JSON.stringify(notes),
    __CONTENT__: JSON.stringify(revision()),
  },
  server: { fs: { allow: [resolve('apps/client'), resolve('packages'), resolve('node_modules')] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500, license: { fileName: 'licenses/client.md' } },
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
});
