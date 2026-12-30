import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { prefetchSurfaces, surfaces } from '../apps/client/render/core/model-bank';

await test('the renderer uses prefetched textures once and a restored device asks again', async (t) => {
  const paths: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    paths.push(path);
    return new Response(await readFile('apps/client/public' + path));
  });
  prefetchSurfaces();
  prefetchSurfaces();
  const first = await surfaces();
  assert.equal(first.source, 'ktx2');
  assert.equal(paths.length, 2);
  const second = await surfaces();
  assert.equal(paths.length, 4);
  assert.deepEqual(second.pixels, first.pixels);
  assert.notEqual(second.pixels, first.pixels);
});

await test('a failed prefetch still gives the renderer generated textures', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => {
    throw Error('offline');
  });
  prefetchSurfaces();
  assert.equal((await surfaces()).source, 'generated');
});
