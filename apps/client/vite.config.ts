import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { revision } from '../../scripts/revision.ts';
export default defineConfig({
  define: {
    __BUILD__: JSON.stringify(process.env.RELIC_BUILD || ''),
    __CONTENT__: JSON.stringify(revision()),
  },
  server: { fs: { allow: [resolve('apps/client'), resolve('packages'), resolve('node_modules')] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500, license: { fileName: 'licenses/client.md' } },
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
});
