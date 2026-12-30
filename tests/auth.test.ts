import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import Fastify from 'fastify';
import { registerAuth, passkeysEnabled } from '../apps/server/auth';
import { authRequest, authResponse, needsRecent, permitted, recentSeconds } from '../apps/server/auth-routes';
import { origin, secret } from '../apps/server/config';
import { betterAuth } from 'better-auth';
import { anonymous, twoFactor } from 'better-auth/plugins';
import { getMigrations } from 'better-auth/db/migration';
import { GameStore } from '../packages/db';
import { randomUUID } from 'node:crypto';
import { campaignAccess } from '../packages/progression';
import { reward } from './progress.fixture';

await test('The game accepts private usernames and never serves a mail or hidden library endpoint', () => {
  const signup = (username: string, password: string = randomUUID(), extra = {}) =>
    authRequest('sign-up/username', { username, password, ...extra }, () => 'Ashkeeper');
  const account = signup('Gatekeeper_7');
  assert.equal(account.path, 'sign-up/email');
  assert.equal(permitted('POST', account.path), false);
  assert.equal(permitted('POST', 'sign-up/username'), true);
  assert.equal(permitted('GET', 'sign-up/username'), false);
  for (const path of [
    'sign-in/email',
    'change-email',
    'request-password-reset',
    'verify-email',
    'update-user',
    'delete-user',
    'set-password',
    'is-username-available',
  ]) {
    assert.equal(permitted('POST', path), false);
    assert.equal(permitted('GET', path), false);
  }
  for (const invalid of [
    'ab',
    '3players',
    'with space',
    'hello@example.test',
    'abcdefghijklmno1234567890',
    'user/name',
  ])
    assert.throws(() => signup(invalid));
  assert.throws(() => signup('Valid', 'short'));
  assert.throws(() => signup('Valid', 'x'.repeat(129)));
  assert.throws(() => signup('Valid', undefined, { name: 'Not public' }));
  assert.throws(() => signup('Valid', undefined, { email: 'public@example.test' }));
  assert.deepEqual(
    authRequest(
      'sign-in/username',
      { username: '  GateKeeper_7  ', password: ' a long password ' },
      () => '',
    ),
    { path: 'sign-in/username', data: { username: 'GateKeeper_7', password: ' a long password ' } },
  );
});

await test('Passkey operations require recent sign-in, keep labels bounded and return only display fields', () => {
  const recent = new Date();
  const old = new Date(Date.now() - (recentSeconds + 2) * 1000);
  for (const action of [
    'generate-register-options',
    'verify-registration',
    'update-passkey',
    'delete-passkey',
  ]) {
    assert.equal(needsRecent('passkey/' + action, recent), false);
    assert.equal(needsRecent('passkey/' + action, old), true);
  }
  assert.equal(needsRecent('passkey/list-user-passkeys', old), false);
  for (const name of ['', ' \t ', 'x'.repeat(41), 'text\nline'])
    assert.throws(() => authRequest('passkey/update-passkey', { id: 'demo', name }, () => ''));
  const listed = authResponse('passkey/list-user-passkeys', [
    { id: 'one', name: 'Laptop', publicKey: 'key', credentialID: 'opaque', userId: 'hidden' },
  ]);
  assert.deepEqual(listed, [{ id: 'one', name: 'Laptop' }]);
  const current = { name: 'Cloudkeeper', username: 'privateone', displayUsername: 'PrivateOne' };
  assert.deepEqual(
    authResponse(
      'passkey/generate-register-options',
      { user: { id: 'unique', name: 'placeholder', displayName: 'placeholder' } },
      current,
    ),
    { user: { id: 'unique', name: 'PrivateOne', displayName: 'PrivateOne' } },
  );
  const setup = authResponse(
    'two-factor/enable',
    { totpURI: 'otpauth://totp/Relic:unused?issuer=Relic', backupCodes: [] },
    current,
  );
  assert.ok(JSON.stringify(setup).includes('PrivateOne') && !JSON.stringify(setup).includes('unused'));
});

await test(
  'A guest links one username, retains the same player and signs in by either case without email',
  { skip: !process.env.INTEGRATION_DATABASE_URL },
  async (t) => {
    const url = process.env.INTEGRATION_DATABASE_URL!;
    assert.ok(new URL(url).pathname.endsWith('_integration'));
    const pool = new Pool({ connectionString: url });
    const app = Fastify();
    t.after(async () => {
      await app.close();
      await pool.end();
    });
    // Start with the guest schema from the first deployment, prior to either plugin.
    const previous = betterAuth({
      baseURL: origin,
      trustedOrigins: [origin],
      secret: secret(),
      database: pool,
      plugins: [anonymous({ disableDeleteAnonymousUser: true }), twoFactor({ issuer: 'Relic Defenders' })],
    });
    await (await getMigrations(previous.options)).runMigrations();
    const before = await previous.handler(
      new Request(origin + '/api/auth/sign-in/anonymous', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: '{}',
      }),
    );
    assert.equal(before.status, 200);
    const guest = (await before.json()) as { user: { id: string } };
    const guestCookie = before.headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');
    assert.ok(guestCookie);
    const store = new GameStore(pool);
    await store.migrate();
    const player = await store.identify(guest.user.id, 'Topaz');
    const fresh = await store.act(player, 'eternal', randomUUID(), {
      type: 'create',
      classId: 2,
      name: 'Rill',
    });
    assert.deepEqual(campaignAccess(fresh).cleared, []);
    const clear = reward(fresh, { loot: [] });
    clear.config.runId = randomUUID();
    const original = await store.settle(player, 'eternal', clear);
    assert.deepEqual(campaignAccess(original), { available: [0, 1], cleared: [0] });
    const links: string[][] = [];
    const session = await registerAuth(app, pool, async (a, b) => {
      links.push([a, b]);
      return store.link(a, b);
    });
    let cookie = guestCookie;
    const send = async (path: string, payload?: object, status = 200) => {
      const r = await app.inject({
        method: payload ? 'POST' : 'GET',
        url: '/api/auth/' + path,
        headers: { cookie, origin },
        payload,
      });
      assert.equal(r.statusCode, status, path + ' returned ' + r.statusCode);
      assert.ok(
        !r.body.includes('@account.invalid') && !r.body.includes('"token":') && !r.body.includes('"email":'),
      );
      if (status !== 200) return;
      const cookies = r.cookies.filter((c) => c.value);
      if (cookies.length) cookie = cookies.map((c) => c.name + '=' + c.value).join('; ');
      return r.json();
    };
    assert.equal((await send('get-session')).user.isAnonymous, true);
    assert.equal((await send('get-session')).user.id, guest.user.id);
    const username = 'Keeper_' + randomUUID().replaceAll('-', '').slice(0, 12);
    const credentials = { username, password: randomUUID() };
    await send('sign-up/email', credentials, 404);
    await send('sign-in/email', credentials, 404);
    await send('sign-in/username', credentials, 409);
    await send('passkey/generate-register-options', undefined, passkeysEnabled ? 403 : 404);
    await send('two-factor/enable', { password: credentials.password }, 403);
    await send('sign-up/username', credentials, 409);
    cookie = '';
    await send('sign-up/username', { ...credentials, linkGuest: true }, 409);
    cookie = guestCookie;
    const user = await send('sign-up/username', { ...credentials, linkGuest: true });
    assert.deepEqual(links, [[guest.user.id, user.user.id]]);
    assert.equal(user.user.displayUsername, username);
    assert.notEqual(user.user.name, username);
    assert.equal((await send('get-session')).user.id, user.user.id);
    // Public rankings list a login only when the provider says explicitly that it is not a guest.
    const registered = await session(new Headers({ cookie }));
    assert.ok([false, null].includes(registered!.user.isAnonymous as boolean | null));
    assert.equal(await store.identify(user.user.id), player);
    await assert.rejects(store.identify(guest.user.id), /Guest upgraded/);
    await send('sign-out', {});
    cookie = guestCookie;
    assert.equal(await send('get-session'), null);
    cookie = '';
    await send('sign-in/username', { ...credentials, username: username.toUpperCase() });
    const after = await store.profile(await store.identify(user.user.id), 'eternal');
    assert.deepEqual(after.bests, original.bests);
    assert.deepEqual(campaignAccess(after), { available: [0, 1], cleared: [0] });
    assert.deepEqual(after.heroes, original.heroes);
    assert.deepEqual(after.items, original.items);
    assert.deepEqual(after.pets, original.pets);
    assert.deepEqual(after.money, original.money);
    assert.equal((await send('get-session')).user.id, user.user.id);
    assert.deepEqual(links, [[guest.user.id, user.user.id]]);
  },
);
