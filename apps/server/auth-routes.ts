import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Session } from '../../packages/contracts';

export const usernameFormat = /^[A-Za-z][A-Za-z0-9_]{2,23}$/;
export const recentSeconds = 15 * 60;
const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(usernameFormat, 'Use 3–24 letters, numbers or underscores, starting with a letter.'),
  password: z.string().min(10).max(128),
});
const registration = credentials.extend({ linkGuest: z.literal(true).optional() });
const keyLabel = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^\p{C}]+$/u);
const keyId = z.string().min(1).max(128);
const methods = {
  GET: new Set([
    'get-session',
    'callback/google',
    'callback/discord',
    'passkey/generate-register-options',
    'passkey/generate-authenticate-options',
    'passkey/list-user-passkeys',
  ]),
  POST: new Set([
    'sign-in/anonymous',
    'sign-up/username',
    'sign-in/username',
    'sign-in/social',
    'sign-out',
    'change-password',
    'two-factor/enable',
    'two-factor/disable',
    'two-factor/verify-totp',
    'two-factor/verify-backup-code',
    'passkey/verify-registration',
    'passkey/verify-authentication',
    'passkey/delete-passkey',
    'passkey/update-passkey',
  ]),
};
const recent = new Set([
  'passkey/generate-register-options',
  'passkey/verify-registration',
  'passkey/delete-passkey',
  'passkey/update-passkey',
]);
export function permitted(method: string, path: string) {
  return (method === 'GET' || method === 'POST') && methods[method].has(path);
}
export function linkedOnly(path: string) {
  return (
    recent.has(path) ||
    path === 'passkey/list-user-passkeys' ||
    path === 'change-password' ||
    path === 'two-factor/enable' ||
    path === 'two-factor/disable'
  );
}
export function needsRecent(path: string, createdAt: Date) {
  return recent.has(path) && Date.now() - createdAt.getTime() >= recentSeconds * 1000;
}

// Better Auth's credential store requires a unique internal address. It never
// receives a player's address, and no mail endpoint or mail service is exposed.
export function authRequest(path: string, data: unknown, randomName: () => string) {
  switch (path) {
    case 'sign-up/username': {
      const { linkGuest, ...login } = registration.parse(data);
      return {
        path: 'sign-up/email',
        linkGuest,
        data: { ...login, name: randomName(), email: randomUUID() + '@account.invalid' },
      };
    }
    case 'sign-in/username':
      return { path, data: credentials.parse(data) };
    case 'change-password':
      return {
        path,
        data: {
          ...z
            .object({ currentPassword: z.string().max(128), newPassword: credentials.shape.password })
            .parse(data),
          revokeOtherSessions: true,
        },
      };
    case 'passkey/verify-registration':
      return {
        path,
        data: z.strictObject({ name: keyLabel, response: z.record(z.string(), z.unknown()) }).parse(data),
      };
    case 'passkey/update-passkey':
      return { path, data: z.strictObject({ name: keyLabel, id: keyId }).parse(data) };
    case 'passkey/delete-passkey':
      return { path, data: z.strictObject({ id: keyId }).parse(data) };
    case 'two-factor/enable':
      return { path, data: z.strictObject({ password: z.string().max(128) }).parse(data) };
    default:
      return { path, data };
  }
}

const identity = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string().nullish(),
  displayUsername: z.string().nullish(),
  isAnonymous: z.boolean().nullish().transform(Boolean),
  twoFactorEnabled: z.boolean().nullish().transform(Boolean),
});
const passkeyInfo = z.object({ id: keyId, name: z.string().nullish(), createdAt: z.string().nullish() });
type AccountName = Pick<Session['user'], 'username' | 'displayUsername' | 'name'>;
const accountLabel = (u: AccountName) => u.displayUsername || u.username || u.name;

// Sessions are transported solely in HTTP-only cookies. Keep library account
// fields, internal addresses and credentials out of the game's JSON responses.
export function authResponse(path: string, value: unknown, current?: AccountName) {
  if (path === 'passkey/list-user-passkeys') return z.array(passkeyInfo).parse(value);
  if (path === 'passkey/generate-authenticate-options') return value;
  if (path === 'passkey/generate-register-options' && current) {
    const options = z.looseObject({ user: z.object({ id: z.string() }) }).parse(value);
    const name = accountLabel(current);
    return { ...options, user: { ...options.user, name, displayName: name } };
  }
  if (path === 'two-factor/enable' && current) {
    const setup = z.object({ totpURI: z.string(), backupCodes: z.array(z.string()) }).parse(value);
    const uri = new URL(setup.totpURI);
    uri.pathname = '/Relic%20Defenders:' + encodeURIComponent(accountLabel(current));
    return { ...setup, totpURI: uri.href };
  }
  if (path === 'sign-in/social') return z.object({ url: z.string() }).parse(value);
  if (path === 'get-session' && !value) return null;
  return z
    .object({
      user: identity.optional(),
      twoFactorRedirect: z.boolean().optional(),
      status: z.boolean().optional(),
    })
    .parse(value);
}
