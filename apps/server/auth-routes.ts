import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Session } from '../../packages/contracts';

/** Private login names use 3–24 ASCII characters and start with a letter. Public names have separate rules. */
export const usernameFormat = /^[A-Za-z][A-Za-z0-9_]{2,23}$/;
/** Maximum session age in seconds for managing passkeys. Existing keys still work after this window. */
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
const empty = z.strictObject({});
const password = z.strictObject({ password: z.string().min(1).max(128) });
const factor = z.strictObject({ code: z.string().min(1).max(128), trustDevice: z.literal(false).optional() });
// The WebAuthn library verifies the browser's opaque credential response.
const verification = z.strictObject({ response: z.record(z.string(), z.unknown()) });
type Access = 'public' | 'linked' | 'recent';
type Route = { method: 'GET'; access: Access } | { method: 'POST'; access: Access; body: z.ZodType };
const get = (access: Access = 'public'): Route => ({ method: 'GET', access });
const post = (body: z.ZodType, access: Access = 'public'): Route => ({ method: 'POST', access, body });
const routes = new Map<string, Route>([
  ['get-session', get()],
  ['callback/google', get()],
  ['callback/discord', get()],
  ['passkey/generate-register-options', get('recent')],
  ['passkey/generate-authenticate-options', get()],
  ['passkey/list-user-passkeys', get('linked')],
  ['sign-in/anonymous', post(empty)],
  ['sign-up/username', post(registration)],
  ['sign-in/username', post(credentials)],
  [
    'sign-in/social',
    post(z.strictObject({ provider: z.enum(['google', 'discord']), callbackURL: z.url().max(4096) })),
  ],
  ['sign-out', post(empty)],
  [
    'change-password',
    post(
      z
        .strictObject({
          currentPassword: password.shape.password,
          newPassword: credentials.shape.password,
          revokeOtherSessions: z.literal(true).optional(),
        })
        .transform((data) => ({ ...data, revokeOtherSessions: true })),
      'linked',
    ),
  ],
  ['two-factor/enable', post(password, 'linked')],
  ['two-factor/disable', post(password, 'linked')],
  ['two-factor/verify-totp', post(factor)],
  ['two-factor/verify-backup-code', post(factor)],
  ['passkey/verify-registration', post(verification.extend({ name: keyLabel }), 'recent')],
  ['passkey/verify-authentication', post(verification)],
  ['passkey/delete-passkey', post(z.strictObject({ id: keyId }), 'recent')],
  ['passkey/update-passkey', post(z.strictObject({ id: keyId, name: keyLabel }), 'recent')],
]);
/** Match the exact method and account path before passing a request to the authentication provider. */
export function permitted(method: string, path: string) {
  return routes.get(path)?.method === method;
}
/** Require an upgraded identity for account management. Unknown paths fail closed. */
export function linkedOnly(path: string) {
  return routes.get(path)?.access !== 'public';
}
/** Reject sensitive key changes at or beyond the freshness window measured from session creation. */
export function needsRecent(path: string, createdAt: Date) {
  return routes.get(path)?.access === 'recent' && Date.now() - createdAt.getTime() >= recentSeconds * 1000;
}

/** Parse the route body before forwarding it. Registration creates an internal address and keeps guest intent local. Invalid fields throw a validation error. */
export function authRequest(
  path: string,
  data: unknown,
  randomName: () => string,
): { path: string; data: unknown; linkGuest?: boolean } {
  const route = routes.get(path);
  if (!route) throw Error('Unknown account route');
  if (route.method === 'GET') return { path, data: undefined };
  if (path === 'sign-up/username') {
    const { linkGuest, ...login } = registration.parse(data);
    return {
      path: 'sign-up/email',
      linkGuest,
      data: { ...login, name: randomName(), email: randomUUID() + '@account.invalid' },
    };
  }
  return { path, data: route.body.parse(data) };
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

/** Project provider JSON onto the allowed browser fields. Keep session tokens, credential IDs and internal addresses out of account responses. */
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
