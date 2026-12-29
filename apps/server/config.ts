import { acceptsOrigin } from './security';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { revision } from '../../scripts/revision';
if (existsSync('.env')) process.loadEnvFile('.env');
const env = process.env;
export const port = Number(env.PORT || 4210);
export const reconnectGraceMs = Number(env.RECONNECT_GRACE_SECONDS || 75) * 1000;
if (!Number.isSafeInteger(reconnectGraceMs) || reconnectGraceMs < 1000)
  throw Error('Set RECONNECT_GRACE_SECONDS to at least one second.');
export const prod = env.NODE_ENV === 'production';
export const built = prod || process.argv.includes('--production');
export const origin = env.ORIGIN || 'http://localhost:' + port;
if (prod && (!origin.startsWith('https://') || new URL(origin).origin !== origin))
  throw Error('Use an HTTPS ORIGIN with no path or trailing slash.');
export const content = revision();
export const allowed = (url: string | null | undefined, required = true) =>
  acceptsOrigin(url, origin, prod, port, required);
export const databaseUrl = env.DATABASE_URL || 'postgres://relic:relic_local@127.0.0.1:55473/relic';
export const redisUrl = env.REDIS_URL || 'redis://127.0.0.1:56383';
export function secret() {
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 32) return env.AUTH_SECRET;
  if (prod) throw Error('Set AUTH_SECRET to a random secret of at least 32 characters.');
  const file = '.data/local-session';
  mkdirSync('.data', { recursive: true });
  if (!existsSync(file))
    writeFileSync(file, randomBytes(42).toString('base64url'), { flag: 'wx', mode: 0o600 });
  return readFileSync(file, 'utf8').trim();
}
export const providers: Partial<Record<'google' | 'discord', { clientId: string; clientSecret: string }>> =
  {};
for (const provider of ['google', 'discord'] as const) {
  const clientId = env[provider.toUpperCase() + '_CLIENT_ID'],
    clientSecret = env[provider.toUpperCase() + '_CLIENT_SECRET'];
  if (clientId && clientSecret) providers[provider] = { clientId, clientSecret };
}
