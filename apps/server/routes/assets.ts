import type { FastifyInstance } from 'fastify';
import { resolve } from 'node:path';
import { built } from '../config';

/** Serve immutable generated assets in built mode. Development uses an in-process Vite server with an explicit close hook. */
export async function registerAssets(app: FastifyInstance) {
  if (built) {
    const { default: serve } = await import('@fastify/static');
    await app.register(serve, {
      root: resolve(process.env.ASSET_DIR || 'apps/client/dist'),
      setHeaders(res, name) {
        if (name.includes('/assets/')) res.header('Cache-Control', 'public,max-age=31536000,immutable');
      },
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: resolve('apps/client'),
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });
    app.addHook('onClose', async () => vite.close());
    await app.register((await import('@fastify/middie')).default);
    app.use((req, res, next) =>
      req.url?.startsWith('/api/') || ['/ready', '/metrics', '/live'].includes(req.url || '')
        ? next()
        : vite.middlewares(req, res, next),
    );
  }
}
