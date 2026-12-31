import { acceptsOrigin } from './security';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { revision } from '../../scripts/revision';
import { readySecondsSchema } from '../../packages/sim/types';
if (existsSync('.env')) process.loadEnvFile('.env');
const env = process.env;
/** TCP port shared by game HTTP traffic and room upgrades. */
export const port = Number(env.PORT || 4210);
/** How long a disconnected member can reclaim a seat, in milliseconds. Startup rejects values below one second. */
export const reconnectGraceMs = Number(env.RECONNECT_GRACE_SECONDS || 75) * 1000;
if (!Number.isSafeInteger(reconnectGraceMs) || reconnectGraceMs < 1000)
  throw Error('Set RECONNECT_GRACE_SECONDS to at least one second.');
const countdown = readySecondsSchema.safeParse(
  env.READY_COUNTDOWN_SECONDS ? Number(env.READY_COUNTDOWN_SECONDS) : undefined,
);
if (!countdown.success) throw Error('Set READY_COUNTDOWN_SECONDS to a whole number from 1 through 300.');
/** Window in whole seconds from the first vote in preparation or post-match. */
export const readySeconds = countdown.data;
/** Enable public-host security requirements only for the production Node environment. */
export const prod = env.NODE_ENV === 'production';
/** Serve the client distribution instead of Vite. Local integration tests can use built files without public credentials. */
export const built = prod || process.argv.includes('--production');
/** Canonical origin for cookies, WebAuthn and room connections. Public hosts require HTTPS without a path. */
export const origin = env.ORIGIN || 'http://localhost:' + port;
if (prod && (!origin.startsWith('https://') || new URL(origin).origin !== origin))
  throw Error('Use an HTTPS ORIGIN with no path or trailing slash.');
/** Older production hosts receive only the game image and may omit the switch entirely. */
export function openWorldEnabled(production: boolean, gameOrigin: string, setting?: string) {
  if (setting !== undefined) return setting === '1';
  return !production || gameOrigin === 'https://relicdefenders.ykdbonte.dev';
}
/** The public release status and frontier host use the same startup decision. */
export const openWorld = openWorldEnabled(prod, origin, env.OPEN_WORLD);
/** Shared rules revision used alongside the protocol number to reject incompatible clients. */
export const content = revision();
/** Compare the supplied Origin with this server. Production POST and room callers must keep the required flag enabled. */
export const allowed = (url: string | null | undefined, required = true) =>
  acceptsOrigin(url, origin, prod, port, required);
/** Private PostgreSQL connection string. The fallback targets the local Compose service. */
export const databaseUrl = env.DATABASE_URL || 'postgres://relic:relic_local@127.0.0.1:55473/relic';
/** Private Redis endpoint for ephemeral presence. Never include the URL in diagnostics. */
export const redisUrl = env.REDIS_URL || 'redis://127.0.0.1:56383';
/** Read the session signing key. Production requires configuration. Local development persists a random key across restarts. */
export function secret() {
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 32) return env.AUTH_SECRET;
  if (prod) throw Error('Set AUTH_SECRET to a random secret of at least 32 characters.');
  const file = '.data/local-session';
  mkdirSync('.data', { recursive: true });
  if (!existsSync(file))
    writeFileSync(file, randomBytes(42).toString('base64url'), { flag: 'wx', mode: 0o600 });
  return readFileSync(file, 'utf8').trim();
}
/** Only advertise OAuth providers with both credentials configured. Expose keys alone to browsers. */
export const providers: Partial<Record<'google' | 'discord', { clientId: string; clientSecret: string }>> =
  {};
for (const provider of ['google', 'discord'] as const) {
  const clientId = env[provider.toUpperCase() + '_CLIENT_ID'],
    clientSecret = env[provider.toUpperCase() + '_CLIENT_SECRET'];
  if (clientId && clientSecret) providers[provider] = { clientId, clientSecret };
}
