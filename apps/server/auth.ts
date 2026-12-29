import { log } from './log';
import { LoginDelay } from './security';
import { setTimeout as delay } from 'node:timers/promises';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { anonymous, twoFactor, username } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { fromNodeHeaders } from 'better-auth/node';
import { randomInt } from 'node:crypto';
import { isIP } from 'node:net';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import { origin, providers, secret, prod, port } from './config';
import {
  authRequest,
  authResponse,
  linkedOnly,
  needsRecent,
  permitted,
  recentSeconds,
  usernameFormat,
} from './auth-routes';

const site = new URL(origin);
/** Allow WebAuthn only for a domain served over HTTPS or the localhost development origin. */
export const passkeysEnabled =
  !isIP(site.hostname.replace(/^\[|\]$/g, '')) &&
  (site.protocol === 'https:' || site.hostname === 'localhost');
function randomName() {
  const noun = [
    'Ash',
    'Ivy',
    'Cloud',
    'Dawn',
    'Cinder',
    'Wind',
    'Rune',
    'River',
    'Star',
    'Fern',
    'Sky',
    'Iron',
  ];
  const title = [
    'runner',
    'bloom',
    'watch',
    'helm',
    'crest',
    'veil',
    'stone',
    'heart',
    'song',
    'wing',
    'blade',
  ];
  return noun[randomInt(noun.length)] + title[randomInt(title.length)] + ' ' + randomInt(100, 999);
}

function accountDenial(
  path: string,
  current: { user: { isAnonymous?: boolean | null }; session: { createdAt: Date } } | null,
) {
  if (linkedOnly(path)) {
    if (!current || current.user.isAnonymous)
      return { status: 403, message: 'Link your guest save to an account first.' };
    if (needsRecent(path, current.session.createdAt))
      return { status: 403, message: 'Sign out and back in to manage your passkeys.' };
  }
  if (current?.user.isAnonymous && (path === 'sign-in/username' || path === 'passkey/verify-authentication'))
    return { status: 409, message: 'Link your guest to a new account before switching saves.' };
  if (current && !current.user.isAnonymous && path === 'sign-up/username')
    return { status: 409, message: 'Sign out before creating another account.' };
}

/** Migrate provider tables and install account routes before opening admission. Return the cookie session reader. The link callback must preserve the guest player. */
export async function registerAuth(
  app: FastifyInstance,
  pool: Pool,
  link: (a: string, b: string) => Promise<unknown>,
) {
  const attempts = new LoginDelay();
  const auth = betterAuth({
    appName: 'Relic Defenders',
    logger: { disabled: true },
    baseURL: origin,
    trustedOrigins: prod ? [origin] : [origin, 'http://127.0.0.1:' + port],
    secret: secret(),
    database: pool,
    socialProviders: providers,
    session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 86400, freshAge: recentSeconds },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 240,
      customRules: {
        '/sign-in/anonymous': { window: 60, max: 24 },
        '/sign-up/email': { window: 60, max: 8 },
        '/sign-in/username': { window: 60, max: 12 },
        '/passkey/*': { window: 60, max: 36 },
      },
    },
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 128 },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 24,
        immutableUsername: true,
        usernameValidator: (v) => usernameFormat.test(v),
      }),
      passkey({
        rpID: site.hostname,
        rpName: 'Relic Defenders',
        origin,
        authenticatorSelection: {
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'required',
        },
      }),
      anonymous({
        generateName: randomName,
        disableDeleteAnonymousUser: true,
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          if (anonymousUser.user.id === newUser.user.id) return;
          await link(anonymousUser.user.id, newUser.user.id);
          await pool.query('DELETE FROM "session" WHERE "userId"=$1', [anonymousUser.user.id]);
        },
      }),
      twoFactor({ issuer: 'Relic Defenders' }),
    ],
  });
  const migrations = await getMigrations(auth.options);
  if (migrations.toBeCreated.length || migrations.toBeAdded.length || migrations.toBeAddedIndexes.length)
    await migrations.runMigrations();
  const session = (headers: Headers) => auth.api.getSession({ headers });
  app.route({
    method: ['POST', 'GET'],
    url: '/api/auth/*',
    handler: async (req, res) => {
      const path = req.url.split('?')[0].slice('/api/auth/'.length);
      if (!permitted(req.method, path) || (!passkeysEnabled && path.startsWith('passkey/')))
        return res.code(404).send({ message: 'Account action unavailable.' });
      if (req.method === 'POST' && req.headers['content-type']?.split(';')[0] !== 'application/json')
        return res.code(415).send({ message: 'Send JSON.' });
      const headers = fromNodeHeaders(req.headers);
      headers.delete('content-length');
      headers.set('x-forwarded-for', req.ip);
      headers.set('x-real-ip', req.ip);
      const current =
        linkedOnly(path) ||
        path === 'sign-in/username' ||
        path === 'passkey/verify-authentication' ||
        path === 'sign-up/username'
          ? await session(headers)
          : null;
      const denial = accountDenial(path, current);
      if (denial) return res.code(denial.status).send({ message: denial.message });
      const route = authRequest(path, req.body, randomName);
      // Never create a blank account if a guest cookie expired while the form was open.
      // Likewise, don't transfer a different tab's guest when starting from the title screen.
      if (path === 'sign-up/username' && !!route.linkGuest !== !!current?.user.isAnonymous)
        return res.code(409).send({
          message: 'Your session changed. Reload the game and check your guest save before linking.',
        });
      const url = new URL('/api/auth/' + route.path, origin);
      // Only social callbacks need URL parameters. The host always comes from configuration.
      if (path.startsWith('callback/')) url.search = new URL(req.url, origin).search;
      const body = route.data === undefined ? undefined : JSON.stringify(route.data);
      const login = path === 'sign-in/username' ? (route.data as { username: string }).username : undefined;
      if (login) await delay(attempts.begin(login));
      const result = await auth.handler(new Request(url, { headers, method: req.method, body }));
      if (result.ok && login) attempts.success(login);
      return sendResult(res, result, req.id, path, current?.user);
    },
  });
  return session;
}

async function sendResult(
  res: FastifyReply,
  result: Response,
  requestId: string,
  path: string,
  user: Parameters<typeof authResponse>[2],
) {
  if (result.status >= 500) {
    log('auth_error', { request: requestId, status: result.status });
    return res
      .code(500)
      .send({ code: 'AUTH_ERROR', message: 'Account service unavailable. Try again shortly.' });
  }
  result.headers.forEach((v, k) => {
    if (!['content-length', 'set-cookie', 'content-type'].includes(k)) res.header(k, v);
  });
  for (const cookie of result.headers.getSetCookie()) res.header('set-cookie', cookie);
  res.status(result.status);
  if (result.headers.get('content-type')?.includes('application/json')) {
    const data: unknown = await result.json();
    if (result.ok) return res.send(authResponse(path, data, user));
    return res.send(data);
  }
  if (result.headers.has('content-type')) res.header('content-type', result.headers.get('content-type')!);
  return res.send(Buffer.from(await result.arrayBuffer()));
}
