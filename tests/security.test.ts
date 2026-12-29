import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authRequest, linkedOnly, needsRecent } from '../apps/server/auth-routes';
import {
  acceptsOrigin,
  LoginDelay,
  MessageBudget,
  pagePolicy,
  publicError,
  roomEndpoint,
} from '../apps/server/security';
import { ServiceError } from '../apps/client/serviceError';
import { isChat, isParty, isRelease, isSession } from '../apps/client/validate';
import { RuleError } from '../packages/progression/loot';

void test('production mutations and room upgrades require the canonical origin', () => {
  const origin = 'https://game.example';
  for (const bad of [undefined, null, '', 'null', 'https://other.example', 'http://127.0.0.1:4210'])
    assert.equal(acceptsOrigin(bad, origin, true, 4210), false);
  assert.equal(acceptsOrigin(origin, origin, true, 4210), true);
  assert.equal(acceptsOrigin(null, origin, true, 4210, false), true);
  assert.equal(acceptsOrigin(undefined, origin, false, 4210), true);
});
void test('only explicit rules expose player text, including when a dependency sets statusCode', () => {
  for (const error of [
    Error('select private'),
    Object.assign(Error('private'), { statusCode: 500 }),
    new TypeError('private'),
  ]) {
    const response = publicError(error);
    assert.equal(response.status, 500);
    assert.doesNotMatch(JSON.stringify(response), /private/);
  }
  assert.equal(publicError(new RuleError('Visit the smith')).message, 'Visit the smith');
});
void test('account routes reject additional keys and enforce linked and recent access', () => {
  const valid = {
    'change-password': {
      currentPassword: 'fixture passphrase',
      newPassword: 'updated passphrase',
      revokeOtherSessions: true,
    },
    'sign-in/anonymous': {},
    'sign-out': {},
    'sign-in/social': { provider: 'google', callbackURL: 'https://game.example' },
    'two-factor/disable': { password: 'example' },
    'two-factor/verify-backup-code': { code: 'example' },
    'two-factor/verify-totp': { code: '123456', trustDevice: false },
    'passkey/verify-authentication': { response: {} },
  };
  for (const [path, body] of Object.entries(valid)) {
    assert.deepEqual(authRequest(path, body, () => '').data, body);
    assert.throws(() => authRequest(path, { ...body, extra: true }, () => ''));
  }
  const noRevocation = { ...valid['change-password'], revokeOtherSessions: false };
  assert.throws(() => authRequest('change-password', noRevocation, () => ''));
  assert.equal(linkedOnly('two-factor/disable'), true);
  assert.equal(needsRecent('passkey/delete-passkey', new Date(0)), true);
  assert.throws(() => authRequest('unknown', {}, () => ''));
});
void test('delays are case independent, bounded and clear after success or inactivity', () => {
  const delay = new LoginDelay();
  assert.equal(delay.begin('Tester', 0), 0);
  assert.equal(delay.begin('tester', 1), 125);
  for (let n = 0; n < 20; n++) assert.ok(delay.begin('TESTER', 2) <= 1000);
  assert.equal(delay.begin('tester', 60002), 0);
  delay.success('Tester');
  assert.equal(delay.begin('tester', 60003), 0);
});
void test('relay budgets are separate, bounded and reset without starving movement', () => {
  const quota = new MessageBudget();
  for (const kind of ['voice', 'signal', 'propose', 'vote'] as const) {
    assert.ok(quota.allow(kind, 0));
    for (let i = 0; i < 60; i++) quota.allow(kind, 0);
    assert.equal(quota.allow(kind, 999), false);
    assert.ok(quota.allow(kind, 1000));
  }
  for (let i = 0; i < 60; i++) assert.ok(quota.allow('i', 1000));
});
void test('the built game and web image agree on page policy and restrict socket paths', () => {
  const web = readFileSync('infra/Webfile', 'utf8');
  for (const authority of ['game.example', 'localhost:48443']) {
    const policy = pagePolicy('https://' + authority);
    assert.match(policy, /form-action 'self'/);
    assert.ok(web.replace('{http.request.hostport}', authority).includes(policy));
  }
  for (const file of ['infra/Caddyfile', 'infra/release/Caddyfile']) {
    const source = readFileSync(file, 'utf8');
    assert.match(source, /Strict-Transport-Security/);
    assert.match(source, /respond @otherUpgrade 404/);
    assert.ok(source.includes('path_regexp room ^/[A-Za-z0-9_-]{9}/[A-Za-z0-9_-]{9}$'));
    assert.ok(source.includes('query sessionId=*'));
    assert.ok(source.includes('path /matchmake /matchmake/*'));
  }
});
void test('only a room on this process with a single SDK seat can upgrade', () => {
  const process = 'A0_Bc-123';
  const room = '/' + process + '/aBcde-_08';
  const valid = '?sessionId=xY0z12-_9';
  const accepts = (path: string, id = process) => roomEndpoint(new URL(path, 'https://game.example'), id);
  assert.ok(accepts(room + valid));
  assert.ok(accepts(room + valid + '&reconnectionToken=fixture'));
  assert.ok(!accepts(room + valid, 'different'));
  assert.ok(!accepts('/matchmake/aBcde-_08' + valid, 'matchmake'));
  for (const path of [
    room,
    room + '?sessionId=',
    room + valid + '&sessionId=xY0z12-_9',
    room + '?sessionId=short',
    room + '/extra' + valid,
    room.slice(0, -1) + valid,
    '/api/session' + valid,
    '/matchmake/create/siege' + valid,
  ])
    assert.ok(!accepts(path));
});
void test('invalid control responses cannot replace client state', () => {
  assert.ok(isSession(null));
  assert.ok(isSession({ user: { name: 'Mira', id: 'guest' } }));
  assert.ok(!isSession({ user: { name: [], id: 'guest' } }));
  assert.ok(!isRelease({ content: 'version', protocol: 1 }));
  assert.ok(!isChat({ name: 'one', id: '1', text: 'x'.repeat(231) }));
  const party = {
    id: 'p',
    host: 'a',
    leader: '1',
    invite: 'i',
    size: 1,
    limit: 4,
    realm: 'eternal',
    visibility: 'private',
    phase: 'prep',
    wave: 1,
    voice: [],
    choice: { mode: 0, map: 0, difficulty: 0, modifiers: [] },
  };
  assert.ok(isParty(party));
  assert.ok(!isParty({ ...party, voice: [{}] }));
});

void test('admission retries depend on stable service codes even after translation', () => {
  for (const code of ['SIGN_IN', 'PARTY_GONE']) {
    const reply = publicError(new RuleError('Partie indisponible', 400, code));
    const error = new ServiceError(reply);
    assert.equal(error.admissionEnded, true);
    assert.equal(error.message, reply.message);
  }
  for (const body of [
    null,
    { message: 'Sign in' },
    { code: 'RULE', message: 'Party expired.' },
    { code: ['PARTY_GONE'] },
  ]) {
    assert.equal(new ServiceError(body).admissionEnded, false);
  }
});
