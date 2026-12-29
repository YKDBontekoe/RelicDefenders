import type { FastifyInstance } from 'fastify';
import { publicError, pagePolicy } from '../security';
import { prod, built, allowed, origin } from '../config';
import type { Availability } from '../availability';
import { metrics } from '../metrics';
import { measure } from '../observability/measurements';
import { registerTracing } from '../observability/tracing';
import { log } from '../log';

/** Apply origin, header and payload rules before any route. Diagnostic identifiers come from the server. */
export function registerPolicy(app: FastifyInstance, state: Availability) {
  registerTracing(app);
  app.addHook('onRequest', async (req, res) => {
    res.header('Referrer-Policy', 'no-referrer');
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('Permissions-Policy', 'camera=(),geolocation=(),microphone=(self)');
    if (prod) res.header('Strict-Transport-Security', 'max-age=31536000');
    res.header('Cross-Origin-Opener-Policy', 'same-origin');
    res.header('Cross-Origin-Resource-Policy', 'same-origin');
    if (built) res.header('Content-Security-Policy', pagePolicy(origin));
    if (req.url.startsWith('/api/')) {
      if (state.validating && req.url.split('?')[0] !== '/api/release')
        return res.code(503).send({ message: 'Validating game update.' });
      res.header('cache-control', 'no-store');
      if (!allowed(req.headers.origin, req.method === 'POST'))
        return res.code(403).send({ message: 'Use the game origin.' });
      if (
        req.method !== 'GET' &&
        !req.url.startsWith('/api/auth/') &&
        req.headers['content-type']?.split(';')[0] !== 'application/json'
      )
        return res.code(415).send({ message: 'Send JSON.' });
    }
  });

  app.addHook('onResponse', async (req, res) => {
    metrics.response(res.statusCode, req.url);
    if (
      res.statusCode >= 400 &&
      req.routeOptions.url === '/api/act' &&
      (req.body as { action?: { type?: unknown } } | undefined)?.action?.type === 'unseal'
    )
      measure.purchaseFailures.record();
  });
  app.setErrorHandler((err, req, res) => {
    const { status, code, message } = publicError(err);
    if (status >= 500) log('http_error', { request: req.id, status, code, error: err });
    return res.code(status).send({ code, message });
  });
}
