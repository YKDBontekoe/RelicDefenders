import assert from 'node:assert/strict';
import test from 'node:test';
import type { Social, SocialAction } from '../packages/progression';
import { fixture } from './progress.fixture';

// The client store reads the DOM on import. Node isolates this fixture in its own process.
Object.assign(globalThis, {
  document: {
    getElementById: () => null,
    documentElement: { classList: { toggle() {} }, style: { setProperty() {} } },
  },
  matchMedia: () => ({ matches: false }),
  window: { setTimeout() {} },
});
const { interact, notices, profile, realm, social, working } = await import('../apps/client/store');
const action: SocialAction = { type: 'request', code: 'DEF123AB42' };

void test('a dropped social response retries the same action, realm and request ID once', async (t) => {
  const { p } = fixture();
  const updated: Social = {
    friends: [],
    incoming: [],
    outgoing: [],
    blocked: [],
    messages: [],
    trades: [],
    listings: [],
    history: [],
  };
  const bodies: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/social');
    assert.equal(init.method, 'POST');
    assert.ok(typeof init.body === 'string');
    bodies.push(init.body);
    if (bodies.length === 1) {
      realm.value = 'seasonal';
      throw new TypeError('Connection lost');
    }
    realm.value = 'eternal';
    return Response.json({ social: updated, profile: p });
  });
  realm.value = 'eternal';
  const first = interact(action);
  const duplicate = interact(action);
  assert.equal(working.peek(), true);
  const reply = await first;
  realm.value = 'eternal';
  assert.equal(await duplicate, undefined);
  assert.equal(working.peek(), false);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1], bodies[0]);
  const sent = JSON.parse(bodies[0]);
  assert.match(sent.request, /^[\da-f-]{36}$/);
  assert.deepEqual(sent, { action, realm: 'eternal', request: sent.request });
  assert.equal(reply?.profile.id, p.id);
  assert.equal(social.peek(), reply?.social);
  assert.equal(profile.peek(), reply?.profile);
});

void test('social rule errors surface immediately without retrying', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'RULE', message: 'Already friends.' }, { status: 400 }),
  );
  assert.equal(await interact(action), undefined);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(notices.peek().at(-1)?.text, 'Already friends.');
  assert.equal(working.peek(), false);
});

void test('a persistent social transport error stops after the second attempt', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Still offline');
  });
  assert.equal(await interact(action), undefined);
  assert.equal(request.mock.callCount(), 2);
  assert.equal(notices.peek().at(-1)?.text, 'Still offline');
  assert.equal(working.peek(), false);
});
