import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { button, click, field, origin, text } from './browser.session';

// Two disposable Chrome profiles represent a synced device. Only their virtual
// authenticators share a credential, in memory. Never copy browser storage.
async function authenticator(p: Page) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

const label = 'Portable key';

export async function registerPasskey(p: Page, username: string) {
  assert.equal(new URL(origin).hostname, 'localhost');
  const { cdp, authenticatorId } = await authenticator(p);
  await click(p, 'Add passkey');
  await field(p, 'Passkey name').fill('Main key');
  const [registration] = await Promise.all([
    p.waitForResponse(origin + '/api/auth/passkey/generate-register-options'),
    click(p.locator('.modal'), 'Create passkey'),
  ]);
  const { user, rp, authenticatorSelection } = await registration.json();
  assert.ok(user.name === username && user.displayName === username);
  assert.equal(rp.id, 'localhost');
  assert.equal(authenticatorSelection.userVerification, 'required');
  assert.equal(authenticatorSelection.residentKey, 'required');
  await text(p, 'Main key');
  const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
  assert.equal(credentials.length, 1);
  const [credential] = credentials;
  assert.ok(credential.isResidentCredential && credential.rpId === 'localhost');
  await click(p, 'Rename passkey');
  await field(p, 'Passkey name').fill(label);
  await click(p.locator('.modal'), 'Save name');
  await text(p, label);
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  await cdp.detach();

  return async (fresh: Page) => {
    const device = await authenticator(fresh);
    await device.cdp.send('WebAuthn.addCredential', {
      authenticatorId: device.authenticatorId,
      credential,
    });
    await fresh.goto(origin);
    assert.equal(
      (await fresh.context().cookies(origin)).some((c) => c.name.endsWith('session_token')),
      false,
    );
    const [authentication] = await Promise.all([
      fresh.waitForResponse(origin + '/api/auth/passkey/generate-authenticate-options'),
      click(fresh, 'Sign in with passkey'),
    ]);
    assert.equal((await authentication.json()).userVerification, 'required');
    await fresh.locator('.campnav').waitFor();
    const { credentials: used } = await device.cdp.send('WebAuthn.getCredentials', {
      authenticatorId: device.authenticatorId,
    });
    assert.ok(used.length === 1 && used[0].signCount > credential.signCount);
  };
}

export async function removePasskey(p: Page) {
  await text(p, label);
  await click(p, 'Remove passkey');
  await click(p.locator('.modal'), 'Remove passkey');
  await button(p, 'Remove passkey').waitFor({ state: 'detached' });
  await button(p, 'Add passkey').waitFor();
}

export async function checkRevokedPasskey(p: Page) {
  const [rejected] = await Promise.all([
    p.waitForResponse(origin + '/api/auth/passkey/verify-authentication'),
    click(p, 'Sign in with passkey'),
  ]);
  assert.ok(rejected.status() >= 400 && rejected.status() < 500);
  const session = await p.request.get(origin + '/api/auth/get-session');
  assert.ok(session.ok() && (await session.json()) === null);
  assert.equal(await p.locator('.campnav').count(), 0);
}
