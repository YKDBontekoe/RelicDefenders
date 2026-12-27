import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { anonymous, twoFactor } from 'better-auth/plugins';
import { fromNodeHeaders } from 'better-auth/node';
import { randomInt } from 'node:crypto';
import { createTransport } from 'nodemailer';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { origin, providers, secret, prod, port } from './config';

const smtp =
  process.env.SMTP_URL && process.env.MAIL_FROM ? createTransport(process.env.SMTP_URL) : undefined;
export const emailEnabled = !!smtp || !prod;
export const mailEnabled = !!smtp;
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
export async function registerAuth(
  app: FastifyInstance,
  pool: Pool,
  link: (a: string, b: string) => Promise<unknown>,
) {
  const auth = betterAuth({
    appName: 'Relic Defenders',
    baseURL: origin,
    trustedOrigins: prod ? [origin] : [origin, 'http://127.0.0.1:' + port],
    secret: secret(),
    database: pool,
    socialProviders: providers,
    session: { expiresIn: 60 * 60 * 24 * 90, updateAge: 86400 },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 240,
      customRules: { '/sign-in/anonymous': { window: 60, max: 24 } },
    },
    emailAndPassword: {
      enabled: emailEnabled,
      minPasswordLength: 10,
      requireEmailVerification: mailEnabled,
      sendResetPassword: smtp
        ? async ({ user, url }) => {
            await smtp.sendMail({
              from: process.env.MAIL_FROM,
              to: user.email,
              subject: 'Reset your Relic Defenders password',
              text: 'Choose a new password at ' + url + '\nIgnore this email if you did not request a reset.',
            });
          }
        : undefined,
    },
    emailVerification: smtp
      ? {
          autoSignInAfterVerification: true,
          sendOnSignUp: true,
          sendVerificationEmail: async ({ user, url }) => {
            await smtp.sendMail({
              from: process.env.MAIL_FROM,
              to: user.email,
              subject: 'Verify your Relic Defenders account',
              text: 'Open this link in the browser you used to play to verify your account.\n\n' + url,
            });
          },
        }
      : undefined,
    plugins: [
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
  app.route({
    method: ['POST', 'GET'],
    url: '/api/auth/*',
    handler: async (req, res) => {
      const headers = fromNodeHeaders(req.headers);
      headers.delete('content-length');
      headers.set('x-forwarded-for', req.ip);
      headers.set('x-real-ip', req.ip);
      // Build the URL from a configured canonical origin, never an incoming Host value.
      const body =
        req.body === undefined
          ? undefined
          : headers.get('content-type')?.includes('application/x-www-form-urlencoded')
            ? new URLSearchParams(req.body as Record<string, string>)
            : JSON.stringify(req.body);
      const result = await auth.handler(new Request(origin + req.url, { headers, method: req.method, body }));
      result.headers.forEach((v, k) => {
        if (k !== 'set-cookie') res.header(k, v);
      });
      for (const cookie of result.headers.getSetCookie()) res.header('set-cookie', cookie);
      return res.status(result.status).send(Buffer.from(await result.arrayBuffer()));
    },
  });
  return async (headers: Headers) => await auth.api.getSession({ headers });
}
